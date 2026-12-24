<div align="center">

# Habit Streaks

**Build habits that stick. See every day you showed up, in one heatmap per habit.**

[![Version](https://img.shields.io/github/package-json/v/chhunlay/habit-streak?label=version&color=blue)](CHANGELOG.md)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-5-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)
[![License](https://img.shields.io/github/license/chhunlay/habit-streak)](LICENSE)
[![Deploy](https://img.shields.io/github/actions/workflow/status/chhunlay/habit-streak/deploy.yml?branch=main&label=deploy)](https://github.com/chhunlay/habit-streak/actions/workflows/deploy.yml)

**[Open the app →](https://chhunlay.github.io/habit-streak/)**

[Open on your phone](#open-on-your-phone) · [Features](#features) · [How streaks work](#how-streaks-work) · [Sync](#sync-with-google-sheets) · [Privacy](#privacy) · [Roadmap](#roadmap) · [Development](#development) · [License](#license) · [Changelog](CHANGELOG.md)

</div>

Habit Streaks is a simple, fast habit tracker made for your phone. Add the habits you
care about, tap once a day to mark them done, and watch your streak grow on a
year-long heatmap, the same way developers watch their contribution graph fill up.

No account, no ads, no sign-up. Your data stays on your device.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/desktop-dark.png">
    <img src="docs/screenshots/desktop-light.png" alt="Habit Streaks with a daily, a Mon–Fri and a 3× a week habit, each with its streak, last 7 days and heatmap" width="640">
  </picture>
  &nbsp;
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/phone-dark.png">
    <img src="docs/screenshots/phone-light.png" alt="Habit Streaks on a phone" width="200">
  </picture>
</p>
<p align="center"><sub>Shown with sample habits. The screenshots follow your GitHub light or dark theme.</sub></p>

## Open on your phone

The app runs in any browser at **https://chhunlay.github.io/habit-streak/**, free.
Add it to your Home Screen and it opens like a normal app, full screen, and works
without internet.

| Phone | How to install |
|---|---|
| **iPhone / iPad** | Open the link in **Safari** → tap **Share** → **Add to Home Screen** → **Add** |
| **Android** | Open the link in **Chrome** → tap **⋮** → **Add to Home screen** → **Install** |
| **Computer** | In Chrome or Edge, click the **install** icon at the right of the address bar |

New versions install themselves: the app updates the next time you open it.

> Each browser keeps its own copy of your habits. To have the same habits on your
> phone and computer, turn on [Google Sheets sync](#sync-with-google-sheets).

## Features

| | |
|---|---|
| **One-tap check-in** | Mark a habit done for today with a single tap |
| **Year heatmap per habit** | 53 weeks at a glance; the colour deepens the longer your streak runs |
| **Bad-day version** | Give a habit a smallest version that still counts ("at least 1 page"), shown on its card for tired days |
| **Quit habits** | For things to stop, like smoking: tap only on a day you slip, and the big number shows the days clean |
| **Count habits** | "Drink 8 glasses" or "Read 20 pages": tap + during the day, and the day is done when you reach the amount |
| **Set days or a weekly goal** | Due only on some days ("Mon–Fri"), or a goal like "Gym 3× a week" whose streak counts weeks |
| **Pause a habit** | Travelling or sick? Pause it from the editor: it moves to a Paused section and its streak waits for you |
| **Notes on a day** | Tap the speech bubble to write why a day went well or why you missed it; days with a note get a dot |
| **Milestone celebration** | Confetti and a cheer when a streak reaches 7, 30, 100, 365 or 1000 days |
| **Weekly review** | Tap **Review**: this week against last week for every habit, your best and hardest weekday, and the week's notes |
| **Streak stats** | Current streak, best streak, last 30 days and total days for every habit |
| **Fix any day** | Forgot yesterday? Tap that day in the heatmap to mark it |
| **Your colours** | 8 ready-made colours or any colour you like, per habit |
| **Light and dark** | Follows your phone, or pick Light or Dark yourself |
| **Undo** | Every change can be undone in one tap |
| **App icon badge** | When the app is installed, its icon shows how many habits are still left today (Chrome, Edge, and iPhone with notifications allowed) |
| **List view** | Switch from **Cards** to **List** above your habits for one short row each, so a quick daily check-in fits on one screen |
| **Year in review** | In **Review**, tap **Year in review** for your check-ins, active days, best month and each habit's rate and longest streak, and save it as a picture to share |
| **Backup and restore** | Tap **Backup** to save everything to a file, and restore it on any device, e.g. a new phone. No account needed |
| **Google Sheets sync** | Optional: a copy in your own Google Sheet, and the same habits on your phone and computer |
| **Made for phones** | Large touch targets, swipe through the heatmap, fits any screen |
| **Install and use offline** | Add it to your Home Screen; it opens without internet and syncs when you are back online |

## How streaks work

| | |
|---|---|
| **Current streak** | Days in a row you've done the habit. If today isn't done yet, your streak is safe until midnight. |
| **Rest days** | Each habit gets 2 a month. A single missed day between two done days is covered (striped on the card), so one slip doesn't reset your streak. Two missed days in a row still end it. |
| **Don't miss twice** | The day after a miss, the card shows an orange warning until you mark today |
| **Set days** | Days a habit isn't due are faded and never break its streak |
| **Weekly goal** | The streak counts weeks (starting Sunday) that reach the goal; the card warns when only just enough days are left |
| **Paused days** | Don't count and never break the streak; resume and carry on where you left off |
| **Best streak** | Your longest run ever, rest days included |
| **Last 30 days** | How many of the past 30 days you showed up, e.g. 21/30 |
| **Heatmap shade** | Day 1 is light; day 7 and beyond is full colour |
| **Your time zone** | Days follow your phone's clock, so a late-night check-in counts for that day |

## Sync with Google Sheets

Optional and free. Your habits get a copy in **your own** Google Sheet, and every
device you connect shows the same habits. The app keeps working offline and
catches up when it's back online.

**Set it up once (about 5 minutes):**

1. Open [Google Sheets](https://sheets.google.com) and create a blank sheet, e.g. "Habit Streaks".
2. Click **Extensions → Apps Script**. Delete the code you see, paste everything from
   [`apps-script/Code.gs`](apps-script/Code.gs), and click **Save** (the disk icon).
3. Click **Project Settings** (the gear on the left) → **Add script property**.
   Property: `SYNC_KEY`, Value: a secret key you make up: long and random, at least 20 letters and numbers (the script refuses keys under 16 characters)
   (not a password you use anywhere else). Click **Save script properties**.
4. Click **Deploy → New deployment**. Click the gear next to "Select type" and pick **Web app**.
   Set **Execute as: Me** and **Who has access: Anyone**, then click **Deploy**.
5. Google asks for permission: click **Authorize access**, pick your account, then
   **Advanced → Go to (your project)** → **Allow**. This is your own script asking to edit your own Sheet.
6. Copy the **Web app URL** (it ends in `/exec`).
7. In Habit Streaks, tap **Sync** (the cloud button), paste the link and your secret key, and tap **Save**.

Do step 7 on each phone or computer. The Sheet gets two tabs, `habits` and `checkins`.

**Good to know**

| | |
|---|---|
| **Same habit changed on two devices** | The latest change wins |
| **Delete a habit** | It's removed everywhere; the Sheet keeps a row marked deleted |
| **Your secret key** | Without it, the script refuses to read or write anything. Keep the link and key private |
| **Updating from an older version?** | Paste the new [`apps-script/Code.gs`](apps-script/Code.gs) over the old code, then deploy a **New version** (next row). The `habits` tab gets new columns at the end (`minimum`, `schedule`, `perWeek`, `paused`, `target`, `unit`, `kind`); and the `checkins` tab gets `note` and `count` columns; your rows stay as they are |
| **Changed the script?** | Deploy → Manage deployments → edit → Version: **New version**, so the same link keeps working |
| **Stop syncing** | Sync → **Disconnect**. Your habits stay on the device |
| **"Couldn't reach the script"** | Check the link ends in `/exec` and the deployment's **Who has access** is **Anyone** |
| **Habits from before sync** | Sent to the Sheet the first time you tap **Save** in the Sync dialog |

## Privacy

Everything is stored on your device, in your browser's own storage. Without sync,
nothing leaves your device and there is no tracking. With sync on, your habits
also go to your own Google Sheet, and nowhere else. Clearing your browser data,
or deleting the app, removes the copy on that device.

## Roadmap

| | Status |
|---|---|
| Habits, check-in, streaks, year heatmap | ✅ Available |
| Custom colours, light and dark theme | ✅ Available |
| Backup and sync with your own Google Sheet | ✅ Available |
| Install to your Home Screen and use offline | ✅ Available |
| Hosted version you can open from any phone | ✅ Available |
| Rest days and the "don't miss twice" warning | ✅ Available |
| Bad-day version and milestone celebrations | ✅ Available |
| Set days, weekly goals and pausing a habit | ✅ Available |
| Notes on a day and a weekly review | ✅ Available |
| Sign in with Google, so anyone can sync without setup | Planned |

## Development

<details>
<summary>Run, test and build the app</summary>

Needs [Node.js](https://nodejs.org/) 22 or 24.

| Command | Does |
|---|---|
| `npm install` | Install the dependencies |
| `npm run dev` | Dev server on port 5173, also reachable from a phone on the same Wi-Fi |
| `npm test` | Streak, date, storage and sync tests (Vitest) |
| `npm run typecheck` | Type check only |
| `npm run build` | Type check + production build into `dist/` |
| `npm run preview` | Serve the production build |

**Deploy:** every push to `main` runs the tests, builds and publishes `dist/` to
GitHub Pages (`.github/workflows/deploy.yml`). One-time setup: repo **Settings →
Pages → Source: GitHub Actions**.

### How it works

```
Tap "Mark today" ──► screen updates ──► storage.ts ──► IndexedDB (on the device)
                                              │
                                              └──► outbox ──► sync/engine.ts ──► Apps Script ──► Google Sheet
```

All saving goes through `src/storage.ts`. Every save also queues the row in the
`outbox`; the sync engine sends it 2 s after the last change (and on start, every
5 minutes, when back online) and gets back the rows other devices changed.
The newest `updatedAt` wins. Backends implement one `SyncBackend.sync()` call,
so a Google sign-in backend can be added without changing the screens.

| Store | Key | Holds |
|---|---|---|
| `habits` | `id` | name, colour, position, created / updated / deleted time |
| `checkins` | `[habitId, day]` | one row per habit per day; `deleted` when unmarked |
| `settings` | `app`, `sync` | theme; sync link, key and cursor (device-only) |
| `outbox` | `h:<id>`, `c:<habitId>:<day>` | changed rows not yet sent |

Deletes are soft (`deletedAt`, `deleted`) so other devices learn about them.

### Files

| File | Job |
|---|---|
| `src/main.ts` | App state, actions, events, undo |
| `src/storage.ts` | IndexedDB load / save, outbox |
| `src/sync/engine.ts` | When to sync, one sync at a time, retries |
| `src/sync/appsScript.ts` | Talks to the Apps Script web app |
| `src/sync/merge.ts`, `types.ts` | Newest-wins rule, sync types |
| `src/ui/syncDialog.ts` | Sync button and dialog |
| `apps-script/Code.gs` | The script that runs in the user's Google Sheet |
| `src/streaks.ts` | Streak and heatmap maths |
| `src/dates.ts` | Local-date helpers |
| `src/html.ts` | Escaping, colour list |
| `src/ui/habitCard.ts` | Habit card |
| `src/ui/heatmap.ts` | Year heatmap grid |
| `src/ui/editor.ts` | Add / edit dialog |
| `src/ui/settings.ts` | Theme |
| `vite.config.ts` | Build, Home Screen manifest and offline service worker (`vite-plugin-pwa`) |
| `public/` | Favicon and app icons |
| `.github/workflows/deploy.yml` | Test, build and publish to GitHub Pages |
| `tests/*.test.ts` | Maths, storage, sync engine, backend, and `Code.gs` on a fake Sheet |

`.npmrc` sets `legacy-peer-deps`: npm 10 crashes resolving Vitest's optional peers.

</details>

## License

[MIT](LICENSE): free to use, copy, change and share, including in your own apps. Keep the copyright notice.
