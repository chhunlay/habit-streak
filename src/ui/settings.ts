import type { Theme } from '../types';

/** Apply the theme; "auto" follows the phone's light/dark setting. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  if (theme === 'auto') delete root.dataset.theme;
  else root.dataset.theme = theme;

  for (const b of document.querySelectorAll<HTMLElement>('#theme [data-theme-choice]')) {
    b.setAttribute('aria-pressed', String(b.dataset.themeChoice === theme));
  }

  // Match the phone's status bar to the header band
  const bg = getComputedStyle(document.querySelector('header') ?? document.body).backgroundColor;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
}
