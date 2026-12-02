# Glanced: web UI

## Intent

Nat doesn't always have a phone nearby and wants to use Glanced from a desktop browser. The web UI works on the same account and the same cards as the Android app, and an edit made in either place reaches the other. This reverses the "no web client" non-goal in [the Analog rewrite design](2026-11-12-analog-rewrite-design.md).

## Goals

- Today, Next, and Someday side by side on one page, 10 lines each.
- Everything the phone does with cards: edit text, cycle signals, mark delegated, move, delete, rate the day, carry over on a new day, and browse and edit the archive.
- Full keyboard control.
- Open to anyone with a Glanced account. Logged-out visitors see a landing page, a privacy policy, and terms.

## Non-goals

- Offline use. The web UI needs a connection.
- Reminders and the widget. Both stay on the phone.
- Rebuilding sign-up, sign-in, or account settings. The Go pages in glanced-api keep doing that.
- Drag and drop. Lines move through the line menu, as on the phone.
- Live updates while a page sits in view. The page refreshes on focus and on reload.
- Changing how the phone syncs. It keeps push and pull.
- etu-web's Stripe, Notion, tags, search, and funnel analytics.

## Anti-goals

- A general to-do app. The 10-line cap and the daily card hold on the web too, so there are no unlimited lists, due dates, or projects.
- A web edit that phones never receive, or one that silently overwrites a newer phone edit.
- The web and the phone disagreeing about which slot a line lands in or when a card is full.

## Constraints

- Shipped phones call `https://glanced.timeclimbers.com/v1/...` (`DEFAULT_API_BASE_URL` in `src/sync/api.ts`), so `/v1` stays on that host.
- The Go sign-in sets `glanced_session` with no `Domain`, `Path=/`, `HttpOnly`, `Secure`, and `SameSite=Lax` (`setCookie` in glanced-api `internal/web/web.go`). Its value is the session token that `auth.Middleware` accepts as `Authorization: Bearer`. The web UI must run on glanced.timeclimbers.com to read it.
- The server doesn't know the viewer's timezone. Today's date comes from the browser.
- Hosting changes go in `icco/icco.me` (mist `docker-compose.yml` and Caddyfile). Nat reviews and merges that PR.
- The repo starts from [icco/nextjs-template](https://github.com/icco/nextjs-template).

## Approaches considered

1. **Read routes plus push.** glanced-api gains read-only routes, and the web writes through the existing `/v1/sync/push` like another phone. The card rules live in glanced-web as a TypeScript port of the phone's.
2. **No new routes.** glanced-web pulls the whole history through `/v1/sync/pull` on every page load and builds the cards from it. A year of use is about 4,000 rows, so every load gets slower.
3. **Card actions on the server (picked).** glanced-api gains routes that read cards and perform each card action. The web only displays results and calls actions. The phone still needs its own copy of the rules to work offline, so the rules exist in Go and in TypeScript.

A browser copy of the data that syncs like the phone was dropped because the web UI is online only. Having glanced-web query Postgres directly was dropped because it breaks etu-web's pattern of a web app with no database access and would duplicate last-write-wins.

Nat's other choices: a separate Next.js app over Go pages or a React bundle inside glanced-api; etu-web's daisyUI look throughout; the three cards side by side; anyone with an account; the Analog signal symbols; moves through a menu only; full keyboard control; the archive as a list like the phone's; a download link to the APK on GitHub releases; restyling the Go pages; refresh on focus or reload only; a public `icco/glanced-web` repo from `icco/nextjs-template`.

## Architecture

### Hosting

Caddy splits glanced.timeclimbers.com by path:

- `/v1/*`, `/healthz`, `/signup`, `/login`, `/logout`, `/account`, `/account/*` go to glanced-api.
- Everything else goes to glanced-web.

glanced-web runs as a new service in mist's `docker-compose.yml`, from `ghcr.io/icco/glanced-web:main`, with `GLANCED_API_URL` pointing at the glanced-api container on the compose network. Roll out in this order: the glanced-api PR, then the first glanced-web image, then the `icco/icco.me` PR.

### glanced-api

**Card routes.** New routes under `/v1`, behind `auth.Middleware` and scoped to the caller's user:

| Route | Does |
| --- | --- |
| `GET /v1/board?date=YYYY-MM-DD` | Today for that date, plus Next and Someday, each with live lines. It also offers carry-over by returning the most recent earlier Today card and its live `empty` or `half` lines. |
| `GET /v1/archive?before=YYYY-MM-DD` | Today cards dated before `before`, newest first, each with done and total line counts. Paged. |
| `GET /v1/cards/{id}` | One card with its live lines. |
| `POST /v1/cards/{id}/lines` | Add a line with text, at a requested position if that slot is free, otherwise the first free slot from 0 to 9. |
| `PATCH /v1/lines/{id}` | Change text or signal. |
| `POST /v1/lines/{id}/move` | Move a line to another card's first free slot. |
| `DELETE /v1/lines/{id}` | Tombstone a line. |
| `PUT /v1/cards/{id}/signal` | Set the day rating, 0 to 3. |
| `POST /v1/carry-over` | Copy chosen lines from an earlier Today card to Today for a date, and mark each original `migrated` with `migrated_to`. |

The phone's `src/cards/repo.ts` and `src/cards/day.ts` are the source of truth for the rules, and the Go code matches them:

- Lines list in order of `position`, `updated_at`, `id`. Positions 10 and up are overflow. Two live lines can share a position after two devices sync. Reads return them as stored, and the web resolves them for display (see Board).
- A full card (no free slot from 0 to 9) rejects an add or move with `409`.
- Reads never create cards. A Today card that doesn't exist yet comes back empty with rating 0. Writes create cards on demand with the deterministic ids `today:YYYY-MM-DD`, `next`, and `someday`, and the routes reject any other id.
- Carry-over skips lines that are deleted or no longer `empty` or `half`. Running it twice, or after a phone already carried over and synced, copies nothing new. It runs in one transaction, and a full Today card fails the whole request with `409`.
- Signal and rating writes take explicit values. A client may set `empty`, `half`, `done`, or `delegated`, and a rating from 0 to 3.

Every write runs in a transaction, sets `updated_at` to the server clock in milliseconds and `device_id` to `web`, and stores rows through the same path as push so each row takes a new `server_seq`. Phones then pull web edits like any other device's. The web edit wins against any phone edit with an older `updated_at`, the same last-write-wins rule two phones already follow.

**Go pages.** `internal/web/templates/layout.html` takes etu-web's light and dark colors and a header that links Glanced to `/`. Sign-up and sign-in redirect to `/` instead of `/account`.

### glanced-web

- Created with `gh repo create icco/glanced-web --public --template icco/nextjs-template --clone` into `~/Projects/glanced-web`, then set up as the template README describes, including GitHub Packages access for `@icco/react-common`.
- Next.js 16, Tailwind 4, and daisyUI from the template. The template's themes are replaced with etu-web's light and dark tokens from etu-web `app/globals.css`. Header, footer, and theme toggle come from `@icco/react-common`.
- Auth reads `glanced_session` and passes its value to glanced-api as the Bearer token. No cookie means the logged-out pages. A `401` from the API means the session is gone, and the page sends the browser to `/login`.
- Server components load cards. Server actions call the card routes, then re-render the affected cards.
- The browser supplies today's local date. When the tab regains focus, the page refreshes its data, and if the local date has changed it shows the new day.
- A failed save shows a toast and keeps the typed text, matching the phone's fix in #37.

## UI

### Board (`/`, signed in)

```
[logo] Glanced   Today  Archive               [theme] [account]
+-------------------+ +-------------------+ +-------------------+
| Today  Wed Dec 2  | | Next              | | Someday           |
|             * * o | |                   | |                   |
| 1  o  Ship the PR | | 1  o  Taxes       | | 1  o  Learn Welsh |
| 2  (  Review doc  | | 2  o  Dentist     | | 2                 |
| 3  *  Email Ada   | | 3                 | | 3                 |
| ...               | | ...               | | ...               |
| 10                | | 10                | | 10                |
+-------------------+ +-------------------+ +-------------------+
```

- Three daisyUI cards with 10 numbered rows each. In a narrow window the cards stack in one column.
- Each row shows its number, the signal symbol, and the text. Signals use the phone's glyphs and labels from `glyphs` and `signalLabels` in `src/ui/SignalDot.tsx`, in daisyUI colors.
- Clicking a signal cycles it `empty`, `half`, `done`, `empty`, and glanced-web sends the result. `delegated` and `migrated` don't cycle. Clicking the text, or an empty row, edits in place. Enter saves and Escape cancels. Saving a line with its text cleared deletes it.
- Each line has a menu with Mark delegated, Move to each of the other two cards, and Delete. A full target card shows as disabled. Delete takes effect at once with no confirmation and no undo, as on the phone.
- Lines at position 10 and up appear below row 10. When two live lines share a position, the web follows the phone's `resolveCollisions` in `src/sync/apply.ts` for display only: the line that sorts first keeps the row, and the other shows in the first free row, or below row 10 if none is free. The phone writes the real fix on its next sync.
- Today's rating dots: clicking dot `n` sets the rating to `n`, or to `n - 1` if the rating is already `n`.
- Today's header shows the weekday, date, and three rating dots.

### Carry-over

When today's card has no lines and the board response offers unfinished lines from an earlier Today card, the page shows a dialog headed "Carry over from yesterday?". Every line starts selected. Confirm calls `/v1/carry-over` with the chosen lines. Dismiss hides the prompt for that date in this browser, the same way the phone stores `carryover_dismissed` on the device.

### Keyboard

Shortcuts stop while a text field has focus.

| Key | Action |
| --- | --- |
| `j` / `k`, Down / Up | Next or previous line in the card |
| `h` / `l`, Left / Right | Previous or next card |
| Enter or `e` | Edit the line |
| Space | Cycle the signal |
| `d` | Mark delegated |
| `m` | Open the Move menu |
| `x` or Delete | Delete the line |
| `0` to `3` | Rate the day (Today card) |
| `t` / `a` | Board / Archive |
| `?` | Shortcuts and the signal legend |

### Archive (`/archive`)

Past Today cards, newest first, one row each with the date, "N/M done", and the rating dots, as on the phone. Clicking a row opens `/cards/today:YYYY-MM-DD`, which shows that card alone with the same editing, menu, and keyboard behavior.

### Logged out

- `/` explains Today, Next, Someday, the 10-line cap, and the signals, with Sign up (`/signup`), Sign in (`/login`), and Get the Android app (`https://github.com/icco/glanced/releases/latest`).
- `/privacy` and `/terms`, adapted from etu-web's pages. The privacy policy covers what glanced-api stores: email, password hash, cards and lines, and each session's user agent. Nat reviews the text before launch.

## Testing

- **glanced-api:** Go tests against the embedded Postgres in `internal/dbtest` for every new route. Cover the 10-line cap and `409`s, slot choice, moves, carry-over (including repeats and lines that are already `migrated`), rating, tombstones, rejected card ids, auth, users not seeing each other's cards, and that `Pull` returns web writes with a new cursor. Port the matching cases from the phone's `__tests__/`.
- **glanced-web:** the template's CI (lint, types, format, build, smoke). Playwright tests for the board, editing, the line menu, carry-over, the archive, and the keyboard map, against a mocked API, as etu-web does.
- **By hand, before the infra PR merges:** check off a line on the phone, let it sync, focus the web tab, and see it. Then edit on the web and pull on the phone.

## Calls made without asking

- Carry-over on the server is safe to repeat.
- Delete matches the phone, with no confirmation or undo.
- The keyboard map above, including `0` to `3` for the rating.
- Server-side writes use `device_id` `web` and the server clock.
- Reads never create cards.
- Carry-over dismissal is per browser.
- `/healthz` on the public host stays with glanced-api.
- Privacy and terms adapted from etu-web.
- Signal cycling, the rating toggle, and clear-to-delete live in glanced-web, which sends explicit values to the API. Slot, full-card, move, and carry-over rules live on the server.
- Lines that share a slot are resolved for display only, without a server write.
- The browser supplies the time zone (the `glanced_tz` cookie), and the server computes the date from it on every request.

## Builder's calls

- Exact JSON shapes, status codes other than `409` and `401`, and archive paging.
- How the browser's date reaches server components.
- Component structure, focus styling, menu and dialog components, and optimistic updates.
- How the Playwright mock is built.
- Error and empty-state copy.
