// The largest values the app itself ever makes. Rows from outside (a backup
// file) that go past them were made or edited by something else and are
// skipped. apps-script/Code.gs keeps the same limits for rows it stores:
// change both together.

export const MAX_ROWS = 1000;
export const MAX_CHECKINS = 200_000;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

const TEXT: Record<string, number> = {
  id: 64,
  habitId: 64,
  name: 60,
  minimum: 60,
  unit: 20,
  note: 300,
  schedule: 7,
  paused: 2000,
};

const DAY = /^\d{4}-\d\d-\d\d$/;
const COLOR = /^#[0-9a-f]{6}$/i;

/** True when every field of a habit or check-in is within what the app makes. */
export function withinLimits(row: Record<string, unknown>): boolean {
  for (const [field, max] of Object.entries(TEXT)) {
    const v = row[field];
    if (v !== undefined && (typeof v !== 'string' || v.length > max)) return false;
  }
  if ('color' in row && !COLOR.test(String(row.color))) return false;
  if ('day' in row && !DAY.test(String(row.day))) return false;
  if (row.schedule !== undefined && !/^[0-6]*$/.test(row.schedule as string)) return false;
  if (row.kind !== undefined && row.kind !== 'quit') return false;
  return true;
}
