# Glanced Analog App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Glanced's task queue with Today, Next, and Someday Analog cards, plus an archive, a check-off widget, and offline-first sync to `glanced-api`.

**Architecture:** One SQLite file (`glanced.db` in the app's databases dir) holds all data. Its schema comes from `android/app/src/main/assets/schema.sql`, applied by Kotlin. React Native reads and writes it through op-sqlite, and the Kotlin widget reads and writes it through `android.database.sqlite`. Every local write also appends a full-row snapshot to `outbox`. JS sync pushes the outbox and pulls by cursor, either in the foreground or from a headless background-fetch task.

**Tech Stack:** RN 0.85 (existing scaffold), TypeScript, `@op-engineering/op-sqlite`, `uuid` (v7) + `react-native-get-random-values`, `react-native-keychain`, `react-native-background-fetch`, Kotlin, and Robolectric + JUnit 4 for the Kotlin tests. JS tests use Jest with Node's built-in `node:sqlite` (`DatabaseSync(':memory:')`).

**Spec:** `docs/superpowers/specs/2026-11-12-analog-rewrite-design.md`. API contract: `docs/superpowers/plans/2026-11-12-glanced-api.md` (Global Constraints: wire format, endpoints).

## Global Constraints

- Android only. Leave `ios/` untouched. Keep the package `com.glanced`, the signing and release setup, and `patches/`. Keep the widget provider class name `TaskWidgetProvider`.
- Card IDs: `next`, `someday`, `today:YYYY-MM-DD`. Line IDs: UUIDv7. `updated_at` is `Date.now()` / `System.currentTimeMillis()`. `device_id` is a UUIDv7 created once by `ensureSchema` and stored in `meta('device_id')`.
- Signals: `empty|half|done|delegated|migrated`. The tap cycle in both the app and the widget is `empty -> half -> done -> empty`. Tapping a `delegated` or `migrated` line does nothing.
- Each card has 10 lines (positions 0 to 9). Positions 10 and up are overflow. A move or carry-over into a card with no free position in 0 to 9 fails with `CardFullError`.
- Card signal is 0 to 3, and only Today cards show it.
- Local date is `YYYY-MM-DD` in the device's current time zone.
- API base URL is `https://glanced.timeclimbers.com` by default and can be changed in Settings. Wire format and endpoints exactly as in the API plan.
- Sync triggers: app foreground, 2000 ms after the last local write, and background fetch with `minimumFetchInterval: 15`, `stopOnTerminate: false`, `startOnBoot: true`, `enableHeadless: true`. Push batch: 200 outbox rows. Pull limit: 500.
- Every DB write path (JS or Kotlin) writes the row and its outbox entry in one transaction, then refreshes the widgets.
- Deep link: `glanced://card/<cardId>` with optional `?line=<lineId>` and `?carryover=1`.
- Tests use fictional data (Ada Lovelace, alice). There are no comments in config files.

## Review Focus

- The widget and the app writing at the same moment: neither write is lost, and there's no `SQLITE_BUSY` crash, because of WAL plus a 5000 ms `busy_timeout` set on every connection. Tested in Task 1 (`schemaSetsWalAndBusyTimeout`) and Task 6 (`cycleSignalConcurrentWithAppWrite`).
- A pull that arrives while there are unsynced local edits to the same line: the newer local edit survives, and its outbox row isn't dropped. Tested in Task 4 (`applyRemoteKeepsNewerLocal`).
- A time zone change or crossing midnight with the app open: the Today tab moves to the new date without a restart. Tested in Task 7 (`todayTabFollowsDateChange`).
- A sync interrupted after push but before the outbox delete: the retry re-pushes the same rows, which the server treats as idempotent, and nothing is lost. Tested in Task 5 (`pushFailureKeepsOutbox`, `crashBetweenPushAndDeleteRepushes`).
- A 401 from the API (an expired token): sync stops, the token is cleared, Settings shows "Signed out", and local edits stay queued. Tested in Task 5 (`unauthorizedClearsTokenKeepsOutbox`).

---

### Task 1: Schema, native DB module, and removing the old queue

**Files:**
- Create: `android/app/src/main/assets/schema.sql`, `android/app/src/main/java/com/glanced/GlancedDb.kt`, `android/app/src/main/java/com/glanced/NativeGlancedModule.kt`, `android/app/src/main/java/com/glanced/NativeGlancedPackage.kt`, `specs/NativeGlanced.ts`, `src/db/types.ts`, `src/db/opsqlite.ts`, `__tests__/helpers/memoryDb.ts`, `__tests__/schema.test.ts`, `android/app/src/test/java/com/glanced/GlancedDbTest.kt`
- Delete: `specs/NativeGlancedTasks.ts`, `NativeGlancedTasksModule.java`, `NativeGlancedTasksPackage.java`, `TaskStore.kt`, `TaskCompleteReceiver.kt` (and its manifest entry), `src/native/glancedTasks.ts`, `src/hooks/useTasks.ts`, `src/screens/TasksScreen.tsx`, `__tests__/TasksScreen.test.tsx`, `__tests__/glancedTasks.test.ts`
- Modify: `package.json` (`codegenConfig.name` becomes `NativeGlancedSpec`, plus the new dependencies), `jest.setup.js`, `MainApplication.kt`, `android/app/build.gradle` (`testImplementation` for JUnit 4 and Robolectric, `testOptions.unitTests.includeAndroidResources = true`)

**Interfaces:**
- Produces:
  - `schema.sql`: `PRAGMA journal_mode=WAL;` and the tables `cards`, `lines`, `outbox`, `meta` exactly as in the spec. It adds a partial unique index on `cards(kind, date) WHERE deleted = 0`, an index on `lines(card_id, position)`, and `PRAGMA user_version = 1`.
  - Kotlin `GlancedDb.open(context): SQLiteDatabase`: opens `context.getDatabasePath("glanced.db")`, sets `busy_timeout = 5000`, and applies `schema.sql` if `user_version < 1`. It inserts `meta('device_id')` if that's missing.
  - TurboModule `NativeGlanced`, with the spec `ensureSchema(): Promise<void>` and `refreshWidgets(): void`. This is the only native surface JS uses.
  - `src/db/types.ts`: `interface Db { execute(sql: string, params?: unknown[]): Promise<{rows: Record<string, unknown>[]}>; transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> }`
  - `src/db/opsqlite.ts`: `openDb(): Promise<Db>` awaits `ensureSchema()`, then calls `open({name: 'glanced.db', location: ANDROID_DATABASE_PATH})` and runs `PRAGMA busy_timeout = 5000`.
  - `__tests__/helpers/memoryDb.ts`: `memoryDb(): Db`, backed by `node:sqlite`, applying `schema.sql` from disk and seeding `meta('device_id','device-alice')`.

- [ ] **Step 1:** Write `__tests__/schema.test.ts`. `schemaHasTables` asserts that the four tables exist in `memoryDb()`. `uniqueTodayPerDate` asserts that inserting a second live `today` card for the same date throws. Write `GlancedDbTest.kt`. `schemaSetsWalAndBusyTimeout` asserts that `PRAGMA journal_mode` is `wal` and `busy_timeout` is 5000. `deviceIdStable` asserts that opening twice returns the same `device_id`.
- [ ] **Step 2:** Run `npx jest __tests__/schema.test.ts` and `cd android && ./gradlew :app:testDebugUnitTest --tests com.glanced.GlancedDbTest`. Expected: FAIL.
- [ ] **Step 3:** Implement the files above and delete the old queue code. Until Task 7, `App.tsx` renders a placeholder `<Text>Glanced</Text>`.
- [ ] **Step 4:** Rerun both test commands. Expected: PASS. Run `npm run lint`. Expected: 0 errors.
- [ ] **Step 5:** Commit: `feat!: replace task queue with shared sqlite schema`.

### Task 2: Card repository

**Files:**
- Create: `src/cards/model.ts`, `src/cards/repo.ts`, `__tests__/cards/repo.test.ts`

**Interfaces:**
- Consumes: `Db`, `memoryDb`
- Produces (`model.ts`):
  - `type Kind = 'today'|'next'|'someday'`
  - `type Signal = 'empty'|'half'|'done'|'delegated'|'migrated'`
  - `interface Card {id; kind; date: string|null; card_signal: number; updated_at: number; device_id: string; deleted: boolean}`
  - `interface Line {id; card_id; position: number; text: string; signal: Signal; migrated_to: string|null; updated_at; device_id; deleted: boolean}`, matching the wire format
  - `cardId(kind: Kind, date?: string): string`
  - `nextSignal(s: Signal): Signal`
  - `class CardFullError extends Error`
- Produces (`repo.ts`; every write is one transaction that writes the row, inserts an outbox row with `entity` set to `'card'` or `'line'` and the full JSON, and calls the injected `onWrite()`):
  - `getOrCreateCard(db, kind, date?): Promise<Card>`
  - `listLines(db, cardId): Promise<Line[]>`, live lines only, ordered by position
  - `addLine(db, cardId, text, position?): Promise<Line>`, using the first free slot 0 to 9 by default, or `CardFullError`
  - `updateText(db, lineId, text)`
  - `setSignal(db, lineId, signal)`
  - `cycleSignal(db, lineId)`, a no-op for `delegated` and `migrated`
  - `deleteLine(db, lineId)`, a tombstone
  - `moveLine(db, lineId, targetCardId): Promise<Line>`, which takes the first free slot in the target or throws `CardFullError`
  - `setCardSignal(db, cardId, n: 0|1|2|3)`
  - `listTodayCards(db, beforeDate: string): Promise<Card[]>`, in date-descending order, for the archive
  - `setWriteListener(fn: () => void)`

- [ ] **Step 1:** Write the tests:
  - `getOrCreateIsIdempotent`: two calls give one row.
  - `addLineFillsFirstFreeSlot`: positions 0, 1, 3 are taken, so the new line goes to 2.
  - `addLineToFullCardThrows`.
  - `cycleSignalOrder`: empty, half, done, empty.
  - `cycleSignalSkipsDelegated`.
  - `everyWriteAppendsOutbox`: three writes give three outbox rows whose payload JSON parses to the current row.
  - `deleteIsTombstone`: the line leaves `listLines`, and the row still exists with `deleted = 1`.
  - `moveLineToFullCardThrowsAndLeavesSource`.
  - `setCardSignalRejectsOutOfRange`.
  - `writeListenerCalledAfterCommit`.
- [ ] **Step 2:** Run `npx jest __tests__/cards`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx jest __tests__/cards`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add card and line repository with outbox`.

### Task 3: Days and carry-over

**Files:**
- Create: `src/cards/day.ts`, `__tests__/cards/day.test.ts`

**Interfaces:**
- Consumes: `repo.*`, `CardFullError`
- Produces:
  - `localDate(now: Date): string`
  - `previousTodayCard(db, today: string): Promise<Card|null>`, the most recent live Today card with a date before `today`
  - `unfinishedLines(db, cardId): Promise<Line[]>`, the lines whose signal is `empty` or `half`
  - `carryOver(db, fromCardId, toDate, lineIds: string[]): Promise<Line[]>`

`carryOver` runs in one transaction. For each ID, in order, it adds a copy (same text, signal `empty`) to `today:<toDate>`, then sets the original's signal to `migrated` and `migrated_to` to the new ID. If the target fills up partway through, it throws `CardFullError` and rolls back the whole transaction.

- [ ] **Step 1:** Write the tests:
  - `localDateUsesLocalZone`: with `process.env.TZ='Pacific/Auckland'` and the input `2026-11-12T12:30:00Z`, the result is `2026-11-13`.
  - `previousSkipsGaps`: given cards for 11-08 and 11-10, today 11-12 returns 11-10.
  - `carryOverMarksMigrated`.
  - `carryOverRollsBackWhenFull`: the target has 9 lines, and carrying 2 leaves both cards unchanged.
  - `carryOverIgnoresDone`: a line already done isn't returned by `unfinishedLines`.
- [ ] **Step 2:** Run `npx jest __tests__/cards/day.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx jest __tests__/cards/day.test.ts`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add day rollover and carry-over`.

### Task 4: Applying remote rows and position collisions

**Files:**
- Create: `src/sync/apply.ts`, `__tests__/sync/apply.test.ts`

**Interfaces:**
- Consumes: `Card`, `Line`, `Db`
- Produces:
  - `applyRemote(db, cards: Card[], lines: Line[]): Promise<{changedCardIds: string[]}>`
  - `resolveCollisions(db, cardId): Promise<void>`

`applyRemote` writes no outbox rows. For each row it applies the last-write-wins rule (the newer `updated_at`, with a tie broken by the greater `device_id`; same rule as the API), then calls `resolveCollisions` for each changed card. For each position held by more than one live line, `resolveCollisions` keeps the one with the oldest `updated_at` (ties broken by `id`) and moves each of the others to the lowest free position 0 to 9, or to `max(position) + 1` (at least 10) if none is free. Each moved line gets a fresh `updated_at` and an outbox row, so the move syncs.

- [ ] **Step 1:** Write the tests:
  - `applyRemoteNewerWins`.
  - `applyRemoteKeepsNewerLocal`: the local row has updated_at 300 and an outbox row, the remote has 200. The local text stays, and the outbox row is still present.
  - `applyRemoteWritesNoOutbox`.
  - `collisionMovesNewerToFreeSlot`.
  - `collisionOnFullCardOverflows`: the moved line's position is 10.
  - `remoteTombstoneHidesLine`.
- [ ] **Step 2:** Run `npx jest __tests__/sync/apply.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx jest __tests__/sync/apply.test.ts`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: merge remote rows with last-write-wins and collision rules`.

### Task 5: API client, auth storage, and the sync loop

**Files:**
- Create: `src/sync/api.ts`, `src/sync/auth.ts`, `src/sync/sync.ts`, `src/sync/scheduler.ts`, `index.js` (modified to register the headless task), `__tests__/sync/sync.test.ts`

**Interfaces:**
- Consumes: `applyRemote`, `Db`, `NativeGlanced.refreshWidgets`
- Produces:
  - `api.ts`: `createApi(baseUrl: string, fetchFn = fetch)`, which returns `{login(email, pw): Promise<string>; logout(token); push(token, body: {device_id, cards, lines}): Promise<{accepted: number}>; pull(token, cursor: number, limit: number): Promise<{cards, lines, cursor, more}>}`. Any 401 throws `UnauthorizedError`, and any other non-2xx status throws `ApiError(status, body)`.
  - `auth.ts`: `getToken(): Promise<string|null>`, `setToken(t)`, `clearToken()`, using `react-native-keychain` with the service `glanced.session`.
  - `sync.ts`: `runSync(db, api, token): Promise<{pushed: number; pulled: number}>`. It loops: read up to 200 outbox rows by `seq`, push them, then delete the rows with `seq <=` the last pushed, until the outbox is empty. Then it pulls from `meta('pull_cursor')` with limit 500, calls `applyRemote` and saves the cursor while `more` is true, sets `meta('last_sync_at')`, and calls `refreshWidgets()`. Concurrent calls share one in-flight promise.
  - `scheduler.ts`: `startSync(db)` wires up the `AppState` foreground listener, the 2000 ms debounce through `setWriteListener`, and `BackgroundFetch.configure` with the constraints above. `headlessSync()` is registered in `index.js` with `BackgroundFetch.registerHeadlessTask`. If no token is stored, it skips silently.

- [ ] **Step 1:** Write the tests, using a fake `fetchFn`:
  - `pushesInBatchesOf200`: 450 outbox rows give 3 pushes and an empty outbox.
  - `pushFailureKeepsOutbox`: a 500 on the second batch leaves batches 2 and 3 in the outbox and rethrows `ApiError`.
  - `crashBetweenPushAndDeleteRepushes`: simulate an exception after the push. The next run pushes the same rows.
  - `pullsUntilNotMore`: two pages, and the final cursor is saved.
  - `unauthorizedClearsTokenKeepsOutbox`: a 401 calls `clearToken`, and the outbox is unchanged.
  - `concurrentRunSyncSharesPromise`.
- [ ] **Step 2:** Run `npx jest __tests__/sync/sync.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx jest __tests__/sync`. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: add sync client with background fetch`.

### Task 6: Widget

**Files:**
- Create: `android/app/src/main/java/com/glanced/WidgetStore.kt`, `WidgetListService.kt`, `WidgetActionReceiver.kt`, `MidnightScheduler.kt`, `res/layout/widget_card.xml`, `res/layout/widget_line.xml`, `res/drawable/signal_*.xml` (one per signal), `android/app/src/test/java/com/glanced/WidgetStoreTest.kt`
- Modify: `TaskWidgetProvider.kt`, `WidgetUpdater.kt`, `res/xml/task_widget_info.xml` (`minHeight` 180dp, `previewLayout`), `res/layout/widget_task.xml` (delete), `AndroidManifest.xml`

**Interfaces:**
- Consumes: `GlancedDb.open`, `schema.sql`
- Produces:
  - `WidgetStore.lines(db, cardId): List<WidgetLine>`
  - `WidgetStore.cycleSignal(db, lineId, now: Long, deviceId: String)`, which uses the same cycle and outbox payload JSON as `repo.cycleSignal`
  - `WidgetStore.todayCardId(now: LocalDate): String`
  - `WidgetStore.ensureCard(db, cardId, now: Long, deviceId: String)`
  - `WidgetStore.unfinishedYesterdayCount(db, today: LocalDate): Int`
  - Widget tab state goes in SharedPreferences `glanced_widget`, with key `tab_<appWidgetId>` set to `today|next|someday`.
  - Broadcasts: `com.glanced.ACTION_TAB` (extras: widget ID, tab) and `com.glanced.ACTION_CYCLE` (extra: line ID), delivered through a fill-in intent on the list.
  - `MidnightScheduler.schedule(context)`, using `setAndAllowWhileIdle(RTC_WAKEUP, nextLocalMidnight)`. It's re-armed on each fire, on `onEnabled`, and on `BOOT_COMPLETED`. The receiver also handles `DATE_CHANGED`, `TIME_SET`, and `TIMEZONE_CHANGED` and calls `WidgetUpdater.updateAll`.

The layout has a header with the three tab buttons and, on Today, the date and the card-signal dots. Below it, a `ListView` shows the lines, each with a signal dot and the text. Tapping the dot sends `ACTION_CYCLE`, and tapping the text opens `glanced://card/<id>?line=<lineId>`. The footer has a `+` that opens `glanced://card/<id>`. When Today is empty and yesterday has unfinished lines, it also shows "Carry over N", which opens `glanced://card/<id>?carryover=1`.

- [ ] **Step 1:** Write `WidgetStoreTest.kt` (Robolectric, applying the real `schema.sql`):
  - `cycleSignalWritesOutboxPayloadMatchingWireFormat`: parse the JSON and assert every wire key is present.
  - `cycleSignalSkipsMigrated`.
  - `todayCardIdUsesLocalDate`.
  - `unfinishedYesterdayCountCountsEmptyAndHalf`.
  - `cycleSignalConcurrentWithAppWrite`: a second connection holds a write transaction for 200 ms, and `cycleSignal` waits and succeeds.
- [ ] **Step 2:** Run `cd android && ./gradlew :app:testDebugUnitTest --tests com.glanced.WidgetStoreTest`. Expected: FAIL.
- [ ] **Step 3:** Implement the store, receivers, list service, layouts, and manifest entries (receivers not exported, except the provider; the `RemoteViewsService` uses the `BIND_REMOTEVIEWS` permission). Implement `NativeGlanced.refreshWidgets` as `WidgetUpdater.updateAll`, which calls `notifyAppWidgetViewDataChanged`.
- [ ] **Step 4:** Rerun the tests. Expected: PASS. Run `./gradlew assembleDebug`. Expected: BUILD SUCCESSFUL.
- [ ] **Step 5:** Commit: `feat: add tabbed card widget with check-off`.

### Task 7: App UI

**Files:**
- Create: `src/ui/CardView.tsx`, `src/ui/LineRow.tsx`, `src/ui/SignalDot.tsx`, `src/ui/CardSignalDots.tsx`, `src/ui/CarryOverSheet.tsx`, `src/screens/CardScreen.tsx`, `src/screens/ArchiveScreen.tsx`, `src/screens/SettingsScreen.tsx`, `src/app/useDb.ts`, `src/app/useToday.ts`, `src/app/deepLink.ts`, `__tests__/ui/*.test.tsx`
- Modify: `App.tsx`, `AndroidManifest.xml` (an `intent-filter` for the `glanced` scheme on `MainActivity`), `__tests__/App.test.tsx`

**Interfaces:**
- Consumes: `repo.*`, `day.*`, `auth.*`, `api.*`, `runSync`, `startSync`
- Produces:
  - `useToday(): string`: the local date, re-evaluated on `AppState` `active` and by a timer set for the next local midnight.
  - `parseDeepLink(url): {cardId, lineId?, carryover: boolean} | null`
  - `App`: a bottom tab bar (`Today | Next | Someday | Archive`, with Settings as a gear in the header), with no navigation library. State lives in `App`.

Behavior:
- `CardView` draws a 3x5-proportioned card with the title (Today shows `Today` and the date, with the card-signal dots top right), 10 numbered `LineRow`s, and any overflow rows below a divider.
- Tapping the dot cycles the signal. Tapping the text edits it in place and saves on blur or submit; an empty text on an existing line deletes it. A long press opens an action sheet: Delegated, Move to Today/Next/Someday (minus the current card), Delete. A `CardFullError` shows the toast "That card is full".
- When Today has no lines and `previousTodayCard` has unfinished lines, show `CarryOverSheet` with checkboxes (all checked by default) and the buttons "Carry over" and "Not now". "Not now" hides the sheet for that date (`meta('carryover_dismissed')` set to the date). The widget link `?carryover=1` reopens it.
- Archive lists `listTodayCards(db, today)` with the date, the card-signal dots, and a done/total count. Tapping one opens that card in `CardView`, where it can be edited.
- Settings has the server URL field (default from Global Constraints, stored in `meta('api_base_url')`), email and password with Sign in, and when signed in, Sign out and "Last synced <relative time>" or "Never". Both sign-in and sign-out kick off `runSync`.
- Colors: Today `#FAF8F3`, Next `#F3E9C9`, Someday `#D9C4A0`, ink `#2B2B2B`, signal dot outline `#8A8A8A`. In dark mode the card colors stay the same, and the background around them is `#1C1C1C`.

- [ ] **Step 1:** Write the tests:
  - `parseDeepLinkVariants`: the three link forms, plus an invalid one that returns null.
  - `todayTabFollowsDateChange`: with fake timers, advance past local midnight, and the Today title shows the new date.
  - `tapDotCyclesSignal`.
  - `carryOverSheetShownWhenYesterdayUnfinished`.
  - `carryOverNotNowPersistsForDate`.
  - `moveToFullCardShowsToast`.
  - `archiveListsPastCardsNewestFirst`.
  - `App renders tabs`, replacing the old App test.

  The tests use `memoryDb` injected through a `DbProvider` context.
- [ ] **Step 2:** Run `npx jest __tests__/ui __tests__/App.test.tsx`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npm test && npm run lint`. Expected: all PASS, 0 lint errors.
- [ ] **Step 5:** Commit: `feat: add analog card screens, archive, and settings`.

### Task 8: CI, README, and device check

**Files:**
- Modify: `.github/workflows/ci.yml` (add `cd android && ./gradlew :app:testDebugUnitTest --no-daemon` before assemble), `README.md`

- [ ] **Step 1:** Rewrite the README intro and usage for the Analog cards, the widget, and sign-in (the user account comes from `glanced-api user create`). Keep the existing build, signing, and Kotlin-patch sections.
- [ ] **Step 2:** Build the debug APK and install it on an emulator or device. Add the widget, check off a line from it, change tabs, open the app via a line, and confirm the line shows done. Skip sign-in until the API is deployed.
- [ ] **Step 3:** Commit (`fix(ci): run kotlin unit tests`, `chore(docs): describe analog cards`), push, and mark the PR ready.
