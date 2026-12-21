import { COLORS, esc, safeColor } from '../html';
import { isPausedNow } from '../schedule';
import type { Habit } from '../types';

export interface EditorResult {
  name: string;
  color: string;
  /** Empty when the habit has no bad-day version. */
  minimum: string;
  /** Weekday digits for "Set days"; undefined for every day or a weekly goal. */
  schedule?: string;
  /** Times a week for a weekly goal; undefined otherwise. */
  perWeek?: number;
  /** Daily amount for a count habit (2-999); undefined for a yes/no habit. */
  target?: number;
  unit?: string;
  /** "quit" for a habit to stop; undefined for one to build. */
  kind?: 'quit';
}

type Freq = 'daily' | 'days' | 'weekly';

// Shown Monday first; the value is Date.getDay()'s number
const WEEKDAYS: [string, string][] = [['1', 'Mon'], ['2', 'Tue'], ['3', 'Wed'], ['4', 'Thu'], ['5', 'Fri'], ['6', 'Sat'], ['0', 'Sun']];
const FREQ_NOTES: Record<Freq, string> = {
  daily: 'Your streak counts every day.',
  days: 'Other days don’t count and never break your streak.',
  weekly: 'Your streak counts weeks that reach the goal. Weeks start on Sunday.',
};

export interface EditorActions {
  onSave: (result: EditorResult) => void;
  onDelete: () => void;
  /** Pause the habit, or resume it if it is paused. */
  onPause: () => void;
  onMove: (step: -1 | 1) => void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let actions: EditorActions | null = null;
let picked = COLORS[0];
let freq: Freq = 'daily';
let kind: 'build' | 'quit' = 'build';

const KIND_NOTES = {
  build: 'Something to do: tap it done each day.',
  quit: 'Something to stop, like smoking: tap only on a day you slip. Your streak counts the days in between.',
};

function paintKind(): void {
  for (const b of $('kind').querySelectorAll<HTMLElement>('[data-kind]')) {
    b.setAttribute('aria-pressed', String(b.dataset.kind === kind));
  }
  $('build-only').hidden = kind === 'quit';
  $('kind-note').textContent = KIND_NOTES[kind];
}
let dueDays = new Set<string>();

function paintFreq(): void {
  for (const b of $('freq').querySelectorAll<HTMLElement>('[data-freq]')) {
    b.setAttribute('aria-pressed', String(b.dataset.freq === freq));
  }
  $('weekdays').hidden = freq !== 'days';
  $('per-week-row').hidden = freq !== 'weekly';
  $('weekdays').innerHTML = WEEKDAYS.map(
    ([d, name]) => `<button type="button" data-wd="${d}" aria-pressed="${dueDays.has(d)}">${name}</button>`,
  ).join('');
  $('freq-note').textContent = FREQ_NOTES[freq];
}

function paintSwatches(): void {
  $('swatches').innerHTML = COLORS.map(
    (c) =>
      `<button type="button" class="swatch" style="background:${c}" data-color="${c}"` +
      ` aria-label="Colour ${esc(c)}" aria-pressed="${c === picked}"></button>`,
  ).join('');
  $<HTMLInputElement>('habit-color').value = picked;
}

/**
 * Open the add/edit dialog.
 *
 * @param {Habit | null} habit The habit to edit, or null to add a new one.
 * @param {string} defaultColor Colour picked first for a new habit.
 * @param {EditorActions} handlers Called on save, delete or move; the dialog closes itself.
 */
export function openEditor(habit: Habit | null, defaultColor: string, handlers: EditorActions): void {
  actions = handlers;
  picked = habit ? safeColor(habit.color) : defaultColor;

  $('editor-title').textContent = habit ? 'Edit habit' : 'New habit';
  $<HTMLInputElement>('habit-name').value = habit?.name ?? '';
  $<HTMLInputElement>('habit-min').value = habit?.minimum ?? '';
  $<HTMLInputElement>('habit-target').value = habit?.target ? String(habit.target) : '';
  $<HTMLInputElement>('habit-unit').value = habit?.unit ?? '';
  kind = habit?.kind === 'quit' ? 'quit' : 'build';
  paintKind();
  freq = habit?.perWeek ? 'weekly' : habit?.schedule ? 'days' : 'daily';
  dueDays = new Set((habit?.schedule ?? '12345').split(''));
  $<HTMLSelectElement>('per-week').value = String(habit?.perWeek ?? 3);
  paintFreq();
  $('edit-only').hidden = !habit;
  $('pause-habit').textContent = isPausedNow(habit?.paused) ? 'Resume' : 'Pause';
  paintSwatches();
  $<HTMLDialogElement>('editor').showModal();
}

/** Wire the dialog's buttons once at startup. */
export function initEditor(): void {
  const dialog = $<HTMLDialogElement>('editor');

  // Colour choice
  $('swatches').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-color]');
    if (!b) return;
    picked = b.dataset.color!;
    paintSwatches();
  });
  $<HTMLInputElement>('habit-color').addEventListener('input', (e) => {
    picked = (e.target as HTMLInputElement).value;
    for (const b of $('swatches').children) {
      b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.color === picked));
    }
  });

  // Build or quit
  $('kind').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-kind]');
    if (!b) return;
    kind = b.dataset.kind as 'build' | 'quit';
    paintKind();
  });

  // How often: every day, set days, or a weekly goal
  $('freq').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-freq]');
    if (!b) return;
    freq = b.dataset.freq as Freq;
    paintFreq();
  });
  $('weekdays').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-wd]');
    if (!b) return;
    const d = b.dataset.wd!;
    if (dueDays.has(d)) dueDays.delete(d);
    else dueDays.add(d);
    paintFreq();
  });

  // Save, delete, move, cancel
  $('editor-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $<HTMLInputElement>('habit-name').value.trim();
    const minimum = $<HTMLInputElement>('habit-min').value.trim();
    if (!name) return;
    dialog.close();
    // No days picked, or all seven, is the same as every day
    const schedule = freq === 'days' && dueDays.size > 0 && dueDays.size < 7 ? [...dueDays].sort().join('') : undefined;
    const perWeek = freq === 'weekly' ? Number($<HTMLSelectElement>('per-week').value) : undefined;
    // An amount below 2 is just a yes/no habit
    const amount = Math.min(999, Math.round(Number($<HTMLInputElement>('habit-target').value)));
    const target = amount >= 2 ? amount : undefined;
    const unit = (target && $<HTMLInputElement>('habit-unit').value.trim()) || undefined;
    // A habit to quit has no schedule, amount or bad-day version
    if (kind === 'quit') actions?.onSave({ name, color: picked, minimum: '', kind: 'quit' });
    else actions?.onSave({ name, color: picked, minimum, schedule, perWeek, target, unit });
  });
  $('delete-habit').addEventListener('click', () => {
    dialog.close();
    actions?.onDelete();
  });
  $('pause-habit').addEventListener('click', () => {
    dialog.close();
    actions?.onPause();
  });
  $('move-up').addEventListener('click', () => actions?.onMove(-1));
  $('move-down').addEventListener('click', () => actions?.onMove(1));
  $('cancel-edit').addEventListener('click', () => dialog.close());
}
