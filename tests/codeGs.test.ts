import { beforeEach, describe, expect, it } from 'vitest';
import source from '../apps-script/Code.gs?raw';

// Runs apps-script/Code.gs against a fake Google Sheet that, like the real
// one, turns "2026-12-06" into a date unless the cell is formatted as text.

class FakeSheet {
  cells: unknown[][] = [];
  textCells = new Set<string>();
  getLastRow = () => this.cells.length;
  setFrozenRows() {}
  getRange(row: number, col: number, rows: number, cols: number) {
    const sheet = this;
    const range = {
      setValues(values: unknown[][]) {
        values.forEach((vals, r) =>
          vals.forEach((v, c) => {
            const text = sheet.textCells.has(`${row + r},${col + c}`);
            (sheet.cells[row + r - 1] ??= [])[col + c - 1] =
              !text && typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) ? new Date(v) : v;
          }),
        );
        return range;
      },
      setNumberFormat(f: string) {
        if (f === '@') for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) sheet.textCells.add(`${row + r},${col + c}`);
        return range;
      },
      setFontWeight: () => range,
      getValues: () =>
        Array.from({ length: rows }, (_, r) =>
          Array.from({ length: cols }, (_, c) => sheet.cells[row + r - 1]?.[col + c - 1] ?? ''),
        ),
    };
    return range;
  }
}

let sheets: Map<string, FakeSheet>;
let props: Map<string, string>;
let now: number;
let doPost: (e: unknown) => { body: string };

beforeEach(() => {
  sheets = new Map();
  props = new Map([['SYNC_KEY', KEY]]);
  now = 1000;
  const context = {
    console,
    Date: { now: () => now },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (n: string) => sheets.get(n) ?? null,
        insertSheet: (n: string) => sheets.set(n, new FakeSheet()).get(n),
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => props.get(k) ?? null,
        setProperty: (k: string, v: string) => props.set(k, v),
      }),
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (body: string) => ({ body, setMimeType() { return this; } }),
    },
  };
  // The script's globals, Google's services, become the function's parameters
  const load = new Function(...Object.keys(context), `${source}\nreturn doPost;`);
  doPost = load(...Object.values(context));
});

const post = (body: unknown) =>
  JSON.parse(doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).body);

const KEY = 'correct-horse-battery';
const habit = { id: 'a', name: 'Read', color: '#ff0000', position: 0, createdAt: 1, updatedAt: 10 };
const checkin = { habitId: 'a', day: '2026-12-06', updatedAt: 10 };

describe('Code.gs', () => {
  it('refuses a wrong or missing key', () => {
    expect(post({ key: 'nope', cursor: 0, habits: [], checkins: [] })).toEqual({ ok: false, error: 'bad-key' });
  });

  it('refuses a body that is not a sync request', () => {
    expect(post('not json')).toEqual({ ok: false, error: 'bad-request' });
    expect(post({ key: KEY })).toEqual({ ok: false, error: 'bad-request' });
  });

  it('stores pushed rows and gives them back unchanged on another device', () => {
    post({ key: KEY, cursor: 0, habits: [habit], checkins: [checkin] });
    const other = post({ key: KEY, cursor: 0, habits: [], checkins: [] });

    expect(other.habits).toEqual([habit]);
    expect(other.checkins).toEqual([checkin]);
    expect(sheets.get('checkins')!.cells[1][1]).toBe('2026-12-06');
  });

  it('returns only rows changed after the cursor', () => {
    const first = post({ key: KEY, cursor: 0, habits: [habit], checkins: [] });
    now = 2000;
    post({ key: KEY, cursor: first.cursor, habits: [], checkins: [checkin] });

    const later = post({ key: KEY, cursor: first.cursor, habits: [], checkins: [] });
    expect(later.habits).toEqual([]);
    expect(later.checkins).toEqual([checkin]);
    expect(later.cursor).toBeGreaterThan(first.cursor);
  });

  it('keeps the newer row: an older push is ignored, a newer one replaces it', () => {
    post({ key: KEY, cursor: 0, habits: [habit], checkins: [] });
    post({ key: KEY, cursor: 0, habits: [{ ...habit, name: 'Old', updatedAt: 5 }], checkins: [] });
    post({ key: KEY, cursor: 0, habits: [{ ...habit, name: 'Tie', updatedAt: 10 }], checkins: [] });
    expect(post({ key: KEY, cursor: 0, habits: [], checkins: [] }).habits[0].name).toBe('Read');

    post({ key: KEY, cursor: 0, habits: [{ ...habit, name: 'New', updatedAt: 20, deletedAt: 20 }], checkins: [] });
    const rows = post({ key: KEY, cursor: 0, habits: [], checkins: [] }).habits;
    expect(rows).toEqual([{ ...habit, name: 'New', updatedAt: 20, deletedAt: 20 }]);
  });

  it('sends its newer copy back when a device pushes an older one after its cursor', () => {
    const first = post({ key: KEY, cursor: 0, habits: [{ ...habit, updatedAt: 50 }], checkins: [] });
    const stale = post({ key: KEY, cursor: first.cursor, habits: [{ ...habit, name: 'Stale', updatedAt: 40 }], checkins: [] });
    expect(stale.habits).toEqual([{ ...habit, updatedAt: 50 }]);
  });

  it('stores a note on a day, done or not', () => {
    const notes = [{ ...checkin, note: 'Felt great' }, { ...checkin, day: '2026-12-07', deleted: true, note: 'Sick' }];
    post({ key: KEY, cursor: 0, habits: [], checkins: notes });
    expect(post({ key: KEY, cursor: 0, habits: [], checkins: [] }).checkins).toEqual(notes);
  });

  it("stores a count habit's target, unit and daily counts", () => {
    const counted = { ...habit, target: 8, unit: 'glasses' };
    const day = { ...checkin, count: 3, deleted: true };
    post({ key: KEY, cursor: 0, habits: [counted], checkins: [day] });
    const back = post({ key: KEY, cursor: 0, habits: [], checkins: [] });
    expect(back.habits).toEqual([counted]);
    expect(back.checkins).toEqual([day]);
  });

  it('stores whether a habit is one to quit', () => {
    post({ key: KEY, cursor: 0, habits: [{ ...habit, kind: 'quit' }], checkins: [] });
    expect(post({ key: KEY, cursor: 0, habits: [], checkins: [] }).habits).toEqual([{ ...habit, kind: 'quit' }]);
  });

  it('keeps an unmarked day as a deleted marker', () => {
    post({ key: KEY, cursor: 0, habits: [], checkins: [{ ...checkin, updatedAt: 30, deleted: true }] });
    expect(post({ key: KEY, cursor: 0, habits: [], checkins: [] }).checkins).toEqual([
      { ...checkin, updatedAt: 30, deleted: true },
    ]);
  });

  it("stores a habit's bad-day version and gives it back", () => {
    post({ key: KEY, cursor: 0, habits: [{ ...habit, minimum: '1 page' }], checkins: [] });
    expect(post({ key: KEY, cursor: 0, habits: [], checkins: [] }).habits).toEqual([{ ...habit, minimum: '1 page' }]);
  });

  it("stores a habit's schedule, weekly goal and pauses", () => {
    const full = { ...habit, schedule: '12345', perWeek: 3, paused: '2026-12-01..2026-12-05;2026-12-10..' };
    post({ key: KEY, cursor: 0, habits: [full], checkins: [] });
    expect(post({ key: KEY, cursor: 0, habits: [], checkins: [] }).habits).toEqual([full]);
    expect(sheets.get('habits')!.cells[0].slice(8)).toEqual(['minimum', 'schedule', 'perWeek', 'paused', 'target', 'unit', 'kind']);
  });

  it('adds the bad-day column to a habits tab made by an older script, keeping its rows', () => {
    const old = new FakeSheet();
    old.cells = [
      ['id', 'name', 'color', 'position', 'createdAt', 'updatedAt', 'deletedAt', 'syncedAt'],
      ['a', 'Read', '#ff0000', '0', '1', '10', '', '5'],
    ];
    sheets.set('habits', old);

    post({ key: KEY, cursor: 0, habits: [{ ...habit, id: 'b', minimum: '5 minutes' }], checkins: [] });

    expect(old.cells[0][8]).toBe('minimum');
    const rows = post({ key: KEY, cursor: 0, habits: [], checkins: [] }).habits;
    expect(rows).toEqual([habit, { ...habit, id: 'b', minimum: '5 minutes' }]);
  });

  it('stamps ever-increasing sync times even when the clock stands still', () => {
    const a = post({ key: KEY, cursor: 0, habits: [habit], checkins: [] });
    const b = post({ key: KEY, cursor: a.cursor, habits: [{ ...habit, updatedAt: 11 }], checkins: [] });
    expect(b.cursor).toBe(a.cursor + 1);
    expect(b.habits).toHaveLength(1);
  });

  describe('security', () => {
    it('refuses to sync when SYNC_KEY is shorter than 16 characters', () => {
      props.set('SYNC_KEY', 'short');
      expect(post({ key: 'short', cursor: 0, habits: [], checkins: [] })).toEqual({ ok: false, error: 'weak-key' });
    });

    it('rejects a wrong key of any length', () => {
      for (const key of ['', 'x', KEY.slice(0, -1), KEY + 'x', 42]) {
        expect(post({ key, cursor: 0, habits: [], checkins: [] })).toEqual({ ok: false, error: 'bad-key' });
      }
    });

    it('rejects a request with too many rows', () => {
      const habits = Array.from({ length: 5001 }, (_, i) => ({ ...habit, id: `h${i}` }));
      expect(post({ key: KEY, cursor: 0, habits, checkins: [] })).toEqual({ ok: false, error: 'bad-request' });
    });

    it('skips rows with oversized or malformed fields', () => {
      const rows = [
        { ...habit, id: 'long-name', name: 'x'.repeat(61) },
        { ...habit, id: 'bad-colour', color: 'red;background:url(x)' },
        { ...habit, id: 'x'.repeat(65) },
        { ...habit, id: 'bad-kind', kind: 'evil' },
        { ...habit, id: 'ok' },
      ];
      const badDays = [
        { ...checkin, day: '06/12/2026' },
        { ...checkin, day: '' },
        { ...checkin, note: 'x'.repeat(301) },
        { ...checkin, day: '2026-12-07', note: 'fine' },
      ];
      post({ key: KEY, cursor: 0, habits: rows, checkins: badDays });
      const back = post({ key: KEY, cursor: 0, habits: [], checkins: [] });
      expect(back.habits.map((h: { id: string }) => h.id)).toEqual(['ok']);
      expect(back.checkins.map((c: { day: string }) => c.day)).toEqual(['2026-12-07']);
    });
  });
});
