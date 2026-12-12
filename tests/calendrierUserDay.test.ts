import test from 'node:test'
import assert from 'node:assert/strict'
import { getParisDatesForUserDay, selectUserDayRows } from '../src/features/calendrier/calendrierUserDay.ts'
import { toUserRowDateTime } from '../src/components/userRowDateTime.ts'

const NY = 'America/New_York'
const PARIS = 'Europe/Paris'
const TOKYO = 'Asia/Tokyo'
const NOW = new Date(Date.UTC(2026, 10, 15, 12, 0))

type Row = { RECLEUNIK: number; DATE: string; HEURE: string }

const inZone = (zone: string) => (row: Row): string => toUserRowDateTime({ date: row.DATE, time: row.HEURE }, zone, NOW).date

test('getParisDatesForUserDay only needs the same day for a Paris user', () => {
  assert.deepEqual(getParisDatesForUserDay('2026-11-14', PARIS, NOW), ['2026-11-14'])
})

test('getParisDatesForUserDay adds the next Paris day west of Paris', () => {
  assert.deepEqual(getParisDatesForUserDay('2026-11-14', NY, NOW), ['2026-11-14', '2026-11-15'])
})

test('getParisDatesForUserDay adds the previous Paris day east of Paris', () => {
  assert.deepEqual(getParisDatesForUserDay('2026-11-15', TOKYO, NOW), ['2026-11-14', '2026-11-15'])
})

test('selectUserDayRows merges, dedupes and keeps the user-zone day', () => {
  const day14: Row[] = [
    { RECLEUNIK: 1, DATE: '2026-11-14', HEURE: '20:45' },
    { RECLEUNIK: 2, DATE: '2026-11-14', HEURE: '' },
    { RECLEUNIK: 3, DATE: '2026-11-14', HEURE: '03:00' },
  ]
  const day15: Row[] = [
    { RECLEUNIK: 4, DATE: '2026-11-15', HEURE: '01:00' },
    { RECLEUNIK: 5, DATE: '2026-11-15', HEURE: '20:45' },
    { RECLEUNIK: 1, DATE: '2026-11-14', HEURE: '20:45' },
  ]
  const ids = (rows: Row[]) => rows.map((row) => row.RECLEUNIK)

  // New York: 01:00 Paris on 15/11 is 19:00 on 14/11, 03:00 Paris on 14/11 is 21:00 on 13/11;
  // an unknown hour keeps its Paris date.
  assert.deepEqual(ids(selectUserDayRows([day14, day15], '2026-11-14', inZone(NY))), [1, 2, 4])
  assert.deepEqual(ids(selectUserDayRows([day15], '2026-11-15', inZone(NY))), [5])
  // Paris: identity.
  assert.deepEqual(ids(selectUserDayRows([day14], '2026-11-14', inZone(PARIS))), [1, 2, 3])
  assert.deepEqual(selectUserDayRows([], '2026-11-14', inZone(PARIS)), [])
})
