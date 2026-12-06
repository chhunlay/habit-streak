import { describe, expect, it } from 'vitest';
import { checkinKey, habitKey, isNewer } from '../src/sync/merge';

describe('isNewer', () => {
  it('takes a remote row the device has never seen', () => {
    expect(isNewer(undefined, { updatedAt: 1 })).toBe(true);
  });

  it('takes a remote row changed later than the local one', () => {
    expect(isNewer({ updatedAt: 5 }, { updatedAt: 6 })).toBe(true);
  });

  it('ignores a remote row older than the local one', () => {
    expect(isNewer({ updatedAt: 6 }, { updatedAt: 5 })).toBe(false);
  });

  it('keeps the existing row on a tie', () => {
    expect(isNewer({ updatedAt: 5 }, { updatedAt: 5 })).toBe(false);
  });
});

describe('row keys', () => {
  it('prefixes habits and check-ins so they never collide', () => {
    expect(habitKey('a1')).toBe('h:a1');
    expect(checkinKey('a1', '2026-12-06')).toBe('c:a1:2026-12-06');
  });
});
