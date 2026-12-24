# 0003: No UI framework

**Status:** Accepted · 2026

## Context
The app has a handful of screens, is opened many times a day on phones, and is
maintained by one person.

## Decision
Plain TypeScript: screens are functions that return HTML strings, `main.ts`
re-renders the list after each change, and events are handled by delegation on
`data-*` attributes.

## Consequences
- Tiny and fast: one runtime dependency (`idb`), about 90 KB precached in total.
- Nothing to upgrade but the build tools.
- Every value put into HTML must go through `esc()` by hand, because there's no
  framework escaping it. The Content Security Policy
  ([0004](0004-csp-in-a-meta-tag.md)) is the safety net.
- Re-rendering the whole list resets scroll inside cards, handled by scrolling
  each heatmap back to the latest weeks.

## Alternatives
- **React, Vue, Svelte:** automatic escaping and components, at the cost of
  size, a build step for templates and regular upgrades.
