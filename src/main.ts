import './styles.css';
import { formatDay, todayKey } from './dates';
import { COLORS } from './html';
import * as storage from './storage';
import { isPausedNow, pause, resume, streakOf } from './schedule';
import { reachedMilestone } from './streaks';
import { createAppsScriptBackend } from './sync/appsScript';
import { createSyncEngine } from './sync/engine';
import type { CheckIn, Habit, Settings, Theme } from './types';
import { celebrate, initCelebrate } from './ui/celebrate';
import { initEditor, openEditor } from './ui/editor';
import { initNotes, openNotes } from './ui/noteDialog';
import { initReview, openReview } from './ui/reviewDialog';
import { initBackup, openBackup } from './ui/backupDialog';
import { initYear, openYear } from './ui/yearDialog';
import { yearHabit, yearsWithData } from './year';
import { backupFileName, makeBackup, parseBackup } from './backup';
import { isLeftToday, updateBadge } from './badge';
import { reviewHabit } from './review';
import { renderCard, renderPausedCard, renderRow } from './ui/habitCard';
import { applyTheme } from './ui/settings';
import { initSyncDialog, showSyncStatus } from './ui/syncDialog';

// === App state === //
let habits: Habit[] = [];
const doneDays = new Map<string, Set<string>>();
/** Notes by habit, then by day. */
const notes = new Map<string, Map<string, string>>();
/** Count habits' amounts by habit, then by day. */
const counts = new Map<string, Map<string, number>>();
let settings: Settings = { theme: 'auto', view: 'cards' };
let undo: (() => Promise<void>) | null = null;
let toastTimer = 0;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const visible = () => habits.filter((h) => !h.deletedAt).sort((a, b) => a.position - b.position);
const daysOf = (id: string) => doneDays.get(id) ?? new Set<string>();
const notesOf = (id: string) => notes.get(id) ?? new Map<string, string>();
const countsOf = (id: string) => counts.get(id) ?? new Map<string, number>();

function setCountLocal(habitId: string, day: string, count: number | undefined): void {
  const map = countsOf(habitId);
  if (count) map.set(day, count);
  else map.delete(day);
  counts.set(habitId, map);
}

function setNoteLocal(habitId: string, day: string, note: string | undefined): void {
  const map = notesOf(habitId);
  if (note) map.set(day, note);
  else map.delete(day);
  notes.set(habitId, map);
}

// Habits and check-ins are copied to the user's Google Sheet in the background
const sync = createSyncEngine({
  store: storage,
  backendFor: (url) => createAppsScriptBackend(url),
  onApplied: applyRemote,
  onStatus: showSyncStatus,
});

// === Rendering === //
function render(): void {
  const today = todayKey();
  const list = visible();
  const active = list.filter((h) => !isPausedNow(h.paused));
  const paused = list.filter((h) => isPausedNow(h.paused));
  // A habit to quit counts as done today until you slip
  const doneToday = active.filter((h) => daysOf(h.id).has(today) !== (h.kind === 'quit')).length;

  // Header tally
  const date = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  $('today').textContent = date;
  $('score').textContent = `${doneToday}/${active.length}`;
  updateBadge(active.filter((h) => isLeftToday(h, daysOf(h.id), today)).length);

  // Habit cards, heatmaps scrolled to the latest weeks; paused habits last
  const pausedHtml = paused.length
    ? `<section class="paused"><h2>Paused</h2><div class="list">${paused
        .map((h) => renderPausedCard(h, daysOf(h.id), today))
        .join('')}</div></section>`
    : '';
  const compact = settings.view === 'list';
  $('view-bar').hidden = !list.length;
  for (const b of $('view').querySelectorAll<HTMLElement>('[data-view]')) {
    b.setAttribute('aria-pressed', String(b.dataset.view === settings.view));
  }
  $('list').classList.toggle('compact', compact);
  const show = (h: Habit) =>
    compact ? renderRow(h, daysOf(h.id), countsOf(h.id), today) : renderCard(h, daysOf(h.id), notesOf(h.id), countsOf(h.id), today);
  $('list').innerHTML = list.length
    ? active.map(show).join('') + pausedHtml
    : '<div class="empty">No habits yet. Tap <b>+ New habit</b> to start your first streak.</div>';
  for (const s of document.querySelectorAll<HTMLElement>('.scroll')) s.scrollLeft = s.scrollWidth;
}

function toast(message: string, undoFn: (() => Promise<void>) | null): void {
  undo = undoFn;
  $('toast-text').textContent = message;
  $('undo').hidden = !undoFn;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => $('toast').classList.remove('on'), 5000);
}

// === Actions === //
/** Celebrate if the habit's streak just passed a milestone. */
function checkMilestone(habit: Habit, before: number): void {
  const after = streakOf(habit, daysOf(habit.id), todayKey());
  const milestone = reachedMilestone(before, after.current, after.milestones);
  if (milestone) celebrate(milestone, habit.perWeek ? 'week' : 'day', habit.name, habit.color);
}

async function toggleDay(habitId: string, day: string): Promise<void> {
  const habit = habits.find((h) => h.id === habitId);
  // A count habit's day is filled to its target or emptied
  if (habit?.target) {
    const was = countsOf(habitId).get(day) ?? 0;
    const count = daysOf(habitId).has(day) ? 0 : habit.target;
    await setDayCount(habitId, day, count);
    toast(`${formatDay(day)}: ${count ? 'done' : 'unmarked'}`, () => setDayCount(habitId, day, was));
    return;
  }

  const days = daysOf(habitId);
  const done = !days.has(day);
  const before = habit ? streakOf(habit, days, todayKey()).current : 0;

  // Update the screen first, then save
  if (done) days.add(day);
  else days.delete(day);
  doneDays.set(habitId, days);
  render();

  if (habit) checkMilestone(habit, before);
  await storage.setCheckIn(habitId, day, done);
  sync.changed();

  const word = habit?.kind === 'quit' ? (done ? 'slip marked' : 'slip removed') : done ? 'done' : 'unmarked';
  toast(`${formatDay(day)}: ${word}`, () => toggleDay(habitId, day));
}

/** Set a count habit's amount for a day; the day is done once it reaches the target. */
async function setDayCount(habitId: string, day: string, count: number): Promise<void> {
  const habit = habits.find((h) => h.id === habitId);
  if (!habit?.target) return;
  const days = daysOf(habitId);
  const wasDone = days.has(day);
  const before = streakOf(habit, days, todayKey()).current;
  const done = count >= habit.target;

  if (done) days.add(day);
  else days.delete(day);
  doneDays.set(habitId, days);
  setCountLocal(habitId, day, count);
  render();

  if (done && !wasDone) checkMilestone(habit, before);
  await storage.setCount(habitId, day, count, habit.target);
  sync.changed();
}

/** The + and − buttons: change today's amount by one. */
function stepCount(habitId: string, step: number): void {
  const today = todayKey();
  const was = countsOf(habitId).get(today) ?? 0;
  const count = Math.max(0, Math.min(999, was + step));
  if (count !== was) void setDayCount(habitId, today, count);
}

async function saveNote(habitId: string, day: string, text: string): Promise<void> {
  const had = notesOf(habitId).has(day);
  if (!text && !had) return;
  setNoteLocal(habitId, day, text);
  render();
  await storage.setNote(habitId, day, text);
  sync.changed();
  toast(text ? `Note saved for ${formatDay(day)}` : 'Note removed', null);
}

async function persistHabit(habit: Habit): Promise<void> {
  const i = habits.findIndex((h) => h.id === habit.id);
  if (i >= 0) habits[i] = habit;
  else habits.push(habit);
  render();
  await storage.saveHabit(habit);
  sync.changed();
}

async function saveHabit(habit: Habit, message: string, before: Habit | null): Promise<void> {
  await persistHabit(habit);

  // Undo puts back the previous version, or deletes a newly added habit
  const restore = before ?? { ...habit, deletedAt: Date.now() };
  toast(message, async () => {
    await persistHabit({ ...restore, updatedAt: Date.now() });
    toast('Undone', null);
  });
}

async function moveHabit(habitId: string, step: -1 | 1): Promise<void> {
  const list = visible();
  const i = list.findIndex((h) => h.id === habitId);
  const j = i + step;
  if (i < 0 || j < 0 || j >= list.length) return;

  // Swap with the neighbour, then renumber all positions
  [list[i], list[j]] = [list[j], list[i]];
  const now = Date.now();
  list.forEach((h, n) => {
    h.position = n;
    h.updatedAt = now;
  });
  render();
  await storage.saveHabits(list);
  sync.changed();
}

/** Show rows another device changed (already saved on this one by the sync). */
function applyRemote(remoteHabits: Habit[], checkins: CheckIn[]): void {
  // An Undo made before this change would overwrite it on every device
  undo = null;
  $('undo').hidden = true;

  for (const h of remoteHabits) {
    const i = habits.findIndex((x) => x.id === h.id);
    if (i >= 0) habits[i] = h;
    else habits.push(h);
  }
  for (const c of checkins) {
    const days = daysOf(c.habitId);
    if (c.deleted) days.delete(c.day);
    else days.add(c.day);
    doneDays.set(c.habitId, days);
    setNoteLocal(c.habitId, c.day, c.note);
    setCountLocal(c.habitId, c.day, c.count);
  }
  render();
}

/** The habit as it is now (sync may have changed it since the editor opened); null if deleted. */
function latest(id: string): Habit | null {
  const h = habits.find((x) => x.id === id);
  if (h && !h.deletedAt) return h;
  toast('This habit was deleted on another device', null);
  return null;
}

function edit(habit: Habit | null): void {
  const nextColor = COLORS[visible().length % COLORS.length];
  openEditor(habit, nextColor, {
    onSave: ({ name, color, minimum: typed, schedule, perWeek, target, unit, kind }) => {
      const now = Date.now();
      const minimum = typed || undefined;
      if (habit) {
        const current = latest(habit.id);
        if (current) {
          const changes = { name, color, minimum, schedule, perWeek, target, unit, kind };
          void saveHabit({ ...current, ...changes, updatedAt: now }, 'Habit updated', {
            ...current,
          });
        }
      } else {
        const position = Math.max(-1, ...visible().map((h) => h.position)) + 1;
        // Not crypto.randomUUID(): it is missing on plain-http Wi-Fi testing
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
        void saveHabit(
          { id, name, color, minimum, schedule, perWeek, target, unit, kind, position, createdAt: now, updatedAt: now },
          'Habit added',
          null,
        );
      }
    },
    onDelete: () => {
      const current = habit && latest(habit.id);
      if (!current) return;
      void saveHabit({ ...current, deletedAt: Date.now(), updatedAt: Date.now() }, `Deleted “${current.name}”`, {
        ...current,
      });
    },
    onPause: () => {
      if (habit) togglePause(habit.id);
    },
    onMove: (step) => {
      if (habit) void moveHabit(habit.id, step);
    },
  });
}

/** Pause a habit (its streak is kept until it is resumed), or resume a paused one. */
function togglePause(habitId: string): void {
  const current = latest(habitId);
  if (!current) return;
  const wasPaused = isPausedNow(current.paused);
  const paused = (wasPaused ? resume : pause)(current.paused, todayKey()) || undefined;
  const message = wasPaused ? `Resumed “${current.name}”` : `Paused “${current.name}”`;
  void saveHabit({ ...current, paused, updatedAt: Date.now() }, message, { ...current });
}

async function setView(view: Settings['view']): Promise<void> {
  settings = { ...settings, view };
  render();
  await storage.saveSettings(settings);
}

async function setTheme(theme: Theme): Promise<void> {
  settings = { ...settings, theme };
  applyTheme(theme);
  await storage.saveSettings(settings);
}

// === Events === //
function bindEvents(): void {
  $('add').addEventListener('click', () => edit(null));
  $('backup-btn').addEventListener('click', openBackup);
  $('year-btn').addEventListener('click', () => {
    const today = todayKey();
    const list = visible();
    $<HTMLDialogElement>('review-dialog').close();
    openYear(yearsWithData(list, doneDays, today), (year) => list.map((h) => yearHabit(h, daysOf(h.id), year, today)));
  });
  $('review-btn').addEventListener('click', () => {
    const today = todayKey();
    const active = visible().filter((h) => !isPausedNow(h.paused));
    openReview(active.map((h) => reviewHabit(h, daysOf(h.id), notesOf(h.id), today)), today);
  });

  $('list').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    // Heatmap cells and the 7-day row both carry data-habit and data-day
    const cell = t.closest<HTMLElement>('[data-habit][data-day]');
    const check = t.closest<HTMLElement>('[data-today]');
    const editBtn = t.closest<HTMLElement>('[data-edit]');
    const resumeBtn = t.closest<HTMLElement>('[data-resume]');
    const noteBtn = t.closest<HTMLElement>('[data-note]');
    const countBtn = t.closest<HTMLElement>('[data-count]');

    if (countBtn) stepCount(countBtn.dataset.count!, Number(countBtn.dataset.step));
    else if (cell) void toggleDay(cell.dataset.habit!, cell.dataset.day!);
    else if (check) void toggleDay(check.dataset.today!, todayKey());
    else if (editBtn) edit(habits.find((h) => h.id === editBtn.dataset.edit) ?? null);
    else if (resumeBtn) togglePause(resumeBtn.dataset.resume!);
    else if (noteBtn) {
      const habit = habits.find((h) => h.id === noteBtn.dataset.note);
      if (habit) openNotes(habit.name, notesOf(habit.id), todayKey(), (day, text) => void saveNote(habit.id, day, text));
    }
  });

  $('view').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-view]');
    if (b) void setView(b.dataset.view as Settings['view']);
  });

  $('theme').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-theme-choice]');
    if (b) void setTheme(b.dataset.themeChoice as Theme);
  });

  $('undo').addEventListener('click', () => {
    const fn = undo;
    undo = null;
    $('toast').classList.remove('on');
    void fn?.();
  });

  initSyncDialog({
    onSave: (url, key) => void sync.connect(url, key),
    onSyncNow: () => void sync.syncNow(),
    onDisconnect: () => void sync.disconnect(),
  });

  // Redraw when the app comes back after midnight, and fetch other devices' changes
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return;
    render();
    sync.changed();
  });
  window.addEventListener('online', () => sync.changed());
}

// === Start === //
async function start(): Promise<void> {
  initEditor();
  initCelebrate();
  initNotes();
  initReview();
  initYear();
  initBackup({
    makeFile: async () => {
      const data = await storage.loadAll();
      return { name: backupFileName(todayKey()), text: JSON.stringify(makeBackup(data.habits, data.checkins), null, 1) };
    },
    restore: async (text) => {
      const parsed = parseBackup(text);
      if (!parsed.ok) return parsed.error;
      const applied = await storage.importRows(parsed.habits, parsed.checkins);
      applyRemote(applied.habits, applied.checkins);
      sync.changed();
      const written = applied.habits.length + applied.checkins.length;
      const habitsAdded = applied.habits.filter((h) => !h.deletedAt).length;
      const parts = written
        ? [`Restored ${habitsAdded} ${habitsAdded === 1 ? 'habit' : 'habits'} and ${applied.checkins.length} check-ins.`]
        : ['Everything in this file is already on this device.'];
      if (written && written < parsed.habits.length + parsed.checkins.length) {
        parts.push('Rows already up to date here were left as they are.');
      }
      if (parsed.skipped) parts.push(`${parsed.skipped} damaged rows were skipped.`);
      return parts.join(' ');
    },
  });
  bindEvents();

  // Load saved data
  const data = await storage.loadAll();
  habits = data.habits;
  settings = data.settings;
  for (const c of data.checkins) {
    if (c.note) setNoteLocal(c.habitId, c.day, c.note);
    if (c.count) setCountLocal(c.habitId, c.day, c.count);
    if (c.deleted) continue;
    if (!doneDays.has(c.habitId)) doneDays.set(c.habitId, new Set());
    doneDays.get(c.habitId)!.add(c.day);
  }

  applyTheme(settings.theme);
  render();
  void storage.requestPersistence();
  void sync.start();
}

start().catch(() => {
  $('list').innerHTML =
    '<div class="empty">This browser can’t save data (private mode?). Open the app in a normal window.</div>';
});
