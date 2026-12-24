export interface Habit {
  id: string;
  name: string;
  color: string;
  /** The smallest version that still counts on a bad day, e.g. "1 page". */
  minimum?: string;
  /** Weekday digits the habit is due on, 0 = Sunday ("12345" = Mon-Fri); missing = every day. */
  schedule?: string;
  /** A weekly goal ("3 times a week") instead of a daily habit; 1-7. */
  perWeek?: number;
  /** Pause ranges "from..to" joined by ";", the last one open ("from..") while paused. */
  paused?: string;
  /** A count habit: the amount that makes a day done, e.g. 8. */
  target?: number;
  /** What the count is of, e.g. "glasses". */
  unit?: string;
  /** "quit": a habit to stop; its check-ins are the days you slipped. */
  kind?: 'quit';
  position: number;
  createdAt: number;
  updatedAt: number;
  /** Set when deleted; kept so other devices learn about the delete once sync exists. */
  deletedAt?: number;
}

/** One row per habit per day. `deleted` marks a day that was unmarked. */
export interface CheckIn {
  habitId: string;
  day: string;
  updatedAt: number;
  deleted?: boolean;
  /** A note on the day, kept whether or not the day is done. */
  note?: string;
  /** For a count habit: how much was done that day. */
  count?: number;
}

export type Theme = 'auto' | 'light' | 'dark';

export interface Settings {
  theme: Theme;
  /** Full cards, or one short row per habit. */
  view: 'cards' | 'list';
}
