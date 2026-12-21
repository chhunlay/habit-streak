import { addDays, formatDay, fromKey, toKey } from '../dates';
import { esc, safeColor } from '../html';
import { dayLevels, habitStats, milestoneRange, REST_DAYS_PER_MONTH, restDays } from '../streaks';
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

/** The last 7 days as tappable buttons, today last. */
function renderWeek(habitId: string, days: Set<string>, rest: Set<string>, today: string): string {
  let out = '';
  for (let i = 6; i >= 0; i--) {
    const d = addDays(fromKey(today), -i);
    const key = toKey(d);
    const on = days.has(key);
    const cls = on ? ' on' : rest.has(key) ? ' rest' : '';
    // Today shows its weekday too ("Today" didn't fit a narrow box); the dark border marks it
    const name = d.toLocaleDateString(undefined, { weekday: 'short' });
    out +=
      `<button type="button" class="day${cls}${i === 0 ? ' td' : ''}" data-habit="${habitId}"` +
      ` data-day="${key}" aria-pressed="${on}" aria-label="${i === 0 ? 'Today, ' : ''}${esc(formatDay(key))}${cls === ' rest' ? ', rest day' : ''}">` +
      `<span>${esc(name)}</span><b>${d.getDate()}</b></button>`;
  }
  return `<div class="week">${out}</div>`;
}

/** Progress from the last milestone reached (or 0) to the next one. */
function renderMilestone(current: number): string {
  const { prev, next } = milestoneRange(current);
  const pct = ((current - prev) / (next - prev)) * 100;
  const left = next - current;
  return `<div class="ms"><div class="bar"><i style="width:${pct}%"></i></div>
    <span>${left} ${left === 1 ? 'day' : 'days'} to the ${next}-day milestone</span></div>`;
}

export function renderCard(habit: Habit, days: Set<string>, today: string): string {
  const stats = habitStats(days, today);
  const rest = restDays(days, today);
  const done = days.has(today);
  const id = esc(habit.id);

  return `<article class="card${done ? ' done' : ''}" style="--c:${safeColor(habit.color)}">
  <div class="top">
    <span class="dot"></span>
    <h2 class="name">${esc(habit.name)}</h2>
    <button type="button" class="icon-btn" data-edit="${id}" aria-label="Edit ${esc(habit.name)}">${PENCIL}</button>
  </div>
  ${habit.minimum ? `<p class="min">Bad day? At least <b>${esc(habit.minimum)}</b></p>` : ''}
  <div class="nums">
    <div class="big"><b>${stats.current ? FLAME : ''}${stats.current}</b><span>day streak</span></div>
    <div class="side">
      <div><b>${stats.best}</b> best</div>
      <div><b>${stats.last30}</b>/30 last 30 days</div>
      <div><b>${stats.total}</b> ${stats.total === 1 ? 'day' : 'days'} in total</div>
      <div><b>${stats.restLeft}</b> of ${REST_DAYS_PER_MONTH} rest days left</div>
    </div>
  </div>
  ${stats.atRisk ? `<p class="risk">You missed yesterday. Don’t miss twice: ${habit.minimum ? `even just ${esc(habit.minimum)} counts today.` : 'do it today.'}</p>` : ''}
  ${renderWeek(id, days, rest, today)}
  ${renderMilestone(stats.current)}
  ${renderHeatmap(habit.id, dayLevels(days, rest), rest, today)}
  <div class="foot">
    <span class="legend">Day 1 <i class="cell l1"></i><i class="cell l2"></i><i class="cell l3"></i><i class="cell l4"></i> Day 7+ <i class="cell rest"></i> Rest day</span>
  </div>
  <button type="button" class="check" data-today="${id}" aria-pressed="${done}">
    ${TICK}${done ? 'Done today' : 'Mark done today'}
  </button>
</article>`;
}
