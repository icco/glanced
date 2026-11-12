# Glanced: Analog card rewrite

## Intent

Replace Glanced's one-task queue with a digital version of the [Ugmonk Analog](https://ugmonk.com/collections/analog) card system on Android: an app and a home-screen widget built with React Native. Each day gets its own Today card, alongside a running Next card and a running Someday card. Past Today cards go into an archive. The app works fully offline and syncs to a self-hosted Go API.

## Goals

- Three card types (Today, Next, Someday), with tabs in both the app and the widget.
- One Today card per local calendar day, with the same limits and signals as the paper cards.
- A browsable archive of past Today cards.
- Fully usable offline, including from the widget, with sync across devices when online.
- A separate Go API repo with password auth and Postgres.

## Non-goals

- iOS. The existing `ios/` folder stays as-is and is not built or tested.
- Migrating data from the old task queue. The upgrade deletes it.
- A web client, sharing, collaboration, reminders, or notifications.
- Custom user-defined task signals.

## Anti-goals

- Becoming a general to-do app. The 10-line cap and the daily fresh card are the point, so there are no unlimited lists, no due dates, and no projects.
- A widget that shows stale or wrong data after a check-off, or one that needs the app open to work.
- Losing an edit made offline.

## Card model (from the paper system)

- **Today:** one card per local date with 10 lines. Each line has a task signal: empty (to do), half (in progress), filled (done), or arrow (delegated). Each card also has a card signal, 0 to 3 filled dots, which you set to rate the day.
- **Next:** one running card with 10 lines, for tasks that are coming up but not for today.
- **Someday:** one running card with 10 lines, for ideas and long-term goals.
- Lines can be moved between any of the three cards, as long as the target has a free line.
- **New day:** the Today card for a new date starts blank. If the previous Today card has unfinished lines (empty or half), the app offers to carry them over, and you pick which. A carried-over line is copied to the new card, and the original is marked `migrated` (drawn as an arrow with a strike-through). Lines you don't carry over stay as they are on the archived card. The widget's Today tab shows "Carry over N", which opens the app on the prompt.
- **Archive:** every past Today card in reverse date order, read-only by default, showing its lines, signals, and card signal. Old cards can be edited from the archive (for example to fix a signal), and those edits sync like any other.

## Approaches considered

1. **Shared SQLite plus a change log (picked).** One SQLite file that both RN and the Kotlin widget read and write. Every write also appends to a local outbox, and sync pushes the outbox, then pulls changes since a cursor. Conflicts resolve per line, last write wins. The widget never depends on JS, and archive queries are cheap.
2. **A JSON document per card in SharedPreferences.** Closest to today's code, but concurrent edits overwrite whole cards and the archive turns into a growing pile of blobs.
3. **Server-first with a local cache.** The simplest server, but the widget goes stale, and offline edits on two devices merge poorly.

The user picked 1. Earlier choices: the user picked a self-hosted Go API with password auth and Postgres over Google Drive app data, Firestore, and hosted local-first services. They picked "offer to carry over" over automatic or no carry-over, and "check off from the widget" over a glance-only widget or a Today-only widget.

## Architecture

### Android app (this repo)

- Keep the existing RN 0.85 scaffold, build setup, signing, release workflow, and `patches/`. Replace `App.tsx`, the `NativeGlancedTasks` TurboModule, `TaskStore.kt`, and the widget code.
- **Storage:** one SQLite database in the app's files directory, opened by RN through [op-sqlite](https://github.com/OP-Engineering/op-sqlite) and by Kotlin through `android.database.sqlite`. Use WAL mode, so the widget can write while the app is reading. All schema migrations live in one place (Kotlin, run on first open from either side), so the two sides can't drift apart.
- **Schema:**
  - `cards(id TEXT PK, kind TEXT CHECK in today|next|someday, date TEXT NULL, card_signal INT 0..3, updated_at INT, device_id TEXT, deleted INT)`. `date` is a local `YYYY-MM-DD` for Today cards and NULL for the other two. Unique on `(kind, date)` among rows that aren't deleted.
  - `lines(id TEXT PK, card_id TEXT, position INT >= 0, text TEXT, signal TEXT CHECK in empty|half|done|delegated|migrated, migrated_to TEXT NULL, updated_at INT, device_id TEXT, deleted INT)`. Positions 0 to 9 are the card's lines, and 10 and up are overflow.
  - The schema lives in one file, `android/app/src/main/assets/schema.sql`. Kotlin applies it, and the JS tests load the same file.
  - `outbox(seq INTEGER PK AUTOINCREMENT, entity TEXT, entity_id TEXT, payload TEXT)`, holding a full row snapshot.
  - `meta(key TEXT PK, value TEXT)`, holding the pull cursor, device ID, and auth state.
- **IDs and clocks:** card IDs are deterministic (`next`, `someday`, `today:YYYY-MM-DD`), so two devices that each create the same card offline, or a device signing in with local-only data, converge on one card. Line IDs are UUIDv7, generated on the client.
- **Position collisions:** if a merge leaves two live lines on the same card at the same position, the one with the older `updated_at` keeps its slot, and the other moves to the first free slot. If the card has no free slot, it shows as an overflow line under the 10 lines until it's moved or deleted. It's never dropped. `updated_at` is the client's wall-clock time in ms. The server keeps the newer `updated_at` and breaks ties by device ID. Deletes are tombstones.
- **Native module:** a new TurboModule, `NativeGlanced`, that only exposes `refreshWidgets()` and `dbPath()`. All reads and writes go through op-sqlite. After every write, JS calls `refreshWidgets()`.
- **Widget:** a Kotlin `AppWidgetProvider` (`CardWidgetProvider`) with three tab buttons across the top and 10 fixed rows for the selected card's lines, with a "+N more" count for overflow. Fixed rows let each dot and each line text carry its own tap action. There is no backwards compatibility: the upgrade deletes the old task queue, and widgets placed by the old version must be re-added. Each widget instance stores its selected tab in SharedPreferences. Tapping a line's dot sends a broadcast that cycles its signal (empty, half, done, empty) and writes the line plus an outbox row in one transaction, then refreshes the widget. Tapping the text, or the + button, opens the app on that card and line through a deep link. Delegated and migrated lines are shown, but tapping them does nothing in the widget.
- **Day rollover:** schedule an inexact alarm (`AlarmManager.setAndAllowWhileIdle`) for the next local midnight, because exact alarms need a special permission on Android 14 and later and a few minutes of lag is fine. Also listen for `ACTION_DATE_CHANGED`, `ACTION_TIME_CHANGED`, and `ACTION_TIMEZONE_CHANGED`. Each of these refreshes the widgets. The Today card for a date is created lazily the first time either side reads that date.
- **App UI:** three tabs (Today, Next, Someday) plus Archive. Each card screen is styled as a 3x5 card with 10 numbered lines that you edit in place. Tap a signal to cycle it, and long-press for delegated or move. The card signal dots sit in the top right. Settings has sign in and out, the server URL, and the time of the last sync.
- **Sync (JS):** it runs when the app comes to the foreground, 2 seconds after the last local write, and periodically in the background through [react-native-background-fetch](https://github.com/transistorsoft/react-native-background-fetch) (headless JS, about every 15 minutes), so widget check-offs sync without the app being open. Each run pushes outbox rows in batches, deletes the acknowledged rows, then pulls with the cursor and applies the rows that are newer than local. Pulled rows are written without creating outbox entries. Afterwards it refreshes the widgets.
- **Auth on device:** a session token kept in the Android Keystore through [react-native-keychain](https://github.com/oblador/react-native-keychain). If no one is signed in, the app works as local-only, and signing in later pushes everything that was written before.

### Go API (new repo)

- A new repo, `icco/glanced-api` (module `go.icco.me/glanced-api`), created from `icco/go-template` and following the `go-repo` skill conventions. It runs as a Docker image and uses Postgres.
- **HTTP+JSON**, with no gRPC, because the only client is a mobile app syncing two tables:
  - `POST /v1/auth/login {email, password}` returns `{token}`.
  - `POST /v1/auth/logout`.
  - `POST /v1/sync/push {device_id, cards[], lines[]}` returns `{accepted}`, applying last write wins per row.
  - `GET /v1/sync/pull?cursor=N` returns `{cards[], lines[], cursor}`.
- **Auth:** passwords hashed with argon2id ([golang.org/x/crypto/argon2](https://pkg.go.dev/golang.org/x/crypto/argon2)). Opaque random session tokens are stored hashed with an expiry, and sent as `Authorization: Bearer`. There's no public sign-up: users are created with a `glanced-api user create` CLI subcommand.
- **Postgres:** `users`, `sessions`, `cards`, and `lines`, all scoped by `user_id`. Each `cards`/`lines` row has a `server_seq BIGINT` taken from one sequence and updated on every accepted write. Pull returns rows where `server_seq > cursor`. The schema is created with GORM `AutoMigrate`, following the owner's Go conventions (chi, GORM, gutil).
- **Repo:** create `icco/glanced-api` as a public repo from `icco/go-template`. Publish the image as `ghcr.io/icco/glanced-api:main`.
- **Deploy:** run it next to `etu-backend` in `icco.me/mist/docker-compose.yml`, behind Caddy at `glanced.timeclimbers.com`, with its own Postgres database on the same server `ETU_DATABASE_URL` points at and a `GLANCED_DATABASE_URL` variable read from the Secret Manager secret `mist-glanced-database-url`, in the same way as `ETU_DATABASE_URL`. This is an infra PR in `icco/icco.me`, which the user reviews and merges.

## Testing

- **App:** Jest unit tests for the sync merge logic, carry-over, line moves, and the 10-line cap, against an in-memory SQLite. Kotlin unit tests for the widget's signal cycling and outbox write.
- **API:** Go tests against a real Postgres (testcontainers or a CI service container) covering auth, push conflicts, tombstones, and pull cursors.

## Calls made without asking

- Deterministic card IDs, plus the overflow rule for position collisions.
- Inexact midnight alarm instead of exact.
- Keep the widget provider class name.
- Sync is JS-only, with background fetch, rather than duplicating sync logic in Kotlin.
- HTTP+JSON rather than gRPC, and users created by CLI with no public sign-up.
- Hostname `glanced.timeclimbers.com`.

## Builder's calls

- Visual styling of the cards, within the Analog look: off-white Today, warm Next, tan Someday, rounded corners, and a dot for each signal.
- The exact batch sizes for sync, and the backoff after errors.
- The `RemoteViews` layout details and widget size buckets.
