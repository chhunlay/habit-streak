# Changelog

Changes to Habit Streaks are documented here, newest first.

## [Unreleased]

## 0.2.0 - 2026-12-06

### Added
- Sync with Google Sheets: a copy of your habits in your own Google Sheet, and the
  same habits on every device you connect. Free, set up once with the script in
  `apps-script/Code.gs` (steps in the README).
- Sync button in the header showing the state (synced, syncing, error) and a
  dialog to paste the script link and secret key, sync now or disconnect.
- Changes sync in the background: on start, 2 seconds after a change, every
  5 minutes, and when the device is back online. Offline changes wait and go
  out later; the latest change wins.

## 0.1.0 - 2026-12-03

### Added
- Habits: add, rename, recolour, reorder and delete, with Undo.
- Mark today per habit; tap a past day in the heatmap to change it.
- Current streak, best streak, last 30 days and total days.
- GitHub-style heatmap of the last 53 weeks, darker the deeper into a streak.
- 8 preset colours or any colour per habit; Auto / Light / Dark theme.
- Data saved on the device (IndexedDB).
