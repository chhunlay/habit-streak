<div align="center">

# Habit Streaks

**A phone-first habit tracker with a GitHub-style streak heatmap for every habit.**

[![Version](https://img.shields.io/github/package-json/v/chhunlay/habit-streak?label=version&color=blue)](CHANGELOG.md)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![Vitest](https://img.shields.io/badge/Vitest-5-6E9F18?logo=vitest&logoColor=white)](https://vitest.dev/)

[Setup](#setup) · [Features](#features) · [How it works](#how-it-works) · [Roadmap](#roadmap) · [Changelog](CHANGELOG.md)

</div>

## Features

| Area | What you get |
|---|---|
| Habits | Add, rename, recolour, reorder and delete, with **Undo** |
| Check-in | **Mark today** per habit; tap any past day in the heatmap to fix it |
| Streaks | Current streak, best streak, last 30 days, total days |
| Heatmap | Last 53 weeks like GitHub; darker the deeper into a streak |
| Customize | 8 preset colours or any colour per habit; Auto / Light / Dark theme |
| Data | Saved on the device (IndexedDB), works without internet |

### Streak rules

| Rule | Behaviour |
|---|---|
| Current streak | Done days in a row up to today; stays alive until midnight if today is not done yet |
| Best streak | Longest run ever |
| Heatmap shade | Day 1 light → days 2–3 → days 4–6 → day 7+ full colour |
| Dates | Phone's local date, so a check-in at 11 pm stays on that day |

## Setup

Needs [Node.js](https://nodejs.org/) 22 or 24.

```bash
npm install
npm run dev        # opens on http://localhost:5173
```

### Open it on your phone (same Wi-Fi)

1. Run `npm run dev`; it prints a **Network** address like `http://192.168.0.10:5173`.
2. Type that address into your phone's browser.

Installing to the Home Screen and offline use need HTTPS; they come with the live version.

### Commands

| Command | Does |
|---|---|
| `npm run dev` | Dev server, also reachable from your phone |
| `npm test` | Runs the streak and date tests |
| `npm run typecheck` | Type check only |
| `npm run build` | Type check + production build into `dist/` |
| `npm run preview` | Serves the built `dist/` |

## How it works

```
Tap "Mark today" ──► screen updates ──► storage.ts ──► IndexedDB (on the device)
                                            │
                                            └── later: Supabase sync (cloud)
```

All saving goes through `src/storage.ts`, so the cloud backend can be added
without changing the screens.

### Data

| Store | Key | Holds |
|---|---|---|
| `habits` | `id` | name, colour, position, created / updated / deleted time |
| `checkins` | `[habitId, day]` | one row per habit per day; `deleted` when unmarked |
| `settings` | `app` | theme |

Deletes are soft (`deletedAt`, `deleted`) so other devices can learn about them once sync exists.

## Technical

| File | Job |
|---|---|
| `src/main.ts` | App state, actions, events, undo |
| `src/storage.ts` | IndexedDB load / save |
| `src/streaks.ts` | Streak and heatmap maths |
| `src/dates.ts` | Local-date helpers |
| `src/html.ts` | Escaping, colour list |
| `src/ui/habitCard.ts` | Habit card |
| `src/ui/heatmap.ts` | GitHub-style grid |
| `src/ui/editor.ts` | Add / edit dialog |
| `src/ui/settings.ts` | Theme |
| `tests/streaks.test.ts` | Tests for the maths |

`.npmrc` sets `legacy-peer-deps`: npm 10 crashes resolving Vitest's optional peers.

## Roadmap

| Phase | Status |
|---|---|
| 0. Setup | ✅ |
| 1. Habits and check-in | ✅ |
| 2. Heatmap and stats | ✅ |
| 3. Colours and theme | ✅ |
| 4. Install to Home Screen, offline (PWA) | Next |
| 5. Export / Import backup | |
| 6. Deploy to GitHub Pages | |
| 7. Supabase sync between devices | |
