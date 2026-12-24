import { addDays, fromKey, startOfWeek, toKey } from './dates';
import { neutralFor, pausedFor } from './schedule';
import { dayLevels, quitStats, restDays } from './streaks';
import type { Habit } from './types';

const shift = (day: string, n: number) => toKey(addDays(fromKey(day), n));

export interface HabitYear {
  habit: Habit;
  /** Days done in the year; for a habit to quit, clean days. */
  count: number;
  /** What the rate is out of: due days, weeks with a goal, or days tracked. */
  done: number;
  due: number;
  /** done/due as a whole percent; null when nothing was due. */
  rate: number | null;
  /** Longest streak in the year, in days or (for a weekly goal) weeks. */
  best: number;
  unit: 'day' | 'week';
  slips: number;
  /** Days counted in each month, January first. */
  months: number[];
  /** Days done in the year (not for a habit to quit), for the active-days total. */
  doneDays: string[];
}

/** The longest run of back-to-back days in a sorted list. */
function longestRun(sorted: string[]): number {
  let best = 0;
  let run = 0;
  for (let i = 0; i < sorted.length; i++) {
    run = i && shift(sorted[i - 1], 1) === sorted[i] ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}

function byMonth(days: string[]): number[] {
  const months = Array<number>(12).fill(0);
  for (const d of days) months[Number(d.slice(5, 7)) - 1]++;
  return months;
}

const percent = (done: number, due: number) => (due ? Math.round((done / due) * 100) : null);

/**
 * One habit's numbers for a calendar year.
 *
 * A day only counts as due once it is over, or once it's done, so the
 * current day never lowers the rate. For a weekly goal, each week belongs to
 * the year its Sunday is in, and a week is due once it's over or its goal is met.
 *
 * @param {Habit} habit The habit.
 * @param {Set<string>} days Its done days (slips, for a habit to quit).
 * @param {number} year The calendar year, e.g. 2026.
 * @param {string} today Today's key.
 * @returns {HabitYear} Counts, rate, longest streak and days per month.
 */
export function yearHabit(habit: Habit, days: Set<string>, year: number, today: string): HabitYear {
  const jan1 = `${year}-01-01`;
  const dec31 = `${year}-12-31`;
  const added = toKey(new Date(habit.createdAt));
  const firstDone = [...days].sort()[0];
  const start = firstDone && firstDone < added ? firstDone : added;
  const from = start > jan1 ? start : jan1;
  const inYear = [...days].filter((d) => d >= jan1 && d <= dec31 && d <= today).sort();
  const empty: HabitYear = {
    habit, count: 0, done: 0, due: 0, rate: null, best: 0,
    unit: habit.perWeek ? 'week' : 'day', slips: 0, months: byMonth([]), doneDays: [],
  };
  if (from > dec31 || from > today) return empty;

  if (habit.kind === 'quit') {
    const yesterday = shift(today, -1);
    const to = yesterday < dec31 ? yesterday : dec31;
    const clean = [...quitStats(days, start, today).clean].filter((d) => d >= from && d <= to).sort();
    let due = 0;
    for (let d = from; d <= to; d = shift(d, 1)) due++;
    return {
      ...empty, count: clean.length, done: clean.length, due, rate: percent(clean.length, due),
      best: longestRun(clean), slips: inYear.length, months: byMonth(clean),
    };
  }

  if (habit.perWeek) {
    const paused = pausedFor(habit);
    let week = toKey(startOfWeek(fromKey(from)));
    if (week < jan1) week = shift(week, 7);
    const last = toKey(startOfWeek(fromKey(today < dec31 ? today : dec31)));
    let done = 0;
    let due = 0;
    let run = 0;
    let best = 0;
    for (; week <= last; week = shift(week, 7)) {
      const span = [...Array(7).keys()].map((i) => shift(week, i));
      if (span.every((d) => paused(d))) continue;
      const met = span.filter((d) => days.has(d)).length >= habit.perWeek;
      const over = span[6] < today;
      if (!met && !over) continue;
      due++;
      if (met) done++;
      run = met ? run + 1 : 0;
      best = Math.max(best, run);
    }
    return {
      ...empty, count: inYear.length, done, due, rate: percent(done, due), best,
      months: byMonth(inYear), doneDays: inYear,
    };
  }

  const off = neutralFor(habit);
  let due = 0;
  for (let d = from; d <= dec31 && d <= today; d = shift(d, 1)) {
    if (off(d)) continue;
    if (d < today || days.has(d)) due++;
  }
  const levels = dayLevels(days, restDays(days, today, off), off);
  let best = 0;
  for (const d of inYear) best = Math.max(best, levels.get(d)?.run ?? 0);
  const done = inYear.filter((d) => !off(d)).length;
  return {
    ...empty, count: inYear.length, done, due, rate: percent(done, due), best,
    months: byMonth(inYear), doneDays: inYear,
  };
}

export interface YearSummary {
  /** Check-ins across habits to build. */
  checkIns: number;
  /** Days with at least one check-in. */
  activeDays: number;
  months: number[];
  /** Month (0-11) with the most check-ins; null when there are none. */
  bestMonth: number | null;
}

/** Totals for the year across habits; habits to quit aren't check-ins, so they're left out. */
export function yearSummary(habits: HabitYear[]): YearSummary {
  const built = habits.filter((h) => h.habit.kind !== 'quit');
  const months = Array<number>(12).fill(0);
  for (const h of built) h.months.forEach((n, i) => (months[i] += n));
  const top = Math.max(0, ...months);
  return {
    checkIns: built.reduce((sum, h) => sum + h.count, 0),
    activeDays: new Set(built.flatMap((h) => h.doneDays)).size,
    months,
    bestMonth: top ? months.indexOf(top) : null,
  };
}

/** Years from the first habit or check-in to this one, newest first. */
export function yearsWithData(habits: Habit[], days: Map<string, Set<string>>, today: string): number[] {
  const now = Number(today.slice(0, 4));
  let first = now;
  for (const h of habits) first = Math.min(first, new Date(h.createdAt).getFullYear());
  for (const set of days.values()) for (const d of set) first = Math.min(first, Number(d.slice(0, 4)));
  return Array.from({ length: now - first + 1 }, (_, i) => now - i);
}
