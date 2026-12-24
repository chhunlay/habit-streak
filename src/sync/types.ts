import type { CheckIn, Habit } from '../types';

// The wire format between the app and a sync backend. A backend only has to
// implement `sync`, so a "Sign in with Google" backend can be added later.

/** unreachable: online, but the browser couldn't get an answer (wrong access setting, deleted deployment) */
export type SyncError = 'weak-key' | 'bad-key' | 'bad-url' | 'bad-request' | 'server' | 'offline' | 'unreachable';

/** Rows the device changed (its outbox), plus where its last pull ended. */
export interface SyncRequest {
  key: string;
  cursor: number;
  habits: Habit[];
  checkins: CheckIn[];
}

/** On success: every row changed since `cursor`, and the new cursor. */
export type SyncResponse =
  | { ok: true; cursor: number; habits: Habit[]; checkins: CheckIn[] }
  | { ok: false; error: SyncError };

export interface SyncBackend {
  sync(req: SyncRequest): Promise<SyncResponse>;
}

/** Device-only: never sent to the Sheet. */
export interface SyncSettings {
  url: string;
  key: string;
  cursor: number;
  lastSyncedAt?: number;
  lastError?: SyncError;
}

export type SyncState = 'off' | 'syncing' | 'synced' | 'error';

/** One changed row waiting to be sent; `id` comes from habitKey/checkinKey. */
export interface OutboxEntry {
  id: string;
  habit?: Habit;
  checkin?: CheckIn;
}
