# glanced-api Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Go HTTP+JSON service with password login and last-write-wins push/pull sync of Analog cards and lines, deployed at `glanced.timeclimbers.com`.

**Architecture:** One binary, `glanced-api`, with the subcommands `serve` (the default) and `user create`. It uses chi for routing, GORM with `AutoMigrate` on Postgres, and gutil for logging and JSON. Every accepted card or line write takes the next value of one Postgres sequence (`server_seq`), and pull pages through rows by that cursor.

**Tech Stack:** Go (version from `go.mod`), chi v5, GORM + `gorm.io/driver/postgres`, `golang.org/x/crypto/argon2`, `go.icco.me/gutil`, testcontainers-go (Postgres module) for tests.

**Spec:** `docs/superpowers/specs/2026-11-12-analog-rewrite-design.md` in `icco/glanced` (Go API section).

## Global Constraints

- Repo: `icco/glanced-api`, public, created from `icco/go-template`. Module: `go.icco.me/glanced-api`.
- Follow the `go-repo` skill. Every exported identifier gets one doc comment starting with its name, lint config lives in `.golangci.yml`, and the template's coverage floor of 80% stays.
- Image: `ghcr.io/icco/glanced-api:main`. The service listens on `PORT` (default `8080`) and reads `DATABASE_URL`.
- Passwords are hashed with argon2id (`time=1, memory=64*1024, threads=4, keyLen=32, saltLen=16`) and stored as a PHC string (`$argon2id$v=19$m=65536,t=1,p=4$<salt>$<hash>`, raw std base64).
- Session tokens are 32 random bytes, sent as base64url. Only `sha256(token)` is stored. They expire 180 days after creation.
- There's no public sign-up. Users are created only with `glanced-api user create --email <email>`, which reads the password from stdin.
- Wire format (shared with the app; the field names are exact):
  - Card: `{"id","kind","date","card_signal","updated_at","device_id","deleted"}`. `kind` is one of `today|next|someday`. `date` is `YYYY-MM-DD` or null. `card_signal` is 0 to 3. `updated_at` is ms since the epoch.
  - Line: `{"id","card_id","position","text","signal","migrated_to","updated_at","device_id","deleted"}`. `signal` is one of `empty|half|done|delegated|migrated`. `position` is >= 0. `migrated_to` is a line ID or null.
- Last write wins per row: an incoming row replaces the stored one if `incoming.updated_at > stored.updated_at`, or if they're equal and `incoming.device_id > stored.device_id`.
- No comments in config files, and ASCII only in docs.

## Review Focus

- A pull that spans a page boundary, where several rows share neighbouring `server_seq` values across cards and lines, must not skip or repeat rows. Tested in Task 3 (`TestPullPagesAcrossTables`).
- The same push sent twice (a client retry after a timeout) must be idempotent, with no `server_seq` bump on the second send. Tested in Task 3 (`TestPushIdempotent`).
- One user's push must never touch another user's row with the same `id` (card IDs like `next` collide across users by design). Tested in Task 3 (`TestPushIsolatedByUser`).
- An expired or logged-out token must get a 401, not an empty pull. Tested in Task 2 (`TestMiddlewareRejectsExpired`) and Task 4 (`TestLogoutRevokes`).
- An invalid row (bad kind, signal, date format, or negative position) must reject the whole push with a 400 that names the row ID, rather than storing part of the batch. Tested in Task 4 (`TestPushRejectsInvalidRow`).

---

### Task 0: Create the repo and scaffold

**Files:**
- Create: the repo `icco/glanced-api`, with a canonical clone at `/data/workspace/glanced-api` and a worktree at `/data/workspace/.worktrees/glanced-api/scaffold` on the branch `chore/scaffold`
- Modify: `.goreleaser.yaml`, `README.md`, `LICENSE`
- Create: `go.mod`, `cmd/glanced-api/main.go`, `Taskfile.yml`, `Dockerfile`, `.github/workflows/docker.yml`

- [ ] **Step 1:** `gh repo create icco/glanced-api --public --template icco/go-template --clone=false`, then `git clone` to `/data/workspace/glanced-api`. Push an empty-tree commit to `main` only if the template didn't create one, and create the worktree.
- [ ] **Step 2:** Run `gh api repos/icco/glanced-api/actions/permissions`. Expected: `"enabled": true`. If it isn't, run `gh api -X PUT repos/icco/glanced-api/actions/permissions -F enabled=true`.
- [ ] **Step 3:** `go mod init go.icco.me/glanced-api`. Replace all four `PROJECT_NAME` entries in `.goreleaser.yaml` with `glanced-api`. Replace `builds: [{skip: true}]` with one build of `./cmd/glanced-api` for `linux/amd64` and `linux/arm64`, with `CGO_ENABLED=0`.
- [ ] **Step 4:** `cmd/glanced-api/main.go` dispatches on `os.Args[1]`: `serve` (also when no argument is given) and `user`. Both are stubs that return an error for now. Write `Taskfile.yml` with the tasks `build`, `test` (`go test -race -cover ./...`), and `run`.
- [ ] **Step 5:** Add a `Dockerfile` modelled on `icco/etu-backend` without the Atlas stage: `golang` builder, then `debian:bookworm-slim`, a non-root `app` user, `CMD ["/app/bin/glanced-api","serve"]`, `EXPOSE 8080`. Copy `.github/workflows/docker.yml` from `icco/etu-backend`, re-pinning every third-party action to the commit SHA of its `releases/latest`.
- [ ] **Step 6:** Write a README that leads with run instructions (`docker run -e DATABASE_URL=... ghcr.io/icco/glanced-api:main`, then `user create`), the env vars, and a link to the spec. Bump the `LICENSE` year if needed.
- [ ] **Step 7:** Run `go build ./... && go vet ./...`. Expected: no output.
- [ ] **Step 8:** Commit (`chore: scaffold glanced-api from go-template`), push, and open a draft PR on `icco/glanced-api`.

### Task 1: Models and database

**Files:**
- Create: `internal/db/models.go`, `internal/db/db.go`, `internal/db/db_test.go`, `internal/dbtest/dbtest.go`

**Interfaces:**
- Produces:
  - `db.User{ID string (uuid PK); Email string (uniqueIndex, lowercased); PasswordHash string; CreatedAt time.Time}`
  - `db.Session{TokenHash []byte (PK); UserID string (index); ExpiresAt time.Time; CreatedAt time.Time}`
  - `db.Card{UserID string (PK part); ID string (PK part); Kind string; Date *string; CardSignal int; UpdatedAtMs int64 (column updated_at, autoUpdateTime:false); DeviceID string; Deleted bool; ServerSeq int64 (index)}`, which marshals to the Card wire format
  - `db.Line{UserID, ID (composite PK); CardID string; Position int; Text string; Signal string; MigratedTo *string; UpdatedAtMs int64 (column updated_at); DeviceID string; Deleted bool; ServerSeq int64 (index)}`, which marshals to the Line wire format
  - `db.Open(ctx context.Context, url string) (*gorm.DB, error)`, which runs `AutoMigrate` on all four, then `CREATE SEQUENCE IF NOT EXISTS glanced_seq`
  - `dbtest.New(t *testing.T) *gorm.DB` starts a Postgres testcontainer once per package (via `sync.Once`), then returns a migrated DB with all tables truncated.

- [ ] **Step 1:** Write `TestOpenMigrates`. It opens a DB through `dbtest.New`, asserts that the four tables exist through `Migrator().HasTable`, asserts that `SELECT nextval('glanced_seq')` returns a value > 0, and asserts that `json.Marshal(db.Card{...})` produces exactly the wire keys from Global Constraints.
- [ ] **Step 2:** Run `go test ./internal/db/...`. Expected: FAIL (undefined).
- [ ] **Step 3:** Implement the models with JSON tags, `UserID` and `ServerSeq` tagged `json:"-"`, and `db.Open`.
- [ ] **Step 4:** Run `go test ./internal/db/...`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add card, line, user, and session models`.

### Task 2: Auth

**Files:**
- Create: `internal/auth/password.go`, `internal/auth/session.go`, `internal/auth/middleware.go`, plus `_test.go` for each

**Interfaces:**
- Consumes: `db.User`, `db.Session`, `dbtest.New`
- Produces:
  - `auth.HashPassword(pw string) (string, error)`
  - `auth.VerifyPassword(encoded, pw string) (bool, error)`, using a constant-time compare
  - `auth.CreateUser(ctx, g *gorm.DB, email, pw string) (*db.User, error)`, which rejects passwords under 12 characters with `auth.ErrWeakPassword`
  - `auth.Login(ctx, g *gorm.DB, email, pw string) (token string, err error)`, which returns `auth.ErrInvalidCredentials` for an unknown email or a wrong password, the same error for both
  - `auth.Logout(ctx, g *gorm.DB, token string) error`
  - `auth.Middleware(g *gorm.DB) func(http.Handler) http.Handler`, which reads `Authorization: Bearer <token>` and responds 401 `{"error":"unauthorized"}` when the token is missing, unknown, or expired
  - `auth.UserID(ctx context.Context) string`

- [ ] **Step 1:** Write the tests:
  - `TestHashVerifyRoundTrip`: a correct password verifies true, a wrong one false, and the encoded hash has the prefix `$argon2id$v=19$m=65536,t=1,p=4$`.
  - `TestLoginWrongPassword`: `errors.Is(err, ErrInvalidCredentials)`.
  - `TestLoginUnknownEmail`: same assertion.
  - `TestMiddlewareRejectsExpired`: set the session's `ExpiresAt` to the past and expect 401.
  - `TestMiddlewareSetsUserID`: the handler sees `UserID(ctx)` equal to the created user's ID.
  - `TestEmailCaseInsensitive`: create `Ada@Example.com`, then log in as `ada@example.com`.
- [ ] **Step 2:** Run `go test ./internal/auth/...`. Expected: FAIL.
- [ ] **Step 3:** Implement against the constants in Global Constraints.
- [ ] **Step 4:** Run `go test ./internal/auth/...`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add argon2id password auth and sessions`.

### Task 3: Sync engine

**Files:**
- Create: `internal/syncer/syncer.go`, `internal/syncer/validate.go`, `internal/syncer/syncer_test.go`

**Interfaces:**
- Consumes: `db.Card`, `db.Line`
- Produces:
  - `syncer.Push(ctx, g *gorm.DB, userID string, cards []db.Card, lines []db.Line) (accepted int, err error)`
  - `syncer.Validate(cards []db.Card, lines []db.Line) error`, which returns `*syncer.InvalidRowError{ID, Reason string}`
  - `syncer.Pull(ctx, g *gorm.DB, userID string, cursor int64, limit int) (syncer.Page, error)`, where `Page{Cards []db.Card; Lines []db.Line; Cursor int64; More bool}`

Push runs inside one transaction. It calls `Validate` first and returns the error unwrapped, so the handler can map it to 400. For each row, it loads the stored row with `(user_id, id)` and `SELECT ... FOR UPDATE`, applies the last-write-wins rule from Global Constraints, and on a win upserts with `server_seq = nextval('glanced_seq')` and counts it as accepted. If the incoming row is byte-identical to the stored one, it does nothing. Pull selects up to `limit` rows from each table where `server_seq > cursor`, merges the two lists by `server_seq`, keeps the first `limit`, sets `Cursor` to the last kept `server_seq` (or the input cursor if nothing was kept), and sets `More` to true if any row was dropped. `limit` is clamped to the range 1 to 1000, and the handler defaults it to 500.

- [ ] **Step 1:** Write the tests:
  - `TestPushNewerWins`: a stored row with updated_at 100, then a push of 200, leaves the stored text equal to the pushed text.
  - `TestPushOlderLoses`: the push returns accepted 0, and the row is unchanged.
  - `TestPushTieBreaksOnDeviceID`: at equal updated_at, `device_id "b"` beats `"a"`.
  - `TestPushIdempotent`: pushing the same batch twice gives `server_seq` values that are unchanged after the second push.
  - `TestPushIsolatedByUser`: alice and bob both push a card with id `next`, and each one's pull returns only their own.
  - `TestTombstoneSyncs`: a pushed `deleted: true` row comes back from pull with `deleted: true`.
  - `TestPullPagesAcrossTables`: push 7 cards and 8 lines in interleaved order, then pull with limit 4 until `More` is false. The union of IDs is exactly the 15, with no duplicates.
  - `TestValidate`: one table-driven case each for a bad kind, a bad signal, a date that isn't `YYYY-MM-DD`, a today card with a nil date, a next card with a non-nil date, a position of -1, and a card signal of 4.
- [ ] **Step 2:** Run `go test ./internal/syncer/...`. Expected: FAIL.
- [ ] **Step 3:** Implement as described above.
- [ ] **Step 4:** Run `go test ./internal/syncer/...`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add last-write-wins push and cursor pull`.

### Task 4: HTTP server and CLI

**Files:**
- Create: `internal/server/server.go`, `internal/server/server_test.go`
- Modify: `cmd/glanced-api/main.go`

**Interfaces:**
- Consumes: `auth.*`, `syncer.*`, `db.Open`
- Produces: `server.New(g *gorm.DB, log *zap.SugaredLogger) http.Handler`, with these routes:
  - `GET /healthz` returns 200 `{"ok":true}`.
  - `POST /v1/auth/login {email,password}` returns 200 `{token}` or 401 `{"error":"invalid credentials"}`.
  - `POST /v1/auth/logout` (authenticated) returns 204.
  - `POST /v1/sync/push {device_id,cards,lines}` (authenticated) returns 200 `{accepted}`. An `InvalidRowError` gives 400 `{"error":"invalid row","id":...,"reason":...}`. The body is capped at 5 MiB with `http.MaxBytesReader`.
  - `GET /v1/sync/pull?cursor=N&limit=M` (authenticated) returns 200 `{cards,lines,cursor,more}`. Empty lists are encoded as `[]`, never `null`.

The handler fills in each pushed row's `DeviceID` from the row itself and requires it to be non-empty. Responses go through `gutil/render.JSON`, and request logging through `gutil/logging.Middleware`.

`main.go`:
- `serve`: `logging.Must(logging.NewLogger("glanced-api"))`, then `db.Open(DATABASE_URL)`, then `http.Server{Addr: ":"+PORT, ReadHeaderTimeout: 10s}`, with graceful shutdown on SIGTERM.
- `user create --email E`: reads one line from stdin as the password, calls `auth.CreateUser`, and prints the user ID.

- [ ] **Step 1:** Write the `httptest` tests:
  - `TestLoginThenPushPull`: a full round trip.
  - `TestPushRejectsInvalidRow`: 400 with the bad row's ID, and nothing stored.
  - `TestUnauthenticatedPull401`.
  - `TestLogoutRevokes`: after logout, the same token gets 401 on pull.
  - `TestPullEmptyListsAreArrays`: the raw body contains `"cards":[]`.
- [ ] **Step 2:** Run `go test ./internal/server/...`. Expected: FAIL.
- [ ] **Step 3:** Implement the server and `main.go`.
- [ ] **Step 4:** Run `go test -race -cover ./...`, then `golangci-lint run --max-issues-per-linter=0 --max-same-issues=0`. Expected: PASS, coverage >= 80%, and 0 issues.
- [ ] **Step 5:** Run `docker build -t glanced-api:dev .`, then `docker run --rm glanced-api:dev serve` with a throwaway Postgres on a shared docker network, and `curl localhost:8080/healthz`. Expected: `{"ok":true}`. Stop and remove both containers and the network.
- [ ] **Step 6:** Commit (`feat: add http api and user create command`), push, mark the PR ready, and wait for green CI. The user merges.

### Task 5: Deploy PR in icco/icco.me (the user merges)

**Files (worktree `/data/workspace/.worktrees/icco.me/glanced-api` on the branch `feat/glanced-api`):**
- Modify: `secrets.tf`, adding `"mist-glanced-database-url"` to the sorted secret list
- Modify: `locals.tf`, adding `"glanced"` to `timeclimbers_subdomains` in sorted order
- Modify: `mist/update.sh`, adding `GLANCED_DATABASE_URL=$(gcloud secrets versions access latest --secret=mist-glanced-database-url)` next to the ETU lines, plus `export GLANCED_DATABASE_URL="${GLANCED_DATABASE_URL:?}"` and adding it to the `unset` line
- Modify: `mist/docker-compose.yml` (edit it with `yq`, then `yq -iP .`), adding a `glanced-api` service: image `ghcr.io/icco/glanced-api:main`, `container_name: glanced-api`, `restart: unless-stopped`, `logging.driver: journald`, network `caddy`, labels `caddy: glanced.timeclimbers.com` and `caddy.reverse_proxy: '{{upstreams 8080}}'`, and env `DATABASE_URL: ${GLANCED_DATABASE_URL:-}`

- [ ] **Step 1:** Make the four edits. Run `terraform fmt -check` and `docker compose -f mist/docker-compose.yml config -q`. Expected: no output.
- [ ] **Step 2:** Commit (`feat: deploy glanced-api at glanced.timeclimbers.com`), push, and open a draft PR. Its body notes that the user must create the `glanced` database and role on the existing Postgres, add the secret version, and run `user create` after deploy. Do not merge.
