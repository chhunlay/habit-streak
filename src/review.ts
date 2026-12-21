import { addDays, fromKey, startOfWeek, toKey } from './dates';
import { neutralFor, pausedFor } from './schedule';
import type { Habit } from './types';

// Numbers for the weekly review. Weeks start on Sunday, like the heatmap.

const WEEKS_BACK = 12;
/** A weekday needs this many due days in the window before it can be called best or hardest. */
const MIN_DUE = 3;
/** Monday first, as people read a week; values are Date.getDay() numbers. */
const ORDER = [1, 2, 3, 4, 5, 6, 0];

export interface WeekScore {
  done: number;
  due: number;
}

export interface HabitReview {
  habit: Habit;
  thisWeek: WeekScore;
  /** This week judged by pace: a weekly goal is only due in step with the days gone by. */
  pace: WeekScore;
  lastWeek: WeekScore;
  /** Daily habits: weekdays (0 = Sunday) done most and least often; null without enough history. */
  days: { best: number; hardest: number } | null;
  /** Weekly goals: the weekdays it's usually done on. */
  usual: number[];
  /** This week's notes, newest first. */
  notes: { day: string; text: string }[];
}

const shift = (day: string, n: number) => toKey(addDays(fromKey(day), n));
const weekOf = (day: string) => toKey(startOfWeek(fromKey(day)));

/** The first day that counts: the day the habit was added, or an earlier check-in. */
function startOf(habit: Habit, days: Set<string>): string {
  const added = toKey(new Date(habit.createdAt));
  const first = [...days].sort()[0];
  return first && first < added ? first : added;
}

/**
 * How a habit did in one week.
 *
 * Daily habits: due days so far (up to today, from the day the habit was
 * added, not paused or off its schedule) and how many of those were done.
 * Weekly goals: the goal (lowered by a pause) and the done days, capped at it.
 *
 * @param {Habit} habit The habit.
 * @param {Set<string>} days Its done days.
 * @param {string} weekStart The Sunday the week starts on.
 * @param {string} today Today's key.
 * @returns {WeekScore} Done and due counts.
 */
export function weekScore(habit: Habit, days: Set<string>, weekStart: string, today: string): WeekScore {
  const start = startOf(habit, days);
  const week = [...Array(7).keys()].map((i) => shift(weekStart, i));

  // A habit to quit: every day so far is due, and a day without a slip is done
  if (habit.kind === 'quit') {
    const due = week.filter((d) => d >= start && d <= today);
    return { done: due.filter((d) => !days.has(d)).length, due: due.length };
  }

  if (habit.perWeek) {
    const paused = pausedFor(habit);
    const active = week.filter((d) => d >= start && !paused(d)).length;
    const due = Math.min(habit.perWeek, active);
    const done = week.filter((d) => days.has(d)).length;
    return { done: Math.min(done, due), due };
  }

  const off = neutralFor(habit);
  const due = week.filter((d) => d >= start && d <= today && !off(d));
  return { done: due.filter((d) => days.has(d)).length, due: due.length };
}

/**
 * Share of due days done on each weekday over the last 12 weeks, Monday first.
 *
 * Today only counts once it's done, so an open day doesn't look missed.
 */
export function weekdayRates(habit: Habit, days: Set<string>, today: string): { day: number; rate: number; due: number }[] {
  const off = neutralFor(habit);
  const from = [shift(today, -WEEKS_BACK * 7 + 1), startOf(habit, days)].sort()[1];
  const tally = new Map(ORDER.map((d) => [d, { done: 0, due: 0 }]));
  for (let d = from; d <= today; d = shift(d, 1)) {
    if (off(d) || (d === today && !days.has(d))) continue;
    const t = tally.get(fromKey(d).getDay())!;
    t.due++;
    if (days.has(d)) t.done++;
  }
  return ORDER.map((day) => {
    const t = tally.get(day)!;
    return { day, rate: t.due ? t.done / t.due : 0, due: t.due };
  });
}

/** The weekday done most often and the one done least; null when there's too little history or no difference. */
export function bestAndHardest(rates: { day: number; rate: number; due: number }[]): { best: number; hardest: number } | null {
  const known = rates.filter((r) => r.due >= MIN_DUE);
  if (known.length < 2) return null;
  const best = known.reduce((a, b) => (b.rate > a.rate ? b : a));
  const hardest = known.reduce((a, b) => (b.rate < a.rate ? b : a));
  return best.rate > hardest.rate ? { best: best.day, hardest: hardest.day } : null;
}

/** For a weekly goal: the (up to two) weekdays it's done on most, each at least twice in 12 weeks. */
export function usualDays(days: Set<string>, today: string): number[] {
  const from = shift(today, -WEEKS_BACK * 7 + 1);
  const count = new Map<number, number>();
  for (const d of days) if (d >= from && d <= today) count.set(fromKey(d).getDay(), (count.get(fromKey(d).getDay()) ?? 0) + 1);
  return ORDER.filter((d) => (count.get(d) ?? 0) >= 2)
    .sort((a, b) => count.get(b)! - count.get(a)! || ORDER.indexOf(a) - ORDER.indexOf(b))
    .slice(0, 2)
    .sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b));
}

export function reviewHabit(habit: Habit, days: Set<string>, notes: Map<string, string>, today: string): HabitReview {
  const thisStart = weekOf(today);
  const thisWeek = weekScore(habit, days, thisStart, today);

  // A goal of 3 on day 2 of 7 is on pace with 1 done
  let pace = thisWeek;
  if (habit.perWeek) {
    const elapsed = fromKey(today).getDay() + 1;
    const due = Math.min(thisWeek.due, Math.ceil((thisWeek.due * elapsed) / 7));
    pace = { done: Math.min(thisWeek.done, due), due };
  }

  return {
    habit,
    thisWeek,
    pace,
    lastWeek: weekScore(habit, days, shift(thisStart, -7), today),
    days: habit.perWeek || habit.kind === 'quit' ? null : bestAndHardest(weekdayRates(habit, days, today)),
    usual: habit.perWeek ? usualDays(days, today) : [],
    notes: [...notes]
      .filter(([day]) => day >= thisStart && day <= today)
      .sort(([a], [b]) => (a < b ? 1 : -1))
      .map(([day, text]) => ({ day, text })),
  };
}

/** All habits' scores added up, this week (by pace) and last. */
export function overall(reviews: HabitReview[]): { thisWeek: WeekScore; lastWeek: WeekScore } {
  const sum = (pick: (r: HabitReview) => WeekScore) =>
    reviews.reduce((acc, r) => ({ done: acc.done + pick(r).done, due: acc.due + pick(r).due }), { done: 0, due: 0 });
  return { thisWeek: sum((r) => r.pace), lastWeek: sum((r) => r.lastWeek) };
}
