import { addDays, fromKey, startOfWeek, toKey } from './dates';

/** Single missed days a habit may skip each calendar month without losing its streak. */
export const REST_DAYS_PER_MONTH = 2;

/** Streak lengths worth celebrating; after the last one, every further step of that size. */
export const MILESTONES = [7, 30, 100, 365, 1000];
/** The same for habits with a weekly goal, counted in weeks. */
export const WEEK_MILESTONES = [4, 12, 26, 52];

/**
 * A day that neither counts nor breaks a streak: not on the habit's
 * schedule, or inside a pause. Returns true for such a day.
 */
export type Neutral = (day: string) => boolean;

const never: Neutral = () => false;

/** The next milestone above a streak, and the one it last passed (0 if none). */
export function milestoneRange(current: number, list: number[] = MILESTONES): { prev: number; next: number } {
  const last = list[list.length - 1];
  if (current >= last) {
    const prev = Math.floor(current / last) * last;
    return { prev, next: prev + last };
  }
  const next = list.find((m) => m > current)!;
  const prev = [...list].reverse().find((m) => m <= current) ?? 0;
  return { prev, next };
}

/**
 * The milestone a change to the streak just reached, or null.
 *
 * Only a rise counts; when one change jumps over several (fixing an old day
 * can join two runs), the first one passed is returned.
 *
 * @param {number} before The current streak before the change.
 * @param {number} after The current streak after it.
 * @param {number[]} list The milestones, MILESTONES or WEEK_MILESTONES.
 * @returns {number | null} The milestone reached, or null.
 */
export function reachedMilestone(before: number, after: number, list: number[] = MILESTONES): number | null {
  if (after <= before) return null;
  const { next } = milestoneRange(before, list);
  return after >= next ? next : null;
}

export interface DayLevel {
  /** Position of the day in its run: 1 for the first day of a streak. */
  run: number;
  /** Heatmap shade 1-4. */
  level: 1 | 2 | 3 | 4;
}

export interface HabitStats {
  current: number;
  best: number;
  last30: number;
  /** Days in the last 30 the habit was due (30 for an every-day habit). */
  last30Of: number;
  total: number;
  /** Rest days still free this month. */
  restLeft: number;
  /** The last due day was missed and today isn't done: missing today ends the streak. */
  atRisk: boolean;
}

const levelFor = (run: number): DayLevel['level'] =>
  run >= 7 ? 4 : run >= 4 ? 3 : run >= 2 ? 2 : 1;

const shift = (day: string, n: number): string => toKey(addDays(fromKey(day), n));

const firstOf = (days: Set<string>): string | undefined => [...days].sort()[0];

/**
 * Find the missed days that count as rest days, so one slip doesn't reset a streak.
 *
 * Only due days are looked at: neutral days (off the schedule or paused) are
 * skipped over. A missed due day is a rest day when the due day before it is
 * done and the due day after it is done or not over yet (today or later).
 * Each calendar month allows REST_DAYS_PER_MONTH of them, used up in date
 * order; two missed due days in a row are never covered. Rest days are worked
 * out from the check-ins, never stored, so they need nothing in storage or sync.
 *
 * @param {Set<string>} days The habit's done days.
 * @param {string} today Today's key.
 * @param {Neutral} neutral Days that are not due.
 * @returns {Set<string>} The rest days, in date order.
 */
export function restDays(days: Set<string>, today: string, neutral: Neutral = never): Set<string> {
  const rest = new Set<string>();
  const first = firstOf(days);
  if (!first) return rest;

  // Due days (and done days) from the first check-in up to today
  const due: string[] = [];
  for (let d = first; d <= today; d = shift(d, 1)) if (days.has(d) || !neutral(d)) due.push(d);

  const used = new Map<string, number>();
  due.forEach((day, i) => {
    if (days.has(day) || day >= today) return;
    const before = due[i - 1];
    const after = due[i + 1];
    if (!before || !days.has(before)) return;
    if (after !== undefined && after < today && !days.has(after)) return;

    const month = day.slice(0, 7);
    const n = used.get(month) ?? 0;
    if (n >= REST_DAYS_PER_MONTH) return;
    used.set(month, n + 1);
    rest.add(day);
  });
  return rest;
}

/** Shade every done day by how deep into a streak it is (day 1, 2-3, 4-6, 7+); rest and neutral days carry the run. */
export function dayLevels(
  days: Set<string>,
  rest: Set<string> = new Set(),
  neutral: Neutral = never,
): Map<string, DayLevel> {
  const levels = new Map<string, DayLevel>();
  const first = firstOf(days);

  // Keys sort by date, so the day before is always handled first
  for (const day of [...days].sort()) {
    let before = shift(day, -1);
    while (before >= first! && !days.has(before) && (rest.has(before) || neutral(before))) before = shift(before, -1);
    const run = (levels.get(before)?.run ?? 0) + 1;
    levels.set(day, { run, level: levelFor(run) });
  }
  return levels;
}

/**
 * Count the done days in a row up to today; rest and neutral days keep the run going but don't add to it.
 *
 * If today is not done yet, the streak ending yesterday still counts,
 * so it only breaks once a whole day passes without a check-in.
 */
export function currentStreak(
  days: Set<string>,
  today: string,
  rest?: Set<string>,
  neutral: Neutral = never,
): number {
  const first = firstOf(days);
  if (!first) return 0;
  rest ??= restDays(days, today, neutral);

  let d = days.has(today) ? today : shift(today, -1);
  let count = 0;
  while (d >= first && (days.has(d) || rest.has(d) || neutral(d))) {
    if (days.has(d)) count++;
    d = shift(d, -1);
  }
  return count;
}

export function habitStats(days: Set<string>, today: string, neutral: Neutral = never): HabitStats {
  const rest = restDays(days, today, neutral);
  const levels = dayLevels(days, rest, neutral);
  const best = Math.max(0, ...[...levels.values()].map((l) => l.run));

  // Last 30 days, today included
  const from = shift(today, -29);
  const last30 = [...days].filter((d) => d >= from && d <= today).length;
  let last30Of = 0;
  for (let d = from; d <= today; d = shift(d, 1)) if (!neutral(d)) last30Of++;

  const month = today.slice(0, 7);
  const restUsed = [...rest].filter((d) => d.startsWith(month)).length;

  // The due day before today, looking back at most two weeks
  let prevDue = shift(today, -1);
  for (let i = 0; i < 14 && neutral(prevDue); i++) prevDue = shift(prevDue, -1);

  return {
    current: currentStreak(days, today, rest, neutral),
    best,
    last30,
    last30Of,
    total: days.size,
    restLeft: REST_DAYS_PER_MONTH - restUsed,
    atRisk: !days.has(today) && !neutral(today) && rest.has(prevDue),
  };
}

export interface WeeklyStats {
  /** Weeks in a row that met the goal; this week counts once it is met. */
  current: number;
  best: number;
  /** Done days this week (weeks start on Sunday). */
  thisWeek: number;
  /** Days needed this week: the goal, or fewer if a pause leaves fewer active days. */
  target: number;
  /** Active days still open this week, today included unless it's done. */
  daysLeft: number;
  /** Still short of the goal with only just enough days left. */
  atRisk: boolean;
  total: number;
}

/**
 * Streak stats for a habit with a weekly goal ("3 times a week").
 *
 * A week counts when its done days reach the goal. A pause lowers the goal to
 * the week's active days, and a week paused throughout is skipped. The
 * current week never breaks the streak while it is still running.
 *
 * @param {Set<string>} days The habit's done days.
 * @param {string} today Today's key.
 * @param {number} perWeek The weekly goal, 1-7.
 * @param {Neutral} paused Days inside a pause.
 * @returns {WeeklyStats} The weekly stats.
 */
export function weeklyStats(days: Set<string>, today: string, perWeek: number, paused: Neutral = never): WeeklyStats {
  const weekOf = (day: string) => toKey(startOfWeek(fromKey(day)));
  const thisWeek = weekOf(today);
  const weekDays = (start: string) => [...Array(7).keys()].map((i) => shift(start, i));
  const targetFor = (start: string) => Math.min(perWeek, weekDays(start).filter((d) => !paused(d)).length);
  const doneIn = (start: string) => weekDays(start).filter((d) => days.has(d)).length;

  let run = 0;
  let best = 0;
  const first = firstOf(days);
  if (first) {
    for (let w = weekOf(first); w <= thisWeek; w = shift(w, 7)) {
      const target = targetFor(w);
      if (target === 0) continue;
      if (doneIn(w) >= target) run++;
      else if (w !== thisWeek) run = 0;
      best = Math.max(best, run);
    }
  }

  const target = targetFor(thisWeek);
  const done = doneIn(thisWeek);
  const daysLeft = weekDays(thisWeek).filter((d) => !paused(d) && (d > today || (d === today && !days.has(d)))).length;
  const needed = Math.max(0, target - done);

  return {
    current: run,
    best,
    thisWeek: done,
    target,
    daysLeft,
    atRisk: needed > 0 && needed >= daysLeft,
    total: days.size,
  };
}

export interface QuitStats {
  /** Whole clean days since the last slip (or the start); today counts once it's over. */
  current: number;
  best: number;
  /** Slips in the last 30 days, today included. */
  slips30: number;
  /** Clean days from the start up to yesterday, for the heatmap. */
  clean: Set<string>;
}

const daysBetween = (from: string, to: string) => Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / 864e5);

/**
 * Stats for a habit to quit, where each check-in is a day you slipped.
 *
 * The clean run starts on the habit's first day, or the day after the last
 * slip, and counts whole days: 0 on the first day and on a slip day.
 *
 * @param {Set<string>} slips Days you slipped.
 * @param {string} start The day the habit was added.
 * @param {string} today Today's key.
 * @returns {QuitStats} Current and best clean runs, recent slips and the clean days.
 */
export function quitStats(slips: Set<string>, start: string, today: string): QuitStats {
  const sorted = [...slips].filter((d) => d <= today).sort();
  const begin = sorted[0] && sorted[0] < start ? sorted[0] : start;
  const last = sorted[sorted.length - 1];
  const current = Math.max(0, daysBetween(last ? shift(last, 1) : begin, today));

  let best = current;
  if (sorted.length) best = Math.max(best, daysBetween(begin, sorted[0]));
  for (let i = 1; i < sorted.length; i++) best = Math.max(best, daysBetween(sorted[i - 1], sorted[i]) - 1);

  const from = shift(today, -29);
  const clean = new Set<string>();
  for (let d = begin; d < today; d = shift(d, 1)) if (!slips.has(d)) clean.add(d);

  return { current, best, slips30: sorted.filter((d) => d >= from).length, clean };
}
