import { describe, expect, it } from 'vitest';
import { renderRow } from '../src/ui/habitCard';
import type { Habit } from '../src/types';

const today = '2026-12-24';
const h = (extra: Partial<Habit> = {}): Habit => ({
  id: 'a', name: 'Read <20> min', color: '#2da44e', position: 0, createdAt: 0, updatedAt: 0, ...extra,
});
const days = (...d: string[]) => new Set(d);
const row = (habit: Habit, done: Set<string>, counts = new Map<string, number>()) =>
  renderRow(habit, done, counts, today).replace(/\s+/g, ' ');

describe('list view row', () => {
  it('shows the name escaped, the streak and a done button for today', () => {
    const html = row(h(), days('2026-12-22', '2026-12-23'));
    expect(html).toContain('<h2 class="row-name">Read &lt;20&gt; min</h2>');
    expect(html).toContain('2-day streak');
    expect(html).toMatch(/data-today="a" aria-pressed="false"/);
  });

  it('marks a done habit', () => {
    const html = row(h(), days(today));
    expect(html).toMatch(/class="habit-row done"/);
    expect(html).toMatch(/data-today="a" aria-pressed="true"/);
  });

  it('shows weekly progress for a weekly goal', () => {
    // Week of Sunday Dec 20
    expect(row(h({ perWeek: 3 }), days('2026-12-21'))).toContain('1/3 this week');
  });

  it('shows days clean and a slip button for a habit to quit', () => {
    const html = row(h({ kind: 'quit', createdAt: new Date(2026, 11, 14).getTime() }), days());
    expect(html).toContain('10 days clean');
    expect(html).toMatch(/data-today="a"[^>]*>[^<]*Slipped/);
  });

  it('shows a counter for a count habit', () => {
    const html = row(h({ target: 8, unit: 'glasses' }), days(), new Map([[today, 3]]));
    expect(html).toContain('<b>3</b>/8 glasses');
    expect(html.match(/data-count="a"/g)).toHaveLength(2);
  });

  it('says when a day is not due', () => {
    // Thursday; due Mondays only
    expect(row(h({ schedule: '1' }), days())).toContain('Not due today');
  });
});
