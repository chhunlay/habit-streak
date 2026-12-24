/**
 * Habit Streaks sync: paste this into your Google Sheet (Extensions → Apps Script).
 *
 * Setup steps are in the README, under "Sync with Google Sheets".
 * Project Settings → Script properties needs SYNC_KEY = your secret key.
 *
 * The app sends the rows it changed and gets back every row changed since its
 * last sync. The row changed last wins; on a tie the Sheet's copy stays.
 */

const TABS = {
  habits: {
    // New columns go at the end, so a Sheet made by an older script keeps its data in place
    cols: [
      'id', 'name', 'color', 'position', 'createdAt', 'updatedAt', 'deletedAt', 'syncedAt',
      'minimum', 'schedule', 'perWeek', 'paused', 'target', 'unit', 'kind',
    ],
    key: (r) => r.id,
  },
  checkins: {
    cols: ['habitId', 'day', 'updatedAt', 'deleted', 'syncedAt', 'note', 'count'],
    key: (r) => r.habitId + '|' + r.day,
  },
};
// Security: SYNC_KEY is the only thing stopping strangers, since the web app
// link accepts requests from anyone. A short key could be guessed.
const MIN_KEY_LENGTH = 16;
// The most rows one request may send; a full first sync stays far below this
const MAX_ROWS = 5000;
// The longest text the app makes, per column (the same as src/limits.ts)
const MAX_TEXT = { id: 64, habitId: 64, name: 60, minimum: 60, unit: 20, note: 300, schedule: 7, paused: 2000, color: 7, kind: 5 };
const FORMAT = { color: /^#[0-9a-fA-F]{6}$/, day: /^\d{4}-\d\d-\d\d$/, schedule: /^[0-6]*$/, kind: /^(quit)?$/ };

const NUMBER_COLS = ['position', 'createdAt', 'updatedAt', 'deletedAt', 'syncedAt', 'perWeek', 'target', 'count'];
// Text an older app version doesn't send: stored as an empty cell
const OPTIONAL_TEXT = ['minimum', 'schedule', 'paused', 'note', 'unit', 'kind'];

/** Opening the link in a browser shows this, so you can check the deployment works. */
function doGet() {
  return ContentService.createTextOutput('Habit Streaks sync is running. Paste this link into the app.');
}

function doPost(e) {
  let lock = null;
  try {
    let req;
    try {
      req = JSON.parse(e.postData.contents);
    } catch (err) {
      return reply({ ok: false, error: 'bad-request' });
    }

    const props = PropertiesService.getScriptProperties();
    const secret = props.getProperty('SYNC_KEY');
    if (!secret || secret.length < MIN_KEY_LENGTH) return reply({ ok: false, error: 'weak-key' });
    if (!sameKey(req.key, secret)) return reply({ ok: false, error: 'bad-key' });
    if (typeof req.cursor !== 'number' || !Array.isArray(req.habits) || !Array.isArray(req.checkins)) {
      return reply({ ok: false, error: 'bad-request' });
    }
    if (req.habits.length > MAX_ROWS || req.checkins.length > MAX_ROWS) return reply({ ok: false, error: 'bad-request' });

    lock = LockService.getScriptLock();
    lock.waitLock(20000);

    // syncedAt comes from this script's clock and always goes up, so it works
    // as the pull cursor even when a phone's clock is wrong
    let last = Number(props.getProperty('LAST_SYNCED_AT')) || 0;
    const stamp = () => (last = Math.max(Date.now(), last + 1));

    const out = { ok: true, cursor: req.cursor, habits: [], checkins: [] };
    for (const name of ['habits', 'checkins']) {
      const tab = TABS[name];
      const sheet = getTab(name, tab.cols);
      const rows = readRows(sheet, tab.cols);
      const index = new Map(rows.map((r, i) => [tab.key(r), i]));
      let changed = false;
      // Rows a device sent an older copy of: it gets the Sheet's copy back
      const lost = new Set();

      for (const incoming of req[name]) {
        const row = fromApp(incoming, tab.cols);
        if (!row) continue;
        const key = tab.key(row);
        const i = index.get(key);
        if (i !== undefined && !(row.updatedAt > rows[i].updatedAt)) {
          if (row.updatedAt < rows[i].updatedAt) lost.add(i);
          continue;
        }
        row.syncedAt = stamp();
        if (i === undefined) {
          index.set(key, rows.length);
          rows.push(row);
        } else {
          rows[i] = row;
        }
        changed = true;
      }
      if (changed) writeRows(sheet, tab.cols, rows);

      rows.forEach((r, i) => {
        if (r.syncedAt > req.cursor || lost.has(i)) out[name].push(toApp(r, tab.cols));
        if (r.syncedAt > req.cursor) out.cursor = Math.max(out.cursor, r.syncedAt);
      });
    }
    props.setProperty('LAST_SYNCED_AT', String(last));
    return reply(out);
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'server' });
  } finally {
    if (lock) lock.releaseLock();
  }
}

/** Compare keys in the same time whatever they hold, so timing gives no hint of how much matched. */
function sameKey(given, secret) {
  if (typeof given !== 'string') return false;
  let diff = given.length ^ secret.length;
  for (let i = 0; i < secret.length; i++) diff |= (given.charCodeAt(i) || 0) ^ secret.charCodeAt(i);
  return diff === 0;
}

function reply(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

/** The tab, created if missing, with its header row brought up to date. Every cell is plain text. */
function getTab(name, cols) {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = book.getSheetByName(name);
  if (!sheet) {
    sheet = book.insertSheet(name);
    sheet.setFrozenRows(1);
  }
  const header = sheet.getRange(1, 1, 1, cols.length);
  if (cols.some((c, i) => header.getValues()[0][i] !== c)) header.setValues([cols]).setFontWeight('bold');
  return sheet;
}

function readRows(sheet, cols) {
  const n = sheet.getLastRow() - 1;
  if (n < 1) return [];
  return sheet
    .getRange(2, 1, n, cols.length)
    .getValues()
    .map((values) => {
      const row = {};
      cols.forEach((c, i) => {
        const v = values[i];
        if (NUMBER_COLS.includes(c)) row[c] = v === '' ? undefined : Number(v);
        else if (c === 'deleted') row[c] = v === true || v === 'true';
        else row[c] = String(v);
      });
      return row;
    });
}

function writeRows(sheet, cols, rows) {
  const values = rows.map((r) => cols.map((c) => (r[c] === undefined || r[c] === false ? '' : String(r[c]))));
  // Plain text, so "2026-12-06" stays text and isn't turned into a date
  sheet.getRange(2, 1, values.length, cols.length).setNumberFormat('@').setValues(values);
}

/** Keep only known columns, with the right types; null for a row that can't be stored. */
function fromApp(r, cols) {
  if (!r || typeof r.updatedAt !== 'number') return null;
  const row = {};
  for (const c of cols) {
    if (c === 'syncedAt') continue;
    if (NUMBER_COLS.includes(c)) row[c] = typeof r[c] === 'number' ? r[c] : undefined;
    else if (c === 'deleted') row[c] = r[c] === true;
    else if (OPTIONAL_TEXT.includes(c)) row[c] = typeof r[c] === 'string' ? r[c] : '';
    else if (typeof r[c] === 'string') row[c] = r[c];
    else return null;
    if (typeof row[c] === 'string') {
      if (MAX_TEXT[c] !== undefined && row[c].length > MAX_TEXT[c]) return null;
      // Optional text may be empty; required text like day and color must match
      const empty = row[c] === '' && OPTIONAL_TEXT.includes(c);
      if (FORMAT[c] && !empty && !FORMAT[c].test(row[c])) return null;
    }
  }
  return row;
}

/** Back to the app's shape: no syncedAt, no empty optional fields. */
function toApp(r, cols) {
  const out = {};
  for (const c of cols) {
    if (c === 'syncedAt' || r[c] === undefined || r[c] === false) continue;
    if (OPTIONAL_TEXT.includes(c) && r[c] === '') continue;
    out[c] = r[c];
  }
  return out;
}
