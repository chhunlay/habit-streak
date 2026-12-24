# Architecture

Habit Streaks is a **local-first** web app: everything runs in the browser and
is saved on the device first. Sync is an optional extra that copies rows to the
user's own Google Sheet.

```
                     ┌──────────────── the browser ────────────────┐
 tap / type ──► main.ts ──► ui/*.ts (renders HTML strings)          │
                  │                                                 │
                  ├──► streaks.ts · schedule.ts · review.ts · year.ts   (pure maths)
                  │                                                 │
                  └──► storage.ts ──► IndexedDB  ──► outbox         │
                                                       │            │
                        sync/engine.ts ◄───────────────┘            │
                              │                                     │
                     └────────┼─────────────────────────────────────┘
                              ▼ HTTPS POST (text/plain JSON)
                  apps-script/Code.gs ──► the user's Google Sheet
```

## Modules

| Layer | File | Job |
|---|---|---|
| **App** | `src/main.ts` | State (habits, done days, notes, counts), actions, events, undo, render |
| **Logic** (pure, no DOM) | `src/streaks.ts` | Streaks, rest days, heatmap levels, weekly goals, quit stats, milestones |
| | `src/schedule.ts` | Set days, pauses, which days are neutral, a habit's streak |
| | `src/review.ts` | Weekly review: week scores, best and hardest weekday |
| | `src/year.ts` | Year in review: rate, longest streak, months, totals |
| | `src/badge.ts` | Which habits are still left today; the app icon badge |
| | `src/backup.ts` | Make and check backup files |
| | `src/limits.ts` | The largest values the app makes; checks outside rows |
| | `src/dates.ts` | Local-date keys (`YYYY-MM-DD`), weeks starting Sunday |
| | `src/html.ts` | `esc()`, `safeColor()`, the colour list |
| **Storage** | `src/storage.ts` | IndexedDB load and save, outbox, restore |
| **Sync** | `src/sync/engine.ts` | When to sync, one at a time, retries, applying pulled rows |
| | `src/sync/appsScript.ts` | The Apps Script backend: link check, request, reply check |
| | `src/sync/merge.ts`, `types.ts` | Newest-wins rule; the wire format |
| **Screens** | `src/ui/habitCard.ts` | Habit card, list row, paused card |
| | `src/ui/heatmap.ts` | The 53-week grid |
| | `src/ui/editor.ts` | Add and edit dialog |
| | `src/ui/noteDialog.ts`, `reviewDialog.ts`, `yearDialog.ts`, `backupDialog.ts`, `syncDialog.ts` | Dialogs |
| | `src/ui/celebrate.ts`, `settings.ts` | Milestone confetti; theme |
| **Server** | `apps-script/Code.gs` | Runs in the user's Google Sheet; stores and returns rows |
| **Build** | `vite.config.ts` | Build, security policy, Home Screen manifest, offline service worker |

Screens never touch IndexedDB, and the logic modules never touch the DOM, so
the logic is tested directly with plain data.

## Data model

Two kinds of rows, the same on the device, in sync requests and in the Sheet.

**Habit** (`habits` store, key `id`)

| Field | Type | Notes |
|---|---|---|
| `id` | string ≤ 64 | Made on the device |
| `name` | string ≤ 60 | |
| `color` | `#rrggbb` | |
| `position` | number | Order on screen |
| `createdAt`, `updatedAt` | ms since 1970 | `updatedAt` decides which copy wins |
| `deletedAt` | ms, optional | Soft delete, so other devices learn of it |
| `minimum` | string ≤ 60, optional | Bad-day version |
| `schedule` | weekday digits, optional | `0` = Sunday; `"12345"` = Mon–Fri |
| `perWeek` | 1–6, optional | Weekly goal instead of a daily habit |
| `paused` | string ≤ 2000, optional | `from..to` ranges joined by `;`, the last open while paused |
| `target`, `unit` | 2–999, string ≤ 20, optional | Count habit |
| `kind` | `"quit"`, optional | Check-ins are slips |

**Check-in** (`checkins` store, key `[habitId, day]`)

| Field | Type | Notes |
|---|---|---|
| `habitId` | string | |
| `day` | `YYYY-MM-DD` | In the device's local time |
| `updatedAt` | ms | |
| `deleted` | boolean, optional | The day was unmarked (or only has a note or a partial count) |
| `note` | string ≤ 300, optional | |
| `count` | number, optional | Count habits; the day is done when `count ≥ target` |

**Device-only stores:** `settings` (theme, view; sync link, key and cursor) and
`outbox` (`h:<id>`, `c:<habitId>:<day>`: changed rows not yet sent).

## Streak rules

Defined in `src/streaks.ts` and `src/schedule.ts`, and described for users in
the README's *How streaks work*.

- A day that isn't due (off schedule, or paused) is **neutral**: it neither
  counts nor breaks a streak.
- **Rest days:** 2 per calendar month bridge a single missed due day.
- **Weekly goals** count weeks (Sunday to Saturday) that reach the goal.
- **Quit habits** count whole clean days since the last slip.
- Today never breaks a streak before it's over.

## Sync

1. Every save writes the row and an outbox entry in **one IndexedDB transaction**.
2. The engine sends the outbox 2 s after the last change, on start, every
   5 minutes and when the device comes back online. One sync runs at a time.
3. The script stores each row whose `updatedAt` is newer than the Sheet's copy,
   stamps it with its own increasing `syncedAt`, and returns every row with
   `syncedAt` past the device's cursor. The server's clock drives the cursor,
   so a phone with a wrong clock still gets every change.
4. The device applies rows that are newer than its own copy, then clears the
   entries it sent.

The request and reply formats are in [sync-api.md](sync-api.md).

## Offline and updates

`vite-plugin-pwa` builds a service worker that precaches the app shell and
caches Google Fonts. New versions install in the background and load on the
next open (`registerType: 'autoUpdate'`). Sync requests are POSTs, which the
worker never caches.

## Security

Text is escaped on the way into HTML, colours are validated, outside rows are
checked against `src/limits.ts`, and the built page carries a Content Security
Policy. Details and known limits: [SECURITY.md](../SECURITY.md).

## Tests

`npm test` runs Vitest on Node with `fake-indexeddb`:

| Tests | Cover |
|---|---|
| `streaks`, `schedule`, `quit`, `review`, `year`, `badge` | The maths, including month, year and week edges |
| `storage`, `backup` | IndexedDB saves, outbox, notes, counts, restore and limits |
| `engine`, `merge`, `appsScript`, `syncStatus` | Sync timing, retries, replies, errors |
| `codeGs` | `Code.gs` itself, run on a fake Sheet, including key checks and limits |
| `habitRow` | List view HTML, including escaping |

Screens are checked by hand in a real browser at phone and desktop sizes.
