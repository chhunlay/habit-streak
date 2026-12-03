import { describe, expect, it } from 'vitest';
import { addDays, fromKey, startOfWeek, toKey } from '../src/dates';
import { currentStreak, dayLevels, habitStats } from '../src/streaks';

const set = (...days: string[]) => new Set(days);

describe('dates', () => {
  it('uses the local date, not UTC, for a late-evening time', () => {
    expect(toKey(new Date(2026, 11, 3, 23, 30))).toBe('2026-12-03');
  });

  it('adds days across a month and year end', () => {
    expect(toKey(addDays(fromKey('2026-12-31'), 1))).toBe('2027-01-01');
    expect(toKey(addDays(fromKey('2026-03-01'), -1))).toBe('2026-02-28');
  });

  it('starts the week on Sunday', () => {
    // 3 Dec 2026 is a Thursday
    expect(toKey(startOfWeek(fromKey('2026-12-03')))).toBe('2026-11-29');
  });
});

describe('current streak', () => {
  it('counts days in a row ending today', () => {
    expect(currentStreak(set('2026-12-01', '2026-12-02', '2026-12-03'), '2026-12-03')).toBe(3);
  });

  it('stays alive when today is not done yet', () => {
    expect(currentStreak(set('2026-12-01', '2026-12-02'), '2026-12-03')).toBe(2);
  });

  it('is 0 once a whole day was missed', () => {
    expect(currentStreak(set('2026-12-01'), '2026-12-03')).toBe(0);
  });

  it('continues across a month end', () => {
    expect(currentStreak(set('2026-11-29', '2026-11-30', '2026-12-01'), '2026-12-01')).toBe(3);
  });

  it('is reset by a gap', () => {
    expect(currentStreak(set('2026-11-28', '2026-11-30', '2026-12-01'), '2026-12-01')).toBe(2);
  });
});

describe('heatmap levels', () => {
  it('gets darker the deeper into a streak', () => {
    const days = [...Array(8).keys()].map((i) => toKey(addDays(fromKey('2026-11-01'), i)));
    const levels = dayLevels(new Set(days));
    expect(days.map((d) => levels.get(d)?.level)).toEqual([1, 2, 2, 3, 3, 3, 4, 4]);
  });

  it('starts again at level 1 after a gap', () => {
    const levels = dayLevels(set('2026-11-01', '2026-11-02', '2026-11-04'));
    expect(levels.get('2026-11-04')).toEqual({ run: 1, level: 1 });
  });
});

describe('stats', () => {
  it('gives best streak, last 30 days and total', () => {
    const days = set('2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-11-20', '2026-12-02', '2026-12-03');
    expect(habitStats(days, '2026-12-03')).toEqual({ current: 2, best: 4, last30: 3, total: 7 });
  });

  it('is all zero for a new habit', () => {
    expect(habitStats(new Set(), '2026-12-03')).toEqual({ current: 0, best: 0, last30: 0, total: 0 });
  });
});
