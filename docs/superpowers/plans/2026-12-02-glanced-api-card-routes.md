# glanced-api card routes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the card read and action routes the web UI needs to glanced-api, and restyle its Go account pages to match etu-web.

**Architecture:** A new `internal/cards` package holds the card rules, ported from the phone's `src/cards/repo.ts` and `src/cards/day.ts`. Every write goes through new exported helpers in `internal/syncer` that reuse Push's last-write-wins upsert, so each written row takes a fresh `server_seq` and phones pull it. `internal/server/cards.go` exposes the package over HTTP behind the existing bearer auth.

**Tech Stack:** Go 1.27, chi, GORM on Postgres, `go.icco.me/gutil` (logging, render), `github.com/google/uuid` (already in `go.mod`), embedded Postgres for tests (`internal/dbtest`).

**Spec:** `glanced/docs/superpowers/specs/2026-12-02-web-ui-design.md` (the glanced repo, not this one).

## Global Constraints

- Work in `~/Projects/.worktrees/glanced-api-card-routes` on branch `feat/card-routes`, off `origin/main` of icco/glanced-api. Open a draft PR after the first commit; title `feat: add card routes for the web ui`.
- Load the `go-repo` skill before writing Go. Exported identifiers get one doc comment starting with the name. Use `gutil/render` for JSON and `gutil/logging` for logs.
- `LinesPerCard = 10`. Slots are positions 0 to 9. Positions 10 and up are overflow.
- Card ids are exactly `next`, `someday`, or `today:YYYY-MM-DD` with a real calendar date.
- Lines list in order of `position`, `updated_at`, `id`. "Live" means `deleted = false`.
- Every write sets `device_id` to `web` and `updated_at` to `max(now.UnixMilli(), previous.updated_at + 1)`, where previous is the stored row (0 for a new row).
- Signals a client may set: `empty`, `half`, `done`, `delegated`. Only carry-over sets `migrated`.
- Rating is 0 to 3.
- Run `task test` (it is `go test -race -cover ./...`) and `golangci-lint run` before each commit. Never weaken an existing test.

## Review Focus

- A phone with its clock ahead of the server last wrote a line. A web edit to that line must still be stored and pulled. Pinned in Task 3 (`TestUpdateLineAfterFutureClock`).
- Two browser tabs add to a card that has one free slot at the same moment. One gets the slot and the other gets `ErrCardFull`, never two lines in one slot. Pinned in Task 3 (`TestAddLineConcurrentLastSlot`).
- A signed-in user sends another user's line id. The API answers 404 and changes nothing. Pinned in Task 5 (`TestCardRoutesOtherUser`).
- A Today card that was deleted (tombstoned) on a phone. Reads treat it as missing and the next write revives it. Pinned in Task 2 (`TestBoardDeletedTodayCard`) and Task 3 (`TestAddLineRevivesDeletedCard`).
- A malformed card id or date such as `today:2026-02-30` or `later`. The API answers 400. Pinned in Task 2 (`TestParseCardID`) and Task 5 (`TestCardRoutesBadInput`).

---

### Task 1: Exported save helpers in syncer

**Files:**
- Modify: `internal/syncer/syncer.go`
- Test: `internal/syncer/syncer_test.go`

**Interfaces:**
- Produces: `func SaveCard(tx *gorm.DB, c *db.Card) (bool, error)` and `func SaveLine(tx *gorm.DB, l *db.Line) (bool, error)`. Each sets nothing on the row except `ServerSeq`, stores it through the existing `upsert`, and reports whether the row was accepted (true when `RowsAffected` is 1). The caller sets `UserID`, `UpdatedAtMs`, and `DeviceID`.

- [ ] **Step 1: Write the failing tests** in `internal/syncer/syncer_test.go`, using the package's existing helpers for a user and database.

`TestSaveLineIsPulled`: inside `g.Transaction`, `SaveLine` a line for user Ada with `UpdatedAtMs: 100`, `DeviceID: "web"`. Assert accepted is true. `Pull(ctx, g, ada, 0, 10)` returns that line and a cursor greater than 0.

`TestSaveLineOlderIsRejected`: store a line with `UpdatedAtMs: 200`, then `SaveLine` the same id with `UpdatedAtMs: 100`. Assert accepted is false and the stored text is the first one.

`TestSaveCardIsPulled`: same as the line case for a `next` card.

- [ ] **Step 2: Run them and see them fail**

Run: `go test ./internal/syncer/ -run 'TestSave' -v`
Expected: FAIL, `undefined: syncer.SaveLine`.

- [ ] **Step 3: Implement `SaveCard` and `SaveLine` in `internal/syncer/syncer.go`** as thin wrappers over `upsert(tx, "cards", c, &c.ServerSeq)` and `upsert(tx, "lines", l, &l.ServerSeq)`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `go test ./internal/syncer/ -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add internal/syncer/syncer.go internal/syncer/syncer_test.go
git commit -m "feat: export single-row save helpers for server writes"
```

Then push and open the draft PR.

---

### Task 2: Card ids and reads

**Files:**
- Create: `internal/cards/cards.go` (types, errors, ids, stamp)
- Create: `internal/cards/read.go`
- Create: `internal/cards/testmain_test.go` (calls `dbtest.Main(m)`)
- Test: `internal/cards/read_test.go`

**Interfaces:**
- Produces, in `package cards` (doc comments omitted here):

```go
const LinesPerCard = 10
const DeviceID = "web"

var ErrNotFound = errors.New("not found")
var ErrCardFull = errors.New("card is full")

type InvalidError struct{ Reason string } // Error() returns Reason

type CardLines struct {
	Card  db.Card   `json:"card"`
	Lines []db.Line `json:"lines"`
}
type CarryOffer struct {
	From  db.Card   `json:"from"`
	Lines []db.Line `json:"lines"`
}
type Board struct {
	Today     CardLines   `json:"today"`
	Next      CardLines   `json:"next"`
	Someday   CardLines   `json:"someday"`
	CarryOver *CarryOffer `json:"carry_over"`
}
type ArchiveRow struct {
	Card  db.Card `json:"card"`
	Done  int     `json:"done"`
	Total int     `json:"total"`
}

func ParseCardID(id string) (kind string, date *string, err error) // *InvalidError unless one of the three id forms
func GetCard(ctx context.Context, g *gorm.DB, userID, cardID string) (CardLines, error)
func GetBoard(ctx context.Context, g *gorm.DB, userID, date string) (Board, error)
func Archive(ctx context.Context, g *gorm.DB, userID, before string, limit int) (rows []ArchiveRow, more bool, err error)
func stamp(now time.Time, prev int64) int64 // used by Tasks 3 and 4
```

Reads never create rows. A card that is missing or deleted comes back as a zero card with its id, kind, date, and `CardSignal` 0, and an empty (non-nil) `Lines`.

- [ ] **Step 1: Write the failing tests** in `internal/cards/read_test.go`. Seed rows with `syncer.SaveCard` and `syncer.SaveLine` inside a transaction, through a small `seed` helper in the test file.

`TestParseCardID`: table cases. `next` and `someday` give that kind and nil date. `today:2026-12-02` gives kind `today` and date `2026-12-02`. `today:2026-02-30`, `today:`, `today:2026-12-2`, `later`, and `` each give an `*InvalidError`.

`TestGetCardOrdersLines`: lines at positions 3, 0, and 12 (overflow), a deleted line at 1, and two live lines at 5 with `UpdatedAtMs` 200 and 100. `GetCard` returns positions `[0, 3, 5, 5, 12]`, with the `UpdatedAtMs` 100 line first at 5. Reads return shared positions as stored.

`TestGetCardMissing`: `GetCard(..., "today:2026-12-02")` returns a card with `ID` `today:2026-12-02`, `Kind` `today`, `Date` `2026-12-02`, `CardSignal` 0, and zero lines, and the `cards` table is still empty.

`TestBoardCarryOffer`: `today:2026-11-30` has lines `empty`, `half`, `done`, `delegated`; `today:2026-12-01` has none. `GetBoard(..., "2026-12-02")` returns `CarryOver.From.ID == "today:2026-11-30"` with only the `empty` and `half` lines, in position order. The most recent earlier Today card wins, even if it is older than yesterday.

`TestBoardNoOfferWhenTodayHasLines`: same seed plus one line on `today:2026-12-02`. `CarryOver` is nil.

`TestBoardNoOfferWhenNothingOpen`: the earlier card has only `done` and `migrated` lines. `CarryOver` is nil.

`TestBoardDeletedTodayCard`: `today:2026-12-02` exists with `Deleted: true` and `CardSignal: 2`. `GetBoard` returns it as a zero card with `CardSignal` 0.

`TestArchive`: Today cards on 2026-11-28, 11-29, 11-30, and 12-02, and a `next` card. `Archive(..., "2026-12-02", 2)` returns 11-30 then 11-29 with `more == true`. Each row's `Done` counts live `done` lines and `Total` counts all live lines. A deleted card is skipped.

- [ ] **Step 2: Run them and see them fail**

Run: `go test ./internal/cards/ -v`
Expected: FAIL, package `cards` does not compile.

- [ ] **Step 3: Implement `cards.go` and `read.go`**

`Archive` clamps `limit` to 1 through 366 (default 60 when 0) and fetches `limit + 1` rows to set `more`. Counts come from one grouped query, as in the phone's `listArchive`. Dates compare as `YYYY-MM-DD` strings. `stamp` returns `max(now.UnixMilli(), prev+1)`.

- [ ] **Step 4: Run the tests and see them pass**

Run: `go test ./internal/cards/ -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add internal/cards/
git commit -m "feat: add card id parsing and board, card, and archive reads"
```

---

### Task 3: Line and card writes

**Files:**
- Create: `internal/cards/write.go`
- Test: `internal/cards/write_test.go`

**Interfaces:**
- Consumes: `syncer.SaveCard`, `syncer.SaveLine` (Task 1); `ParseCardID`, `stamp`, errors (Task 2).
- Produces:
  - `func AddLine(ctx context.Context, g *gorm.DB, userID, cardID, text string, position *int, now time.Time) (db.Line, error)`
  - `func UpdateLine(ctx context.Context, g *gorm.DB, userID, lineID string, text, signal *string, now time.Time) (db.Line, error)`
  - `func DeleteLine(ctx context.Context, g *gorm.DB, userID, lineID string, now time.Time) (db.Line, error)`
  - `func SetCardSignal(ctx context.Context, g *gorm.DB, userID, cardID string, n int, now time.Time) (db.Card, error)`
  - unexported `withUser(ctx, g, userID, fn func(tx *gorm.DB) error) error`, `ensureCard(tx, userID, cardID string, now time.Time) (db.Card, error)`, `freeSlot(tx, userID, cardID string) (int, error)`, and `liveLine(tx, userID, lineID string) (db.Line, error)`, reused by Task 4

Rules, from the phone's `repo.ts`:
- `withUser` runs `fn` in a transaction after locking the user's row with `SELECT ... FOR UPDATE`. Every write uses it, so two actions for one user never pick the same slot. A missing user returns `syncer.ErrUnknownUser`.
- `ensureCard` returns the live card, or stores a new one (signal 0) stamped over any tombstone.
- `freeSlot` returns the lowest unused position from 0 to 9 among live lines, or `ErrCardFull`.
- `AddLine` uses `position` when it is 0 to 9 and free, else `freeSlot`. The new line gets `uuid.Must(uuid.NewV7()).String()`, signal `empty`, and a nil `MigratedTo`. Empty text after trimming is an `*InvalidError`.
- `UpdateLine` needs at least one of `text` and `signal`. Empty text is an `*InvalidError` (the web deletes instead). `signal` must be `empty`, `half`, `done`, or `delegated`.
- `liveLine` returns `ErrNotFound` for a missing line, a deleted line, or another user's line.
- `SetCardSignal` rejects `n` outside 0 to 3 and calls `ensureCard` first.

- [ ] **Step 1: Write the failing tests** in `internal/cards/write_test.go`. Use a fixed `now := time.UnixMilli(1_000_000)`.

`TestAddLineFirstFreeSlot`: lines at 0 and 1. `AddLine(..., "next", "Taxes", nil, now)` lands at 2 with `DeviceID` `web`, `Signal` `empty`, and `UpdatedAtMs` 1000000.

`TestAddLineRequestedSlot`: `position` 5 on an empty card lands at 5. `position` 0 when 0 is taken lands at the first free slot.

`TestAddLineFull`: ten live lines. `AddLine` returns `ErrCardFull`, and the card still has ten lines.

`TestAddLineCreatesCard`: `AddLine` on `today:2026-12-02` with no card row creates the card with `CardSignal` 0, and `syncer.Pull` returns both the card and the line.

`TestAddLineRevivesDeletedCard`: a deleted `today:2026-12-02` card with `UpdatedAtMs` 5000000 (ahead of `now`). After `AddLine`, the card is live with `UpdatedAtMs` 5000001.

`TestAddLineConcurrentLastSlot`: nine lines. Two goroutines call `AddLine` at once. Exactly one succeeds, the other returns `ErrCardFull`, and no two live lines share a position.

`TestUpdateLine`: text change keeps the signal; signal `half` keeps the text; signal `migrated` and text `"  "` each return `*InvalidError`; nil text and nil signal return `*InvalidError`.

`TestUpdateLineAfterFutureClock`: the stored line has `UpdatedAtMs` 9000000 and `DeviceID` `phone`. `UpdateLine` with `now` = 1000000 stores the new text with `UpdatedAtMs` 9000001, and `syncer.Pull` returns it.

`TestUpdateLineNotFound`: a deleted line, an unknown id, and a line owned by another user each return `ErrNotFound`.

`TestDeleteLine`: the line comes back with `Deleted` true, `GetCard` no longer lists it, and `syncer.Pull` returns the tombstone.

`TestSetCardSignal`: 2 on a missing `today:2026-12-02` creates it with 2. 4 and -1 return `*InvalidError`.

- [ ] **Step 2: Run them and see them fail**

Run: `go test ./internal/cards/ -run 'TestAddLine|TestUpdateLine|TestDeleteLine|TestSetCardSignal' -v`
Expected: FAIL, `undefined: cards.AddLine`.

- [ ] **Step 3: Implement `write.go`**

- [ ] **Step 4: Run the package tests with the race detector and see them pass**

Run: `go test -race ./internal/cards/ -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add internal/cards/write.go internal/cards/write_test.go
git commit -m "feat: add line, delete, and rating writes with the phone's slot rules"
```

---

### Task 4: Move and carry-over

**Files:**
- Create: `internal/cards/move.go`
- Test: `internal/cards/move_test.go`

**Interfaces:**
- Consumes: `withUser`, `ensureCard`, `freeSlot`, `liveLine`, `stamp` (Tasks 2 and 3).
- Produces:
  - `func MoveLine(ctx context.Context, g *gorm.DB, userID, lineID, cardID string, now time.Time) (db.Line, error)`
  - `func CarryOver(ctx context.Context, g *gorm.DB, userID, fromCardID, toDate string, lineIDs []string, now time.Time) ([]db.Line, error)`, returning the new copies

Rules, from the phone's `moveLine` and `carryOver`:
- `MoveLine` validates `cardID`, rejects a move to the line's own card with `*InvalidError`, ensures the target card, and puts the line in the target's first free slot. A full target returns `ErrCardFull` and changes nothing.
- `CarryOver` requires `fromCardID` to be a Today card dated before `toDate`. For each id, a line that is not on `fromCardID` is an `*InvalidError`. A line that is deleted or no longer `empty` or `half` is skipped. Each other line is copied, keeping its text with signal `empty`, into the first free slot of `today:<toDate>`, and the original is set to `migrated` with `MigratedTo` = the copy's id. It all runs in one `withUser` transaction, so a full target fails the whole call with `ErrCardFull` and stores nothing.

- [ ] **Step 1: Write the failing tests** in `internal/cards/move_test.go`.

`TestMoveLine`: a line at 4 on `next` moves to `someday`, which has a line at 0. The result has `CardID` `someday` and `Position` 1. `GetCard(next)` no longer lists it.

`TestMoveLineToTodayFromArchive`: a line on `today:2026-11-30` moves to `today:2026-12-02`, which is created on demand.

`TestMoveLineFull`: the target has ten lines. `ErrCardFull`, and the line is unchanged.

`TestMoveLineSameCard`: `*InvalidError`.

`TestCarryOver`: `today:2026-12-01` has `empty` "Ship the PR" at 0, `half` "Review design doc" at 1, and `done` at 2. Carrying all three ids to `2026-12-02` returns two copies at positions 0 and 1 with signal `empty` and the same texts. The two originals are `migrated` with `MigratedTo` set to the copies' ids. The `done` line is untouched.

`TestCarryOverTwice`: running the same call again returns no copies and leaves `today:2026-12-02` with two lines.

`TestCarryOverFullTarget`: `today:2026-12-02` has nine lines, and two lines are carried. `ErrCardFull`, and nothing changed on either card.

`TestCarryOverBadInput`: `fromCardID` `next`, a `toDate` not after the from date, and a line id from another card each return `*InvalidError`.

- [ ] **Step 2: Run them and see them fail**

Run: `go test ./internal/cards/ -run 'TestMove|TestCarry' -v`
Expected: FAIL, `undefined: cards.MoveLine`.

- [ ] **Step 3: Implement `move.go`**

- [ ] **Step 4: Run the package tests and see them pass**

Run: `go test -race ./internal/cards/ -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add internal/cards/move.go internal/cards/move_test.go
git commit -m "feat: add line moves and carry-over"
```

---

### Task 5: HTTP routes

**Files:**
- Create: `internal/server/cards.go`
- Modify: `internal/server/server.go` (register routes inside the existing `auth.Middleware` group)
- Test: `internal/server/cards_test.go`
- Modify: `README.md` (API section)

**Interfaces:**
- Consumes: everything `package cards` exports.
- Produces these routes. Bodies are JSON. `{id}` is a card id or line id as a single path segment.

| Route | Request | Success |
| --- | --- | --- |
| `GET /v1/board?date=YYYY-MM-DD` | | 200 `cards.Board` |
| `GET /v1/archive?before=YYYY-MM-DD&limit=N` | | 200 `{"cards": [ArchiveRow], "more": bool}` |
| `GET /v1/cards/{id}` | | 200 `cards.CardLines` |
| `POST /v1/cards/{id}/lines` | `{"text": "...", "position": 3}` (position optional) | 201 line |
| `PATCH /v1/lines/{id}` | `{"text"?: "...", "signal"?: "..."}` | 200 line |
| `POST /v1/lines/{id}/move` | `{"card_id": "someday"}` | 200 line |
| `DELETE /v1/lines/{id}` | | 204 |
| `PUT /v1/cards/{id}/signal` | `{"card_signal": 2}` | 200 card |
| `POST /v1/carry-over` | `{"from_card_id": "...", "to_date": "...", "line_ids": [...]}` | 200 `{"lines": [copies]}` |

Errors are `{"error": "..."}`: `*cards.InvalidError` and bad JSON or query values give 400 with the reason, `cards.ErrNotFound` gives 404 `not found`, `cards.ErrCardFull` gives 409 `card is full`, and `syncer.ErrUnknownUser` gives 401. Anything else goes through the existing `internal()` helper. Handlers pass `time.Now()` and read bodies through `http.MaxBytesReader(w, r.Body, maxBody)`.

- [ ] **Step 1: Write the failing tests** in `internal/server/cards_test.go`, reusing `setup` and `do` from `server_test.go`.

`TestCardRoutesFlow`: add "Ship the PR" to `today:2026-12-02` (201), PATCH its signal to `half` (200), rate the day 2 (200), then `GET /v1/board?date=2026-12-02` shows the line with `half` and `card_signal` 2. `GET /v1/sync/pull?cursor=0` returns the card and the line with `device_id` `web`.

`TestCardRoutesMoveAndDelete`: move a line to `someday` (200), then DELETE it (204); `GET /v1/cards/someday` lists no lines.

`TestCardRoutesFull`: ten adds succeed and the eleventh returns 409 `{"error":"card is full"}`.

`TestCardRoutesCarryOver`: seed through the routes and check that the carry-over response has the copies.

`TestCardRoutesArchive`: two past cards; `limit=1` returns one row and `"more":true`.

`TestCardRoutesBadInput`: `GET /v1/board?date=2026-02-30`, `GET /v1/cards/later`, a PATCH with `{"signal":"migrated"}`, and a POST with invalid JSON each return 400.

`TestCardRoutesOtherUser`: create Bob with `auth.CreateUser` and log in. Bob's PATCH, move, and DELETE on Ada's line id return 404, and Ada's line is unchanged.

`TestCardRoutesNeedAuth`: every new route without a token returns 401.

- [ ] **Step 2: Run them and see them fail**

Run: `go test ./internal/server/ -run TestCardRoutes -v`
Expected: FAIL with 404s from the router.

- [ ] **Step 3: Implement `cards.go` and register the routes**

- [ ] **Step 4: Run all tests and lint**

Run: `task test && golangci-lint run --max-issues-per-linter=0 --max-same-issues=0`
Expected: PASS, no lint issues.

- [ ] **Step 5: Document the routes** in the README's API section, one line each like the existing ones, with a link to the spec.

- [ ] **Step 6: Commit**

```bash
git add internal/server/cards.go internal/server/server.go internal/server/cards_test.go README.md
git commit -m "feat: serve card routes for the web ui"
```

---

### Task 6: Go pages match etu-web and send people home

**Files:**
- Modify: `internal/web/web.go` (redirects at the end of `signup` and `login`; theme for templates)
- Modify: `internal/web/templates/layout.html`
- Test: `internal/web/web_test.go`

**Interfaces:**
- Produces: sign-up and sign-in redirect to `/`. Pages honor the `theme` cookie that `@icco/react-common`'s theme toggle writes (`light` or `dark`) by setting `data-theme` on `<html>`, and otherwise follow `prefers-color-scheme`.

Colors, copied from etu-web `app/globals.css`:

| Token | Light | Dark |
| --- | --- | --- |
| background | `oklch(95.127% 0.007 260.731)` | `oklch(32.44% 0.0229 264.18)` |
| text | `oklch(32.437% 0.022 264.182)` | `oklch(95.13% 0.0074 260.73)` |
| field border | `oklch(89.925% 0.016 262.749)` | `oklch(41.57% 0.0324 264.13)` |
| button and link | `oklch(59.435% 0.077 254.027)` | `oklch(69.65% 0.0591 248.69)` |
| error | `oklch(60.61% 0.12 15.341)` | `oklch(60.61% 0.1206 15.34)` |
| notice | `oklch(76.827% 0.074 131.063)` | `oklch(76.83% 0.0749 131.06)` |

Radius 0.25rem on fields and 0.5rem on boxes, matching etu-web's `--radius-field` and `--radius-box`. Above the `<h1>`, a header line holds a "Glanced" link to `/`.

- [ ] **Step 1: Update the redirect assertions and add theme tests** in `internal/web/web_test.go`. The sign-in test at line 58 and the sign-up test now expect `Location: /`. Add `TestThemeCookie`: `GET /login` with cookie `theme=dark` renders `data-theme="dark"`, with `theme=light` renders `data-theme="light"`, and with `theme=<script>` or no cookie renders no `data-theme` attribute.

- [ ] **Step 2: Run them and see them fail**

Run: `go test ./internal/web/ -v`
Expected: FAIL on the redirect location and the theme test.

- [ ] **Step 3: Implement the redirects, a `Theme string` field on `view` filled from the cookie (only `light` or `dark`), and the new `layout.html` styles**, with CSS variables in `:root`, `[data-theme=dark]`, and `@media (prefers-color-scheme: dark) { :root:not([data-theme=light]) { ... } }`.

- [ ] **Step 4: Run all tests and lint**

Run: `task test && golangci-lint run`
Expected: PASS.

- [ ] **Step 5: Look at the pages.** Run `task run` against a local Postgres, open `/login`, `/signup`, and `/account` in light and dark, and compare them with etu-web's sign-in page. Stop the server afterwards.

- [ ] **Step 6: Commit and mark the PR ready**

```bash
git add internal/web/web.go internal/web/templates/layout.html internal/web/web_test.go
git commit -m "feat: match etu-web colors and send sign-in to the web ui"
```

Push, then `gh pr ready --repo icco/glanced-api`. Don't merge it.
