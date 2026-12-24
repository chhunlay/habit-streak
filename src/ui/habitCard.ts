import { addDays, formatDay, fromKey, toKey } from '../dates';
import { esc, safeColor } from '../html';
import { isScheduled, neutralFor, pausedFor, pausedSince, scheduleLabel, streakOf } from '../schedule';
import { quitStats } from '../streaks';
import {
  dayLevels,
  habitStats,
  milestoneRange,
  MILESTONES,
  type Neutral,
  REST_DAYS_PER_MONTH,
  restDays,
  WEEK_MILESTONES,
  weeklyStats,
} from '../streaks';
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

const NOTE =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" ' +
  'stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>';

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The last 7 days as tappable buttons, today last; days that aren't due are dimmed. */
function renderWeek(
  habit: Habit,
  days: Set<string>,
  rest: Set<string>,
  off: Neutral,
  notes: Map<string, string>,
  counts: Map<string, number>,
  clean: Set<string>,
  today: string,
): string {
  const habitId = esc(habit.id);
  let out = '';
  for (let i = 6; i >= 0; i--) {
    const d = addDays(fromKey(today), -i);
    const key = toKey(d);
    const on = days.has(key);
    const part = !on && habit.target && counts.get(key) ? counts.get(key)! : 0;
    const quit = habit.kind === 'quit';
    // For a habit to quit, a check-in is a slip and a clean day shows in the habit's colour
    const state = quit ? (on ? 'slip' : clean.has(key) ? 'on' : '') : on ? 'on' : rest.has(key) ? 'rest' : part ? 'part' : off(key) ? 'off' : '';
    const extra =
      (state === 'rest' ? ', rest day' : state === 'off' ? ', not due' : state === 'slip' ? ', slipped' : '') +
      (part ? `, ${part} of ${habit.target}` : '') +
      (notes.has(key) ? ', has a note' : '');
    // Today shows its weekday too ("Today" didn't fit a narrow box); the dark border marks it
    const name = d.toLocaleDateString(undefined, { weekday: 'short' });
    out +=
      `<button type="button" class="day ${state}${i === 0 ? ' td' : ''}${notes.has(key) ? ' has-note' : ''}" data-habit="${habitId}"` +
      ` data-day="${key}" aria-pressed="${on}" aria-label="${i === 0 ? 'Today, ' : ''}${esc(formatDay(key))}${extra}">` +
      `<span>${esc(name)}</span><b>${d.getDate()}</b></button>`;
  }
  return `<div class="week">${out}</div>`;
}

/** Progress from the last milestone reached (or 0) to the next one. */
function renderMilestone(current: number, list: number[], unit: string): string {
  const { prev, next } = milestoneRange(current, list);
  const pct = ((current - prev) / (next - prev)) * 100;
  return `<div class="ms"><div class="bar"><i style="width:${pct}%"></i></div>
    <span>${plural(next - current, unit)} to the ${next}-${unit} milestone</span></div>`;
}

/** Everything that differs between a daily habit and one with a weekly goal. */
interface CardView {
  current: number;
  unit: 'day' | 'week';
  /** Under the big number, e.g. "day streak". */
  label: string;
  /** Days you slipped, for a habit to quit. */
  slips: Set<string>;
  side: string[];
  warning: string | null;
  rest: Set<string>;
  off: Neutral;
  milestones: number[];
  levels: ReturnType<typeof dayLevels>;
}

function dailyView(habit: Habit, days: Set<string>, today: string): CardView {
  const off = neutralFor(habit);
  const stats = habitStats(days, today, off);
  const rest = restDays(days, today, off);
  const even = habit.minimum ? `even just ${esc(habit.minimum)} counts today.` : 'do it today.';
  return {
    current: stats.current,
    unit: 'day',
    label: 'day streak',
    slips: new Set(),
    side: [
      `<b>${stats.best}</b> best`,
      `<b>${stats.last30}</b>/${stats.last30Of} last 30 days`,
      `<b>${stats.total}</b> ${stats.total === 1 ? 'day' : 'days'} in total`,
      `<b>${stats.restLeft}</b> of ${REST_DAYS_PER_MONTH} rest days left`,
    ],
    warning: stats.atRisk ? `You missed ${habit.schedule ? 'your last day' : 'yesterday'}. Don’t miss twice: ${even}` : null,
    rest,
    off,
    milestones: MILESTONES,
    levels: dayLevels(days, rest, off),
  };
}

function weeklyView(habit: Habit, perWeek: number, days: Set<string>, today: string): CardView {
  const off = pausedFor(habit);
  const stats = weeklyStats(days, today, perWeek, off);
  const needed = stats.target - stats.thisWeek;
  const even = habit.minimum ? ` Even just ${esc(habit.minimum)} counts.` : '';
  return {
    current: stats.current,
    unit: 'week',
    label: 'week streak',
    slips: new Set(),
    side: [
      `<b>${stats.best}</b> best`,
      `<b>${stats.thisWeek}</b>/${stats.target} this week`,
      `<b>${stats.total}</b> ${stats.total === 1 ? 'day' : 'days'} in total`,
    ],
    warning: stats.atRisk
      ? needed > stats.daysLeft
        ? `This week’s goal is out of reach. Start fresh on Sunday.`
        : `${needed} more this week and only ${plural(stats.daysLeft, 'day')} left.${even}`
      : null,
    rest: new Set(),
    off,
    milestones: WEEK_MILESTONES,
    levels: dayLevels(days, new Set(), off),
  };
}

/** Today's amount with − and + buttons, for a count habit. */
function renderCounter(habit: Habit, count: number, done: boolean): string {
  const id = esc(habit.id);
  return `<div class="counter${done ? ' on' : ''}">
    <button type="button" class="cnt-btn" data-count="${id}" data-step="-1" aria-label="One less"${count ? '' : ' disabled'}>−</button>
    <div class="cnt-val" aria-live="polite"><b>${count}</b>/${habit.target}${habit.unit ? ` ${esc(habit.unit)}` : ''}${done ? ' ✓' : ''}</div>
    <button type="button" class="cnt-btn" data-count="${id}" data-step="1" aria-label="One more">+</button>
  </div>`;
}

function quitView(habit: Habit, slips: Set<string>, today: string): CardView {
  const stats = quitStats(slips, toKey(new Date(habit.createdAt)), today);
  return {
    current: stats.current,
    unit: 'day',
    label: stats.current === 1 ? 'day clean' : 'days clean',
    slips,
    side: [`<b>${stats.best}</b> best`, `<b>${stats.slips30}</b> ${stats.slips30 === 1 ? 'slip' : 'slips'} in the last 30 days`],
    warning: slips.has(today) ? 'A slip isn’t the end. Your clean streak starts again tomorrow.' : null,
    rest: new Set(),
    off: () => false,
    milestones: MILESTONES,
    levels: dayLevels(stats.clean),
  };
}

export function renderCard(
  habit: Habit,
  days: Set<string>,
  notes: Map<string, string>,
  counts: Map<string, number>,
  today: string,
): string {
  const view =
    habit.kind === 'quit'
      ? quitView(habit, days, today)
      : habit.perWeek
        ? weeklyView(habit, habit.perWeek, days, today)
        : dailyView(habit, days, today);
  const done = days.has(today);
  const quit = habit.kind === 'quit';
  const id = esc(habit.id);
  const how = habit.perWeek ? `${habit.perWeek}× a week` : habit.schedule ? scheduleLabel(habit.schedule) : '';
  const amount = habit.target ? `${habit.target}${habit.unit ? ` ${esc(habit.unit)}` : ''} a day` : '';
  const sub = [how, amount, habit.minimum ? `Bad day? At least <b>${esc(habit.minimum)}</b>` : ''].filter(Boolean);

  return `<article class="card${done && !quit ? ' done' : ''}" style="--c:${safeColor(habit.color)}">
  <div class="top">
    <span class="dot"></span>
    <h2 class="name">${esc(habit.name)}</h2>
    <button type="button" class="icon-btn" data-note="${id}" aria-label="Note for ${esc(habit.name)}">${NOTE}</button>
    <button type="button" class="icon-btn" data-edit="${id}" aria-label="Edit ${esc(habit.name)}">${PENCIL}</button>
  </div>
  ${sub.length ? `<p class="min">${sub.join(' · ')}</p>` : ''}
  <div class="nums">
    <div class="big"><b>${view.current ? FLAME : ''}${view.current}</b><span>${view.label}</span></div>
    <div class="side">${view.side.map((s) => `<div>${s}</div>`).join('')}</div>
  </div>
  ${view.warning ? `<p class="risk">${view.warning}</p>` : ''}
  ${renderWeek(habit, days, view.rest, view.off, notes, counts, quit ? new Set(view.levels.keys()) : new Set(), today)}
  ${renderMilestone(view.current, view.milestones, view.unit)}
  ${renderHeatmap(habit.id, view.levels, view.rest, today, view.off, notes, view.slips)}
  <div class="foot">
    <span class="legend">${quit ? 'Clean day 1' : 'Day 1'} <i class="cell l1"></i><i class="cell l2"></i><i class="cell l3"></i><i class="cell l4"></i> Day 7+${
      quit ? ' <i class="cell slip"></i> Slip' : habit.perWeek ? '' : ' <i class="cell rest"></i> Rest day'
    }</span>
  </div>
  ${
    quit
      ? `<button type="button" class="check slip-btn" data-today="${id}" aria-pressed="${done}">
    ${done ? 'Slipped today · tap to undo' : 'I slipped today'}
  </button>`
      : habit.target
      ? renderCounter(habit, counts.get(today) ?? 0, done)
      : `<button type="button" class="check" data-today="${id}" aria-pressed="${done}">
    ${TICK}${done ? 'Done today' : 'Mark done today'}
  </button>`
  }
</article>`;
}

/** A paused habit: no check-ins, just when it was paused, the streak it keeps and Resume. */
/**
 * One short row for the list view: name, streak and today's action.
 *
 * Shows the same numbers as the full card, without the week row and heatmap,
 * so a quick daily check-in fits on one phone screen.
 */
export function renderRow(habit: Habit, days: Set<string>, counts: Map<string, number>, today: string): string {
  const id = esc(habit.id);
  const done = days.has(today);
  const quit = habit.kind === 'quit';

  let sub: string;
  if (quit) {
    const { current } = quitStats(days, toKey(new Date(habit.createdAt)), today);
    sub = `${current} ${current === 1 ? 'day' : 'days'} clean`;
  } else if (habit.perWeek) {
    const stats = weeklyStats(days, today, habit.perWeek, pausedFor(habit));
    sub = `${stats.thisWeek}/${stats.target} this week${stats.current ? ` · ${stats.current}-week streak` : ''}`;
  } else {
    const { current } = habitStats(days, today, neutralFor(habit));
    const due = isScheduled(habit.schedule, today);
    sub = [current ? `${current}-day streak` : 'No streak yet', due || done ? '' : 'Not due today'].filter(Boolean).join(' · ');
  }

  const action = quit
    ? `<button type="button" class="row-btn check slip-btn" data-today="${id}" aria-pressed="${done}" aria-label="${done ? 'Undo slip' : 'Slipped today'}: ${esc(habit.name)}">${done ? 'Slipped ✕' : 'Slipped'}</button>`
    : habit.target
      ? renderCounter(habit, counts.get(today) ?? 0, done)
      : `<button type="button" class="row-btn check" data-today="${id}" aria-pressed="${done}" aria-label="${done ? 'Done' : 'Mark done'}: ${esc(habit.name)}">${TICK}</button>`;

  return `<article class="habit-row${done && !quit ? ' done' : ''}${habit.target ? ' counted' : ''}" style="--c:${safeColor(habit.color)}">
  <span class="dot"></span>
  <div class="row-text">
    <h2 class="row-name">${esc(habit.name)}</h2>
    <p class="row-sub">${sub}</p>
  </div>
  <button type="button" class="icon-btn" data-edit="${id}" aria-label="Edit ${esc(habit.name)}">${PENCIL}</button>
  ${action}
</article>`;
}

export function renderPausedCard(habit: Habit, days: Set<string>, today: string): string {
  const id = esc(habit.id);
  const since = pausedSince(habit.paused) ?? today;
  const { current } = streakOf(habit, days, today);
  const unit = habit.perWeek ? 'week' : 'day';
  const kept = current ? ` Your ${current}-${unit} streak is kept.` : '';
  return `<article class="card paused-card" style="--c:${safeColor(habit.color)}">
  <div class="top">
    <span class="dot"></span>
    <h2 class="name">${esc(habit.name)}</h2>
    <button type="button" class="icon-btn" data-edit="${id}" aria-label="Edit ${esc(habit.name)}">${PENCIL}</button>
  </div>
  <p class="min">Paused since ${esc(formatDay(since))}.${kept}</p>
  <button type="button" class="btn" data-resume="${id}">Resume</button>
</article>`;
}
