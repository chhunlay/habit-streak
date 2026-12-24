import { describe, expect, it } from 'vitest';
import type { SyncSettings } from '../src/sync/types';
import { describeStatus } from '../src/ui/syncDialog';

const now = new Date(2026, 11, 6, 9, 30).getTime();
const base: SyncSettings = { url: 'u', key: 'k', cursor: 1 };
const syncedAgo = (ms: number): SyncSettings => ({ ...base, lastSyncedAt: now - ms });

describe('describeStatus', () => {
  it('describes the states before and during a sync', () => {
    expect(describeStatus('off', null, now)).toBe('Not set up');
    expect(describeStatus('syncing', base, now)).toBe('Syncing…');
  });

  it('says how long ago the last sync was', () => {
    expect(describeStatus('synced', syncedAgo(30_000), now)).toBe('Last synced just now');
    expect(describeStatus('synced', syncedAgo(2 * 60_000), now)).toBe('Last synced 2 min ago');
    expect(describeStatus('synced', syncedAgo(59 * 60_000), now)).toBe('Last synced 59 min ago');
    expect(describeStatus('synced', syncedAgo(90 * 60_000), now)).toBe('Last synced at 08:00');
  });

  it('puts every error in plain words', () => {
    const err = (e: SyncSettings['lastError']) => describeStatus('error', { ...base, lastError: e }, now);
    expect(err('bad-key')).toBe('Wrong secret key');
    expect(err('bad-url')).toBe('That link isn’t the sync script. Check the setup steps.');
    expect(err('offline')).toBe('No internet, will retry');
    expect(err('unreachable')).toBe('Couldn’t reach the script. Check the link, and that “Who has access” is Anyone.');
    expect(err('server')).toBe('Google Sheets had a problem, will retry');
    expect(err('bad-request')).toBe('Google Sheets had a problem, will retry');
  });
});

describe('weak key', () => {
  it('tells the user to make the key in the script longer', () => {
    const text = describeStatus('error', { url: 'u', key: 'k', cursor: 0, lastError: 'weak-key' }, 0);
    expect(text).toBe('The key in the script is too short. Set SYNC_KEY to at least 16 characters.');
  });
});
