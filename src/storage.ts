import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { checkinKey, habitKey, isNewer } from './sync/merge';
import type { OutboxEntry, SyncSettings } from './sync/types';
import type { CheckIn, Habit, Settings } from './types';

// All saving and loading goes through this file, so a cloud backend
// can be added later without touching the screens.

interface StreaksDB extends DBSchema {
  habits: { key: string; value: Habit };
  checkins: { key: [string, string]; value: CheckIn };
  settings: { key: string; value: Settings | SyncSettings };
  /** Rows changed on this device and not yet sent to the sync backend */
  outbox: { key: string; value: OutboxEntry };
}

export interface AppData {
  habits: Habit[];
  checkins: CheckIn[];
  settings: Settings;
}

const DEFAULT_SETTINGS: Settings = { theme: 'auto', view: 'cards' };

let dbPromise: Promise<IDBPDatabase<StreaksDB>> | null = null;

function db(): Promise<IDBPDatabase<StreaksDB>> {
  dbPromise ??= openDB<StreaksDB>('habit-streaks', 2, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('habits', { keyPath: 'id' });
        d.createObjectStore('checkins', { keyPath: ['habitId', 'day'] });
        d.createObjectStore('settings');
      }
      if (oldVersion < 2) d.createObjectStore('outbox');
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
  return { habits, checkins, settings: { ...DEFAULT_SETTINGS, ...(settings as Settings | undefined) } };
}

// Every save also queues the row in the outbox, in the same transaction,
// so a change can't be saved without being sent later. updatedAt always moves
// past the stored copy, so a phone whose clock is behind still wins with a new edit.

const after = (stored: { updatedAt: number } | undefined, now: number) =>
  stored && stored.updatedAt >= now ? stored.updatedAt + 1 : now;

export async function saveHabit(habit: Habit): Promise<void> {
  await saveHabits([habit]);
}

export async function saveHabits(habits: Habit[]): Promise<void> {
  const tx = (await db()).transaction(['habits', 'outbox'], 'readwrite');
  for (const h of habits) {
    // Updates the caller's object too, so the screen's copy matches
    h.updatedAt = after(await tx.objectStore('habits').get(h.id), h.updatedAt);
    await tx.objectStore('habits').put(h);
    await tx.objectStore('outbox').put({ id: habitKey(h.id), habit: h }, habitKey(h.id));
  }
  await tx.done;
}

export async function setCheckIn(habitId: string, day: string, done: boolean): Promise<void> {
  await writeCheckIn(habitId, day, (stored) => ({ done, note: stored?.note, count: stored?.count }));
}

/** Save a count habit's amount for a day; the day is done once it reaches the target. */
export async function setCount(habitId: string, day: string, count: number, target: number): Promise<void> {
  await writeCheckIn(habitId, day, (stored) => ({ done: count >= target, note: stored?.note, count }));
}

/** Save a note on a day without changing whether it is done; an empty note removes it. */
export async function setNote(habitId: string, day: string, note: string): Promise<void> {
  await writeCheckIn(habitId, day, (stored) => ({
    done: !!stored && !stored.deleted,
    note: note || undefined,
    count: stored?.count,
  }));
}

/** Write one check-in row, built from the stored copy, and queue it for sync. */
async function writeCheckIn(
  habitId: string,
  day: string,
  next: (stored: CheckIn | undefined) => { done: boolean; note?: string; count?: number },
): Promise<void> {
  const id = checkinKey(habitId, day);
  const tx = (await db()).transaction(['checkins', 'outbox'], 'readwrite');
  const stored = await tx.objectStore('checkins').get([habitId, day]);
  const { done, note, count } = next(stored);
  const row: CheckIn = { habitId, day, updatedAt: after(stored, Date.now()) };
  if (!done) row.deleted = true;
  if (note) row.note = note;
  if (count) row.count = count;
  await tx.objectStore('checkins').put(row);
  await tx.objectStore('outbox').put({ id, checkin: row }, id);
  await tx.done;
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

// === Sync === //

export async function getOutbox(): Promise<OutboxEntry[]> {
  return (await db()).getAll('outbox');
}

/** Queue every habit and check-in, so a first sync sends data saved before sync was set up. */
export async function queueAll(): Promise<void> {
  const tx = (await db()).transaction(['habits', 'checkins', 'outbox'], 'readwrite');
  for (const h of await tx.objectStore('habits').getAll()) {
    await tx.objectStore('outbox').put({ id: habitKey(h.id), habit: h }, habitKey(h.id));
  }
  for (const c of await tx.objectStore('checkins').getAll()) {
    const id = checkinKey(c.habitId, c.day);
    await tx.objectStore('outbox').put({ id, checkin: c }, id);
  }
  await tx.done;
}

/** Remove sent entries, except those changed again while the request was out. */
export async function clearOutbox(sent: OutboxEntry[]): Promise<void> {
  const tx = (await db()).transaction('outbox', 'readwrite');
  for (const entry of sent) {
    const now = await tx.store.get(entry.id);
    const row = now?.habit ?? now?.checkin;
    if (row && row.updatedAt === (entry.habit ?? entry.checkin)?.updatedAt) await tx.store.delete(entry.id);
  }
  await tx.done;
}

/**
 * Store rows pulled from the sync backend where they are newer than ours.
 *
 * Parameters:
 * habits (Habit[]): Habits changed elsewhere.
 * checkins (CheckIn[]): Check-ins changed elsewhere.
 *
 * Returns:
 * { habits, checkins }: Only the rows that were written, for updating the screen.
 */
export async function applyRemote(
  habits: Habit[],
  checkins: CheckIn[],
): Promise<{ habits: Habit[]; checkins: CheckIn[] }> {
  const tx = (await db()).transaction(['habits', 'checkins'], 'readwrite');
  const applied = { habits: [] as Habit[], checkins: [] as CheckIn[] };
  for (const h of habits) {
    if (isNewer(await tx.objectStore('habits').get(h.id), h)) {
      await tx.objectStore('habits').put(h);
      applied.habits.push(h);
    }
  }
  for (const c of checkins) {
    if (isNewer(await tx.objectStore('checkins').get([c.habitId, c.day]), c)) {
      await tx.objectStore('checkins').put(c);
      applied.checkins.push(c);
    }
  }
  await tx.done;
  return applied;
}

/**
 * Restore rows from a backup file.
 *
 * Like a pull from the Sheet, the newer copy of a row wins, so a restore
 * never undoes a later change made on this device. Unlike a pull, the rows
 * written are queued for sync, so other devices get them too.
 *
 * @param {Habit[]} habits Habits from the backup.
 * @param {CheckIn[]} checkins Check-ins from the backup.
 * @returns {{ habits: Habit[]; checkins: CheckIn[] }} Only the rows that were written, for updating the screen.
 */
export async function importRows(
  habits: Habit[],
  checkins: CheckIn[],
): Promise<{ habits: Habit[]; checkins: CheckIn[] }> {
  const tx = (await db()).transaction(['habits', 'checkins', 'outbox'], 'readwrite');
  const applied = { habits: [] as Habit[], checkins: [] as CheckIn[] };
  for (const h of habits) {
    if (!isNewer(await tx.objectStore('habits').get(h.id), h)) continue;
    await tx.objectStore('habits').put(h);
    await tx.objectStore('outbox').put({ id: habitKey(h.id), habit: h }, habitKey(h.id));
    applied.habits.push(h);
  }
  for (const c of checkins) {
    if (!isNewer(await tx.objectStore('checkins').get([c.habitId, c.day]), c)) continue;
    const id = checkinKey(c.habitId, c.day);
    await tx.objectStore('checkins').put(c);
    await tx.objectStore('outbox').put({ id, checkin: c }, id);
    applied.checkins.push(c);
  }
  await tx.done;
  return applied;
}

export async function loadSyncSettings(): Promise<SyncSettings | null> {
  return ((await (await db()).get('settings', 'sync')) as SyncSettings | undefined) ?? null;
}

/** Save the sync settings; null forgets them (local data stays). */
export async function saveSyncSettings(settings: SyncSettings | null): Promise<void> {
  const d = await db();
  if (settings) await d.put('settings', settings, 'sync');
  else await d.delete('settings', 'sync');
}
