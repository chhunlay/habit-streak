import { addDays, fromKey, toKey } from './dates';
import { currentStreak, MILESTONES, type Neutral, quitStats, WEEK_MILESTONES, weeklyStats } from './streaks';
import type { Habit } from './types';

// A habit's schedule is a string of weekday digits as Date.getDay() numbers
// them (0 = Sunday), e.g. "12345" for Mon-Fri; empty means every day.
// Pauses are "from..to" day ranges joined by ";", the last one open ("from..")
// while the habit is paused. Both are plain text so they sync as Sheet cells.

const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const KEY = /^\d{4}-\d\d-\d\d$/;

export interface Pause {
  from: string;
  /** Last paused day; missing while the pause is still on. */
  to?: string;
}

export function isScheduled(schedule: string | undefined, day: string): boolean {
  return !schedule || schedule.includes(String(fromKey(day).getDay()));
}

/** A short name for the schedule: "Every day", "Mon–Fri", "Weekends" or "Mon, Wed, Fri". */
export function scheduleLabel(schedule: string | undefined): string {
  const picked = [1, 2, 3, 4, 5, 6, 0].filter((d) => !schedule || schedule.includes(String(d)));
  const key = picked.join('');
  if (picked.length === 7) return 'Every day';
  if (key === '12345') return 'Mon–Fri';
  if (key === '60') return 'Weekends';
  return picked.map((d) => NAMES[d]).join(', ');
}

export function parsePauses(text: string | undefined): Pause[] {
  if (!text) return [];
  return text
    .split(';')
    .map((part) => {
      const [from, to] = part.split('..');
      return { from, to: KEY.test(to ?? '') ? to : undefined };
    })
    .filter((p) => KEY.test(p.from));
}

const formatPauses = (pauses: Pause[]): string => pauses.map((p) => `${p.from}..${p.to ?? ''}`).join(';');

export function isPausedOn(pauses: Pause[], day: string): boolean {
  return pauses.some((p) => day >= p.from && (!p.to || day <= p.to));
}

export function isPausedNow(text: string | undefined): boolean {
  const pauses = parsePauses(text);
  return pauses.length > 0 && !pauses[pauses.length - 1].to;
}

/** The day the current pause started, or null when not paused. */
export function pausedSince(text: string | undefined): string | null {
  const pauses = parsePauses(text);
  const last = pauses[pauses.length - 1];
  return last && !last.to ? last.from : null;
}

/** Start a pause today (nothing changes if one is already on). */
export function pause(text: string | undefined, today: string): string {
  const pauses = parsePauses(text);
  if (isPausedNow(text)) return formatPauses(pauses);
  return formatPauses([...pauses, { from: today }]);
}

/** End the current pause yesterday, so today counts again; a pause started today is dropped. */
export function resume(text: string | undefined, today: string): string {
  const pauses = parsePauses(text);
  const last = pauses[pauses.length - 1];
  if (!last || last.to) return formatPauses(pauses);
  const yesterday = toKey(addDays(fromKey(today), -1));
  if (yesterday < last.from) pauses.pop();
  else last.to = yesterday;
  return formatPauses(pauses);
}

/** Days that are not due for this habit: off its schedule or inside a pause. */
export function neutralFor(habit: Pick<Habit, 'schedule' | 'paused'>): Neutral {
  const pauses = parsePauses(habit.paused);
  return (day) => isPausedOn(pauses, day) || !isScheduled(habit.schedule, day);
}

/** Days inside a pause only (weekly goals have no schedule). */
export function pausedFor(habit: Pick<Habit, 'paused'>): Neutral {
  const pauses = parsePauses(habit.paused);
  return (day) => isPausedOn(pauses, day);
}

/**
 * The habit's current streak and the milestones it is measured against:
 * days for a daily habit, weeks for one with a weekly goal.
 */
export function streakOf(habit: Habit, days: Set<string>, today: string): { current: number; milestones: number[] } {
  if (habit.kind === 'quit') {
    return { current: quitStats(days, toKey(new Date(habit.createdAt)), today).current, milestones: MILESTONES };
  }
  if (habit.perWeek) return { current: weeklyStats(days, today, habit.perWeek, pausedFor(habit)).current, milestones: WEEK_MILESTONES };
  return { current: currentStreak(days, today, undefined, neutralFor(habit)), milestones: MILESTONES };
}
