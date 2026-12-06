import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Habit } from '../src/types';

// A fresh database (and a fresh copy of the module's cached connection) per test
let storage: typeof import('../src/storage');
beforeEach(async () => {
  indexedDB = new IDBFactory();
  vi.resetModules();
  storage = await import('../src/storage');
});

const habit = (id: string, updatedAt: number, name = id): Habit => ({
  id,
  name,
  color: '#000000',
  position: 0,
  createdAt: 1,
  updatedAt,
});

describe('outbox', () => {
  it('records every saved habit and check-in', async () => {
    await storage.saveHabit(habit('a', 10));
    await storage.saveHabits([habit('b', 11)]);
    await storage.setCheckIn('a', '2026-12-06', true);

    const ids = (await storage.getOutbox()).map((e) => e.id).sort();
    expect(ids).toEqual(['c:a:2026-12-06', 'h:a', 'h:b']);
  });

  it('keeps an entry that changed again after it was sent', async () => {
    await storage.saveHabit(habit('a', 10));
    const sent = await storage.getOutbox();
    await storage.saveHabit(habit('a', 20, 'renamed'));

    await storage.clearOutbox(sent);
    const left = await storage.getOutbox();
    expect(left.map((e) => e.habit?.name)).toEqual(['renamed']);
  });

  it('removes an entry that did not change after it was sent', async () => {
    await storage.saveHabit(habit('a', 10));
    await storage.clearOutbox(await storage.getOutbox());
    expect(await storage.getOutbox()).toEqual([]);
  });
});

describe('applyRemote', () => {
  it('writes newer rows, skips older ones and never fills the outbox', async () => {
    await storage.saveHabit(habit('a', 10, 'local'));
    await storage.clearOutbox(await storage.getOutbox());

    const applied = await storage.applyRemote(
      [habit('a', 5, 'old remote'), habit('b', 7, 'new remote')],
      [{ habitId: 'b', day: '2026-12-06', updatedAt: 7 }],
    );

    expect(applied.habits.map((h) => h.name)).toEqual(['new remote']);
    expect(applied.checkins).toHaveLength(1);
    const data = await storage.loadAll();
    expect(data.habits.map((h) => h.name).sort()).toEqual(['local', 'new remote']);
    expect(data.checkins).toHaveLength(1);
    expect(await storage.getOutbox()).toEqual([]);
  });
});

describe('sync settings', () => {
  it('saves, loads and forgets them without touching the theme', async () => {
    await storage.saveSettings({ theme: 'dark' });
    await storage.saveSyncSettings({ url: 'u', key: 'k', cursor: 3 });
    expect(await storage.loadSyncSettings()).toEqual({ url: 'u', key: 'k', cursor: 3 });

    await storage.saveSyncSettings(null);
    expect(await storage.loadSyncSettings()).toBeNull();
    expect((await storage.loadAll()).settings.theme).toBe('dark');
  });
});
