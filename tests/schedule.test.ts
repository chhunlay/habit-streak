import { describe, expect, it } from 'vitest';
import { isPausedNow, isScheduled, neutralFor, parsePauses, pause, resume, scheduleLabel } from '../src/schedule';
import { currentStreak, dayLevels, habitStats, restDays, weeklyStats } from '../src/streaks';

const set = (...days: string[]) => new Set(days);
// Mon-Fri; 2026-12-07 is a Monday
const WEEKDAYS = '12345';
const weekdaysOnly = neutralFor({ schedule: WEEKDAYS });

describe('schedule', () => {
  it('treats no schedule as every day', () => {
    expect(isScheduled(undefined, '2026-12-06')).toBe(true);
  });

  it('knows which weekdays are scheduled', () => {
    expect(isScheduled(WEEKDAYS, '2026-12-07')).toBe(true); // Monday
    expect(isScheduled(WEEKDAYS, '2026-12-06')).toBe(false); // Sunday
  });

  it('names the schedule for the card', () => {
    expect(scheduleLabel('12345')).toBe('Mon–Fri');
    expect(scheduleLabel('06')).toBe('Weekends');
    expect(scheduleLabel('135')).toBe('Mon, Wed, Fri');
    expect(scheduleLabel(undefined)).toBe('Every day');
  });
});

describe('streaks on a schedule', () => {
  it('skips unscheduled days without breaking the streak', () => {
    // Thu, Fri, then Mon; the weekend is not scheduled
    const days = set('2026-12-03', '2026-12-04', '2026-12-07');
    expect(currentStreak(days, '2026-12-07', undefined, weekdaysOnly)).toBe(3);
  });

  it('keeps the streak over a weekend before Monday is done', () => {
    expect(currentStreak(set('2026-12-03', '2026-12-04'), '2026-12-06', undefined, weekdaysOnly)).toBe(2);
  });

  it('uses a rest day for a missed scheduled day, looking past the weekend', () => {
    // Done Thu, missed Fri, done Mon
    const rest = restDays(set('2026-12-03', '2026-12-07'), '2026-12-08', weekdaysOnly);
    expect([...rest]).toEqual(['2026-12-04']);
  });

  it('carries the heatmap run over unscheduled days', () => {
    const levels = dayLevels(set('2026-12-04', '2026-12-07'), new Set(), weekdaysOnly);
    expect(levels.get('2026-12-07')?.run).toBe(2);
  });

  it('counts only scheduled days in the last-30 total', () => {
    const stats = habitStats(set('2026-12-07'), '2026-12-07', weekdaysOnly);
    // 30 Nov 8 - Dec 7 holds 21 weekdays
    expect(stats.last30Of).toBe(21);
  });

  it('does not warn on an unscheduled day', () => {
    // Done Thu, missed Fri, today is Saturday
    expect(habitStats(set('2026-12-03'), '2026-12-05', weekdaysOnly).atRisk).toBe(false);
  });

  it('warns on the next scheduled day after a miss', () => {
    // Done Thu, missed Fri, today is Monday
    expect(habitStats(set('2026-12-03'), '2026-12-07', weekdaysOnly).atRisk).toBe(true);
  });
});

describe('weekly goals', () => {
  // Weeks start on Sunday: 2026-11-29, 2026-12-06, 2026-12-13
  it('counts weeks in a row that met the goal', () => {
    const days = set('2026-11-30', '2026-12-02', '2026-12-04', '2026-12-07', '2026-12-08', '2026-12-10');
    expect(weeklyStats(days, '2026-12-14', 3)).toMatchObject({ current: 2, best: 2, thisWeek: 0, target: 3 });
  });

  it('counts this week once the goal is met', () => {
    const days = set('2026-12-07', '2026-12-08', '2026-12-10');
    expect(weeklyStats(days, '2026-12-10', 3).current).toBe(1);
  });

  it('ends the streak after a week that missed the goal', () => {
    const days = set('2026-11-30', '2026-12-02', '2026-12-04', '2026-12-07', '2026-12-14', '2026-12-15', '2026-12-16');
    expect(weeklyStats(days, '2026-12-16', 3)).toMatchObject({ current: 1, best: 1 });
  });

  it('warns when the days left are just enough', () => {
    // Friday 2026-12-11, one done this week: 2 more needed, Fri and Sat left
    expect(weeklyStats(set('2026-12-07'), '2026-12-11', 3)).toMatchObject({ thisWeek: 1, daysLeft: 2, atRisk: true });
    expect(weeklyStats(set('2026-12-07'), '2026-12-09', 3).atRisk).toBe(false);
  });

  it('asks for no more than the days a pause leaves in the week', () => {
    // Paused Tue-Sat: only Sun and Mon were active, so 2 of the 3 is enough
    const paused = (d: string) => d >= '2026-12-08' && d <= '2026-12-12';
    expect(weeklyStats(set('2026-12-06', '2026-12-07'), '2026-12-14', 3, paused).current).toBe(1);
  });

  it('skips a week that was paused the whole time', () => {
    const paused = (d: string) => d >= '2026-12-06' && d <= '2026-12-12';
    const days = set('2026-11-30', '2026-12-02', '2026-12-04');
    expect(weeklyStats(days, '2026-12-14', 3, paused).current).toBe(1);
  });
});

describe('pausing', () => {
  it('starts a pause today and ends it yesterday on resume', () => {
    const p = pause(undefined, '2026-12-10');
    expect(p).toBe('2026-12-10..');
    expect(isPausedNow(p)).toBe(true);
    const r = resume(p, '2026-12-15');
    expect(r).toBe('2026-12-10..2026-12-14');
    expect(isPausedNow(r)).toBe(false);
  });

  it('forgets a pause resumed on the same day', () => {
    expect(resume(pause(undefined, '2026-12-10'), '2026-12-10')).toBe('');
  });

  it('keeps earlier pauses', () => {
    expect(parsePauses(pause('2026-11-01..2026-11-05', '2026-12-10'))).toEqual([
      { from: '2026-11-01', to: '2026-11-05' },
      { from: '2026-12-10' },
    ]);
  });

  it('does not break the streak across a pause', () => {
    const neutral = neutralFor({ paused: '2026-12-03..2026-12-09' });
    expect(currentStreak(set('2026-12-01', '2026-12-02', '2026-12-10'), '2026-12-10', undefined, neutral)).toBe(3);
  });
});
