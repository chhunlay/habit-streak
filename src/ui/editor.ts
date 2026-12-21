import { COLORS, esc, safeColor } from '../html';
import type { Habit } from '../types';

export interface EditorResult {
  name: string;
  color: string;
  /** Empty when the habit has no bad-day version. */
  minimum: string;
}

export interface EditorActions {
  onSave: (result: EditorResult) => void;
  onDelete: () => void;
  onMove: (step: -1 | 1) => void;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let actions: EditorActions | null = null;
let picked = COLORS[0];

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
  $('edit-only').hidden = !habit;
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

  // Save, delete, move, cancel
  $('editor-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = $<HTMLInputElement>('habit-name').value.trim();
    const minimum = $<HTMLInputElement>('habit-min').value.trim();
    if (!name) return;
    dialog.close();
    actions?.onSave({ name, color: picked, minimum });
  });
  $('delete-habit').addEventListener('click', () => {
    dialog.close();
    actions?.onDelete();
  });
  $('move-up').addEventListener('click', () => actions?.onMove(-1));
  $('move-down').addEventListener('click', () => actions?.onMove(1));
  $('cancel-edit').addEventListener('click', () => dialog.close());
}
