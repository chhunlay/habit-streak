import { addDays, fromKey, startOfWeek, toKey } from '../dates';
import { esc, safeColor } from '../html';
import { overall, type HabitReview, type WeekScore } from '../review';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT = { weekday: 'short', day: 'numeric', month: 'short' } as const;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const pct = (s: WeekScore): number | null => (s.due ? Math.round((s.done / s.due) * 100) : null);

/** "↑ from 60% last week", or nothing when last week had nothing due. */
function change(now: WeekScore, before: WeekScore): string {
  const a = pct(now);
  const b = pct(before);
  if (a === null || b === null) return '';
  const dir = a > b ? 'up' : a < b ? 'down' : 'same';
  const arrow = dir === 'up' ? '↑' : dir === 'down' ? '↓' : '=';
  return `<span class="rv-diff ${dir}">${arrow} ${dir === 'same' ? 'same as' : 'from'} ${b}% last week</span>`;
}

function habitBlock(r: HabitReview): string {
  const now = pct(r.thisWeek);
  const last = pct(r.lastWeek);
  const lines: string[] = [];
  if (r.lastWeek.due) lines.push(`Last week ${r.lastWeek.done}/${r.lastWeek.due} (${last}%)`);
  if (r.days) lines.push(`Best day: <b>${DAY_NAMES[r.days.best]}</b> · Hardest: <b>${DAY_NAMES[r.days.hardest]}</b>`);
  if (r.usual.length) lines.push(`Usually on <b>${r.usual.map((d) => DAY_NAMES[d]).join(' and ')}</b>`);
  const notes = r.notes.length
    ? `<ul class="rv-notes">${r.notes
        .map((n) => `<li><b>${DAY_NAMES[fromKey(n.day).getDay()].slice(0, 3)}</b> ${esc(n.text)}</li>`)
        .join('')}</ul>`
    : '';
  return `<article class="rv" style="--c:${safeColor(r.habit.color)}">
    <div class="rv-head"><span class="dot"></span><h3>${esc(r.habit.name)}</h3>
      <span class="rv-count">${r.thisWeek.done}/${r.thisWeek.due}${r.habit.perWeek ? ' goal' : ''}</span></div>
    <div class="bar"><i style="width:${now ?? 0}%"></i></div>
    ${lines.map((l) => `<p class="rv-line">${l}</p>`).join('')}
    ${notes}
  </article>`;
}

/**
 * Show the weekly review: all habits this week against last week, best and
 * hardest weekdays, and this week's notes.
 *
 * @param {HabitReview[]} reviews One per active habit, from reviewHabit().
 * @param {string} today Today's key.
 */
export function openReview(reviews: HabitReview[], today: string): void {
  const start = startOfWeek(fromKey(today));
  const range = `${start.toLocaleDateString(undefined, SHORT)} – ${addDays(start, 6).toLocaleDateString(undefined, SHORT)}`;
  const total = overall(reviews);
  const now = pct(total.thisWeek);

  $('review-body').innerHTML = `<h2 id="review-title">Your week</h2>
    <p class="note">${esc(range)}, so far${toKey(addDays(start, 6)) === today ? '' : ' (the week ends on Saturday)'}</p>
    ${
      reviews.length
        ? `<div class="rv-total"><b>${now ?? 0}%</b><span>of due check-ins done this week (${total.thisWeek.done} of ${total.thisWeek.due})</span>${change(total.thisWeek, total.lastWeek)}</div>
           ${reviews.map(habitBlock).join('')}`
        : '<p class="empty">Add a habit to see your week.</p>'
    }`;
  $<HTMLDialogElement>('review-dialog').showModal();
}

/** Wire the review dialog once at startup. */
export function initReview(): void {
  $('review-close').addEventListener('click', () => $<HTMLDialogElement>('review-dialog').close());
}
