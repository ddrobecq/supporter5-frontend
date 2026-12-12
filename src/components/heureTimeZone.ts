/**
 * Hour conversion between time zones (pure, Intl only).
 *
 * Domain rules:
 * - DB hours are Europe/Paris wall-clock 'HH:MM' ('' = unknown); dates are 'YYYY-MM-DD' ('' = unknown).
 * - Display converts Paris -> browser zone; the date may shift by one day.
 * - Input: a plain hour is in the browser zone; an optional ' ZONE' suffix overrides it.
 * - When the date is unknown (''), the offset is computed for today's date and only the hour is converted
 *   (the returned date stays '').
 *
 * DST handling for wall times in an IANA zone:
 * - non-existent local time (spring-forward gap): shifted forward by the gap length
 *   (e.g. 02:30 Europe/Paris on 2026-03-29 is read as 03:30 CEST);
 * - ambiguous local time (fall-back overlap): the first occurrence (summer time) is chosen
 *   (e.g. 02:30 Europe/Paris on 2026-10-25 is read as 02:30 CEST = 00:30 UTC).
 */
import { normalizeHeureDigits } from './heureUtils.ts';

export const REFERENCE_TIME_ZONE = 'Europe/Paris';

export type ZoneDescriptor = { kind: 'iana'; id: string } | { kind: 'offset'; minutes: number };

export type WallDateTime = { date: string; time: string };

/** Converted wall date/time with the calendar-day shift it underwent (-1, 0 or +1 in practice). */
export type ShiftedWallDateTime = WallDateTime & { dayShift: number };

export type HeureInputParseResult =
  | { ok: true; time: string; zone?: ZoneDescriptor }
  | { ok: false; reason: string };

export type ZoneChoice = { code: string; label: string };

export const REFERENCE_ZONE: ZoneDescriptor = { kind: 'iana', id: REFERENCE_TIME_ZONE };

export const ZONE_CHOICES: readonly ZoneChoice[] = [
  { code: 'UTC', label: 'décalage (+x / -x)' },
  { code: 'CET', label: 'heure de Paris' },
  { code: 'EST', label: 'heure de New York' },
  { code: 'CST', label: 'heure de Chicago' },
];

const NAMED_ZONES: Record<string, string> = {
  CET: REFERENCE_TIME_ZONE,
  EST: 'America/New_York',
  CST: 'America/Chicago',
};

const MIN_OFFSET_MINUTES = -12 * 60;
const MAX_OFFSET_MINUTES = 14 * 60;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

const UNKNOWN_ZONE_REASON = 'Fuseau non reconnu (ex. : UTC+1, CET, EST, CST)';

/** Browser time zone (IANA id); falls back to the reference zone if Intl does not expose it. */
export function getUserTimeZone(): string {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zone || REFERENCE_TIME_ZONE;
}

export function filterZoneChoices(prefix: string): ZoneChoice[] {
  const needle = prefix.trim().toUpperCase();
  return ZONE_CHOICES.filter((choice) => choice.code.startsWith(needle));
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/** Offset (minutes, east positive) of the zone at the given UTC instant (minute precision). */
function offsetAt(zone: ZoneDescriptor, utcMs: number): number {
  if (zone.kind === 'offset') return zone.minutes;
  const parts = getFormatter(zone.id).formatToParts(new Date(utcMs));
  const get = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const wallMs = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'));
  return Math.round((wallMs - utcMs) / MINUTE_MS);
}

/** UTC instant of a wall time (expressed as a pseudo-UTC timestamp) in the zone; see module doc for DST rules. */
function wallToUtc(zone: ZoneDescriptor, wallMs: number): number {
  if (zone.kind === 'offset') return wallMs - zone.minutes * MINUTE_MS;
  const offsetBefore = offsetAt(zone, wallMs - DAY_MS);
  const offsetAfter = offsetAt(zone, wallMs + DAY_MS);
  const valid = [offsetBefore, offsetAfter]
    .map((offset) => wallMs - offset * MINUTE_MS)
    .filter((utcMs) => wallMs - offsetAt(zone, utcMs) * MINUTE_MS === utcMs);
  if (valid.length > 0) return Math.min(...valid);
  // Gap: reading the wall time with the pre-transition offset lands after the transition,
  // i.e. the wall time shifted forward by the gap length.
  return wallMs - offsetBefore * MINUTE_MS;
}

const pad2 = (value: number): string => String(value).padStart(2, '0');

function parseIsoDate(date: string): [number, number, number] | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return [year, month, day];
}

function parseWallTime(time: string): [number, number] | null {
  const digits = normalizeHeureDigits(time);
  if (!/^\d{4}$/.test(digits)) return null;
  const hour = Number(digits.slice(0, 2));
  const minute = Number(digits.slice(2));
  if (hour > 23 || minute > 59) return null;
  return [hour, minute];
}

function todayIn(zone: ZoneDescriptor, now: Date): [number, number, number] {
  const nowMs = Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS;
  const wall = new Date(nowMs + offsetAt(zone, nowMs) * MINUTE_MS);
  return [wall.getUTCFullYear(), wall.getUTCMonth() + 1, wall.getUTCDate()];
}

/**
 * Converts a wall date/time from one zone to another and reports the calendar-day shift
 * (target day minus source day; for an unknown date, computed on today's date).
 * - time '' (unknown) or unparsable date/time: returned unchanged, dayShift 0.
 * - date '' (unknown): offsets computed for today's date (in `from`, via `now`), returned date stays ''.
 */
export function convertWallTimeWithShift(
  value: WallDateTime,
  from: ZoneDescriptor,
  to: ZoneDescriptor,
  now: Date = new Date(),
): ShiftedWallDateTime {
  const time = parseWallTime(value.time);
  if (!time) return { ...value, dayShift: 0 };
  const unknownDate = value.date === '';
  const ymd = unknownDate ? todayIn(from, now) : parseIsoDate(value.date);
  if (!ymd) return { ...value, dayShift: 0 };

  const wallMs = Date.UTC(ymd[0], ymd[1] - 1, ymd[2], time[0], time[1]);
  const utcMs = wallToUtc(from, wallMs);
  const target = new Date(utcMs + offsetAt(to, utcMs) * MINUTE_MS);
  const targetTime = `${pad2(target.getUTCHours())}:${pad2(target.getUTCMinutes())}`;
  const targetDayMs = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate());
  const dayShift = Math.round((targetDayMs - Date.UTC(ymd[0], ymd[1] - 1, ymd[2])) / DAY_MS);
  if (unknownDate) return { date: '', time: targetTime, dayShift };
  const targetDate = `${target.getUTCFullYear()}-${pad2(target.getUTCMonth() + 1)}-${pad2(target.getUTCDate())}`;
  return { date: targetDate, time: targetTime, dayShift };
}

/**
 * Converts a wall date/time from one zone to another.
 * - time '' (unknown) or unparsable date/time: returned unchanged.
 * - date '' (unknown): offsets computed for today's date (in `from`, via `now`), returned date stays ''.
 */
export function convertWallTime(
  value: WallDateTime,
  from: ZoneDescriptor,
  to: ZoneDescriptor,
  now: Date = new Date(),
): WallDateTime {
  const { date, time } = convertWallTimeWithShift(value, from, to, now);
  return { date, time };
}

/** DB value (Paris wall time) -> user zone (browser zone by default). */
export function toUserDisplay(
  value: WallDateTime,
  userTimeZone: string = getUserTimeZone(),
  now: Date = new Date(),
): WallDateTime {
  return convertWallTime(value, REFERENCE_ZONE, { kind: 'iana', id: userTimeZone }, now);
}

/** User input (explicit zone, or user zone by default) -> DB value (Paris wall time). */
export function fromUserInput(
  value: WallDateTime & { zone?: ZoneDescriptor },
  userTimeZone: string = getUserTimeZone(),
  now: Date = new Date(),
): WallDateTime {
  const from = value.zone ?? { kind: 'iana', id: userTimeZone };
  return convertWallTime({ date: value.date, time: value.time }, from, REFERENCE_ZONE, now);
}

type ZoneParseResult = { ok: true; zone: ZoneDescriptor } | { ok: false; reason: string };

function parseZoneSuffix(text: string): ZoneParseResult {
  const code = text.toUpperCase();
  const named = NAMED_ZONES[code];
  if (named) return { ok: true, zone: { kind: 'iana', id: named } };
  if (code === 'UTC') return { ok: true, zone: { kind: 'offset', minutes: 0 } };

  const match = /^UTC([+-])(\d{1,2})(?:[:H](\d{2}))?$/.exec(code);
  if (!match) return { ok: false, reason: UNKNOWN_ZONE_REASON };
  const minutesPart = match[3] ? Number(match[3]) : 0;
  if (minutesPart > 59) return { ok: false, reason: UNKNOWN_ZONE_REASON };
  const sign = match[1] === '-' ? -1 : 1;
  const minutes = sign * (Number(match[2]) * 60 + minutesPart);
  if (minutes < MIN_OFFSET_MINUTES || minutes > MAX_OFFSET_MINUTES) {
    return { ok: false, reason: 'Décalage hors plage (de UTC-12 à UTC+14)' };
  }
  // 'UTC-0' would yield -0: normalize to 0.
  return { ok: true, zone: { kind: 'offset', minutes: minutes === 0 ? 0 : minutes } };
}

/**
 * Parses a typed hour: 'HHhMM', 'HH:MM', 'HHMM', 'HHh' or 'HH', optionally followed by a space and a zone
 * ('UTC', 'UTC+1', 'UTC-5', 'UTC+5:30', 'UTC+5h30', 'CET', 'EST', 'CST'; case-insensitive).
 * Empty text is valid (unknown hour): { ok: true, time: '' }.
 */
export function parseHeureInput(text: string): HeureInputParseResult {
  const trimmed = text.trim();
  if (!trimmed) return { ok: true, time: '' };

  const tokens = trimmed.split(/\s+/);
  if (tokens.length > 2) return { ok: false, reason: UNKNOWN_ZONE_REASON };
  const [hourText, zoneText] = tokens;

  const hourMatch = /^(\d{2})(?:h|[:h]?(\d{2}))?$/i.exec(hourText);
  if (!hourMatch) {
    if (/^[\d:h]*\d[a-z]/i.test(hourText) || /^[\d:]*\dh[a-z]/i.test(hourText)) {
      return { ok: false, reason: 'Séparez l’heure et le fuseau par un espace (ex. : 20h00 EST)' };
    }
    return { ok: false, reason: 'Heure non reconnue (ex. : 20h45)' };
  }
  const hour = Number(hourMatch[1]);
  const minute = hourMatch[2] ? Number(hourMatch[2]) : 0;
  if (hour > 23 || minute > 59) {
    return { ok: false, reason: 'Heure invalide (de 00h00 à 23h59)' };
  }
  const time = `${pad2(hour)}:${pad2(minute)}`;

  if (zoneText === undefined) return { ok: true, time };
  const zone = parseZoneSuffix(zoneText);
  if (!zone.ok) return zone;
  return { ok: true, time, zone: zone.zone };
}

/** 'HH:MM' -> 'HHhMM' (other values returned unchanged). */
export function formatHeureLabel(time: string): string {
  return /^\d{2}:\d{2}$/.test(time) ? `${time.slice(0, 2)}h${time.slice(3)}` : time;
}

/** Normalizes a DB hour ('HH:MM', 'HH:MM:SS', 'HHMM', 'HHhMM', null...) to 'HH:MM', or '' when not a valid hour. */
function normalizeDbTime(value: unknown): string {
  const time = parseWallTime(String(value ?? ''));
  return time ? `${pad2(time[0])}:${pad2(time[1])}` : '';
}

export type UserHeureDisplay = {
  /** Hour in the user zone, 'HHhMM'; '' when unknown; an unparsable DB value is returned trimmed. */
  label: string;
  /** Date in the user zone (shifted when the conversion crosses midnight); the DB date when the hour is unknown. */
  date: string;
  dayShift: number;
};

/**
 * Single formatter for read-only displays of DB hours (Paris wall time) in the user zone.
 * `date` is the related DB date ('YYYY-MM-DD'); '' or absent = hour-only conversion (offset of today).
 */
export function formatUserHeure(
  value: { date?: unknown; time: unknown },
  userTimeZone: string = getUserTimeZone(),
  now: Date = new Date(),
): UserHeureDisplay {
  const rawDate = String(value.date ?? '').trim();
  const time = normalizeDbTime(value.time);
  if (!time) {
    const raw = String(value.time ?? '').trim();
    if (/^(null|undefined)$/i.test(raw)) return { label: '', date: rawDate, dayShift: 0 };
    return { label: raw, date: rawDate, dayShift: 0 };
  }
  const date = parseIsoDate(rawDate) ? rawDate : '';
  const converted = convertWallTimeWithShift({ date, time }, REFERENCE_ZONE, { kind: 'iana', id: userTimeZone }, now);
  return {
    label: formatHeureLabel(converted.time),
    date: date ? converted.date : rawDate,
    dayShift: converted.dayShift,
  };
}

/** Instant of a DB date + hour (Paris wall time); null when the date or the hour is missing or invalid. */
export function parisWallTimeToDate(date: unknown, time: unknown): Date | null {
  const ymd = parseIsoDate(String(date ?? '').trim());
  const hm = parseWallTime(String(time ?? ''));
  if (!ymd || !hm) return null;
  return new Date(wallToUtc(REFERENCE_ZONE, Date.UTC(ymd[0], ymd[1] - 1, ymd[2], hm[0], hm[1])));
}
