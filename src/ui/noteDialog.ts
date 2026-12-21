import { addDays, formatDay, fromKey, toKey } from '../dates';
import { esc } from '../html';

const DAYS_BACK = 14;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let notes = new Map<string, string>();
let onSave: ((day: string, text: string) => void) | null = null;

/**
 * Open the note dialog for one habit.
 *
 * @param {string} name The habit's name, shown as text.
 * @param {Map<string, string>} dayNotes The habit's notes by day.
 * @param {string} today Today's key; the last 14 days can be picked.
 * @param {(day: string, text: string) => void} save Called with the day and the trimmed text; empty removes the note.
 */
export function openNotes(
  name: string,
  dayNotes: Map<string, string>,
  today: string,
  save: (day: string, text: string) => void,
): void {
  notes = dayNotes;
  onSave = save;
  $('note-habit').textContent = name;
  $('note-day').innerHTML = [...Array(DAYS_BACK).keys()]
    .map((i) => {
      const key = toKey(addDays(fromKey(today), -i));
      const label = `${i === 0 ? 'Today, ' : i === 1 ? 'Yesterday, ' : ''}${formatDay(key)}${notes.has(key) ? ' (has a note)' : ''}`;
      return `<option value="${key}">${esc(label)}</option>`;
    })
    .join('');
  $<HTMLTextAreaElement>('note-text').value = notes.get(today) ?? '';
  $<HTMLDialogElement>('note-dialog').showModal();
  $('note-text').focus();
}

/** Wire the note dialog once at startup. */
export function initNotes(): void {
  const dialog = $<HTMLDialogElement>('note-dialog');
  $('note-day').addEventListener('change', () => {
    $<HTMLTextAreaElement>('note-text').value = notes.get($<HTMLSelectElement>('note-day').value) ?? '';
  });
  $('note-form').addEventListener('submit', (e) => {
    e.preventDefault();
    dialog.close();
    onSave?.($<HTMLSelectElement>('note-day').value, $<HTMLTextAreaElement>('note-text').value.trim());
  });
  $('note-cancel').addEventListener('click', () => dialog.close());
}
