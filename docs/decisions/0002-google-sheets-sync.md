# 0002: Sync through the user's own Google Sheet

**Status:** Accepted · 2026

## Context
People want the same habits on their phone and computer. We didn't want to run
a server or hold anyone's data.

## Decision
An Apps Script web app (`apps-script/Code.gs`), pasted by the user into their
own Google Sheet, stores rows and returns changes. The app sends only changed
rows and a cursor. The newest `updatedAt` wins, and the script's own increasing
`syncedAt` is the cursor, so wrong device clocks don't lose changes.

## Consequences
- Free, no server of ours, and the data stays in the user's Google account,
  where they can read and export it.
- About 5 minutes of setup, and a script to redeploy when the format changes.
- The web app link has to be public ("Anyone"), so a long secret key is the
  only lock (see [SECURITY.md](../../SECURITY.md)).
- Newest-wins can drop an edit made on two devices at almost the same moment;
  that's acceptable for habit data.
- Apps Script quotas and latency (a sync takes a second or two).

## Alternatives
- **Our own backend with Google sign-in:** easier for users, but needs hosting
  and holds their data. Still on the roadmap, behind the same `SyncBackend` interface.
- **CRDTs:** handle concurrent edits perfectly, but are far more than habit rows need.
