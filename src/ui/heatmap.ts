import { addDays, formatDay, fromKey, startOfWeek, toKey } from '../dates';
import { esc } from '../html';
import type { DayLevel, Neutral } from '../streaks';

const WEEKS = 53;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

/**
 * Build a GitHub-style grid of the last 53 weeks: one column per week
 * (Sunday on top), one button per day.
 *
 * @param {string} habitId The habit the cells belong to, read back on tap.
 * @param {Map<string, DayLevel>} levels Shade per done day, from `dayLevels()`.
 * @param {Set<string>} rest Missed days covered by a rest day, from `restDays()`.
 * @param {string} today Today's key; later days are drawn hidden.
 * @param {Neutral} off Days the habit isn't due (off its schedule or paused), drawn dimmed.
 * @param {Map<string, string>} notes Notes by day, added to the cell's label.
 * @returns {string} The heatmap HTML.
 */
export function renderHeatmap(
  habitId: string,
  levels: Map<string, DayLevel>,
  rest: Set<string>,
  today: string,
  off: Neutral = () => false,
  notes: Map<string, string> = new Map(),
  slips: Set<string> = new Set(),
): string {
  const start = addDays(startOfWeek(fromKey(today)), -(WEEKS - 1) * 7);
  let cells = '';
  let months = '';
  let lastLabelCol = -10;

  for (let w = 0; w < WEEKS; w++) {
    const weekStart = addDays(start, w * 7);
    const col = w + 1;

    // Month label on the week holding the 1st, skipped when too close to the last one
    const first = [...Array(7).keys()].map((d) => addDays(weekStart, d)).find((d) => d.getDate() === 1);
    if (first && col - lastLabelCol >= 3) {
      months += `<span class="mo" style="grid-column:${col}">${MONTHS[first.getMonth()]}</span>`;
      lastLabelCol = col;
    }

    // One button per day
    for (let d = 0; d < 7; d++) {
      const key = toKey(addDays(weekStart, d));
      const future = key > today;
      const lv = levels.get(key);
      const isRest = !lv && rest.has(key);
      const isOff = !lv && !isRest && !future && off(key);
      const isSlip = slips.has(key);
      const cls = ['cell', lv ? `l${lv.level}` : '', isRest ? 'rest' : '', isOff ? 'off' : '', isSlip ? 'slip' : '', key === today ? 'today' : '', future ? 'future' : '']
        .filter(Boolean)
        .join(' ');
      const label = `${formatDay(key)}: ${isSlip ? 'slipped' : lv ? `done, day ${lv.run} of a streak` : isRest ? 'rest day' : isOff ? 'not due' : 'not done'}${notes.has(key) ? `. Note: ${notes.get(key)}` : ''}`;
      cells +=
        `<button type="button" class="${cls}" style="grid-column:${col};grid-row:${d + 2}"` +
        ` data-habit="${esc(habitId)}" data-day="${key}" title="${esc(label)}" aria-label="${esc(label)}"` +
        `${future ? ' disabled tabindex="-1"' : ''}></button>`;
    }
  }

  // Weekday labels sit outside the scroller so they never slide under the cells
  const days = WEEKDAYS.map((n, i) => `<span class="wd" style="grid-row:${i + 2}">${n}</span>`).join('');
  return `<div class="hm-wrap">
    <div class="hm-days" aria-hidden="true">${days}</div>
    <div class="scroll"><div class="hm" style="--weeks:${WEEKS}">${months}${cells}</div></div>
  </div>`;
}
