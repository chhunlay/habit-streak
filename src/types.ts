export interface Habit {
  id: string;
  name: string;
  color: string;
  /** The smallest version that still counts on a bad day, e.g. "1 page". */
  minimum?: string;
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
}

export type Theme = 'auto' | 'light' | 'dark';

export interface Settings {
  theme: Theme;
}
