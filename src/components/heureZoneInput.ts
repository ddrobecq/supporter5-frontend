/**
 * Pure helpers behind the hour inputs with an optional time-zone suffix (TimeInputField, grid editors).
 *
 * - The field text is in the user's zone: 'HHhMM', optionally followed by a space and a zone ('20h00 EST').
 * - The stored value is the Paris wall time 'HH:MM' ('' = unknown) of a related Paris date ('' = date-less).
 * - The user's typed hour is anchored on the user-zone date of the current value (the related date itself
 *   when there is no value yet), so validating an unchanged text never shifts the date.
 */
import {
  REFERENCE_ZONE,
  convertWallTimeWithShift,
  filterZoneChoices,
  formatHeureLabel,
  formatUserHeure,
  getUserTimeZone,
  parseHeureInput,
} from './heureTimeZone.ts';
import type { ZoneChoice, ZoneDescriptor } from './heureTimeZone.ts';

export type HeureInputContext = {
  /** Current stored value: Paris 'HH:MM' or ''. */
  value: string;
  /** Related Paris date 'YYYY-MM-DD'; '' = date-less (hour-only conversion). */
  date: string;
};

export type HeureInputResolution =
  | {
    ok: true;
    /** Paris 'HH:MM', or '' when the field was cleared. */
    parisTime: string;
    /** Days to add to the related Paris date (always 0 when date-less or cleared). */
    dayShift: number;
    /** Normalized field text (user zone, no suffix). */
    displayText: string;
  }
  | { ok: false; reason: string };

function formatHourDigits(hourPart: string): string {
  const digits = hourPart.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  if (digits.length === 3) return `${digits.slice(0, 2)}h${digits.slice(2)}`;
  const hour = Math.min(23, Number(digits.slice(0, 2)));
  const minute = Math.min(59, Number(digits.slice(2)));
  return `${String(hour).padStart(2, '0')}h${String(minute).padStart(2, '0')}`;
}

/**
 * Normalizes the text while typing: a purely numeric hour part keeps the historical behaviour
 * ('2000' -> '20h00', clamped to 23h59); the zone suffix (after the first space) is upper-cased.
 * Any other hour text is kept as typed, so that validation can report why it is invalid.
 */
export function formatHeureInputText(raw: string): string {
  const spaceIndex = raw.search(/\s/);
  const hourPart = spaceIndex < 0 ? raw : raw.slice(0, spaceIndex);
  const hourText = /^[\d:hH]*$/.test(hourPart) ? formatHourDigits(hourPart) : hourPart;
  if (spaceIndex < 0) return hourText;
  return `${hourText} ${raw.slice(spaceIndex).trimStart().toUpperCase()}`;
}

/** True when the caret position is inside the zone suffix (after the first space). */
export function isInZonePart(text: string, caret: number): boolean {
  return /\s/.test(text.slice(0, caret));
}

/**
 * Zone choices to suggest for the text: only once a complete 'HHhMM' is followed by a space,
 * filtered by the typed prefix. Empty once the suffix is a full code with nothing else to propose.
 */
export function getZoneSuggestions(text: string): ZoneChoice[] {
  const spaceIndex = text.search(/\s/);
  if (spaceIndex < 0) return [];
  if (!/^\d{2}h\d{2}$/i.test(text.slice(0, spaceIndex))) return [];
  const typed = text.slice(spaceIndex).trim().toUpperCase();
  const choices = filterZoneChoices(typed);
  if (choices.length === 1 && choices[0].code === typed) return [];
  return choices;
}

/** Replaces the zone suffix with the chosen code ('20h00 C' + 'CET' -> '20h00 CET'). */
export function applyZoneChoice(text: string, code: string): string {
  const spaceIndex = text.search(/\s/);
  const hourPart = spaceIndex < 0 ? text : text.slice(0, spaceIndex);
  return `${hourPart} ${code}`;
}

function userZone(userTimeZone: string): ZoneDescriptor {
  return { kind: 'iana', id: userTimeZone };
}

/** User-zone date on which a typed hour is anchored (see module doc). */
function userAnchor(context: HeureInputContext, userTimeZone: string, now: Date): { date: string; shiftFromParis: number } {
  if (!context.date || !context.value) return { date: context.date, shiftFromParis: 0 };
  const shown = convertWallTimeWithShift({ date: context.date, time: context.value }, REFERENCE_ZONE, userZone(userTimeZone), now);
  return { date: shown.date, shiftFromParis: shown.dayShift };
}

/** Field text for a stored value: the Paris hour shown in the user zone ('HHhMM'), '' when unknown. */
export function heureValueToInputText(
  context: HeureInputContext,
  userTimeZone: string = getUserTimeZone(),
  now: Date = new Date(),
): string {
  if (!context.value) return '';
  return formatUserHeure({ date: context.date, time: context.value }, userTimeZone, now).label;
}

/**
 * Conversion preview shown under the field when a zone suffix is typed,
 * e.g. 'UTC-5 → 02h00 heure de Paris, le lendemain'; '' without a valid suffix.
 */
export function describeZonePreview(
  text: string,
  context: HeureInputContext,
  userTimeZone: string = getUserTimeZone(),
  now: Date = new Date(),
): string {
  const parsed = parseHeureInput(text);
  if (!parsed.ok || !parsed.zone || !parsed.time) return '';
  const anchor = userAnchor(context, userTimeZone, now);
  const paris = convertWallTimeWithShift({ date: anchor.date, time: parsed.time }, parsed.zone, REFERENCE_ZONE, now);
  const zoneLabel = text.trim().split(/\s+/)[1].toUpperCase();
  const dayLabel = paris.dayShift > 0 ? ', le lendemain' : paris.dayShift < 0 ? ', la veille' : '';
  return `${zoneLabel} → ${formatHeureLabel(paris.time)} heure de Paris${dayLabel}`;
}

/** Validates the field text and converts it to the stored Paris value. */
export function resolveHeureInput(
  text: string,
  context: HeureInputContext,
  userTimeZone: string = getUserTimeZone(),
  now: Date = new Date(),
): HeureInputResolution {
  const parsed = parseHeureInput(text);
  if (!parsed.ok) return parsed;
  if (!parsed.time) return { ok: true, parisTime: '', dayShift: 0, displayText: '' };

  const anchor = userAnchor(context, userTimeZone, now);
  const from = parsed.zone ?? userZone(userTimeZone);
  const paris = convertWallTimeWithShift({ date: anchor.date, time: parsed.time }, from, REFERENCE_ZONE, now);
  const shown = parsed.zone
    ? convertWallTimeWithShift({ date: anchor.date, time: parsed.time }, from, userZone(userTimeZone), now).time
    : parsed.time;
  return {
    ok: true,
    parisTime: paris.time,
    dayShift: context.date ? anchor.shiftFromParis + paris.dayShift : 0,
    displayText: formatHeureLabel(shown),
  };
}
