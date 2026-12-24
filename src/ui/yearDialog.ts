import { esc, safeColor } from '../html';
import { type HabitYear, yearSummary } from '../year';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2026, i, 1).toLocaleDateString(undefined, { month: 'long' }));
const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

let years: number[] = [];
let year = 0;
let load: (year: number) => HabitYear[] = () => [];

/** "214 of 356 due days · longest streak 17 days", worded for each kind of habit; the rate is shown beside it. */
function describe(h: HabitYear): string {
  if (h.habit.kind === 'quit') {
    return [`${plural(h.count, 'day')} clean`, plural(h.slips, 'slip'), `longest ${plural(h.best, 'day')}`].join(' · ');
  }
  if (h.habit.perWeek) return `Goal met ${h.done} of ${plural(h.due, 'week')} · longest ${plural(h.best, 'week')} in a row`;
  return `${h.done} of ${plural(h.due, 'due day')} · longest streak ${plural(h.best, 'day')}`;
}

/** Best rate first; habits with nothing due yet go last. */
const ranked = (list: HabitYear[]) => [...list].filter((h) => h.due || h.count).sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1));

function render(): void {
  const list = ranked(load(year));
  const sum = yearSummary(list);
  const top = Math.max(1, ...sum.months);
  const i = years.indexOf(year);

  $('year-body').innerHTML = `<div class="yr-head">
      <button type="button" class="icon-btn" id="year-prev" aria-label="Year before"${i < years.length - 1 ? '' : ' disabled'}>‹</button>
      <h2 id="year-title">${year} in review</h2>
      <button type="button" class="icon-btn" id="year-next" aria-label="Year after"${i > 0 ? '' : ' disabled'}>›</button>
    </div>
    ${
      list.length
        ? `<div class="yr-stats">
            <div><b>${sum.checkIns.toLocaleString()}</b><span>check-ins</span></div>
            <div><b>${sum.activeDays}</b><span>active days</span></div>
            <div><b>${sum.bestMonth === null ? '–' : esc(MONTHS[sum.bestMonth].slice(0, 3))}</b><span>best month</span></div>
          </div>
          <div class="yr-chart" role="img" aria-label="Check-ins by month: ${sum.months.map((n, m) => `${MONTHS[m]} ${n}`).join(', ')}">
            ${sum.months
              .map((n, m) => `<div class="yr-col"><i style="height:${Math.round((n / top) * 100)}%"></i><span>${esc(MONTHS[m][0])}</span></div>`)
              .join('')}
          </div>
          ${list
            .map(
              (h) => `<article class="rv" style="--c:${safeColor(h.habit.color)}">
                <div class="rv-head"><span class="dot"></span><h3>${esc(h.habit.name)}</h3>
                  <span class="rv-count">${h.rate === null ? '' : `${h.rate}%`}</span></div>
                <div class="bar"><i style="width:${h.rate ?? 0}%"></i></div>
                <p class="rv-line">${describe(h)}</p>
              </article>`,
            )
            .join('')}`
        : `<p class="note">No habits were tracked in ${year}.</p>`
    }`;
  $('year-share').hidden = !list.length;
  $('year-status').textContent = '';
}

// ---- The shareable picture --------------------------------------------------

const W = 1080;
const H = 1350;

/** Draw the year as a 1080×1350 picture, the size Instagram and stories crop well. */
async function drawPicture(list: HabitYear[]): Promise<Blob> {
  await Promise.all(['700 64px "Space Grotesk"', '600 32px Inter', '400 32px Inter'].map((f) => document.fonts.load(f)));
  const sum = yearSummary(list);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const g = canvas.getContext('2d')!;
  const fit = (text: string, max: number) => {
    let t = text;
    while (g.measureText(t).width > max && t.length > 1) t = t.slice(0, -2) + '…';
    return t;
  };

  // Orange band with the year
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ff5a1f';
  g.fillRect(0, 0, W, 400);
  g.fillStyle = '#111111';
  g.font = '700 200px "Space Grotesk"';
  g.fillText(String(year), 72, 250);
  g.font = '600 56px Inter';
  g.fillText('My year in habits', 80, 340);

  // Three numbers
  const stats: [string, string][] = [
    [sum.checkIns.toLocaleString(), 'check-ins'],
    [String(sum.activeDays), 'active days'],
    [sum.bestMonth === null ? '–' : MONTHS[sum.bestMonth].slice(0, 3), 'best month'],
  ];
  stats.forEach(([n, label], k) => {
    const x = 80 + k * 320;
    g.fillStyle = '#111111';
    g.font = '700 96px "Space Grotesk"';
    g.fillText(fit(n, 290), x, 530);
    g.fillStyle = '#6b6b6b';
    g.font = '400 32px Inter';
    g.fillText(label, x, 580);
  });

  // Months
  const top = Math.max(1, ...sum.months);
  const colW = (W - 160) / 12;
  sum.months.forEach((n, m) => {
    const h = Math.max(n ? 8 : 0, Math.round((n / top) * 180));
    const x = 80 + m * colW + 8;
    g.fillStyle = '#eeeeee';
    g.fillRect(x, 640, colW - 16, 180);
    g.fillStyle = m === sum.bestMonth ? '#ff5a1f' : '#111111';
    g.fillRect(x, 820 - h, colW - 16, h);
    g.fillStyle = '#6b6b6b';
    g.font = '600 28px Inter';
    g.textAlign = 'center';
    g.fillText(MONTHS[m][0], x + (colW - 16) / 2, 864);
    g.textAlign = 'left';
  });

  // Best habits
  list.slice(0, 4).forEach((h, k) => {
    const y = 950 + k * 92;
    g.fillStyle = safeColor(h.habit.color);
    g.beginPath();
    g.roundRect(80, y - 30, 32, 32, 8);
    g.fill();
    g.fillStyle = '#111111';
    g.font = '600 40px Inter';
    const right = h.habit.kind === 'quit' ? `${h.count} days clean` : h.rate === null ? '' : `${h.rate}%`;
    g.textAlign = 'right';
    g.fillText(right, W - 80, y);
    const rightW = g.measureText(right).width;
    g.textAlign = 'left';
    g.fillText(fit(h.habit.name, W - 240 - rightW - 30), 136, y);
  });

  g.fillStyle = '#9a9a9a';
  g.font = '400 28px Inter';
  g.fillText('Made with Habit streaks', 80, H - 60);

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no image'))), 'image/png'));
}

async function sharePicture(): Promise<void> {
  const status = $('year-status');
  try {
    const blob = await drawPicture(ranked(load(year)));
    const file = new File([blob], `habit-streaks-${year}.png`, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: `${year} in review` });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: file.name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    status.textContent = `Saved ${file.name}.`;
  } catch (e) {
    // Closing the share sheet isn't an error
    if ((e as Error).name !== 'AbortError') status.textContent = 'Couldn’t make the picture. Try again.';
  }
}

/**
 * Show the year in review.
 *
 * @param {number[]} available Years with data, newest first.
 * @param {(year: number) => HabitYear[]} forYear Builds the numbers for a year.
 */
export function openYear(available: number[], forYear: (year: number) => HabitYear[]): void {
  years = available;
  year = available[0];
  load = forYear;
  render();
  $<HTMLDialogElement>('year-dialog').showModal();
}

/** Wire the year dialog once at startup. */
export function initYear(): void {
  $('year-body').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    const i = years.indexOf(year);
    if (b?.id === 'year-prev' && i < years.length - 1) year = years[i + 1];
    else if (b?.id === 'year-next' && i > 0) year = years[i - 1];
    else return;
    render();
  });
  $('year-share').addEventListener('click', () => void sharePicture());
  $('year-close').addEventListener('click', () => $<HTMLDialogElement>('year-dialog').close());
}
