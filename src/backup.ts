import { MAX_CHECKINS, MAX_ROWS, withinLimits } from './limits';
import type { CheckIn, Habit } from './types';

// A backup is one JSON file with every habit and check-in, deleted ones
// included, so a restore on another device knows about deletes too.

const APP = 'habit-streaks';
const VERSION = 1;
const DAY = /^\d{4}-\d\d-\d\d$/;
const NOT_A_BACKUP = "This file isn't a Habit Streaks backup.";

export interface Backup {
  app: typeof APP;
  version: number;
  exportedAt: string;
  habits: Habit[];
  checkins: CheckIn[];
}

export type ParsedBackup =
  | { ok: true; habits: Habit[]; checkins: CheckIn[]; skipped: number }
  | { ok: false; error: string };

export function makeBackup(habits: Habit[], checkins: CheckIn[], now = new Date()): Backup {
  return { app: APP, version: VERSION, exportedAt: now.toISOString(), habits, checkins };
}

export function backupFileName(today: string): string {
  return `habit-streaks-backup-${today}.json`;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const isText = (v: unknown) => typeof v === 'string';
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);

function isHabit(v: unknown): v is Habit {
  return (
    isObject(v) && isText(v.id) && isText(v.name) && isText(v.color) &&
    isNum(v.position) && isNum(v.createdAt) && isNum(v.updatedAt) && withinLimits(v)
  );
}

function isCheckIn(v: unknown): v is CheckIn {
  return (
    isObject(v) && isText(v.habitId) && isText(v.day) && DAY.test(v.day as string) && isNum(v.updatedAt) && withinLimits(v)
  );
}

/**
 * Read a backup file's text.
 *
 * Rows that don't have the fields the app needs are skipped and counted,
 * so one damaged row doesn't stop the rest from being restored.
 *
 * @param {string} text The file's contents.
 * @returns {ParsedBackup} The rows to restore, or a message to show.
 */
export function parseBackup(text: string): ParsedBackup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: NOT_A_BACKUP };
  }
  if (!isObject(data) || data.app !== APP || !Array.isArray(data.habits) || !Array.isArray(data.checkins)) {
    return { ok: false, error: NOT_A_BACKUP };
  }
  if (!isNum(data.version) || (data.version as number) > VERSION) {
    return { ok: false, error: 'This backup was made by a newer version of the app. Update the app, then try again.' };
  }
  if (data.habits.length > MAX_ROWS || data.checkins.length > MAX_CHECKINS) {
    return { ok: false, error: 'This backup is too big to be from this app.' };
  }
  const habits = data.habits.filter(isHabit);
  const checkins = data.checkins.filter(isCheckIn);
  const skipped = data.habits.length - habits.length + data.checkins.length - checkins.length;
  return { ok: true, habits, checkins, skipped };
}
