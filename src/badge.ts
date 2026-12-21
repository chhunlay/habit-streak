import { isScheduled, pausedFor } from './schedule';
import { weeklyStats } from './streaks';
import type { Habit } from './types';

// The number on the installed app's icon: habits still to do today.
// Only some browsers support it (installed apps on Chrome, Edge, and iOS 16.4+
// with notifications allowed); elsewhere this does nothing.

type BadgeNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export function updateBadge(left: number): void {
  const nav = navigator as BadgeNavigator;
  const request = left > 0 ? nav.setAppBadge?.(left) : nav.clearAppBadge?.();
  request?.catch(() => {
    // Not allowed here, e.g. the app isn't installed
  });
}

/** Whether a habit still needs doing today, so it adds to the badge. */
export function isLeftToday(habit: Habit, days: Set<string>, today: string): boolean {
  if (habit.kind === 'quit' || days.has(today)) return false;
  if (habit.perWeek) {
    const stats = weeklyStats(days, today, habit.perWeek, pausedFor(habit));
    return stats.thisWeek < stats.target;
  }
  return isScheduled(habit.schedule, today);
}
