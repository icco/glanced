# glanced-web Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build glanced-web, a desktop web UI for Glanced cards, and route glanced.timeclimbers.com to it.

**Architecture:** A Next.js 16 app from `icco/nextjs-template`. Server components read cards from glanced-api's card routes with the `glanced_session` cookie as the bearer token. Server actions call the action routes and then `refresh()` ([docs](https://nextjs.org/docs/app/api-reference/functions/refresh)). Client components handle editing, menus, dialogs, and the keyboard. End-to-end tests run against an in-memory mock of the card routes.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind 4, daisyUI 5, `@icco/react-common`, `sonner` (toasts, as in etu-web), `server-only`, Vitest (unit), Playwright (e2e), pnpm, Docker.

**Spec:** `glanced/docs/superpowers/specs/2026-12-02-web-ui-design.md`. Depends on the glanced-api plan (`2026-12-02-glanced-api-card-routes.md`) for the real API; Tasks 1 to 10 need only the mock.

## Global Constraints

- Create the repo with `gh repo create icco/glanced-web --public --template icco/nextjs-template --clone` from `~/Projects`. After the template's first commit, work in `~/Projects/.worktrees/glanced-web-ui` on branch `feat/web-ui` and open a draft PR after the first commit there; title `feat: add the glanced web ui`.
- Follow the template's `AGENTS.md`: two spaces, double quotes, no semicolons, server components by default, `pnpm check`, `pnpm build`, `pnpm test:smoke` before each commit.
- `LINES_PER_CARD = 10`. Card ids are `next`, `someday`, and `today:YYYY-MM-DD`.
- Signal glyphs and labels are copied from glanced `src/ui/SignalDot.tsx` (`glyphs`, `signalLabels`): empty `U+25CB` "To do", half `U+25D0` "In progress", done `U+25CF` "Done", delegated `U+2192` "Delegated to someone else", migrated `U+00BB` "Carried over to a later day".
- Signal cycle: `empty` to `half` to `done` to `empty`. `delegated` and `migrated` don't cycle.
- Rating: clicking dot `n` sets `n`, or `n - 1` if the rating is already `n`.
- Saving an existing line with empty text deletes it. Saving an empty slot with empty text does nothing.
- Cookies: `glanced_session` (set by glanced-api, read only here) and `glanced_tz` (IANA zone, set by the browser here). Env: `GLANCED_API_URL` (required at runtime, e.g. `http://glanced-api:8080`).
- Copy: card full shows "That card is full."; other save failures show "Couldn't save. Try again." and keep the typed text.
- Theme: etu-web's two `@plugin "daisyui/theme"` blocks from etu-web `app/globals.css`, copied verbatim, and etu-web's fonts (Roboto body, Roboto Slab headings, via `next/font/google`).
- Test data uses fictional names (Ada, Bob).

## Review Focus

- A tab left open past midnight. On focus it must show the new day's card, not yesterday's. Pinned in Task 5 (`refreshes on focus`) and Task 2 (the `localDate` cases).
- A session that expired or was revoked on `/account`. Every page and action must send the browser to `/login`, never show a crash. Pinned in Task 3 (`throws UnauthorizedError on 401`) and Task 5 (`expired session goes to login`).
- Typing a line, then the save fails. The text must stay in the field. Pinned in Task 6 (`failed save keeps text`).
- Keyboard shortcuts while typing a line. Typing "j", "x", or a space must type, never move focus or delete. Pinned in Task 9 (`shortcuts ignore typing`).
- A narrow window. The three cards stack in one column with no horizontal scroll. Pinned in Task 5 (`cards stack when narrow`).

---

### Task 1: Repo, identity, and theme

**Files:**
- Modify: `package.json` (name `glanced-web`, description, repository), `src/lib/site.ts`, `src/app/globals.css`, `src/app/layout.tsx`, `src/components/Header.tsx`, `src/app/page.tsx`, `README.md`, `public/icon.svg`

**Interfaces:**
- Produces: `site` with `name: "Glanced"`, `description: "Analog-style daily task cards: Today, Next, and Someday."`, `url: "https://glanced.timeclimbers.com"`, `repository: "https://github.com/icco/glanced-web"`, `analyticsPath: ""`, footer with `showPrivacyPolicy: false` (its link points at natwelch.com) and `showRecurseCenter: true`. `Header({ signedIn }: { signedIn: boolean })`: signed in, links Today `/`, Archive `/archive`, Account `/account`; signed out, links Sign in `/login`, Sign up `/signup`. The layout renders Privacy `/privacy` and Terms `/terms` links just above the shared `Footer`.

- [ ] **Step 1: Create the repo** with the Global Constraints command, then follow the template README's "Start a project" steps 1 to 4.
- [ ] **Step 2: Ask Nat** to grant `icco/glanced-web` Actions read access on the `@icco/react-common` package and to add the `GH_PACKAGES_TOKEN` Dependabot secret. Those are his account settings; continue meanwhile.
- [ ] **Step 3: Create the worktree and branch**, then make the identity, theme, font, header, and footer-link changes. Until Task 4, `src/app/page.tsx` renders an `<h1>Glanced</h1>` and the site description.
- [ ] **Step 4: Verify**

Run: `pnpm check && pnpm build && pnpm test:smoke`
Expected: "Production smoke checks passed." Open `pnpm dev` at http://localhost:8080 and compare light and dark with etu-web's landing page.

- [ ] **Step 5: Commit, push, open the draft PR**

```bash
git add package.json src/lib/site.ts src/app/globals.css src/app/layout.tsx src/components/Header.tsx src/app/page.tsx README.md public/icon.svg
git commit -m "feat: set glanced identity and etu-web theme"
```

---

### Task 2: Card model helpers

**Files:**
- Create: `src/lib/model.ts`, `src/lib/today.ts`, `vitest.config.ts` (alias `@` to `src`)
- Modify: `package.json` (add `vitest`; script `"test": "vitest run"`), `.github/workflows/ci.yml` (run `pnpm test` after `pnpm check`)
- Test: `src/lib/model.test.ts`, `src/lib/today.test.ts`

**Interfaces:**
- Produces in `src/lib/model.ts`:

```ts
export type Kind = "today" | "next" | "someday"
export type Signal = "empty" | "half" | "done" | "delegated" | "migrated"
export interface Card { id: string; kind: Kind; date: string | null; card_signal: number; updated_at: number; device_id: string; deleted: boolean }
export interface Line { id: string; card_id: string; position: number; text: string; signal: Signal; migrated_to: string | null; updated_at: number; device_id: string; deleted: boolean }
export interface CardLines { card: Card; lines: Line[] }
export interface CarryOffer { from: Card; lines: Line[] }
export interface Board { today: CardLines; next: CardLines; someday: CardLines; carry_over: CarryOffer | null }
export interface ArchiveRow { card: Card; done: number; total: number }
export const LINES_PER_CARD = 10
export const glyphs: Record<Signal, string>
export const signalLabels: Record<Signal, string>
export function cardId(kind: Kind, date?: string): string
export function nextSignal(s: Signal): Signal
export function slots(lines: Line[]): { rows: (Line | null)[]; overflow: Line[] } // rows has length 10; see below
export function ratingAfterClick(n: 1 | 2 | 3, current: number): 0 | 1 | 2 | 3
export function moveTargets(currentCardId: string, today: string): { id: string; label: string }[]
export function isFull(lines: Line[]): boolean
```

`moveTargets` lists Today (`today:<today>`), Next, and Someday, in that order, minus `currentCardId`, as the phone's `LineMenu` does.

`slots` mirrors the phone's `resolveCollisions` in glanced `src/sync/apply.ts` for display only. Sort lines by `position`, `updated_at`, `id`. The first line at each position 0 to 9 takes that row. Each later line at a taken position takes the first free row from 0 to 9, or goes to `overflow` when none is free. Lines at 10 and up go to `overflow` in sorted order. `isFull` is true when every row is non-null after `slots`.

- Produces in `src/lib/today.ts`: `export const TZ_COOKIE = "glanced_tz"`, `export function localDate(now: Date, timeZone: string): string` (YYYY-MM-DD via `Intl.DateTimeFormat("en-CA", { timeZone })`), `export function validTimeZone(tz: string | undefined): string | null`.

- [ ] **Step 1: Write the failing tests.** `model.test.ts`: `nextSignal` covers all five signals; `slots` puts positions 0, 3, and 9 in rows and 12 in overflow; on an otherwise empty card, two lines at 2 with `updated_at` 100 and 200 put the 100 line in row 2 and the 200 line in row 0 (the first free row); the same tie on `updated_at` is broken by `id`; ten lines at 0 to 9 plus a second line at 4 put the extra line in overflow; `ratingAfterClick(2, 2) === 1`, `ratingAfterClick(1, 1) === 0`, `ratingAfterClick(3, 0) === 3`; `moveTargets("next", "2026-12-02")` is Today then Someday; `moveTargets("today:2026-11-30", "2026-12-02")` includes `today:2026-12-02`; `isFull` is true at ten live lines in 0 to 9. `today.test.ts`: `localDate(new Date("2026-12-02T23:30:00Z"), "America/New_York") === "2026-12-02"`, the same instant in `"Asia/Tokyo"` is `"2026-12-03"`, and `validTimeZone("Not/AZone")` is null.
- [ ] **Step 2: Run them and see them fail.** Run `pnpm test`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement both modules.**
- [ ] **Step 4: Run them and see them pass.** Run `pnpm test && pnpm check`. Expected: PASS.
- [ ] **Step 5: Commit.** `git add src/lib/model.ts src/lib/model.test.ts src/lib/today.ts src/lib/today.test.ts vitest.config.ts package.json pnpm-lock.yaml .github/workflows/ci.yml` and `git commit -m "feat: add card model and local date helpers"`.

---

### Task 3: API client and session

**Files:**
- Create: `src/lib/api.ts`, `src/lib/session.ts`
- Modify: `package.json` (add `server-only`)
- Test: `src/lib/api.test.ts`

**Interfaces:**
- Consumes: types from `src/lib/model.ts`.
- Produces in `src/lib/api.ts` (first line `import "server-only"`):

```ts
export class ApiError extends Error { constructor(readonly status: number, message: string) }
export class UnauthorizedError extends ApiError {} // 401
export class CardFullError extends ApiError {}     // 409
export function createApi(baseUrl: string, fetchFn?: typeof fetch): Api
export interface Api {
  getBoard(token: string, date: string): Promise<Board>
  getArchive(token: string, before: string, limit?: number): Promise<{ cards: ArchiveRow[]; more: boolean }>
  getCard(token: string, id: string): Promise<CardLines>
  addLine(token: string, cardId: string, text: string, position?: number): Promise<Line>
  updateLine(token: string, id: string, patch: { text?: string; signal?: Signal }): Promise<Line>
  moveLine(token: string, id: string, cardId: string): Promise<Line>
  deleteLine(token: string, id: string): Promise<void>
  setCardSignal(token: string, cardId: string, n: number): Promise<Card>
  carryOver(token: string, fromCardId: string, toDate: string, lineIds: string[]): Promise<Line[]>
}
export function api(): Api // createApi(process.env.GLANCED_API_URL); throws if the variable is unset
```

Routes and bodies are the glanced-api plan's Task 5 table. Path segments go through `encodeURIComponent`. The error message is the response's `error` field.

- Produces in `src/lib/session.ts`: `export const SESSION_COOKIE = "glanced_session"`, `export async function getToken(): Promise<string | null>`, `export async function requireToken(): Promise<string>` (redirects to `/login` when missing), and `export async function today(): Promise<string | null>` (the `glanced_tz` cookie through `validTimeZone`, then `localDate(new Date(), tz)`; null when the cookie is missing or invalid).

- [ ] **Step 1: Write the failing tests** in `src/lib/api.test.ts` with a fake `fetchFn`. Mock `server-only` with `vi.mock("server-only", () => ({}))`. Tests: `sends the bearer token and date` (`getBoard("t", "2026-12-02")` calls `<base>/v1/board?date=2026-12-02` with `Authorization: Bearer t`); `encodes card ids` (`getCard("t", "today:2026-12-02")` calls `/v1/cards/today%3A2026-12-02`); `throws UnauthorizedError on 401`; `throws CardFullError on 409 with the server message`; `throws ApiError with status on 500`; `deleteLine resolves on 204`.
- [ ] **Step 2: Run and see them fail.** `pnpm test`. Expected: FAIL.
- [ ] **Step 3: Implement `api.ts` and `session.ts`.**
- [ ] **Step 4: Run and see them pass.** `pnpm test && pnpm check`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: add glanced-api client and session helpers"` with the files above.

---

### Task 4: Mock API, Playwright, and the logged-out pages

**Files:**
- Create: `e2e/mock-api.ts`, `e2e/helpers.ts`, `e2e/landing.spec.ts`, `playwright.config.ts`, `src/components/Landing.tsx`, `src/app/privacy/page.tsx`, `src/app/terms/page.tsx`, `src/components/LegalPage.tsx`
- Modify: `src/app/page.tsx`, `src/app/sitemap.ts` (add `/privacy`, `/terms`), `package.json` (add `@playwright/test`; script `"test:e2e": "playwright test"`), `.github/workflows/ci.yml` (after `pnpm test:smoke`: `pnpm exec playwright install --with-deps chromium` then `pnpm test:e2e`)

**Interfaces:**
- Produces `e2e/mock-api.ts`, run with `node e2e/mock-api.ts` (Node 26 strips the types; no imports from `src/`). It listens on `MOCK_API_PORT` (default 18081) and serves every route in the glanced-api plan's Task 5 table with the same slot, full-card, signal, and carry-over rules, keeping separate in-memory state per bearer token. Test-only routes: `POST /__seed` (`{cards, lines}`, replaces that token's state) and `POST /__fail` (`{method, path, status}`, makes the next matching request fail once).
- Produces `e2e/helpers.ts`: `signIn(context, page): Promise<{ token: string; today: string }>` (random token, cookies `glanced_session=<token>` and `glanced_tz=UTC` on localhost, `today = localDate(new Date(), "UTC")`), `seed(token, { cards, lines })`, `failNext(token, method, path, status)`, and `line(cardId, position, text, signal?)` and `card(id, card_signal?)` row builders.
- Playwright config: one Desktop Chrome project with `timezoneId: "UTC"`; `webServer` is an array, the mock first, then `pnpm build && pnpm start` on port 18080 with `GLANCED_API_URL=http://127.0.0.1:18081`.

- [ ] **Step 1: Write the failing e2e test** `e2e/landing.spec.ts`: `logged out home explains Glanced` (no cookies; `/` has an h1 "Glanced", links "Sign up" to `/signup`, "Sign in" to `/login`, and "Get the Android app" to `https://github.com/icco/glanced/releases/latest`); `privacy and terms render` (each has an h1 and is linked from every page above the footer).
- [ ] **Step 2: Run and see it fail.** `pnpm test:e2e`. Expected: FAIL on the missing links.
- [ ] **Step 3: Build the mock, the helpers, the landing page, and the legal pages.** The landing page covers Today, Next, Someday, the 10-line cap, and the signals with their glyphs. `/` renders `Landing` when `getToken()` is null; for now it renders a "Board coming" placeholder when signed in. Adapt etu-web `app/privacy/page.tsx` and `app/terms/page.tsx`: Glanced stores your email, a password hash, your cards and lines, and each session's user agent on a server Nat runs; there's no billing, AI processing, or advertising; deleting your account at `/account` deletes everything. Mark both pages "Draft: Nat reviews before launch" in the PR description, not on the page.
- [ ] **Step 4: Run and see it pass.** `pnpm check && pnpm test && pnpm test:e2e && pnpm test:smoke`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: add landing, privacy, and terms pages with an e2e harness"` with the files above and `pnpm-lock.yaml`.

---

### Task 5: The board

**Files:**
- Create: `src/components/Board.tsx` (server), `src/components/CardPanel.tsx` (client), `src/components/LineRow.tsx` (client), `src/components/RatingDots.tsx` (client), `src/components/TodaySync.tsx` (client)
- Modify: `src/app/page.tsx`
- Test: `e2e/board.spec.ts`

**Interfaces:**
- Consumes: `api().getBoard`, `requireToken`, `today()`, `slots`, `glyphs`, `signalLabels`.
- Produces: `Board({ token, date })`. `CardPanel({ title, subtitle?, cardId, data, today, rating? })` renders a `<section aria-labelledby>` whose heading is the title ("Today", "Next", "Someday", or a past date), an `<ol>` of 10 `LineRow`s plus overflow rows after them, and `RatingDots` on Today cards. `LineRow` shows the 1-based number, a signal `<button aria-label={signalLabels[signal]}>{glyphs[signal]}</button>`, and the text (or nothing for an empty slot). `RatingDots` renders three buttons labeled "Rate the day 1" to "Rate the day 3" with `aria-pressed`.
- `TodaySync` sets `glanced_tz` to `Intl.DateTimeFormat().resolvedOptions().timeZone` when the cookie is missing or different, and calls `router.refresh()` on `focus` and on `visibilitychange` to visible. When `today()` is null, `/` renders only `TodaySync` and a loading state, so the first visit refreshes once the cookie exists.
- A thrown `UnauthorizedError` anywhere on the page redirects to `/login`.

- [ ] **Step 1: Write the failing e2e tests** in `e2e/board.spec.ts`: `shows three cards` (seed "Ship the PR" `empty` at 0 and "Review design doc" `half` at 1 on today, "Taxes" on next, a rating of 2; the page shows regions Today, Next, Someday in that order, the Today heading includes the weekday and date, each card has 10 numbered rows, and "Rate the day 2" is pressed); `shows overflow lines` (a line at position 11 appears after row 10); `refreshes on focus` (load the page; seed a new Next line through the mock, as a phone sync would; dispatch `focus` on `window`; the line appears without a reload. The server recomputes the date on every request, so this also covers a tab left open past midnight, with `localDate` pinned in Task 2); `expired session goes to login` (`failNext(token, "GET", "/v1/board", 401)`; loading `/` ends at a URL ending in `/login`); `cards stack when narrow` (at 600px wide the three regions share one x position and `document.documentElement.scrollWidth <= 600`).
- [ ] **Step 2: Run and see them fail.** `pnpm test:e2e e2e/board.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the components.** Desktop uses a three-column grid of daisyUI cards; below 768px it is one column.
- [ ] **Step 4: Run and see them pass.** `pnpm check && pnpm test:e2e`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: show today, next, and someday side by side"`.

---

### Task 6: Editing, signals, and rating

**Files:**
- Create: `src/app/actions.ts`
- Modify: `src/components/LineRow.tsx`, `src/components/RatingDots.tsx`, `src/components/CardPanel.tsx`, `src/app/layout.tsx` (sonner `<Toaster />`), `package.json` (add `sonner`)
- Test: `e2e/edit.spec.ts`

**Interfaces:**
- Produces in `src/app/actions.ts` (`"use server"`), each returning `Promise<ActionResult>` where `type ActionResult = { ok: true } | { ok: false; error: string }`:
  `saveLineAction(cardId: string, position: number, lineId: string | null, text: string)` (add, update text, or delete on empty, per Global Constraints), `setSignalAction(lineId: string, signal: Signal)`, `rateAction(cardId: string, n: number)`, `moveAction(lineId: string, cardId: string)`, `deleteAction(lineId: string)`, `carryOverAction(fromCardId: string, toDate: string, lineIds: string[])`.
  Each gets the token with `requireToken()`, calls the API, redirects to `/login` on `UnauthorizedError`, maps `CardFullError` to "That card is full." and other errors to "Couldn't save. Try again.", and calls `refresh()` after a success. Tasks 7 and 8 use the last three.
- `LineRow` editing: clicking the text or an empty row opens an input with the current text; Enter or blur saves; Escape cancels. While a save is pending the input stays; on `ok: false` it stays open with the typed text and a toast shows the error. The signal button calls `setSignalAction(line.id, nextSignal(signal))` and does nothing for `delegated` and `migrated`. Signal changes show at once with `useOptimistic`.

- [ ] **Step 1: Write the failing e2e tests** in `e2e/edit.spec.ts`: `add a line` (click Next row 1, type "Taxes", Enter; row 1 shows "Taxes"); `edit text`; `clear text deletes` (clearing "Taxes" and pressing Enter empties row 1); `cycle signal` (three clicks go To do, In progress, Done, To do); `delegated does not cycle`; `rate the day` (click "Rate the day 3", then again; pressed state goes 3 then 2); `failed save keeps text` (`failNext(token, "POST", "/v1/cards/next/lines", 500)`; type "Dentist", Enter; the input still holds "Dentist" and the toast says "Couldn't save. Try again.").
- [ ] **Step 2: Run and see them fail.** `pnpm test:e2e e2e/edit.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the actions and the editing UI.**
- [ ] **Step 4: Run and see them pass.** `pnpm check && pnpm test:e2e`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat: edit lines, cycle signals, and rate the day"`.

---

### Task 7: Line menu

**Files:**
- Create: `src/components/LineMenu.tsx` (client)
- Modify: `src/components/LineRow.tsx`, `src/components/CardPanel.tsx`, `src/components/Board.tsx` (pass which cards are full)
- Test: `e2e/menu.spec.ts`

**Interfaces:**
- Consumes: `setSignalAction`, `moveAction`, `deleteAction`, `moveTargets`, `isFull`.
- Produces: `LineMenu({ line, cardId, today, fullCardIds, onClose })`, opened from a "Line menu" button on each line that has text. Items in order: "Mark delegated", "Move to <label>" per `moveTargets`, "Delete". A target in `fullCardIds` is disabled. Delete runs at once.

- [ ] **Step 1: Write the failing e2e tests** in `e2e/menu.spec.ts`: `mark delegated`; `move to someday` (the line leaves Next and appears in Someday's first free row); `move to a full card is disabled` (seed ten lines on Someday; "Move to Someday" is disabled); `delete` (no confirmation; the row empties).
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement the menu** as a daisyUI dropdown, closed by Escape and outside clicks.
- [ ] **Step 4: Run and see them pass.** `pnpm check && pnpm test:e2e`.
- [ ] **Step 5: Commit.** `git commit -m "feat: add the line menu for delegate, move, and delete"`.

---

### Task 8: Carry-over

**Files:**
- Create: `src/components/CarryOverDialog.tsx` (client)
- Modify: `src/components/Board.tsx`
- Test: `e2e/carry-over.spec.ts`

**Interfaces:**
- Consumes: `board.carry_over`, `carryOverAction`.
- Produces: a daisyUI `<dialog>` titled "Carry over from yesterday?" listing each offered line with a checked checkbox, and buttons "Carry over" and "Not now". "Not now" stores the date in `localStorage` key `glanced:carryover-dismissed`, and the dialog stays hidden while that value equals `today`.

- [ ] **Step 1: Write the failing e2e tests:** `offers unfinished lines` (an earlier card with "Ship the PR" `empty`, "Review design doc" `half`, "Email Ada" `done`; the dialog lists the first two); `carries the checked lines` (uncheck "Review design doc", click "Carry over"; Today row 1 is "Ship the PR" and the dialog is gone); `not now hides it for today` (click "Not now", reload; no dialog).
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement the dialog.**
- [ ] **Step 4: Run and see them pass.** `pnpm check && pnpm test:e2e`.
- [ ] **Step 5: Commit.** `git commit -m "feat: offer to carry over unfinished lines"`.

---

### Task 9: Keyboard and help

**Files:**
- Create: `src/components/Keyboard.tsx` (client), `src/components/HelpDialog.tsx` (client)
- Modify: `src/components/CardPanel.tsx`, `src/components/LineRow.tsx`, `src/components/Board.tsx`
- Test: `e2e/keyboard.spec.ts`

**Interfaces:**
- Produces: one focused row at a time (roving `tabIndex`, a visible focus ring). The keys are the spec's Keyboard table: `j`/`k`/Down/Up move within a card and stop at its ends; `h`/`l`/Left/Right move to the same row of the neighboring card; Enter or `e` edits; Space cycles; `d` marks delegated; `m` opens the line menu with focus on its first item; `x` or Delete deletes; `0` to `3` rate the day when focus is on Today; `t` goes to `/`; `a` goes to `/archive`; `?` opens `HelpDialog`. Keys are ignored while an input, textarea, or dialog has focus, and when Ctrl, Meta, or Alt is held.
- `HelpDialog` shows the key table and the signal legend, adapted from glanced `src/screens/HelpScreen.tsx` with "Tap" written as "Click" and the Reminders and Widget sections left out.

- [ ] **Step 1: Write the failing e2e tests:** `navigate and cycle` (focus Today row 1, press `j`, Space; row 2 shows In progress); `move across cards` (`l` from Today row 3 lands on Next row 3); `edit with enter`; `delete with x`; `rate with number keys`; `help with question mark`; `shortcuts ignore typing` (while editing, type "jx 2"; the input holds "jx 2" and no line changed).
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement the keyboard handling and help dialog.**
- [ ] **Step 4: Run and see them pass.** `pnpm check && pnpm test:e2e`.
- [ ] **Step 5: Commit.** `git commit -m "feat: add keyboard shortcuts and help"`.

---

### Task 10: Archive and past cards

**Files:**
- Create: `src/app/archive/page.tsx`, `src/app/cards/[id]/page.tsx`
- Test: `e2e/archive.spec.ts`

**Interfaces:**
- Consumes: `api().getArchive`, `api().getCard`, `CardPanel`, `Keyboard`, `today()`.
- Produces: `/archive` lists past Today cards newest first, one row each: weekday and date, "N/M done", rating dots (read-only), linking to `/cards/<id>`. A "Load more" link passes `before=<last date>` while `more` is true. An empty archive says "Past Today cards show up here." (the phone's copy). `/cards/[id]` renders one `CardPanel` with the same editing, menu, rating, and keyboard behavior, and returns `notFound()` for an id that isn't a Today card.

- [ ] **Step 1: Write the failing e2e tests:** `lists past cards newest first` (three past cards; rows in date order with "N/M done"); `opens and edits a past card` (cycle a signal on `/cards/today:<date>`; it persists after reload); `move from a past card to today`; `empty archive`; `next is not an archive card` (`/cards/next` is 404).
- [ ] **Step 2: Run and see them fail.**
- [ ] **Step 3: Implement both pages.**
- [ ] **Step 4: Run and see them pass.** `pnpm check && pnpm test:e2e`.
- [ ] **Step 5: Commit.** `git commit -m "feat: add the archive and past card pages"`.

---

### Task 11: Image check, README, and hosting

**Files:**
- Modify: `README.md` (install and usage first: env vars, `pnpm dev` with the mock via `node e2e/mock-api.ts`, tests, Docker)
- Modify in `icco/icco.me`: `mist/docker-compose.yml`

**Interfaces:**
- Produces: the hosting split from the spec. In `mist/docker-compose.yml`, on the `glanced-api` service, replace `caddy.reverse_proxy` with a named matcher `caddy.@api.path: /v1/* /healthz /signup /login /logout /account /account/*`, `caddy.handle_0: '@api'`, and `caddy.handle_0.reverse_proxy: '{{upstreams 8080}}'`. Add a `glanced-web` service modeled on the `map` service (image `ghcr.io/icco/glanced-web:main`, `networks: [caddy]`, `caddy: glanced.timeclimbers.com`, `restart`, journald logging, tracing span) with `environment: GLANCED_API_URL: http://glanced-api:8080`. Its routing labels keep the Next-Action guard inside the web's handle, so it never touches `/v1`: `caddy.@badaction.header: Next-Action *`, `caddy.@badaction.not.header_regexp: Next-Action ^[0-9a-f]{40,}$`, `caddy.handle_1.respond: '@badaction 400'`, `caddy.handle_1.reverse_proxy: '{{upstreams 8080}}'`, `caddy.handle_1.reverse_proxy.lb_try_duration: 5s`.

- [ ] **Step 1: Check the standalone image boots.** Build with `docker build --secret id=npm_token,env=NODE_AUTH_TOKEN -t glanced-web .`, run it on 8080 with `GLANCED_API_URL` pointing at the mock, and run `SMOKE_BASE_URL=http://127.0.0.1:8080 pnpm test:smoke`. Expected: "Production smoke checks passed." Stop the container and the mock.
- [ ] **Step 2: Update the README, commit, push, and mark the PR ready.** `git commit -m "docs: document running glanced-web"`. Don't merge it; Nat merges after glanced-api's routes are live.
- [ ] **Step 3: Write the hosting change** in a worktree at `~/Projects/.worktrees/icco.me-glanced-web` on branch `feat/glanced-web`. Edit with `yq` and format with `yq -iP .`. Open a draft PR titled `feat(mist): serve glanced-web on glanced.timeclimbers.com`, noting that it must merge after the glanced-api card routes deploy and the first `ghcr.io/icco/glanced-web:main` image exists. Never merge it; it's infrastructure, and Nat merges it.
- [ ] **Step 4: Check the routing before asking for review.** caddy-docker-proxy merges both services' labels into one site. In a scratch directory outside every repo, write a small Go program that feeds the combined labels (with `{{upstreams 8080}}` replaced by `127.0.0.1:18091` for the API and `127.0.0.1:18092` for the web) to `caddyfile.FromLabels` from `github.com/lucaslorentz/caddy-docker-proxy/v2`, then `caddy adapt` the output. The `@api` handle must come before the catch-all handle. Then `caddy run` it on a local port with two stub servers on 18091 and 18092 that each answer with their own name. `/v1/board`, `/healthz`, `/login`, and `/account/password` must reach the API stub; `/`, `/archive`, and `/cards/next` must reach the web stub; a request to `/v1/board` with a bad `Next-Action` header must still reach the API stub. Paste the adapted route order into the PR description, then stop Caddy and the stubs and delete the scratch directory.
- [ ] **Step 5: After Nat merges and the hourly mist update has run, verify.** Don't deploy by hand.

Run: `curl -s -o /dev/null -w '%{http_code}\n' 'https://glanced.timeclimbers.com/v1/board?date=2026-12-02'`
Expected: `401` (glanced-api).

Run: `curl -sI https://glanced.timeclimbers.com/ | grep -i content-security-policy`
Expected: a header containing `frame-ancestors 'none'` (glanced-web sets it; glanced-api doesn't).

Then do the spec's by-hand check with Nat: check off a line on the phone, sync, focus the web tab, and see it; edit on the web and pull on the phone.
