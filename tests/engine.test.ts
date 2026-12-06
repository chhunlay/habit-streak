import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSyncEngine, type SyncStore } from '../src/sync/engine';
import { habitKey, isNewer } from '../src/sync/merge';
import type { OutboxEntry, SyncRequest, SyncResponse, SyncSettings, SyncState } from '../src/sync/types';
import type { CheckIn, Habit } from '../src/types';

const habit = (id: string, updatedAt: number, name = id): Habit => ({
  id,
  name,
  color: '#000000',
  position: 0,
  createdAt: 1,
  updatedAt,
});

/** In-memory stand-in for storage.ts with the same rules. */
function memoryStore(settings: SyncSettings | null = { url: 'u', key: 'k', cursor: 0 }) {
  const habits = new Map<string, Habit>();
  const outbox = new Map<string, OutboxEntry>();
  const state = { settings };
  const store: SyncStore = {
    getOutbox: async () => [...outbox.values()],
    clearOutbox: async (sent) => {
      for (const e of sent) {
        if (outbox.get(e.id)?.habit?.updatedAt === e.habit?.updatedAt) outbox.delete(e.id);
      }
    },
    applyRemote: async (hs: Habit[], cs: CheckIn[]) => {
      const applied = hs.filter((h) => isNewer(habits.get(h.id), h));
      for (const h of applied) habits.set(h.id, h);
      return { habits: applied, checkins: cs };
    },
    queueAll: async () => {
      for (const h of habits.values()) outbox.set(habitKey(h.id), { id: habitKey(h.id), habit: h });
    },
    loadSyncSettings: async () => state.settings,
    saveSyncSettings: async (s) => {
      state.settings = s;
    },
  };
  const saveLocal = (h: Habit) => {
    habits.set(h.id, h);
    outbox.set(habitKey(h.id), { id: habitKey(h.id), habit: h });
  };
  return { store, habits, outbox, state, saveLocal };
}

/** Backend that records requests and answers with `reply` (default: nothing new). */
function fakeBackend(reply?: (req: SyncRequest) => SyncResponse | Promise<SyncResponse>) {
  const requests: SyncRequest[] = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const backend = {
    async sync(req: SyncRequest): Promise<SyncResponse> {
      requests.push(req);
      maxInFlight = Math.max(maxInFlight, ++inFlight);
      try {
        await Promise.resolve();
        return reply ? await reply(req) : { ok: true, cursor: req.cursor + 1, habits: [], checkins: [] };
      } finally {
        inFlight--;
      }
    },
  };
  return { backend, requests, maxInFlight: () => maxInFlight };
}

function engineWith(mem: ReturnType<typeof memoryStore>, fake: ReturnType<typeof fakeBackend>) {
  const statuses: SyncState[] = [];
  const applied: Habit[][] = [];
  const engine = createSyncEngine({
    store: mem.store,
    backendFor: () => fake.backend,
    onApplied: (hs) => applied.push(hs),
    onStatus: (s) => statuses.push(s),
  });
  return { engine, statuses, applied };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 6, 9, 0));
});
afterEach(() => vi.useRealTimers());

describe('sync engine', () => {
  it('stays off and calls nothing before it is set up', async () => {
    const mem = memoryStore(null);
    const fake = fakeBackend();
    const { engine, statuses } = engineWith(mem, fake);

    await engine.start();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(statuses).toEqual(['off']);
    expect(fake.requests).toHaveLength(0);
  });

  it('sends the outbox with key and cursor, then clears it and saves the cursor', async () => {
    const mem = memoryStore({ url: 'u', key: 'secret', cursor: 4 });
    mem.saveLocal(habit('a', 10));
    const fake = fakeBackend(() => ({ ok: true, cursor: 12, habits: [], checkins: [] }));
    const { engine, statuses } = engineWith(mem, fake);

    await engine.start();
    expect(fake.requests[0]).toMatchObject({ key: 'secret', cursor: 4, habits: [habit('a', 10)] });
    expect(mem.outbox.size).toBe(0);
    expect(mem.state.settings).toMatchObject({ cursor: 12, lastSyncedAt: Date.now() });
    expect(mem.state.settings?.lastError).toBeUndefined();
    expect(statuses.at(-1)).toBe('synced');
  });

  it('keeps a row changed during the request and sends it in one more sync', async () => {
    const mem = memoryStore();
    mem.saveLocal(habit('a', 10));
    const fake = fakeBackend((req) => {
      if (req.cursor === 0) {
        mem.saveLocal(habit('a', 20, 'renamed'));
        engine.changed();
      }
      return { ok: true, cursor: req.cursor + 1, habits: [], checkins: [] };
    });
    const { engine } = engineWith(mem, fake);

    await engine.syncNow();
    await vi.advanceTimersByTimeAsync(2000);
    expect(fake.requests).toHaveLength(2);
    expect(fake.requests[1].habits.map((h) => h.name)).toEqual(['renamed']);
    expect(mem.outbox.size).toBe(0);
  });

  it('applies pulled rows and reports only those it wrote', async () => {
    const mem = memoryStore();
    mem.habits.set('a', habit('a', 50, 'local newer'));
    const fake = fakeBackend(() => ({
      ok: true,
      cursor: 3,
      habits: [habit('a', 40, 'remote older'), habit('b', 40, 'remote')],
      checkins: [],
    }));
    const { engine, applied } = engineWith(mem, fake);

    await engine.syncNow();
    expect(applied).toEqual([[habit('b', 40, 'remote')]]);
    expect(mem.habits.get('a')?.name).toBe('local newer');
  });

  it('keeps both sets of habits when a second device connects', async () => {
    const mem = memoryStore(null);
    mem.saveLocal(habit('phone', 10));
    const fake = fakeBackend((req) => ({
      ok: true,
      cursor: 7,
      habits: [habit('computer', 5), ...req.habits],
      checkins: [],
    }));
    const { engine } = engineWith(mem, fake);

    await engine.connect('u', 'k');
    expect(fake.requests[0]).toMatchObject({ cursor: 0, habits: [habit('phone', 10)] });
    expect([...mem.habits.keys()].sort()).toEqual(['computer', 'phone']);
  });

  it('keeps the outbox on a failure and retries on the next change', async () => {
    const mem = memoryStore();
    mem.saveLocal(habit('a', 10));
    let fail = true;
    const fake = fakeBackend(() =>
      fail ? { ok: false, error: 'offline' } : { ok: true, cursor: 1, habits: [], checkins: [] },
    );
    const { engine, statuses } = engineWith(mem, fake);

    await engine.syncNow();
    expect(mem.outbox.size).toBe(1);
    expect(statuses.at(-1)).toBe('error');
    expect(mem.state.settings?.lastError).toBe('offline');

    fail = false;
    engine.changed();
    await vi.advanceTimersByTimeAsync(2000);
    expect(fake.requests).toHaveLength(2);
    expect(mem.outbox.size).toBe(0);
  });

  it('stops retrying on a wrong key until Sync now or a new setup', async () => {
    const mem = memoryStore();
    const fake = fakeBackend(() => ({ ok: false, error: 'bad-key' }));
    const { engine } = engineWith(mem, fake);

    await engine.start();
    engine.changed();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(fake.requests).toHaveLength(1);

    await engine.syncNow();
    expect(fake.requests).toHaveLength(2);
  });

  it('syncs every 5 minutes while open', async () => {
    const mem = memoryStore();
    const fake = fakeBackend();
    const { engine } = engineWith(mem, fake);

    await engine.start();
    await vi.advanceTimersByTimeAsync(5 * 60_000);
    expect(fake.requests).toHaveLength(2);
  });

  it('waits 2 s after the last of several quick changes', async () => {
    const mem = memoryStore();
    const fake = fakeBackend();
    const { engine } = engineWith(mem, fake);

    engine.changed();
    await vi.advanceTimersByTimeAsync(1000);
    engine.changed();
    await vi.advanceTimersByTimeAsync(1999);
    expect(fake.requests).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(fake.requests).toHaveLength(1);
  });

  it('never runs two syncs at once', async () => {
    const mem = memoryStore();
    const fake = fakeBackend();
    const { engine } = engineWith(mem, fake);

    await Promise.all([engine.syncNow(), engine.syncNow(), engine.syncNow()]);
    expect(fake.maxInFlight()).toBe(1);
    expect(fake.requests).toHaveLength(2);
  });

  it('sends habits saved before sync was set up when connecting', async () => {
    const mem = memoryStore(null);
    mem.habits.set('old', habit('old', 3));
    const fake = fakeBackend();
    const { engine } = engineWith(mem, fake);

    await engine.connect('u', 'k');
    expect(fake.requests[0].habits).toEqual([habit('old', 3)]);
  });

  it('remembers a wrong key after a reload and waits for Sync now', async () => {
    const mem = memoryStore({ url: 'u', key: 'k', cursor: 0, lastError: 'bad-key' });
    const fake = fakeBackend();
    const { engine, statuses } = engineWith(mem, fake);

    await engine.start();
    engine.changed();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(fake.requests).toHaveLength(0);
    expect(statuses.at(-1)).toBe('error');

    await engine.syncNow();
    expect(fake.requests).toHaveLength(1);
  });

  it('reports an error instead of hanging on "Syncing" when saving fails', async () => {
    const mem = memoryStore();
    let broken = true;
    const applyRemote = mem.store.applyRemote;
    mem.store.applyRemote = async (...args) => {
      if (broken) throw new Error('IndexedDB failed');
      return applyRemote(...args);
    };
    const fake = fakeBackend();
    const { engine, statuses } = engineWith(mem, fake);

    await engine.syncNow();
    expect(statuses.at(-1)).toBe('error');
    expect(mem.state.settings?.lastError).toBe('server');

    broken = false;
    await engine.syncNow();
    expect(statuses.at(-1)).toBe('synced');
  });

  it('forgets the settings on disconnect', async () => {
    const mem = memoryStore();
    const fake = fakeBackend();
    const { engine, statuses } = engineWith(mem, fake);

    await engine.disconnect();
    expect(mem.state.settings).toBeNull();
    expect(statuses.at(-1)).toBe('off');
  });
});
