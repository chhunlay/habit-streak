# Google Sheet sync: design

Date: 2026-12-06 · Version: 0.2.0 · **Status: Implemented** in 0.2.0, review fixes in 0.2.1

## Goal

Keep a copy of all habits and check-ins in the user's own Google Sheet, so the
data is backed up and the same habits show on every device (phone, computer).
Free: Google Sheets + Apps Script only, no paid service, no server of our own.

**For now:** one user (the owner). **Later:** other users, through a
"Sign in with Google" backend. This step must make that later step a new
backend file, not a rewrite.

## Decisions (from the chat)

| Topic | Decision |
|---|---|
| Backend | Apps Script web app bound to the user's Sheet ("Option 1") |
| Main copy | IndexedDB on the device; the Sheet is synced in the background |
| Conflicts | Newest `updatedAt` wins, per row; deletes are kept as markers |
| Access | A secret key the user picks; the script refuses requests without it |
| Config | Script link + key are typed into the app, stored on the device, never in the code |
| Out of scope | Google sign-in for other users, Home Screen install / offline cache, file export |

## Architecture

```
screens (main.ts) ──► storage.ts ──► IndexedDB  (habits, checkins, settings, outbox)
                                      ▲   │
                         sync/engine.ts   │ outbox rows
                                      │   ▼
                         SyncBackend  (sync/appsScript.ts)  ──HTTPS──►  Apps Script ──► Google Sheet
```

| Unit | Does | Depends on |
|---|---|---|
| `src/sync/types.ts` | `SyncBackend` interface: `sync(request) → response` | types.ts |
| `src/sync/merge.ts` | Pure "newest wins" merge of rows; no I/O | types.ts |
| `src/sync/appsScript.ts` | `SyncBackend` that POSTs JSON to the script link | fetch |
| `src/sync/engine.ts` | Reads the outbox, calls the backend, applies the answer, schedules runs, reports status | storage, merge, a `SyncBackend` |
| `src/ui/syncDialog.ts` | Settings dialog: link, key, Sync now, status | engine |
| `apps-script/Code.gs` | The script the user pastes into their Sheet | Google Sheets |

The later "Sign in with Google" step adds `src/sync/googleSheets.ts`
implementing the same `SyncBackend`; nothing else changes.

## Data

**Local (IndexedDB, version 1 → 2):**
- New `outbox` store: one entry per changed row (key `h:<id>` or
  `c:<habitId>:<day>`), holding the row. Every save in `storage.ts`
  (habit, habits, check-in) writes the row and its outbox entry in the same
  transaction.
- Sync settings live in the `settings` store under key `sync`:
  `{ url, key, cursor, lastSyncedAt, lastError }`. They are device-only and
  never sent to the Sheet. The theme stays device-only too.

**Sheet:** two tabs, created by the script if missing.
- `habits`: `id, name, color, position, createdAt, updatedAt, deletedAt, syncedAt`
- `checkins`: `habitId, day, updatedAt, deleted, syncedAt`
- All columns are set to plain text format, so Sheets doesn't turn
  `2026-12-06` into a date. Times are milliseconds since 1970.
- `syncedAt` is stamped by the script from its own clock, always increasing
  (`max(now, last + 1)`, kept in Script Properties). It is the pull cursor,
  so a wrong phone clock can't make a device miss changes.

## Sync protocol

One POST per sync, body sent as `text/plain` (avoids the CORS preflight that
Apps Script can't answer):

```
request:  { key, cursor, habits: Habit[], checkins: CheckIn[] }   // the outbox
response: { ok: true, cursor, habits: Habit[], checkins: CheckIn[] } // rows with syncedAt > old cursor
          { ok: false, error: "bad-key" | "bad-request" | "server" }
```

Script, under a `LockService` lock: check the key → upsert each pushed row
if its `updatedAt` is newer than the Sheet's copy (keyed by `id` /
`habitId+day`) and stamp `syncedAt` → return every row with
`syncedAt > cursor` plus the new cursor (the highest `syncedAt`).

App: merge the returned rows into IndexedDB with the same newest-wins rule,
remove outbox entries whose row was not changed again during the request
(compare `updatedAt`), save the new cursor, update the screen.
The first sync with an empty cursor pushes everything local and pulls
everything in the Sheet, so connecting a second device fills it.

## When it syncs

On app start, ~2 s after the last change, when the browser comes back
online, when the app comes back to the screen, and every 5 minutes while
it's open. Only one sync runs at a time; a change during a sync triggers
one more afterwards. Nothing runs until a link and key are saved.

## Screens

- Header: a **Sync** button next to the theme switch, showing the state:
  not set up · synced · syncing · error (a dot or icon plus a word on wide
  screens).
- Sync dialog (same style as the habit editor): script link, secret key,
  **Save**, **Sync now**, "Last synced 2 min ago" or the error in plain
  words ("Wrong secret key", "No internet, will retry"), and
  **Disconnect** (forgets link, key and cursor; local data stays).

## Errors

Sync never deletes or blocks local data. Any failure leaves the outbox as
it is, shows the error in the dialog and header, and retries on the next
trigger. A bad key or a link that isn't the script stops retrying until the
settings are changed.

## Setup for the user

README section "Sync with Google Sheets": make a Sheet → Extensions →
Apps Script → paste `apps-script/Code.gs` → set the secret key in Project
Settings → Script properties (`SYNC_KEY`) → Deploy as web app (Execute as:
Me, Who has access: Anyone) → paste the link and key in the app.

## Testing

- Vitest, Google faked: `merge.test.ts` (newer wins, older ignored, ties
  keep the existing row, delete markers win when newer) and
  `engine.test.ts` (outbox pushed and cleared, rows changed mid-sync stay
  in the outbox, failures keep the outbox, first sync pulls everything,
  one sync at a time). The engine takes the storage and backend as
  arguments so tests use in-memory fakes.
- Manual: connect a real Sheet, check in on two browsers, confirm both
  match and the Sheet rows look right.

## Release

Version 0.2.0: `package.json`, CHANGELOG entry, README (setup guide,
roadmap: backup and sync move to available). Work on
`feature/google-sheet-sync` from `staging`, merged into `staging` when
tests pass.
