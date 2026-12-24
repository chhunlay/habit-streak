import { MAX_FILE_BYTES } from '../limits';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

export interface BackupActions {
  /** Build the backup file's text. */
  makeFile: () => Promise<{ name: string; text: string }>;
  /** Restore from a file's text; returns the message to show. */
  restore: (text: string) => Promise<string>;
}

function say(message: string, bad = false): void {
  $('backup-status').textContent = message;
  $('backup-status').classList.toggle('bad', bad);
}

export function openBackup(): void {
  say('');
  $<HTMLDialogElement>('backup-dialog').showModal();
}

/** Wire the backup dialog once at startup. */
export function initBackup(actions: BackupActions): void {
  $('backup-download').addEventListener('click', async () => {
    try {
      const { name, text } = await actions.makeFile();
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      say(`Saved ${name}. Keep it somewhere safe, like Files, iCloud Drive or Google Drive.`);
    } catch {
      say('Couldn’t make the backup. Try again.', true);
    }
  });

  $<HTMLInputElement>('backup-file').addEventListener('change', async (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      say('That file is too big to be a Habit Streaks backup.', true);
      return;
    }
    try {
      const message = await actions.restore(await file.text());
      say(message, message.startsWith('This'));
    } catch {
      say('Couldn’t read that file. Try again.', true);
    }
  });

  $('backup-close').addEventListener('click', () => $<HTMLDialogElement>('backup-dialog').close());
}
