/**
 * Match rows (Paris DATE + HEURE in the DB) seen in the user's zone, for grids.
 *
 * - Display, sorting and day grouping use the user-zone date/time, so that date and hour stay consistent
 *   when the conversion crosses midnight. An unknown hour leaves the date unchanged.
 * - A date typed in a grid is a user-zone date, combined with the row's displayed user-zone hour,
 *   then converted back to Paris (see resolveUserDateEdit).
 */
import {
  REFERENCE_TIME_ZONE,
  REFERENCE_ZONE,
  convertWallTime,
  formatUserHeure,
  getUserTimeZone,
} from './heureTimeZone.ts';

export type UserRowDateTime = {
  /** User-zone date 'YYYY-MM-DD'; the DB date as is when the hour is unknown or the date invalid. */
  date: string;
  /** User-zone hour 'HH:MM'; '' when unknown or unparsable. */
  time: string;
  /** Hour label 'HHhMM' (see formatUserHeure); '' when unknown. */
  label: string;
};

export type MatchDateTimeRow = { DATE?: unknown; HEURE?: unknown };

function labelToTime(label: string): string {
  return /^\d{2}h\d{2}$/.test(label) ? `${label.slice(0, 2)}:${label.slice(3)}` : '';
}

/** User-zone date/time of a DB date + hour (Paris wall time). */
export function toUserRowDateTime(
  value: { date?: unknown; time: unknown },
  userTimeZone: string = getUserTimeZone(),
  now: Date = new Date(),
): UserRowDateTime {
  const shown = formatUserHeure(value, userTimeZone, now);
  return { date: shown.date, time: labelToTime(shown.label), label: shown.label };
}

type CacheEntry = { zone: string; date: unknown; heure: unknown; result: UserRowDateTime };

const rowCache = new WeakMap<object, CacheEntry>();

/**
 * Memoised user-zone date/time of a row (browser zone), computed once per row object.
 * The cache entry is reused only while the row's DATE/HEURE and the browser zone are unchanged.
 */
export function getUserRowDateTime(row: MatchDateTimeRow): UserRowDateTime {
  const zone = getUserTimeZone();
  const cached = rowCache.get(row);
  if (cached && cached.zone === zone && cached.date === row.DATE && cached.heure === row.HEURE) {
    return cached.result;
  }
  const result = toUserRowDateTime({ date: row.DATE, time: row.HEURE }, zone);
  rowCache.set(row, { zone, date: row.DATE, heure: row.HEURE, result });
  return result;
}

/** Chronological order in the user zone: user date, then user hour ('' first). */
export function compareUserRowDateTime(a: MatchDateTimeRow, b: MatchDateTimeRow): number {
  const left = getUserRowDateTime(a);
  const right = getUserRowDateTime(b);
  const dateCmp = left.date.localeCompare(right.date);
  if (dateCmp !== 0) return dateCmp;
  return left.time.localeCompare(right.time);
}

export type UserDateEditResolution = {
  /** Paris date to store. */
  date: string;
  /** Paris hour 'HH:MM' after the edit ('' when the hour is unknown). */
  time: string;
  /** True when the Paris hour differs from the stored one (DST offset change between the two dates). */
  timeChanged: boolean;
};

/**
 * Paris DATE (and HEURE) to store when the user types `userDate` (user zone) for a row whose hour
 * is displayed in the user zone. Without a known hour, the typed date is stored as is.
 */
export function resolveUserDateEdit(
  row: { date?: unknown; time: unknown },
  userDate: string,
  userTimeZone: string = getUserTimeZone(),
  now: Date = new Date(),
): UserDateEditResolution {
  const shown = toUserRowDateTime(row, userTimeZone, now);
  if (!shown.time || !userDate) return { date: userDate, time: '', timeChanged: false };
  const paris = convertWallTime({ date: userDate, time: shown.time }, { kind: 'iana', id: userTimeZone }, REFERENCE_ZONE, now);
  const currentTime = toUserRowDateTime(row, REFERENCE_TIME_ZONE, now).time;
  return { date: paris.date, time: paris.time, timeChanged: paris.time !== currentTime };
}
