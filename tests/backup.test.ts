import { describe, expect, it } from 'vitest';
import { backupFileName, makeBackup, parseBackup } from '../src/backup';
import type { CheckIn, Habit } from '../src/types';

const habit: Habit = { id: 'a', name: 'Read', color: '#2da44e', position: 0, createdAt: 1, updatedAt: 10, minimum: '1 page' };
const checkin: CheckIn = { habitId: 'a', day: '2026-12-06', updatedAt: 10, note: 'Good day' };

describe('backup file', () => {
  it('round-trips habits and check-ins', () => {
    const text = JSON.stringify(makeBackup([habit], [checkin], new Date('2026-12-21T10:00:00Z')));
    expect(parseBackup(text)).toEqual({ ok: true, habits: [habit], checkins: [checkin], skipped: 0 });
  });

  it('is named after the day it was made', () => {
    expect(backupFileName('2026-12-21')).toBe('habit-streaks-backup-2026-12-21.json');
  });

  it('refuses a file that is not a backup', () => {
    expect(parseBackup('hello')).toEqual({ ok: false, error: "This file isn't a Habit Streaks backup." });
    expect(parseBackup('{"app":"other","version":1,"habits":[],"checkins":[]}')).toMatchObject({ ok: false });
  });

  it('refuses a backup from a newer version of the app', () => {
    const text = JSON.stringify({ ...makeBackup([], []), version: 99 });
    expect(parseBackup(text)).toEqual({
      ok: false,
      error: 'This backup was made by a newer version of the app. Update the app, then try again.',
    });
  });

  it('skips broken rows and keeps the rest', () => {
    const text = JSON.stringify({
      ...makeBackup([habit], [checkin]),
      habits: [habit, { id: 5 }],
      checkins: [checkin, { habitId: 'a', day: 'yesterday', updatedAt: 1 }],
    });
    expect(parseBackup(text)).toEqual({ ok: true, habits: [habit], checkins: [checkin], skipped: 2 });
  });
});

describe('backup limits', () => {
  it('skips rows with text over the app limits or a bad colour', () => {
    const text = JSON.stringify({
      ...makeBackup([habit], [checkin]),
      habits: [habit, { ...habit, id: 'b', name: 'x'.repeat(61) }, { ...habit, id: 'c', color: 'red' }],
      checkins: [checkin, { ...checkin, day: '2026-12-07', note: 'x'.repeat(301) }],
    });
    expect(parseBackup(text)).toMatchObject({ ok: true, habits: [habit], checkins: [checkin], skipped: 3 });
  });

  it('refuses a file with too many rows', () => {
    const habits = Array.from({ length: 1001 }, (_, i) => ({ ...habit, id: `h${i}` }));
    expect(parseBackup(JSON.stringify({ ...makeBackup([], []), habits }))).toEqual({
      ok: false,
      error: 'This backup is too big to be from this app.',
    });
  });
});
