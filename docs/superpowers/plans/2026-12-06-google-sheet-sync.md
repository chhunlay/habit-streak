# Google Sheet Sync Implementation Plan

**Status: Done.** Built in 0.2.0; review fixes in 0.2.1. Spec: [2026-12-06-google-sheet-sync-design.md](../specs/2026-12-06-google-sheet-sync-design.md)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Back up habits and check-ins to the user's own Google Sheet and keep every device in step, for free.

**Architecture:** IndexedDB stays the main copy. Every save also writes an outbox entry; a sync engine sends the outbox to an Apps Script web app in one POST and merges back the rows changed since its cursor, newest `updatedAt` winning. The backend sits behind a `SyncBackend` interface so a "Sign in with Google" backend can be added later.

**Tech Stack:** TypeScript 7, Vite 8, idb 8, Vitest 5, Google Apps Script.

**Spec:** `docs/superpowers/specs/2026-12-06-google-sheet-sync-design.md`

## Global Constraints

- Free only: Google Sheets + Apps Script, no other service, no new runtime dependency.
- Script link and secret key are entered in the app and stored on the device; never in code or the repo.
- Theme and sync settings are device-only; only habits and check-ins reach the Sheet.
- Sync never deletes or blocks local data; a failure leaves the outbox untouched.
- Request body is sent as `text/plain;charset=utf-8` (no CORS preflight).
- Sheet columns are plain text (`@` format); times are ms since 1970.
- Conflicts: newer `updatedAt` wins; a tie keeps the existing row.
- Timings: 2 s debounce after a change, 5 min interval while visible.
- Version 0.2.0. Conventional Commits, one commit per file.

## Review Focus

1. A change made while a sync request is in flight must stay in the outbox and go out on the next sync (Task 4 test).
2. A link copied from the wrong place (the editor `/edit` link, or `/dev`) must be refused with a plain message, not saved (Task 3 test).
3. Connecting a second device that already has its own habits must keep both sets, not overwrite one with the other (Task 4 test).
4. A wrong secret key must show "Wrong secret key" and stop retrying every 2 s / 5 min until settings change (Task 4 test).
5. A day like `2026-12-06` must come back from the Sheet as the same text, not a date (Task 5 manual check).

---

### Task 1: Sync types and the newest-wins merge

**Files:**
- Create: `src/sync/types.ts`, `src/sync/merge.ts`
- Test: `tests/merge.test.ts`

**Interfaces:**
- Produces (`src/sync/types.ts`):
  ```ts
  export type SyncError = 'bad-key' | 'bad-url' | 'bad-request' | 'server' | 'offline';
  export interface SyncRequest { key: string; cursor: number; habits: Habit[]; checkins: CheckIn[] }
  export type SyncResponse =
    | { ok: true; cursor: number; habits: Habit[]; checkins: CheckIn[] }
    | { ok: false; error: SyncError };
  export interface SyncBackend { sync(req: SyncRequest): Promise<SyncResponse> }
  export interface SyncSettings { url: string; key: string; cursor: number; lastSyncedAt?: number; lastError?: SyncError }
  export type SyncState = 'off' | 'syncing' | 'synced' | 'error';
  export interface OutboxEntry { id: string; habit?: Habit; checkin?: CheckIn }
  ```
- Produces (`src/sync/merge.ts`):
  `habitKey(id: string): string` → `'h:' + id`;
  `checkinKey(habitId: string, day: string): string` → `'c:' + habitId + ':' + day`;
  `isNewer(local: { updatedAt: number } | undefined, remote: { updatedAt: number }): boolean`.

- [ ] **Step 1: Write the failing tests** in `tests/merge.test.ts`:
  - `isNewer(undefined, {updatedAt: 1})` → `true`
  - `isNewer({updatedAt: 5}, {updatedAt: 6})` → `true`
  - `isNewer({updatedAt: 6}, {updatedAt: 5})` → `false`
  - tie: `isNewer({updatedAt: 5}, {updatedAt: 5})` → `false`
  - `habitKey('a1')` → `'h:a1'`; `checkinKey('a1', '2026-12-06')` → `'c:a1:2026-12-06'`
- [ ] **Step 2:** `npx vitest run tests/merge.test.ts` → FAIL (module not found).
- [ ] **Step 3:** Write both files.
- [ ] **Step 4:** `npx vitest run tests/merge.test.ts` → PASS.
- [ ] **Step 5:** Commit each file separately (`feat: add sync types`, `feat: add newest-wins merge helpers`, `test: cover sync merge rules`).

### Task 2: Outbox and sync settings in storage

**Files:**
- Modify: `src/storage.ts`

**Interfaces:**
- Consumes: Task 1 types, `habitKey`, `checkinKey`, `isNewer`.
- Produces (all exported from `src/storage.ts`, matching `SyncStore` in Task 4):
  `getOutbox(): Promise<OutboxEntry[]>`;
  `clearOutbox(sent: OutboxEntry[]): Promise<void>` — deletes an entry only if its stored row's `updatedAt` still equals the sent one;
  `applyRemote(habits: Habit[], checkins: CheckIn[]): Promise<{ habits: Habit[]; checkins: CheckIn[] }>` — one transaction; puts each row only when `isNewer(local, remote)`; never writes the outbox; returns the rows it wrote;
  `loadSyncSettings(): Promise<SyncSettings | null>`; `saveSyncSettings(s: SyncSettings | null): Promise<void>` (null deletes key `sync`).

- [ ] **Step 1:** Bump `openDB` to version 2; in `upgrade(d, oldVersion)` create the version-1 stores only when `oldVersion < 1` and `outbox` (out-of-line keys) when `oldVersion < 2`. Add `outbox: { key: string; value: OutboxEntry }` to `StreaksDB` and `sync: SyncSettings` handling in the `settings` store (value type `Settings | SyncSettings`).
- [ ] **Step 2:** Make `saveHabit`, `saveHabits` and `setCheckIn` write the row and its outbox entry (`{ id, habit }` / `{ id, checkin }`) in the same `readwrite` transaction over both stores.
- [ ] **Step 3:** Add the five functions above.
- [ ] **Step 4:** `npm run typecheck && npm test` → no errors, existing tests PASS. (IndexedDB code is exercised through Task 4's fakes and the manual test in Task 6.)
- [ ] **Step 5:** Commit `feat: keep an outbox of changes for sync`.

### Task 3: Apps Script backend

**Files:**
- Create: `src/sync/appsScript.ts`
- Test: `tests/appsScript.test.ts`

**Interfaces:**
- Consumes: Task 1 types.
- Produces:
  `isScriptUrl(url: string): boolean` — trimmed URL matches `^https://script\.google\.com/(a/[^/]+/)?macros/s/[\w-]+/exec$`;
  `createAppsScriptBackend(url: string, fetchFn: typeof fetch = fetch): SyncBackend`.

- [ ] **Step 1: Write the failing tests:**
  - `isScriptUrl('https://script.google.com/macros/s/AKfy-x_1/exec')` → `true`; with surrounding spaces → `true`; `.../dev` → `false`; `https://script.google.com/home/projects/abc/edit` → `false`; `http://...` → `false`.
  - sends `POST` with `body === JSON.stringify(req)` and header `Content-Type: text/plain;charset=utf-8` (fake `fetchFn` records the call).
  - JSON `{ ok: true, cursor: 9, habits: [], checkins: [] }` → returned as is.
  - JSON `{ ok: false, error: 'bad-key' }` → `{ ok: false, error: 'bad-key' }`.
  - `fetchFn` rejects (TypeError) → `{ ok: false, error: 'offline' }`.
  - response body is HTML (Google login page) → `{ ok: false, error: 'bad-url' }`.
  - HTTP 500 → `{ ok: false, error: 'server' }`.
- [ ] **Step 2:** `npx vitest run tests/appsScript.test.ts` → FAIL.
- [ ] **Step 3:** Implement; `fetch` with `redirect: 'follow'` (Apps Script answers via a 302).
- [ ] **Step 4:** Run → PASS.
- [ ] **Step 5:** Commit each file separately.

### Task 4: Sync engine

**Files:**
- Create: `src/sync/engine.ts`
- Test: `tests/engine.test.ts`

**Interfaces:**
- Consumes: Task 1 types; Task 2 functions through this interface:
  ```ts
  export interface SyncStore {
    getOutbox(): Promise<OutboxEntry[]>;
    clearOutbox(sent: OutboxEntry[]): Promise<void>;
    applyRemote(habits: Habit[], checkins: CheckIn[]): Promise<{ habits: Habit[]; checkins: CheckIn[] }>;
    loadSyncSettings(): Promise<SyncSettings | null>;
    saveSyncSettings(s: SyncSettings | null): Promise<void>;
  }
  ```
- Produces:
  ```ts
  export function createSyncEngine(deps: {
    store: SyncStore;
    backendFor: (url: string) => SyncBackend;
    onApplied: (habits: Habit[], checkins: CheckIn[]) => void; // rows written locally, for the screen
    onStatus: (state: SyncState, settings: SyncSettings | null) => void;
  }): {
    start(): Promise<void>;       // load settings, report status, sync once, start the 5 min timer
    syncNow(): Promise<void>;     // runs even when blocked
    changed(): void;              // debounce 2000 ms, then sync
    connect(url: string, key: string): Promise<void>; // cursor 0, clears block, syncs
    disconnect(): Promise<void>;  // saveSyncSettings(null), state 'off'
  };
  ```
  One sync at a time: a call during a run sets a flag and runs once more afterwards. `bad-key`/`bad-url` set a block that stops `changed()` and the timer until `connect()`.

- [ ] **Step 1: Write the failing tests** with an in-memory fake `SyncStore` and fake backend, `vi.useFakeTimers()`:
  - no settings → `start()` reports `'off'`, backend never called.
  - outbox rows are sent with `key` and `cursor`; on success outbox is cleared, cursor saved, `lastSyncedAt` set, status `'synced'`.
  - a row changed during the request (fake backend edits the store before resolving) stays in the outbox, and a second sync runs afterwards.
  - remote rows are passed to `applyRemote`, and only the returned rows reach `onApplied`.
  - first sync with local habits and remote habits returns both (store holds both afterwards).
  - `{ ok: false, error: 'offline' }` → outbox kept, status `'error'`, `lastError: 'offline'`; `changed()` + 2 s triggers a retry.
  - `{ ok: false, error: 'bad-key' }` → `changed()` + 2 s and 5 min pass without a backend call; `syncNow()` still calls it.
  - two `changed()` calls 1 s apart → one backend call, 2 s after the second.
  - two overlapping `syncNow()` calls → backend never has two calls in flight.
- [ ] **Step 2:** `npx vitest run tests/engine.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → all PASS.
- [ ] **Step 5:** Commit each file separately.

### Task 5: The Apps Script

**Files:**
- Create: `apps-script/Code.gs`

**Interfaces:**
- Consumes: the wire format in Task 1 (`SyncRequest` in, `SyncResponse` out).
- Produces: `doPost(e)`; tabs `habits` (`id, name, color, position, createdAt, updatedAt, deletedAt, syncedAt`) and `checkins` (`habitId, day, updatedAt, deleted, syncedAt`).

- [ ] **Step 1:** Write `doPost(e)`: `LockService.getScriptLock().waitLock(20000)`; parse `e.postData.contents` (bad JSON → `bad-request`); compare `key` with Script Property `SYNC_KEY` (missing or different → `bad-key`); create missing tabs with the header row and `setNumberFormat('@')` on the whole sheet; read each tab once into a map by key; upsert pushed rows only when newer, stamping `syncedAt = max(Date.now(), lastSyncedAt + 1)` per row (Script Property `LAST_SYNCED_AT`); write back with one `setValues` per tab; return rows with `syncedAt > cursor` converted to JSON types (numbers, `deleted` boolean, empty `deletedAt` omitted) and `cursor` = highest `syncedAt` (or the old cursor). Any exception → `server`. Responses via `ContentService` as JSON.
- [ ] **Step 2: Manual check** (with the user, Task 6 Step 5): after a sync, the `day` cell shows `2026-12-06` as text and comes back unchanged on a second device.
- [ ] **Step 3:** Commit `feat: add Apps Script for Google Sheet sync`.

### Task 6: Sync button, dialog and wiring

**Files:**
- Create: `src/ui/syncDialog.ts`
- Modify: `index.html` (header button `#sync`, `<dialog id="sync-dialog">`), `src/styles.css`, `src/main.ts`
- Test: `tests/syncStatus.test.ts`

**Interfaces:**
- Consumes: `createSyncEngine` (Task 4), `isScriptUrl`, `createAppsScriptBackend` (Task 3), storage functions (Task 2).
- Produces: `describeStatus(state: SyncState, settings: SyncSettings | null, now: number): string`; `initSyncDialog(handlers: { onSave(url: string, key: string): void; onSyncNow(): void; onDisconnect(): void }): void`; `showSyncStatus(state: SyncState, settings: SyncSettings | null): void`.

Copy (exact): off → `Not set up`; syncing → `Syncing…`; synced → `Last synced just now` (< 1 min) / `Last synced N min ago` / `Last synced at HH:MM`; errors → `bad-key`: `Wrong secret key`; `bad-url`: `That link isn't the sync script. Check the setup steps.`; `offline`: `No internet, will retry`; `server` / `bad-request`: `Google Sheets had a problem, will retry`. Invalid link on Save: `Paste the Web app link that ends in /exec`.

- [ ] **Step 1: Write the failing tests** for `describeStatus` covering every line of the copy above (fixed `now`).
- [ ] **Step 2:** Run → FAIL; implement `describeStatus`; run → PASS.
- [ ] **Step 3:** Add the header button (dot + word, word hidden under 480 px, `data-state` drives the dot colour) and the dialog (link input, password-type key input, Save, Sync now, Disconnect, Close, status line) styled like `#editor`; implement `initSyncDialog` / `showSyncStatus`; Save refuses a link failing `isScriptUrl` or an empty key.
- [ ] **Step 4:** In `main.ts`: create the engine with `storage` and `createAppsScriptBackend`; call `sync.changed()` after each storage write in `toggleDay`, `persistHabit`, `moveHabit`; `onApplied` replaces matching habits by id, adds/removes days in `doneDays` per check-in (`deleted`), then `render()`; also sync on `online` and when the page becomes visible; `start()` after the first render.
- [ ] **Step 5:** `npm run build && npm test` → PASS. Manual with the user: set up a Sheet, check in on two browsers, both match; Sheet rows look right; wrong key shows the message.
- [ ] **Step 6:** Commit each file separately.

### Task 7: Docs and release 0.2.0

**Files:**
- Modify: `README.md` (setup section "Sync with Google Sheets", feature row, roadmap: backup and sync → available; the version badge is dynamic), `CHANGELOG.md` (`## 0.2.0 - <date>`), `package.json` (`0.2.0`, also `package-lock.json`)

- [ ] **Step 1:** Write the README setup steps from the spec's "Setup for the user" section, click by click.
- [ ] **Step 2:** CHANGELOG entry under Added; `npm version 0.2.0 --no-git-tag-version`.
- [ ] **Step 3:** `npm run build && npm test` → PASS.
- [ ] **Step 4:** Commit README, CHANGELOG, package.json, package-lock.json (one commit each), merge into `staging`, run tests on `staging`.
