import { describe, expect, it } from 'vitest';
import { fromKey } from '../src/dates';
import { bestAndHardest, overall, reviewHabit, usualDays, weekScore, weekdayRates } from '../src/review';
import type { Habit } from '../src/types';

const set = (...days: string[]) => new Set(days);
const created = (day: string) => fromKey(day).getTime();
const habit = (extra: Partial<Habit> = {}): Habit => ({
  id: 'a', name: 'Read', color: '#2da44e', position: 0, createdAt: created('2026-11-01'), updatedAt: 1, ...extra,
});
// Weeks start on Sunday; 2026-12-13 is a Sunday, today is Wednesday 2026-12-16
const TODAY = '2026-12-16';

describe('week score', () => {
  it('counts due days so far this week for a daily habit', () => {
    expect(weekScore(habit(), set('2026-12-13', '2026-12-15'), '2026-12-13', TODAY)).toEqual({ done: 2, due: 4 });
  });

  it('counts the whole of a past week', () => {
    expect(weekScore(habit(), set('2026-12-07'), '2026-12-06', TODAY)).toEqual({ done: 1, due: 7 });
  });

  it('counts only scheduled days, and a done day off the schedule does not push it over', () => {
    const h = habit({ schedule: '12345' });
    expect(weekScore(h, set('2026-12-06', '2026-12-07'), '2026-12-06', TODAY)).toEqual({ done: 1, due: 5 });
  });

  it('uses the goal for a weekly habit', () => {
    expect(weekScore(habit({ perWeek: 3 }), set('2026-12-07', '2026-12-09', '2026-12-10', '2026-12-11'), '2026-12-06', TODAY))
      .toEqual({ done: 3, due: 3 });
  });

  it('does not count days before the habit existed', () => {
    const h = habit({ createdAt: created('2026-12-15') });
    expect(weekScore(h, set('2026-12-15'), '2026-12-13', TODAY)).toEqual({ done: 1, due: 2 });
  });
});

describe('weekdays', () => {
  it('finds the best and hardest weekday over the last 12 weeks', () => {
    // Every day done except Saturdays, and one miss on each other day but Monday
    const missed = ['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-08'];
    const days = new Set<string>();
    for (let d = fromKey('2026-11-01'); d < fromKey(TODAY); d.setDate(d.getDate() + 1)) {
      const key = d.toLocaleDateString('sv-SE');
      if (d.getDay() !== 6 && !missed.includes(key)) days.add(key);
    }
    const result = bestAndHardest(weekdayRates(habit(), days, TODAY));
    expect(result).toEqual({ best: 1, hardest: 6 });
  });

  it('says nothing without enough history', () => {
    const h = habit({ createdAt: created('2026-12-10') });
    expect(bestAndHardest(weekdayRates(h, set('2026-12-14'), TODAY))).toBeNull();
  });

  it('names the usual days of a weekly habit', () => {
    const days = set('2026-11-30', '2026-12-02', '2026-12-07', '2026-12-09', '2026-12-14', '2026-12-05');
    expect(usualDays(days, TODAY)).toEqual([1, 3]);
  });
});

describe('review', () => {
  it("lists this week's notes, newest first", () => {
    const notes = new Map([['2026-12-14', 'Tired'], ['2026-12-16', 'Great'], ['2026-12-01', 'Old']]);
    expect(reviewHabit(habit(), set(), notes, TODAY).notes).toEqual([
      { day: '2026-12-16', text: 'Great' },
      { day: '2026-12-14', text: 'Tired' },
    ]);
  });

  it('judges a weekly goal by pace this week, so early days are not counted as missed', () => {
    // Wednesday is day 4 of 7: a goal of 3 is on pace with 2 done
    const r = reviewHabit(habit({ perWeek: 3 }), set('2026-12-13', '2026-12-15'), new Map(), TODAY);
    expect(r.thisWeek).toEqual({ done: 2, due: 3 });
    expect(r.pace).toEqual({ done: 2, due: 2 });
  });

  it('adds up all habits', () => {
    const a = reviewHabit(habit(), set('2026-12-13', '2026-12-14'), new Map(), TODAY);
    const b = reviewHabit(habit({ id: 'b', perWeek: 2 }), set('2026-12-15'), new Map(), TODAY);
    expect(overall([a, b]).thisWeek).toEqual({ done: 3, due: 6 });
  });
});
