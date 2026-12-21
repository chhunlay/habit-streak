import { safeColor } from '../html';

const PIECES = 40;

const WEEK_MESSAGES: Record<number, string> = {
  4: 'A whole month of reaching your goal.',
  12: 'Three months strong. This is part of your life now.',
  26: 'Half a year. Most people never get this far.',
  52: 'A full year of weeks. Amazing.',
};

const MESSAGES: Record<number, string> = {
  7: 'One full week. The habit is starting to stick.',
  30: 'A whole month. This is part of your day now.',
  100: '100 days. Most people never get this far.',
  365: 'A full year, every day. Amazing.',
  1000: '1000 days. You are a legend.',
};

let timer = 0;
const $ = (id: string) => document.getElementById(id)!;

function hide(): void {
  clearTimeout(timer);
  $('celebrate').hidden = true;
}

/**
 * Show the milestone card with a burst of confetti in the habit's colour.
 *
 * The confetti only moves when the phone allows motion; the card closes
 * itself after a few seconds, on a tap outside it, or with Escape.
 *
 * @param {number} count The milestone reached.
 * @param {'day' | 'week'} unit Days for a daily habit, weeks for a weekly goal.
 * @param {string} name The habit's name, shown as text.
 * @param {string} color The habit's colour.
 */
export function celebrate(count: number, unit: 'day' | 'week', name: string, color: string): void {
  const el = $('celebrate');
  const card = el.querySelector<HTMLElement>('.cel-card')!;
  card.style.setProperty('--c', safeColor(color));
  $('cel-num').textContent = String(count);
  $('cel-unit').textContent = `${unit} streak!`;
  $('cel-name').textContent = name;
  const messages = unit === 'week' ? WEEK_MESSAGES : MESSAGES;
  $('cel-text').textContent = messages[count] ?? `${count} ${unit}s in a row. Incredible.`;

  // Pieces fly out in a ring, alternating the habit's colour and the app's orange
  el.querySelector('.burst')!.innerHTML = Array.from({ length: PIECES }, (_, i) => {
    const angle = (i / PIECES) * 360 + Math.random() * 9;
    const dist = 170 + Math.random() * 150;
    const spin = Math.round(Math.random() * 720 - 360);
    const bg = i % 2 ? 'var(--c)' : 'var(--accent)';
    return `<i style="--a:${angle}deg;--d:${dist}px;--r:${spin}deg;background:${bg}"></i>`;
  }).join('');

  // Restart the animation when two milestones come close together
  el.classList.remove('on');
  el.hidden = false;
  void el.offsetWidth;
  el.classList.add('on');
  $('cel-close').focus();

  clearTimeout(timer);
  timer = window.setTimeout(hide, 6000);
}

export function initCelebrate(): void {
  $('cel-close').addEventListener('click', hide);
  $('celebrate').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) hide();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('celebrate').hidden) hide();
  });
}
