import { addDays, fromKey, toKey } from './dates';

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
}

const levelFor = (run: number): DayLevel['level'] =>
  run >= 7 ? 4 : run >= 4 ? 3 : run >= 2 ? 2 : 1;

/** Shade every done day by how deep into a streak it is (day 1, 2-3, 4-6, 7+). */
export function dayLevels(days: Set<string>): Map<string, DayLevel> {
  const levels = new Map<string, DayLevel>();

  // Keys sort by date, so the day before is always handled first
  for (const day of [...days].sort()) {
    const prev = levels.get(toKey(addDays(fromKey(day), -1)));
    const run = (prev?.run ?? 0) + 1;
    levels.set(day, { run, level: levelFor(run) });
  }
  return levels;
}

/**
 * Count the done days in a row up to today.
 *
 * If today is not done yet, the streak ending yesterday still counts,
 * so it only breaks once a whole day passes without a check-in.
 */
export function currentStreak(days: Set<string>, today: string): number {
  let d = fromKey(today);
  if (!days.has(today)) d = addDays(d, -1);

  let count = 0;
  while (days.has(toKey(d))) {
    count++;
    d = addDays(d, -1);
  }
  return count;
}

export function habitStats(days: Set<string>, today: string): HabitStats {
  const levels = dayLevels(days);
  const best = Math.max(0, ...[...levels.values()].map((l) => l.run));

  // Last 30 days, today included
  const from = toKey(addDays(fromKey(today), -29));
  const last30 = [...days].filter((d) => d >= from && d <= today).length;

  return { current: currentStreak(days, today), best, last30, total: days.size };
}
