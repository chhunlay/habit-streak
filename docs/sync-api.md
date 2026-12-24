# Sync API

The contract between the app ([`src/sync/appsScript.ts`](../src/sync/appsScript.ts))
and the Apps Script web app ([`apps-script/Code.gs`](../apps-script/Code.gs)).
A different backend only has to answer the same way (`SyncBackend.sync()`).

## Endpoint

```
POST https://script.google.com/macros/s/<deployment-id>/exec
Content-Type: text/plain;charset=utf-8
```

`text/plain` keeps it a CORS "simple request": Apps Script can't answer a
preflight. Google answers through a redirect to `script.googleusercontent.com`,
which the browser follows. `GET` on the same link returns a short "sync is
running" text, to check a deployment works.

## Request

```json
{
  "key": "the SYNC_KEY",
  "cursor": 1766563200123,
  "habits": [{ "id": "m3x9k2", "name": "Read", "color": "#2da44e", "position": 0,
               "createdAt": 1766000000000, "updatedAt": 1766563000000 }],
  "checkins": [{ "habitId": "m3x9k2", "day": "2026-12-24", "updatedAt": 1766563000000 }]
}
```

| Field | Meaning |
|---|---|
| `key` | Must equal the script property `SYNC_KEY` |
| `cursor` | The `cursor` from the last successful reply; `0` the first time |
| `habits`, `checkins` | Rows changed on the device since then (its outbox). Fields: [architecture.md](architecture.md#data-model) |

## Reply

Success:

```json
{ "ok": true, "cursor": 1766563300456, "habits": [], "checkins": [] }
```

`habits` and `checkins` hold every row changed since the request's cursor, by
any device, plus the Sheet's copy of any row the device sent an older copy of.
The device keeps the new `cursor` for next time.

Failure: `{ "ok": false, "error": "<code>" }`

| Code | Cause | The app |
|---|---|---|
| `weak-key` | `SYNC_KEY` is missing or under 16 characters | Stops syncing, asks for a longer key |
| `bad-key` | Wrong key | Stops syncing until the key is changed |
| `bad-request` | Not JSON, missing fields, or over 5,000 rows | Retries later |
| `server` | Anything else went wrong in the script | Retries later |

The app adds three of its own: `offline`, `unreachable` (no answer, e.g. the
deployment's access isn't **Anyone**) and `bad-url` (the reply isn't this format).

## Rules

- **Newest wins:** a row is stored only if its `updatedAt` is greater than the
  Sheet's copy. On a tie the Sheet's copy stays.
- **Deletes are soft:** `deletedAt` on habits, `deleted: true` on check-ins.
- **`syncedAt`** is set by the script from its own clock and always goes up;
  it's the pull cursor and is never sent to the app.
- **Limits:** text over the app's limits, a malformed `day`, `color`,
  `schedule` or `kind`, or a missing `updatedAt` makes the script skip that row.
- **One at a time:** requests wait for a script lock (up to 20 s).

## Sheet layout

Each tab has a bold, frozen header row. Every cell is plain text, so
`2026-12-24` isn't turned into a date. New columns are only ever added at the
end, so a Sheet made by an older script keeps its data in place.

| Tab | Columns |
|---|---|
| `habits` | `id, name, color, position, createdAt, updatedAt, deletedAt, syncedAt, minimum, schedule, perWeek, paused, target, unit, kind` |
| `checkins` | `habitId, day, updatedAt, deleted, syncedAt, note, count` |
