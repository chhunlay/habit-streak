// Days are "YYYY-MM-DD" keys in the phone's local time, never UTC,
// so a check-in at 11 pm stays on the right day.

const pad = (n: number): string => String(n).padStart(2, '0');

export function toKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fromKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

export function todayKey(): string {
  return toKey(new Date());
}

/** Return the Sunday on or before the given day. */
export function startOfWeek(d: Date): Date {
  return addDays(d, -d.getDay());
}

export function formatDay(key: string): string {
  return fromKey(key).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}
