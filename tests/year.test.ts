import { describe, expect, it } from 'vitest';
import { fromKey } from '../src/dates';
import type { Habit } from '../src/types';
import { yearHabit, yearSummary, yearsWithData } from '../src/year';

const habit = (start: string, extra: Partial<Habit> = {}): Habit => ({
  id: 'a', name: 'Read', color: '#2da44e', position: 0, createdAt: fromKey(start).getTime(), updatedAt: 0, ...extra,
});
const range = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = fromKey(from); d <= fromKey(to); d.setDate(d.getDate() + 1)) out.push(d.toLocaleDateString('sv-SE'));
  return out;
};
const set = (...lists: string[][]) => new Set(lists.flat());

describe('year in review: daily habit', () => {
  it('counts done days, due days from the start, and the rate', () => {
    // Started Dec 1, today Dec 10 (not done yet): 9 days due, 6 done
    const y = yearHabit(habit('2026-12-01'), set(range('2026-12-01', '2026-12-06')), 2026, '2026-12-10');
    expect(y).toMatchObject({ count: 6, done: 6, due: 9, rate: 67, best: 6, unit: 'day' });
    expect(y.months[11]).toBe(6);
  });

  it('counts today once it is done', () => {
    const y = yearHabit(habit('2026-12-01'), set(range('2026-12-01', '2026-12-10')), 2026, '2026-12-10');
    expect(y).toMatchObject({ done: 10, due: 10, rate: 100 });
  });

  it('only counts days inside the year', () => {
    const days = set(range('2025-12-28', '2026-01-03'));
    const y = yearHabit(habit('2025-12-20'), days, 2026, '2026-01-05');
    expect(y).toMatchObject({ count: 3, due: 4, months: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  });

  it('skips days that are not due', () => {
    // Mon-Fri only; Dec 7-13 2026 is Mon-Sun, all weekdays done
    const y = yearHabit(habit('2026-12-07', { schedule: '12345' }), set(range('2026-12-07', '2026-12-11')), 2026, '2026-12-14');
    expect(y).toMatchObject({ done: 5, due: 5, rate: 100, best: 5 });
  });

  it('is empty for a year before the habit started', () => {
    expect(yearHabit(habit('2026-03-01'), set(), 2025, '2026-12-10')).toMatchObject({ count: 0, due: 0, rate: null });
  });
});

describe('year in review: weekly goal', () => {
  it('scores weeks with the goal met', () => {
    // Weeks start Sunday: Nov 29, Dec 6, Dec 13; goal 2 a week; today Wed Dec 16
    const days = set(['2026-11-30', '2026-12-01'], ['2026-12-07']);
    const y = yearHabit(habit('2026-11-29', { perWeek: 2 }), days, 2026, '2026-12-16');
    expect(y).toMatchObject({ count: 3, done: 1, due: 2, rate: 50, best: 1, unit: 'week' });
  });

  it('counts the current week once its goal is met', () => {
    const days = set(['2026-12-13', '2026-12-14']);
    expect(yearHabit(habit('2026-12-13', { perWeek: 2 }), days, 2026, '2026-12-16')).toMatchObject({ done: 1, due: 1 });
  });
});

describe('year in review: habit to quit', () => {
  it('counts clean days up to yesterday and slips', () => {
    // Started Dec 1, slip Dec 5, today Dec 11: clean Dec 1-4 and 6-10
    const y = yearHabit(habit('2026-12-01', { kind: 'quit' }), set(['2026-12-05']), 2026, '2026-12-11');
    expect(y).toMatchObject({ count: 9, done: 9, due: 10, rate: 90, best: 5, slips: 1, unit: 'day' });
  });
});

describe('year in review: summary', () => {
  it('adds up check-ins, active days and the best month', () => {
    const a = yearHabit(habit('2026-01-01'), set(range('2026-03-01', '2026-03-05'), ['2026-04-02']), 2026, '2026-12-10');
    const b = yearHabit({ ...habit('2026-01-01'), id: 'b' }, set(['2026-03-01', '2026-04-03']), 2026, '2026-12-10');
    const quit = yearHabit({ ...habit('2026-01-01', { kind: 'quit' }), id: 'q' }, set(), 2026, '2026-12-10');
    const s = yearSummary([a, b, quit]);
    expect(s).toMatchObject({ checkIns: 8, activeDays: 7, bestMonth: 2 });
    expect(s.months[2]).toBe(6);
    expect(s.months[3]).toBe(2);
  });

  it('has no best month with no check-ins', () => {
    expect(yearSummary([]).bestMonth).toBeNull();
  });

  it('lists the years that have data, newest first', () => {
    const days = new Map([['a', set(['2024-05-01'])]]);
    expect(yearsWithData([habit('2025-02-01')], days, '2026-12-10')).toEqual([2026, 2025, 2024]);
  });
});
