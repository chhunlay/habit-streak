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

describe('queueAll', () => {
  it('puts every habit and check-in in the outbox, e.g. data saved before sync existed', async () => {
    await storage.saveHabit(habit('a', 10));
    await storage.setCheckIn('a', '2026-12-01', true);
    await storage.setCheckIn('a', '2026-12-02', false);
    await storage.clearOutbox(await storage.getOutbox());

    await storage.queueAll();
    const ids = (await storage.getOutbox()).map((e) => e.id).sort();
    expect(ids).toEqual(['c:a:2026-12-01', 'c:a:2026-12-02', 'h:a']);
  });
});

describe('updatedAt', () => {
  it('always moves forward, even when the device clock is behind a pulled row', async () => {
    await storage.applyRemote([habit('a', 5_000)], [{ habitId: 'a', day: '2026-12-06', updatedAt: 5_000 }]);

    await storage.saveHabit(habit('a', 1_000, 'renamed'));
    await storage.setCheckIn('a', '2026-12-06', false);

    const data = await storage.loadAll();
    expect(data.habits[0].updatedAt).toBe(5_001);
    expect(data.checkins[0].updatedAt).toBeGreaterThan(5_000);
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
    await storage.saveSettings({ theme: 'dark', view: 'cards' });
    await storage.saveSyncSettings({ url: 'u', key: 'k', cursor: 3 });
    expect(await storage.loadSyncSettings()).toEqual({ url: 'u', key: 'k', cursor: 3 });

    await storage.saveSyncSettings(null);
    expect(await storage.loadSyncSettings()).toBeNull();
    expect((await storage.loadAll()).settings.theme).toBe('dark');
  });
});

describe('day notes', () => {
  const row = async (day: string) => (await storage.loadAll()).checkins.find((c) => c.day === day);

  it('keeps a note on a day that is not done', async () => {
    await storage.setNote('a', '2026-12-06', 'Sick in bed');
    expect(await row('2026-12-06')).toMatchObject({ note: 'Sick in bed', deleted: true });
  });

  it('keeps a note on a done day as done', async () => {
    await storage.setCheckIn('a', '2026-12-06', true);
    await storage.setNote('a', '2026-12-06', 'Felt great');
    const r = await row('2026-12-06');
    expect(r?.note).toBe('Felt great');
    expect(r?.deleted).toBeUndefined();
  });

  it('keeps the note when the day is marked or unmarked', async () => {
    await storage.setNote('a', '2026-12-06', 'Late start');
    await storage.setCheckIn('a', '2026-12-06', true);
    expect((await row('2026-12-06'))?.note).toBe('Late start');
    await storage.setCheckIn('a', '2026-12-06', false);
    expect((await row('2026-12-06'))?.note).toBe('Late start');
  });

  it('removes a note saved empty and queues it for sync', async () => {
    await storage.setNote('a', '2026-12-06', 'Oops');
    await storage.setNote('a', '2026-12-06', '');
    expect((await row('2026-12-06'))?.note).toBeUndefined();
    expect((await storage.getOutbox()).map((e) => e.id)).toEqual(['c:a:2026-12-06']);
  });
});

describe('restore from a backup', () => {
  it('adds new rows, keeps newer local ones and queues them for sync', async () => {
    await storage.saveHabit(habit('a', 50, 'local newer'));
    const sent = await storage.getOutbox();
    await storage.clearOutbox(sent);

    const applied = await storage.importRows(
      [habit('a', 20, 'backup older'), habit('b', 20, 'from backup')],
      [{ habitId: 'b', day: '2026-12-06', updatedAt: 20 }],
    );

    expect(applied.habits.map((h) => h.name)).toEqual(['from backup']);
    expect(applied.checkins).toHaveLength(1);
    const names = (await storage.loadAll()).habits.map((h) => h.name).sort();
    expect(names).toEqual(['from backup', 'local newer']);
    expect((await storage.getOutbox()).map((e) => e.id).sort()).toEqual(['c:b:2026-12-06', 'h:b']);
  });
});

describe('count habits', () => {
  const row = async (day: string) => (await storage.loadAll()).checkins.find((c) => c.day === day);

  it('keeps a partial count as not done', async () => {
    await storage.setCount('a', '2026-12-06', 3, 8);
    expect(await row('2026-12-06')).toMatchObject({ count: 3, deleted: true });
  });

  it('marks the day done once the count reaches the target', async () => {
    await storage.setCount('a', '2026-12-06', 8, 8);
    const r = await row('2026-12-06');
    expect(r?.count).toBe(8);
    expect(r?.deleted).toBeUndefined();
  });

  it('keeps the note and the count when either changes', async () => {
    await storage.setNote('a', '2026-12-06', 'Hot day');
    await storage.setCount('a', '2026-12-06', 5, 8);
    await storage.setNote('a', '2026-12-06', 'Very hot day');
    expect(await row('2026-12-06')).toMatchObject({ count: 5, note: 'Very hot day', deleted: true });
  });

  it('drops the count at zero', async () => {
    await storage.setCount('a', '2026-12-06', 2, 8);
    await storage.setCount('a', '2026-12-06', 0, 8);
    expect((await row('2026-12-06'))?.count).toBeUndefined();
  });
});

describe('view setting', () => {
  it('defaults to cards and remembers the list view', async () => {
    expect((await storage.loadAll()).settings.view).toBe('cards');
    await storage.saveSettings({ theme: 'auto', view: 'list' });
    expect((await storage.loadAll()).settings).toEqual({ theme: 'auto', view: 'list' });
  });
});
