# Changelog

Changes to Habit Streaks are documented here, newest first.

## [Unreleased]

## 0.18.1 - 2026-12-24

### Added
- `SECURITY.md`: what could go wrong, what protects against it, what users
  should do, known limits, and how to report a problem privately.
- `CONTRIBUTING.md`: setup, branches, commits and the checklist every change needs.
- `docs/architecture.md`: modules, the full data model, streak rules, the
  sync flow, offline updates and what the tests cover.
- `docs/sync-api.md`: the sync request and reply, error codes, rules and Sheet layout.
- `docs/decisions/`: records of the big choices (local-first storage, Google
  Sheets sync, no UI framework, the security policy).

### Changed
- README: a Privacy and security section, links to the new docs, and an
  up-to-date roadmap. The file list and data tables moved to `docs/architecture.md`.

## 0.18.0 - 2026-12-24

### Security
- The built app now has a Content Security Policy: it runs only its own
  scripts and talks only to Google Fonts and the sync script, so injected
  scripts can't run or send data elsewhere. It also sends no referrer.
- The sync script refuses to sync until `SYNC_KEY` is at least 16
  characters, compares keys in constant time, rejects requests with more
  than 5,000 rows, and skips rows with oversized text or a malformed day,
  colour, schedule or type. **If you sync:** paste the new
  `apps-script/Code.gs`, deploy a new version, and if your key is shorter
  than 16 characters, set a longer `SYNC_KEY` and type it into the app.
- The app asks for a sync key of at least 16 characters.
- Restoring a backup skips rows with text longer than the app allows or a
  bad colour, and refuses files over 20 MB or with an impossible number of rows.
- Build tools: `glob` is pinned to a fixed version, clearing all `npm audit`
  warnings. Deploys now stop on high or critical audit findings, and
  Dependabot opens weekly update pull requests against `staging`.

## 0.17.0 - 2026-12-24

### Added
- Year in review: open **Review** and tap **Year in review** to see the
  year's check-ins, active days, best month, a bar per month, and each
  habit's rate and longest streak. Use the arrows for earlier years.
  **Save as picture** makes a 1080×1350 image to share (or downloads it
  where sharing isn't available).

## 0.16.0 - 2026-12-24

### Added
- List view: switch between **Cards** and **List** above your habits. The
  list shows one short row per habit, with its streak (or weekly progress,
  days clean or today's count) and today's button, so a daily check-in fits
  on one phone screen. The app remembers your choice.

## 0.15.0 - 2026-12-21

### Added
- App icon badge: when the app is installed, its icon shows how many habits
  are still left today, and clears once they're all done. Habits not due
  today, weekly goals already met and quit habits don't count. Works where
  the browser supports badges (Chrome and Edge, and iPhone or iPad on
  iOS 16.4+ with notifications allowed).

## 0.14.0 - 2026-12-21

### Added
- Quit habits: choose **Quit a habit** in the editor for something to stop,
  like smoking. Tap **I slipped today** only on a day you slip; the card
  shows the days clean, your best clean run and slips in the last 30 days,
  with clean days in the habit's colour and slips in black. Until you slip,
  the habit counts as done today, and the weekly review scores clean days.
- Google Sheets sync keeps the type in a new `kind` column of `habits`. If
  you sync, paste the new `apps-script/Code.gs` and deploy a new version.

## 0.13.0 - 2026-12-21

### Added
- Count habits: give a habit a daily amount, e.g. 8 glasses of water. The card
  shows a − 3/8 glasses + counter; the day is done when you reach the amount,
  and a partly done day shows lighter in the 7-day row. Tapping a past day
  fills it to the amount or clears it.
- Google Sheets sync keeps the amount in new `target` and `unit` columns of
  `habits` and a `count` column of `checkins`. If you sync, paste the new
  `apps-script/Code.gs` and deploy a new version.

## 0.12.0 - 2026-12-21

### Added
- Backup and restore: tap **Backup** to download a file with every habit,
  check-in and note, and restore it on this or any other device. Restoring
  adds to what's there and the newer change wins, so it never undoes later
  work. Restored rows also go to Google Sheets sync if it is set up.

## 0.11.2 - 2026-12-21

### Changed
- The README's sample Mon–Fri habit is now "Study Chinese".

## 0.11.1 - 2026-12-21

### Changed
- README screenshots show the new look, with a daily, a Mon–Fri and a
  3× a week habit, in light and dark.
- The roadmap lists everything added since 0.3.1.

## 0.11.0 - 2026-12-21

### Added
- Weekly review: tap **Review** in the header to see how this week is going
  against last week, overall and for each habit, with this week's notes.
- Best and hardest weekday for each daily habit, from the last 12 weeks
  (e.g. "Best day: Monday · Hardest: Saturday"); weekly goals show the days
  they're usually done on. Shown once there are about 3 weeks of history.
- Weekly goals count by pace in the overall number, so a goal of 3 isn't
  counted as missed on Monday.

## 0.10.0 - 2026-12-21

### Added
- Notes on a day: tap the speech bubble on a card to write a note for today or
  any of the last 14 days, done or not ("Too tired, skipped"). Days with a note
  get a dot in the 7-day row, and the heatmap shows the note on hover.
- Marking or unmarking a day keeps its note.
- Google Sheets sync keeps notes in a new `note` column of the `checkins` tab.
  If you sync, paste the new `apps-script/Code.gs` and deploy a new version.

## 0.9.0 - 2026-12-21

### Added
- Pause a habit from the editor when you travel or are ill. It moves to a
  "Paused" section, its streak is kept, and paused days never break it.
  Tap **Resume** to carry on; the habit is due again from that day.
- A paused weekly goal asks only for the days left in a partly paused week.

### Fixed
- Long messages squeezed the Undo button and wrapped short text onto several
  lines; the message now uses the screen's width.

## 0.8.0 - 2026-12-21

### Added
- Set days: a habit can be due only on some weekdays, e.g. Mon–Fri. Other days
  are faded on the card and never break the streak; rest days and the "don't
  miss twice" warning look past them.
- Weekly goals, e.g. "Gym 3× a week": the streak counts weeks (starting Sunday)
  that reach the goal, the card shows "2/3 this week", and it warns when only
  just enough days are left. Milestones are 4, 12, 26 and 52 weeks.
- Choose "Every day", "Set days" or "Per week" under "How often" in the editor.
- Google Sheets sync keeps the schedule and weekly goal in new `schedule`,
  `perWeek` and `paused` columns. If you sync, paste the new
  `apps-script/Code.gs` into your Sheet and deploy a new version.

### Changed
- "Last 30 days" counts only the days a habit was due, e.g. 18/21 for Mon–Fri.

## 0.7.0 - 2026-12-21

### Added
- Bad-day version: give a habit the smallest version that still counts, e.g.
  "Read 20 minutes" → at least "1 page". It shows on the card, and the
  "don't miss twice" warning says "even just 1 page counts today".
- Google Sheets sync keeps the bad-day version: the `habits` tab gets a new
  `minimum` column at the end. If you sync, paste the new `apps-script/Code.gs`
  into your Sheet and deploy a new version; until then the bad-day version
  stays on the device where you typed it.

### Fixed
- On phones, the "+ New habit" button was cut off at the right edge; it now
  gets its own full-width row when there isn't room.

## 0.6.0 - 2026-12-21

### Added
- Milestone celebration: when a streak reaches 7, 30, 100, 365 or 1000 days (and
  every 1000 after), a card with confetti in the habit's colour cheers you on.
  The confetti stays still when your phone is set to reduce motion.

## 0.5.0 - 2026-12-21

### Added
- Rest days: each habit gets 2 a month. A single missed day between two done days
  no longer resets the streak; it shows striped on the card and in the heatmap.
  Two missed days in a row still end the streak.
- "Don't miss twice" warning: the day after a miss, the card shows an orange
  reminder until today is marked.
- Each card shows how many rest days are left this month.

### Changed
- Current and best streaks now count across rest days, so some streaks are longer
  than before. Nothing new is saved: rest days are worked out from your check-ins.

## 0.4.1 - 2026-12-21

### Fixed
- In the row of the last 7 days, today's box no longer squeezes the word "Today"
  on narrow screens: it shows the weekday like the other days, with a dark border.

## 0.4.0 - 2026-12-21

### Changed
- New look: an orange header band with today's date and a big "done today" score,
  Space Grotesk and Inter fonts, and habit cards side by side on wide screens.
- Each card shows the current streak as a big number, with best streak, last 30 days
  and total beside it, and a full-width "Mark done today" button at the bottom.

### Added
- A row of the last 7 days on each card: tap a day to mark or unmark it.
- A milestone bar showing how many days are left to the next 7, 30, 100, 365 or
  1000-day streak.

## 0.3.1 - 2026-12-11

### Added
- MIT licence: anyone may use, change and share the app.
- The Google Sheet sync spec and plan now show their status (implemented in 0.2.0).

## 0.3.0 - 2026-12-11

### Added
- The app is online at https://chhunlay.github.io/habit-streak/, so you can open it
  on any phone. Every push to `main` tests, builds and publishes it with GitHub Actions.
- Add it to your Home Screen (iPhone, Android or computer): it opens full screen like
  a normal app, with its own icon.
- Works without internet: the app and its font are kept on the device, and new
  versions install themselves the next time you open it.

## 0.2.1 - 2026-12-06

### Fixed
- Habits and check-ins made before sync was set up now go to the Sheet when you
  connect; before, only changes made afterwards were sent.
- A wrong link or a script not shared with "Anyone" now says "Couldn't reach the
  script" instead of "No internet, will retry".
- Links from Google Workspace accounts (`/a/macros/<domain>/…/exec`) are accepted.
- An unexpected reply or a storage error shows an error instead of leaving the
  app on "Syncing…" with Sync now greyed out.
- A wrong secret key is remembered after a reload, so the app doesn't retry it.
- Saving or deleting from an editor left open no longer brings back a habit
  deleted on another device, and Undo no longer overwrites a change from another device.
- A device whose clock is behind can no longer stay out of step with the Sheet:
  edits always move forward in time, and the Sheet sends back its newer copy.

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
