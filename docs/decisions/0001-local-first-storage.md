# 0001: Store everything on the device first

**Status:** Accepted · 2026

## Context
A habit tracker is used several times a day, often with a poor connection. It
holds personal data. We wanted no account, no server to run, and no cost.

## Decision
All data lives in the browser's IndexedDB (through `idb`). Every action saves
locally and updates the screen at once; sync, if any, happens afterwards from
an outbox written in the same transaction.

## Consequences
- Works offline and feels instant; nothing to host but static files.
- Private by default: without sync, no data leaves the device.
- Each browser has its own copy, and clearing browser data deletes it. Backup
  files and optional sync exist for that.
- Deletes must be soft (`deletedAt`, `deleted`) so other copies learn about them.

## Alternatives
- **A hosted database with accounts:** needs a server, sign-in and running
  costs, and holds everyone's data in one place.
- **`localStorage`:** synchronous, small, and no transactions.
