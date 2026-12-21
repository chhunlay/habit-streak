import { describe, expect, it } from 'vitest';
import { fromKey } from '../src/dates';
import { weekScore } from '../src/review';
import { streakOf } from '../src/schedule';
import { quitStats } from '../src/streaks';
import type { Habit } from '../src/types';

const set = (...days: string[]) => new Set(days);
const quit = (start: string): Habit => ({
  id: 'q', name: 'No smoking', color: '#cf222e', kind: 'quit', position: 0, createdAt: fromKey(start).getTime(), updatedAt: 1,
});

describe('quit habits', () => {
  it('counts the days since the habit started when there is no slip', () => {
    expect(quitStats(set(), '2026-12-01', '2026-12-13')).toMatchObject({ current: 12, best: 12, slips30: 0 });
  });

  it('starts at 0 on the first day', () => {
    expect(quitStats(set(), '2026-12-13', '2026-12-13').current).toBe(0);
  });

  it('counts from the day after the last slip', () => {
    // Clean Dec 6-12; today isn't over yet
    expect(quitStats(set('2026-12-05'), '2026-12-01', '2026-12-13')).toMatchObject({ current: 7, best: 7, slips30: 1 });
  });

  it('is 0 on the day of a slip', () => {
    expect(quitStats(set('2026-12-13'), '2026-12-01', '2026-12-13').current).toBe(0);
  });

  it('remembers the longest clean run between slips', () => {
    // Clean Dec 2-19 (18 days), slip Dec 20, clean since
    const stats = quitStats(set('2026-12-01', '2026-12-20'), '2026-11-25', '2026-12-23');
    expect(stats).toMatchObject({ current: 2, best: 18 });
  });

  it('gives clean days for the heatmap, up to yesterday', () => {
    const { clean } = quitStats(set('2026-12-11'), '2026-12-10', '2026-12-13');
    expect([...clean]).toEqual(['2026-12-10', '2026-12-12']);
  });

  it('reports the streak in days for celebrations', () => {
    expect(streakOf(quit('2026-12-01'), set('2026-12-05'), '2026-12-13').current).toBe(7);
  });

  it('scores a week by clean days in the review', () => {
    // Week starts Sunday Dec 13; today Wednesday Dec 16; one slip on Monday
    expect(weekScore(quit('2026-12-01'), set('2026-12-14'), '2026-12-13', '2026-12-16')).toEqual({ done: 3, due: 4 });
  });
});
