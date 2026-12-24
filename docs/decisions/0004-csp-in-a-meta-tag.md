# 0004: Content Security Policy as a meta tag, build only

**Status:** Accepted · 2026-12-24

## Context
GitHub Pages serves static files and can't send custom HTTP headers, so a
`Content-Security-Policy` header isn't possible. The Vite dev server needs
inline scripts and a websocket for live reload.

## Decision
A small Vite plugin in `vite.config.ts` adds a `<meta http-equiv="Content-Security-Policy">`
tag, plus `<meta name="referrer" content="no-referrer">`, to the **production
build only**. Scripts may come only from the app (`script-src 'self'`);
connections only to the app, Google Fonts and the Apps Script domains.

## Consequences
- Injected inline scripts, event handlers and `javascript:` links are refused,
  and stolen data can't be sent to another site.
- A meta tag can't set `frame-ancestors`, `report-uri` or `sandbox`, so the
  page can still be framed elsewhere. It holds no secrets on screen worth
  clickjacking, and every action can be undone.
- Inline styles stay allowed for per-habit colours, which are validated first.
- The dev server runs without the policy, so check new outside connections
  with `npm run build && npm run preview` before release.

## Alternatives
- **Host on a service that sends headers** (Netlify, Cloudflare Pages): would
  allow the full policy; possible later without code changes.
- **Hash-based or nonce-based policy:** not needed, as the build has no inline scripts.
