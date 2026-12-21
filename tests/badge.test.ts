import { afterEach, describe, expect, it, vi } from 'vitest';
import { isLeftToday, updateBadge } from '../src/badge';
import type { Habit } from '../src/types';

const nav = navigator as unknown as Record<string, unknown>;

afterEach(() => {
  delete nav.setAppBadge;
  delete nav.clearAppBadge;
});

describe('app icon badge', () => {
  it('shows how many habits are left today', () => {
    nav.setAppBadge = vi.fn(() => Promise.resolve());
    nav.clearAppBadge = vi.fn(() => Promise.resolve());
    updateBadge(3);
    expect(nav.setAppBadge).toHaveBeenCalledWith(3);
  });

  it('clears the badge when everything is done', () => {
    nav.setAppBadge = vi.fn(() => Promise.resolve());
    nav.clearAppBadge = vi.fn(() => Promise.resolve());
    updateBadge(0);
    expect(nav.clearAppBadge).toHaveBeenCalled();
    expect(nav.setAppBadge).not.toHaveBeenCalled();
  });

  it('does nothing where badges are not supported', () => {
    expect(() => updateBadge(2)).not.toThrow();
  });

  it('ignores a refused badge', async () => {
    nav.setAppBadge = vi.fn(() => Promise.reject(new Error('not allowed')));
    updateBadge(1);
    await Promise.resolve();
  });
});

describe('habits left today', () => {
  const h = (extra: Partial<Habit>): Habit => ({ id: 'x', name: 'x', color: '#000', position: 0, createdAt: 0, updatedAt: 0, ...extra });
  const none = new Set<string>();
  // Monday 2026-12-21
  const today = '2026-12-21';

  it('counts a daily habit until it is done', () => {
    expect(isLeftToday(h({}), none, today)).toBe(true);
    expect(isLeftToday(h({}), new Set([today]), today)).toBe(false);
  });

  it('skips a habit not due today', () => {
    expect(isLeftToday(h({ schedule: '06' }), none, today)).toBe(false);
  });

  it('skips a weekly goal already met this week', () => {
    expect(isLeftToday(h({ perWeek: 1 }), new Set(['2026-12-20']), today)).toBe(false);
    expect(isLeftToday(h({ perWeek: 2 }), new Set(['2026-12-20']), today)).toBe(true);
  });

  it('never counts a habit to quit', () => {
    expect(isLeftToday(h({ kind: 'quit' }), none, today)).toBe(false);
  });
});
