import { esc, safeColor } from '../html';
import { dayLevels, habitStats } from '../streaks';
import type { Habit } from '../types';
import { renderHeatmap } from './heatmap';

const FLAME =
  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2c1 3.5-1.5 5-1.5 8 ' +
  '0 1.4 1 2.5 2.2 2.5 1.4 0 2.3-1.2 2-3.2 2.5 1.8 4.3 4.6 4.3 7.2A7 7 0 0 1 12 23a7 7 0 0 1-7-6.5c0-4.5 ' +
  '4-6.5 5-10.5.6 1 1 2 1 3 0-3 1-5.5 1-7z"/></svg>';
const TICK =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" ' +
  'stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const PENCIL =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
  'stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>';

export function renderCard(habit: Habit, days: Set<string>, today: string): string {
  const stats = habitStats(days, today);
  const done = days.has(today);
  const id = esc(habit.id);

  return `<article class="card" style="--c:${safeColor(habit.color)}">
  <div class="top">
    <span class="dot"></span>
    <h2 class="name">${esc(habit.name)}</h2>
    <button type="button" class="check" data-today="${id}" aria-pressed="${done}">
      ${TICK}${done ? 'Done today' : 'Mark today'}
    </button>
    <button type="button" class="icon-btn" data-edit="${id}" aria-label="Edit ${esc(habit.name)}">${PENCIL}</button>
  </div>
  <div class="stats">
    <div class="stat"><b>${stats.current ? FLAME : ''}${stats.current}</b><span>Current streak</span></div>
    <div class="stat"><b>${stats.best}</b><span>Best streak</span></div>
    <div class="stat"><b>${stats.last30}<small>/30</small></b><span>Last 30 days</span></div>
  </div>
  ${renderHeatmap(habit.id, dayLevels(days), today)}
  <div class="foot">
    <span>${stats.total} ${stats.total === 1 ? 'day' : 'days'} done in total</span>
    <span class="legend">Day 1 <i class="cell l1"></i><i class="cell l2"></i><i class="cell l3"></i><i class="cell l4"></i> Day 7+</span>
  </div>
</article>`;
}
