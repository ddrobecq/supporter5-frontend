import { getUserRowDateTime } from '../../components/userRowDateTime';
import type { TourMatchRow, TourParticipantRow } from './types';

/** Order of the rows as displayed: user-zone date then hour (a converted hour may cross midnight). */
export function compareDateHeure(a: TourMatchRow, b: TourMatchRow): number {
  const left = getUserRowDateTime(a);
  const right = getUserRowDateTime(b);
  return `${left.date} ${left.time}`.localeCompare(`${right.date} ${right.time}`, 'fr', { sensitivity: 'base' });
}

export function normalizeCircId(value: unknown): string {
  return String(value ?? '').trim();
}

export function getParticipantIdentityKey(row: TourParticipantRow): string {
  const clubId = String(row.IDCLUB ?? '').trim();
  if (clubId) {
    return `club:${clubId}`;
  }

  const source = String(row.PASource ?? '').trim();
  if (source) {
    return `src:${source}`;
  }

  return `pacleunik:${String(row.PACLEUNIK)}`;
}
