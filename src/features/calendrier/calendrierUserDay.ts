/**
 * Calendar day in the user zone, built from Paris-day API pages (DB dates/hours are Paris wall time).
 * Pure helpers (no I/O), see useCalendrierDay for the fetching.
 */
import { REFERENCE_ZONE, convertWallTime, getUserTimeZone } from '../../components/heureTimeZone.ts';
import { getUserRowDateTime } from '../../components/userRowDateTime.ts';
import type { MatchDateTimeRow } from '../../components/userRowDateTime.ts';

type UserDayRow = MatchDateTimeRow & { RECLEUNIK: string | number };

/**
 * Paris dates whose matches may fall on the user-zone date `userDate`, ascending.
 * Always contains `userDate` itself (rows with an unknown hour keep their Paris date);
 * for a Paris-zone user, only `userDate`.
 */
export function getParisDatesForUserDay(
  userDate: string,
  userTimeZone: string = getUserTimeZone(),
  now: Date = new Date(),
): string[] {
  const userZone = { kind: 'iana', id: userTimeZone } as const;
  const dayStart = convertWallTime({ date: userDate, time: '00:00' }, userZone, REFERENCE_ZONE, now).date;
  const dayEnd = convertWallTime({ date: userDate, time: '23:59' }, userZone, REFERENCE_ZONE, now).date;
  return [...new Set([userDate, dayStart, dayEnd])]
    .filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date))
    .sort();
}

/**
 * Merges Paris-day pages (deduplicated by RECLEUNIK, first occurrence kept) and keeps the rows
 * whose user-zone date is `userDate` (an unknown hour leaves the Paris date unchanged).
 */
export function selectUserDayRows<T extends UserDayRow>(
  pages: readonly (readonly T[])[],
  userDate: string,
  toUserDate: (row: T) => string = (row) => getUserRowDateTime(row).date,
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const page of pages) {
    for (const row of page) {
      const key = String(row.RECLEUNIK);
      if (seen.has(key)) continue;
      seen.add(key);
      if (toUserDate(row) === userDate) result.push(row);
    }
  }
  return result;
}
