# Contributing

Thanks for helping. This page covers setting up, the branch and commit rules,
and what every change needs before it's merged.

## Set up

Needs [Node.js](https://nodejs.org/) 22 or 24.

```bash
git clone https://github.com/chhunlay/habit-streak.git
cd habit-streak
npm install
npm run dev        # http://localhost:5173, also on your Wi-Fi for phone testing
```

## Branches

| Branch | For |
|---|---|
| `main` | What's live. Every push deploys to GitHub Pages. |
| `staging` | The next release. All work branches start here and merge back here. |
| `feature/<name>`, `fix/<name>`, `docs/<name>` | One change each, from `staging`, merged into `staging` with `--no-ff` |

`staging` is merged into `main` to release.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`,
`docs:`, `test:`, `ci:`, `chore:`, `refactor:`. One commit per file, with a
message that says what changed in that file.

## Every change needs

- [ ] **Tests first** for any logic (`tests/*.test.ts`), including the edge
      cases: empty, huge, malformed, repeated, offline, and dates around
      midnight, month and year ends.
- [ ] `npm test`, `npm run typecheck` and `npm run build` pass, and `npm audit`
      shows no high or critical issue.
- [ ] **Checked in a real browser** at phone (390 px) and desktop width, light
      and dark.
- [ ] **Security:** all text into HTML goes through `esc()`, colours through
      `safeColor()`; anything read from a file, the Sheet or the network is
      validated; new outside connections are added to the policy in
      [`vite.config.ts`](vite.config.ts) on purpose. Ask "how could someone
      abuse this?" See [SECURITY.md](SECURITY.md).
- [ ] **Sync format changed?** Update [`apps-script/Code.gs`](apps-script/Code.gs)
      (new columns go **at the end**), its tests, [docs/sync-api.md](docs/sync-api.md),
      and tell users in the changelog to redeploy the script.
- [ ] **Version and changelog:** bump `version` in `package.json` (and the
      lockfile) and add a [CHANGELOG.md](CHANGELOG.md) entry, in
      [Keep a Changelog](https://keepachangelog.com/) style.
- [ ] **Docs** updated in the same change: README for users,
      [docs/](docs/) for developers, and a [decision record](docs/decisions/) for
      a big or hard-to-undo choice.

## Code style

- TypeScript in strict mode, no framework: plain DOM and template strings.
- Small modules with one job (see [docs/architecture.md](docs/architecture.md)).
  Pure logic (streaks, schedules, reviews) stays free of the DOM so it can be tested.
- Comments explain *why*. Write a doc comment for tricky rules and for
  functions other modules call.
- User-facing text is short and plain, and every action can be undone.
