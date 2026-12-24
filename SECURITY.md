# Security policy

Habit Streaks keeps personal data (your habits, the days you did them, notes
and slips) on your device, and optionally in your own Google Sheet. This page
says how that data is protected, what you need to do, and how to report a problem.

## Supported versions

Only the latest release gets security fixes. The hosted app at
<https://chhunlay.github.io/habit-streak/> updates itself on the next open.
If you sync, also keep [`apps-script/Code.gs`](apps-script/Code.gs) at the
version in this repository (see the [changelog](CHANGELOG.md)).

## Reporting a vulnerability

Please **don't open a public issue**. Use GitHub's private reporting instead:
the repository's **Security** tab → **Report a vulnerability**. Include the
steps to reproduce, what an attacker could do, and the app version (shown in
[CHANGELOG.md](CHANGELOG.md)).

You can expect a first reply within 7 days. A confirmed problem is fixed in a
new release, and the changelog's **Security** section credits you unless you'd
rather stay anonymous.

## What could go wrong, and what stops it

| Threat | Protection |
|---|---|
| **Script injection (XSS)** through a habit name, note or unit that came from a backup file or the Sheet | Every piece of text goes through `esc()` before it's put into the page, and colours must match `#rrggbb` (`safeColor()`). As a second wall, the built page has a **Content Security Policy**: only the app's own script files run, so inline scripts, `onerror=` handlers and `javascript:` links are refused even if text got in as HTML. |
| **Data sent to someone else's server** by injected code | The policy's `connect-src` allows only the app itself, Google Fonts and `script.google.com` / `script.googleusercontent.com`. No referrer is sent. |
| **Strangers reading or writing your Sheet** through the sync link | The Apps Script web app must be public ("Anyone") for the app to reach it, so the **secret key is the lock**. The script refuses to run with a `SYNC_KEY` under 16 characters, compares keys in constant time, and answers a wrong key with `bad-key` and nothing else. |
| **Flooding or corrupting the Sheet** | The script takes at most 5,000 rows per request, keeps only known columns with the right types, and skips rows with oversized text or a malformed day, colour, weekday list or habit type. One sync runs at a time (`LockService`). |
| **A crafted backup file** | Restoring checks the file is a Habit Streaks backup, refuses files over 20 MB or with impossible row counts, and skips rows past the app's own limits ([`src/limits.ts`](src/limits.ts)). The newer copy of a row wins, so a restore can't undo later changes. |
| **A wrong or look-alike sync link** | The app only accepts `https://script.google.com/…/exec` links, and ignores replies that aren't in the sync script's exact format. |
| **Vulnerable dependencies** | The app ships one runtime package (`idb`). Deploys stop on any high or critical `npm audit` finding, and Dependabot opens weekly update pull requests. |

## Your part

- **Make `SYNC_KEY` long and random** (20+ characters) and don't reuse a
  password. Anyone with the link *and* the key can read and change your habits.
- **Keep the sync link and key private.** If you think someone has them, set a
  new `SYNC_KEY` in the script and type it into the app on each device.
- **Share the Sheet with care.** Anyone you share it with sees your habits and notes.
- **Backup files aren't encrypted.** Store them like any private document.

## Known limits

- **The key is stored in plain form** in the browser's IndexedDB on each
  device you connect. Anyone who can use that browser profile can read it.
- **No encryption at rest in the Sheet.** Your Sheet is protected by your
  Google account, not by the app.
- **The Apps Script link is public by design.** Without "Who has access:
  Anyone" the browser can't reach it; the key check is what keeps it private.
  There is no rate limit beyond Google's own Apps Script quotas, which is why a
  long key matters.
- **`style-src` allows inline styles**, needed for each habit's colour
  (`style="--c:#rrggbb"`). Colours are validated first, and styles can't run code.
- **The dev server (`npm run dev`) listens on your local network** so you can
  test on a phone over Wi-Fi. Only run it on networks you trust.
