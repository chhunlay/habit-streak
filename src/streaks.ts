import { addDays, fromKey, toKey } from './dates';

/** Single missed days a habit may skip each calendar month without losing its streak. */
export const REST_DAYS_PER_MONTH = 2;

/** Streak lengths worth celebrating; after the last one, every further 1000 days. */
export const MILESTONES = [7, 30, 100, 365, 1000];

/** The next milestone above a streak, and the one it last passed (0 if none). */
export function milestoneRange(current: number): { prev: number; next: number } {
  const last = MILESTONES[MILESTONES.length - 1];
  if (current >= last) {
    const prev = Math.floor(current / 1000) * 1000;
    return { prev, next: prev + 1000 };
  }
  const next = MILESTONES.find((m) => m > current)!;
  const prev = [...MILESTONES].reverse().find((m) => m <= current) ?? 0;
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
 * @returns {number | null} The milestone reached, or null.
 */
export function reachedMilestone(before: number, after: number): number | null {
  if (after <= before) return null;
  const { next } = milestoneRange(before);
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
  total: number;
  /** Rest days still free this month. */
  restLeft: number;
  /** Yesterday was missed and today isn't done: missing today ends the streak. */
  atRisk: boolean;
}

const levelFor = (run: number): DayLevel['level'] =>
  run >= 7 ? 4 : run >= 4 ? 3 : run >= 2 ? 2 : 1;

const shift = (day: string, n: number): string => toKey(addDays(fromKey(day), n));

/**
 * Find the missed days that count as rest days, so one slip doesn't reset a streak.
 *
 * A missed day is a rest day when the day before it is done and the day after it
 * is done or is today (today is still open). Each calendar month allows
 * REST_DAYS_PER_MONTH of them, used up in date order; two missed days in a row
 * are never covered. Rest days are worked out from the check-ins, never stored,
 * so they need nothing new in storage or sync.
 *
 * @param {Set<string>} days The habit's done days.
 * @param {string} today Today's key.
 * @returns {Set<string>} The rest days, in date order.
 */
export function restDays(days: Set<string>, today: string): Set<string> {
  const rest = new Set<string>();
  const used = new Map<string, number>();

  for (const day of [...days].sort()) {
    const missed = shift(day, 1);
    const after = shift(day, 2);
    if (days.has(missed) || missed >= today) continue;
    if (!days.has(after) && after !== today) continue;

    const month = missed.slice(0, 7);
    const n = used.get(month) ?? 0;
    if (n >= REST_DAYS_PER_MONTH) continue;
    used.set(month, n + 1);
    rest.add(missed);
  }
  return rest;
}

/** Shade every done day by how deep into a streak it is (day 1, 2-3, 4-6, 7+); rest days carry the run. */
export function dayLevels(days: Set<string>, rest: Set<string> = new Set()): Map<string, DayLevel> {
  const levels = new Map<string, DayLevel>();

  // Keys sort by date, so the day before is always handled first
  for (const day of [...days].sort()) {
    let before = shift(day, -1);
    if (rest.has(before)) before = shift(before, -1);
    const run = (levels.get(before)?.run ?? 0) + 1;
    levels.set(day, { run, level: levelFor(run) });
  }
  return levels;
}

/**
 * Count the done days in a row up to today; rest days keep the run going but don't add to it.
 *
 * If today is not done yet, the streak ending yesterday still counts,
 * so it only breaks once a whole day passes without a check-in.
 */
export function currentStreak(days: Set<string>, today: string, rest = restDays(days, today)): number {
  let d = days.has(today) ? today : shift(today, -1);

  let count = 0;
  while (days.has(d) || rest.has(d)) {
    if (days.has(d)) count++;
    d = shift(d, -1);
  }
  return count;
}

export function habitStats(days: Set<string>, today: string): HabitStats {
  const rest = restDays(days, today);
  const levels = dayLevels(days, rest);
  const best = Math.max(0, ...[...levels.values()].map((l) => l.run));

  // Last 30 days, today included
  const from = shift(today, -29);
  const last30 = [...days].filter((d) => d >= from && d <= today).length;

  const month = today.slice(0, 7);
  const restUsed = [...rest].filter((d) => d.startsWith(month)).length;

  return {
    current: currentStreak(days, today, rest),
    best,
    last30,
    total: days.size,
    restLeft: REST_DAYS_PER_MONTH - restUsed,
    atRisk: !days.has(today) && rest.has(shift(today, -1)),
  };
}
