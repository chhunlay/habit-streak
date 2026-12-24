import { isScriptUrl } from '../sync/appsScript';
import type { SyncError, SyncSettings, SyncState } from '../sync/types';

export interface SyncDialogActions {
  onSave: (url: string, key: string) => void;
  onSyncNow: () => void;
  onDisconnect: () => void;
}

const ERRORS: Record<SyncError, string> = {
  'weak-key': 'The key in the script is too short. Set SYNC_KEY to at least 16 characters.',
  'bad-key': 'Wrong secret key',
  'bad-url': 'That link isn’t the sync script. Check the setup steps.',
  offline: 'No internet, will retry',
  unreachable: 'Couldn’t reach the script. Check the link, and that “Who has access” is Anyone.',
  server: 'Google Sheets had a problem, will retry',
  'bad-request': 'Google Sheets had a problem, will retry',
};

const pad = (n: number) => String(n).padStart(2, '0');

/** The status line shown in the dialog and as the header button's tooltip. */
export function describeStatus(state: SyncState, settings: SyncSettings | null, now: number): string {
  if (state === 'off' || !settings) return 'Not set up';
  if (state === 'syncing') return 'Syncing…';
  if (state === 'error') return ERRORS[settings.lastError ?? 'server'];
  if (!settings.lastSyncedAt) return 'Not synced yet';

  const minutes = Math.floor((now - settings.lastSyncedAt) / 60_000);
  if (minutes < 1) return 'Last synced just now';
  if (minutes < 60) return `Last synced ${minutes} min ago`;
  const t = new Date(settings.lastSyncedAt);
  return `Last synced at ${pad(t.getHours())}:${pad(t.getMinutes())}`;
}

const SHORT: Record<SyncState, string> = { off: 'Sync', syncing: 'Syncing', synced: 'Synced', error: 'Sync error' };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let current: { state: SyncState; settings: SyncSettings | null } = { state: 'off', settings: null };

/** Show the sync state on the header button and in the dialog. */
export function showSyncStatus(state: SyncState, settings: SyncSettings | null): void {
  current = { state, settings };
  const text = describeStatus(state, settings, Date.now());
  const button = $('sync');
  button.dataset.state = state;
  button.title = text;
  button.setAttribute('aria-label', `Sync: ${text}`);
  $('sync-label').textContent = SHORT[state];
  $('sync-status').textContent = text;
  $('sync-status').classList.toggle('bad', state === 'error');
  $('sync-disconnect').hidden = !settings;
  $<HTMLButtonElement>('sync-now').disabled = !settings || state === 'syncing';
}

/** Wire the header button and the dialog once at startup. */
export function initSyncDialog(actions: SyncDialogActions): void {
  const dialog = $<HTMLDialogElement>('sync-dialog');
  const url = $<HTMLInputElement>('sync-url');
  const key = $<HTMLInputElement>('sync-key');
  const hint = $('sync-hint');

  $('sync').addEventListener('click', () => {
    url.value = current.settings?.url ?? '';
    key.value = current.settings?.key ?? '';
    hint.textContent = '';
    showSyncStatus(current.state, current.settings); // refresh "N min ago"
    dialog.showModal();
  });

  $('sync-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!isScriptUrl(url.value)) {
      hint.textContent = 'Paste the Web app link that ends in /exec';
      url.focus();
      return;
    }
    if (!key.value.trim()) {
      hint.textContent = 'Type the secret key you set in the script';
      key.focus();
      return;
    }
    // The script refuses short keys too; saying so here saves a failed sync
    if (key.value.trim().length < 16) {
      hint.textContent = 'The key must be at least 16 characters. Use the same long key you set in the script.';
      key.focus();
      return;
    }
    hint.textContent = '';
    actions.onSave(url.value.trim(), key.value.trim());
  });
  $('sync-now').addEventListener('click', () => actions.onSyncNow());
  $('sync-disconnect').addEventListener('click', () => {
    url.value = '';
    key.value = '';
    actions.onDisconnect();
  });
  $('sync-close').addEventListener('click', () => dialog.close());
}
