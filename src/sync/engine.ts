import type { CheckIn, Habit } from '../types';
import type { OutboxEntry, SyncBackend, SyncSettings, SyncState } from './types';

// Decides when to sync and runs one sync at a time: send the outbox, store
// what came back, clear what was sent. Storage and backend are passed in, so
// tests use in-memory fakes and a later Google sign-in backend fits as is.

export interface SyncStore {
  getOutbox(): Promise<OutboxEntry[]>;
  clearOutbox(sent: OutboxEntry[]): Promise<void>;
  /** Queue every local row, for a first sync */
  queueAll(): Promise<void>;
  applyRemote(habits: Habit[], checkins: CheckIn[]): Promise<{ habits: Habit[]; checkins: CheckIn[] }>;
  loadSyncSettings(): Promise<SyncSettings | null>;
  saveSyncSettings(settings: SyncSettings | null): Promise<void>;
}

export interface SyncEngineDeps {
  store: SyncStore;
  backendFor: (url: string) => SyncBackend;
  /** Rows written on this device from another one, for updating the screen */
  onApplied: (habits: Habit[], checkins: CheckIn[]) => void;
  onStatus: (state: SyncState, settings: SyncSettings | null) => void;
}

export const DEBOUNCE_MS = 2000;
export const INTERVAL_MS = 5 * 60_000;

export function createSyncEngine({ store, backendFor, onApplied, onStatus }: SyncEngineDeps) {
  let running: Promise<void> | null = null;
  let again = false;
  // Set by a wrong key or link: automatic syncs stop until the settings change
  let blocked = false;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let interval: ReturnType<typeof setInterval> | undefined;
  // Not set up (null): timers do nothing until connect()
  let setUp = true;

  const stops = (error: SyncSettings['lastError']) => error === 'weak-key' || error === 'bad-key' || error === 'bad-url';

  /** One sync; an unexpected error (a broken reply, IndexedDB) shows as an error, never as "Syncing…" forever. */
  async function once(): Promise<void> {
    try {
      await attempt();
    } catch {
      const settings = await store.loadSyncSettings().catch(() => null);
      if (!settings) return onStatus('error', { url: '', key: '', cursor: 0, lastError: 'server' });
      const failed: SyncSettings = { ...settings, lastError: 'server' };
      await store.saveSyncSettings(failed).catch(() => undefined);
      onStatus('error', failed);
    }
  }

  async function attempt(): Promise<void> {
    const settings = await store.loadSyncSettings();
    setUp = !!settings;
    if (!settings) {
      onStatus('off', null);
      return;
    }
    onStatus('syncing', settings);

    const outbox = await store.getOutbox();
    let res;
    try {
      res = await backendFor(settings.url).sync({
        key: settings.key,
        cursor: settings.cursor,
        habits: outbox.flatMap((e) => (e.habit ? [e.habit] : [])),
        checkins: outbox.flatMap((e) => (e.checkin ? [e.checkin] : [])),
      });
    } catch {
      res = { ok: false as const, error: 'server' as const };
    }

    // Disconnected or set up again while the request was out: drop the answer
    const current = await store.loadSyncSettings();
    if (!current || current.url !== settings.url || current.key !== settings.key) return;

    if (!res.ok) {
      if (stops(res.error)) blocked = true;
      const failed = { ...current, lastError: res.error };
      await store.saveSyncSettings(failed);
      onStatus('error', failed);
      return;
    }

    const applied = await store.applyRemote(res.habits, res.checkins);
    await store.clearOutbox(outbox);
    const { lastError: _, ...rest } = current;
    const synced: SyncSettings = { ...rest, cursor: res.cursor, lastSyncedAt: Date.now() };
    await store.saveSyncSettings(synced);
    if (applied.habits.length || applied.checkins.length) onApplied(applied.habits, applied.checkins);
    onStatus('synced', synced);
  }

  /** Run a sync; a call during a run queues exactly one more run after it. */
  function run(): Promise<void> {
    if (running) {
      again = true;
      return running;
    }
    running = (async () => {
      try {
        do {
          again = false;
          await once();
        } while (again);
      } finally {
        running = null;
      }
    })();
    return running;
  }

  const isVisible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
  const autoSync = () => setUp && !blocked;

  return {
    /** Report the state, sync once and keep syncing every 5 minutes while visible. */
    async start(): Promise<void> {
      clearInterval(interval);
      interval = setInterval(() => {
        if (autoSync() && isVisible()) void run();
      }, INTERVAL_MS);

      // A wrong key or link from before a reload still waits for the user
      const settings = await store.loadSyncSettings();
      if (settings && stops(settings.lastError)) {
        blocked = true;
        onStatus('error', settings);
        return;
      }
      await run();
    },

    /** Sync now, even after a wrong key or link (the user asked for it). */
    syncNow: run,

    /** Something changed locally: sync 2 s after the last change. */
    changed(): void {
      clearTimeout(debounce);
      debounce = setTimeout(() => {
        if (autoSync()) void run();
      }, DEBOUNCE_MS);
    },

    /** Save a new link and key and pull everything from the start. */
    async connect(url: string, key: string): Promise<void> {
      blocked = false;
      setUp = true;
      await store.saveSyncSettings({ url: url.trim(), key, cursor: 0 });
      await store.queueAll();
      await run();
    },

    /** Forget the link, key and cursor; the habits on this device stay. */
    async disconnect(): Promise<void> {
      blocked = false;
      setUp = false;
      await store.saveSyncSettings(null);
      onStatus('off', null);
    },
  };
}

export type SyncEngine = ReturnType<typeof createSyncEngine>;
