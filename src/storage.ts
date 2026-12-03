import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { CheckIn, Habit, Settings } from './types';

// All saving and loading goes through this file, so a cloud backend
// can be added later without touching the screens.

interface StreaksDB extends DBSchema {
  habits: { key: string; value: Habit };
  checkins: { key: [string, string]; value: CheckIn };
  settings: { key: string; value: Settings };
}

export interface AppData {
  habits: Habit[];
  checkins: CheckIn[];
  settings: Settings;
}

const DEFAULT_SETTINGS: Settings = { theme: 'auto' };

let dbPromise: Promise<IDBPDatabase<StreaksDB>> | null = null;

function db(): Promise<IDBPDatabase<StreaksDB>> {
  dbPromise ??= openDB<StreaksDB>('habit-streaks', 1, {
    upgrade(d) {
      d.createObjectStore('habits', { keyPath: 'id' });
      d.createObjectStore('checkins', { keyPath: ['habitId', 'day'] });
      d.createObjectStore('settings');
    },
  });
  return dbPromise;
}

/** Load everything, deleted rows included; the caller filters them. */
export async function loadAll(): Promise<AppData> {
  const d = await db();
  const [habits, checkins, settings] = await Promise.all([
    d.getAll('habits'),
    d.getAll('checkins'),
    d.get('settings', 'app'),
  ]);
  return { habits, checkins, settings: { ...DEFAULT_SETTINGS, ...settings } };
}

export async function saveHabit(habit: Habit): Promise<void> {
  await (await db()).put('habits', habit);
}

export async function saveHabits(habits: Habit[]): Promise<void> {
  const tx = (await db()).transaction('habits', 'readwrite');
  await Promise.all([...habits.map((h) => tx.store.put(h)), tx.done]);
}

export async function setCheckIn(habitId: string, day: string, done: boolean): Promise<void> {
  const row: CheckIn = { habitId, day, updatedAt: Date.now() };
  if (!done) row.deleted = true;
  await (await db()).put('checkins', row);
}

export async function saveSettings(settings: Settings): Promise<void> {
  await (await db()).put('settings', settings, 'app');
}

/** Ask the browser not to clear our data when space runs low. */
export async function requestPersistence(): Promise<void> {
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Not supported: data is still saved, just without the guarantee
  }
}
