// Conflict rule shared by the app and the Apps Script: the row changed last
// wins; on a tie the copy already stored stays.

export const habitKey = (id: string): string => `h:${id}`;

export const checkinKey = (habitId: string, day: string): string => `c:${habitId}:${day}`;

export function isNewer(local: { updatedAt: number } | undefined, remote: { updatedAt: number }): boolean {
  return !local || remote.updatedAt > local.updatedAt;
}
