import { describe, expect, it } from 'vitest';
import { addDays, fromKey, startOfWeek, toKey } from '../src/dates';
import { currentStreak, dayLevels, habitStats, reachedMilestone, restDays } from '../src/streaks';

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

  it('survives one missed day while today is still open', () => {
    expect(currentStreak(set('2026-12-01'), '2026-12-03')).toBe(1);
  });

  it('is 0 once two days in a row were missed', () => {
    expect(currentStreak(set('2026-12-01'), '2026-12-04')).toBe(0);
  });

  it('continues across a month end', () => {
    expect(currentStreak(set('2026-11-29', '2026-11-30', '2026-12-01'), '2026-12-01')).toBe(3);
  });

  it('bridges a single missed day with a rest day', () => {
    expect(currentStreak(set('2026-11-28', '2026-11-30', '2026-12-01'), '2026-12-01')).toBe(3);
  });

  it('is reset by two missed days in a row', () => {
    expect(currentStreak(set('2026-11-27', '2026-11-30', '2026-12-01'), '2026-12-01')).toBe(2);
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

  it('carries the run across a rest day', () => {
    const levels = dayLevels(set('2026-11-01', '2026-11-02', '2026-11-04'), set('2026-11-03'));
    expect(levels.get('2026-11-04')).toEqual({ run: 3, level: 2 });
  });
});

describe('stats', () => {
  it('gives best streak, last 30 days and total', () => {
    const days = set('2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04', '2026-11-20', '2026-12-02', '2026-12-03');
    expect(habitStats(days, '2026-12-03')).toEqual({
      current: 2, best: 4, last30: 3, last30Of: 30, total: 7, restLeft: 2, atRisk: false,
    });
  });

  it('is all zero for a new habit', () => {
    expect(habitStats(new Set(), '2026-12-03')).toEqual({
      current: 0, best: 0, last30: 0, last30Of: 30, total: 0, restLeft: 2, atRisk: false,
    });
  });

  it('warns the day after a miss, until today is done', () => {
    const days = set('2026-12-01', '2026-12-02');
    expect(habitStats(days, '2026-12-04')).toMatchObject({ current: 2, restLeft: 1, atRisk: true });
    days.add('2026-12-04');
    expect(habitStats(days, '2026-12-04')).toMatchObject({ current: 3, restLeft: 1, atRisk: false });
  });

  it('counts a rest day in the best streak', () => {
    const days = set('2026-10-01', '2026-10-02', '2026-10-04', '2026-10-05');
    expect(habitStats(days, '2026-12-03').best).toBe(4);
  });
});

describe('rest days', () => {
  it('covers a single missed day between two done days', () => {
    expect([...restDays(set('2026-11-01', '2026-11-03'), '2026-12-01')]).toEqual(['2026-11-02']);
  });

  it('never covers two missed days in a row', () => {
    expect(restDays(set('2026-11-01', '2026-11-04'), '2026-12-01').size).toBe(0);
  });

  it('covers yesterday while today is still open', () => {
    expect([...restDays(set('2026-12-01'), '2026-12-03')]).toEqual(['2026-12-02']);
  });

  it('allows 2 a month, then the streak breaks', () => {
    const days = set('2026-11-01', '2026-11-03', '2026-11-05', '2026-11-07');
    expect([...restDays(days, '2026-12-01')]).toEqual(['2026-11-02', '2026-11-04']);
  });

  it('starts a new allowance each month', () => {
    const days = set('2026-11-27', '2026-11-29', '2026-12-01', '2026-12-03');
    expect([...restDays(days, '2026-12-03')]).toEqual(['2026-11-28', '2026-11-30', '2026-12-02']);
  });
});

describe('milestones', () => {
  it('celebrates when a check-in reaches a milestone', () => {
    expect(reachedMilestone(6, 7)).toBe(7);
    expect(reachedMilestone(29, 30)).toBe(30);
    expect(reachedMilestone(99, 100)).toBe(100);
  });

  it('celebrates when fixing a past day jumps over a milestone', () => {
    expect(reachedMilestone(3, 9)).toBe(7);
  });

  it('stays quiet between milestones and when the streak drops', () => {
    expect(reachedMilestone(7, 8)).toBeNull();
    expect(reachedMilestone(7, 6)).toBeNull();
    expect(reachedMilestone(0, 1)).toBeNull();
  });

  it('keeps going every 1000 days after the last fixed milestone', () => {
    expect(reachedMilestone(999, 1000)).toBe(1000);
    expect(reachedMilestone(1999, 2000)).toBe(2000);
    expect(reachedMilestone(1500, 1501)).toBeNull();
  });
});
