import test from 'node:test'
import assert from 'node:assert/strict'
import {
  REFERENCE_ZONE,
  convertWallTime,
  filterZoneChoices,
  fromUserInput,
  parseHeureInput,
  toUserDisplay,
  type ZoneDescriptor,
} from '../src/components/heureTimeZone.ts'

const UTC: ZoneDescriptor = { kind: 'offset', minutes: 0 }
const NEW_YORK: ZoneDescriptor = { kind: 'iana', id: 'America/New_York' }
const CHICAGO: ZoneDescriptor = { kind: 'iana', id: 'America/Chicago' }

function inputToParis(text: string, date: string, userTimeZone = 'Europe/Paris', now?: Date) {
  const parsed = parseHeureInput(text)
  assert.ok(parsed.ok, `parse failed for ${text}`)
  return fromUserInput({ date, time: parsed.time, zone: parsed.zone }, userTimeZone, now)
}

test('Paris spring-forward 2026-03-29: gap shifted forward, around it exact', () => {
  assert.deepEqual(convertWallTime({ date: '2026-03-29', time: '01:30' }, REFERENCE_ZONE, UTC), { date: '2026-03-29', time: '00:30' })
  assert.deepEqual(convertWallTime({ date: '2026-03-29', time: '02:30' }, REFERENCE_ZONE, UTC), { date: '2026-03-29', time: '01:30' })
  assert.deepEqual(convertWallTime({ date: '2026-03-29', time: '03:00' }, REFERENCE_ZONE, UTC), { date: '2026-03-29', time: '01:00' })
  assert.deepEqual(convertWallTime({ date: '2026-03-29', time: '01:00' }, UTC, REFERENCE_ZONE), { date: '2026-03-29', time: '03:00' })
})

test('Paris fall-back 2026-10-25: ambiguous time takes first occurrence', () => {
  assert.deepEqual(convertWallTime({ date: '2026-10-25', time: '02:30' }, REFERENCE_ZONE, UTC), { date: '2026-10-25', time: '00:30' })
  assert.deepEqual(convertWallTime({ date: '2026-10-25', time: '03:00' }, REFERENCE_ZONE, UTC), { date: '2026-10-25', time: '02:00' })
  assert.deepEqual(convertWallTime({ date: '2026-10-25', time: '01:30' }, UTC, REFERENCE_ZONE), { date: '2026-10-25', time: '02:30' })
})

test('US spring-forward 2026-03-08 (New York)', () => {
  assert.deepEqual(convertWallTime({ date: '2026-03-08', time: '01:00' }, NEW_YORK, UTC), { date: '2026-03-08', time: '06:00' })
  assert.deepEqual(convertWallTime({ date: '2026-03-08', time: '02:30' }, NEW_YORK, UTC), { date: '2026-03-08', time: '07:30' })
  assert.deepEqual(convertWallTime({ date: '2026-03-08', time: '03:00' }, NEW_YORK, UTC), { date: '2026-03-08', time: '07:00' })
  // Between US and EU changes: EDT (-4) vs CET (+1) = 5 h
  assert.deepEqual(inputToParis('20h00 EST', '2026-03-15'), { date: '2026-03-16', time: '01:00' })
})

test('US fall-back 2026-11-01 (New York): ambiguous time takes first occurrence', () => {
  assert.deepEqual(convertWallTime({ date: '2026-11-01', time: '01:30' }, NEW_YORK, UTC), { date: '2026-11-01', time: '05:30' })
  assert.deepEqual(convertWallTime({ date: '2026-11-01', time: '02:00' }, NEW_YORK, UTC), { date: '2026-11-01', time: '07:00' })
})

test('midnight crossing both ways', () => {
  assert.deepEqual(inputToParis('20:00 EST', '2026-11-14'), { date: '2026-11-15', time: '02:00' })
  assert.deepEqual(inputToParis('20:00 cst', '2026-11-14'), { date: '2026-11-15', time: '03:00' })
  assert.deepEqual(inputToParis('01:00 UTC+9', '2026-11-14'), { date: '2026-11-13', time: '17:00' })
  assert.deepEqual(toUserDisplay({ date: '2026-11-14', time: '23:00' }, 'Asia/Tokyo'), { date: '2026-11-15', time: '07:00' })
  assert.deepEqual(toUserDisplay({ date: '2026-01-01', time: '00:30' }, 'America/New_York'), { date: '2025-12-31', time: '18:30' })
})

test('Chicago zone descriptor is DST-aware', () => {
  assert.deepEqual(convertWallTime({ date: '2026-07-01', time: '12:00' }, CHICAGO, UTC), { date: '2026-07-01', time: '17:00' })
  assert.deepEqual(convertWallTime({ date: '2026-12-01', time: '12:00' }, CHICAGO, UTC), { date: '2026-12-01', time: '18:00' })
})

test('empty date: offset from today, date stays empty', () => {
  const summer = new Date('2026-07-01T10:00:00Z')
  const winter = new Date('2026-12-01T10:00:00Z')
  assert.deepEqual(inputToParis('12h00 UTC', '', 'Europe/Paris', summer), { date: '', time: '14:00' })
  assert.deepEqual(inputToParis('12h00 UTC', '', 'Europe/Paris', winter), { date: '', time: '13:00' })
  assert.deepEqual(toUserDisplay({ date: '', time: '23:00' }, 'Asia/Tokyo', winter), { date: '', time: '07:00' })
})

test('CET is identity (summer and winter), plain hour uses user zone', () => {
  assert.deepEqual(inputToParis('20h45 CET', '2026-07-01', 'Asia/Tokyo'), { date: '2026-07-01', time: '20:45' })
  assert.deepEqual(inputToParis('20h45 CET', '2026-12-01', 'America/New_York'), { date: '2026-12-01', time: '20:45' })
  assert.deepEqual(inputToParis('2045', '2026-12-01'), { date: '2026-12-01', time: '20:45' })
  assert.deepEqual(inputToParis('20h45', '2026-12-01', 'America/New_York'), { date: '2026-12-02', time: '02:45' })
})

test('UTC offsets with minutes', () => {
  assert.deepEqual(inputToParis('12:00 UTC+5:30', '2026-07-01'), { date: '2026-07-01', time: '08:30' })
  assert.deepEqual(inputToParis('12h00 utc+5h30', '2026-07-01'), { date: '2026-07-01', time: '08:30' })
  assert.deepEqual(inputToParis('12h00 UTC-3:30', '2026-12-01'), { date: '2026-12-01', time: '16:30' })
  assert.deepEqual(parseHeureInput('10h UTC+14'), { ok: true, time: '10:00', zone: { kind: 'offset', minutes: 840 } })
  assert.deepEqual(parseHeureInput('10h00 UTC-12'), { ok: true, time: '10:00', zone: { kind: 'offset', minutes: -720 } })
})

test('parseHeureInput accepted formats', () => {
  assert.deepEqual(parseHeureInput(''), { ok: true, time: '' })
  assert.deepEqual(parseHeureInput('20h45'), { ok: true, time: '20:45' })
  assert.deepEqual(parseHeureInput('20:45'), { ok: true, time: '20:45' })
  assert.deepEqual(parseHeureInput(' 2045 '), { ok: true, time: '20:45' })
  assert.deepEqual(parseHeureInput('20H45 cet'), { ok: true, time: '20:45', zone: { kind: 'iana', id: 'Europe/Paris' } })
  assert.deepEqual(parseHeureInput('20h45 EST'), { ok: true, time: '20:45', zone: { kind: 'iana', id: 'America/New_York' } })
})

test('parseHeureInput rejects invalid inputs', () => {
  const reasonOf = (text: string) => {
    const result = parseHeureInput(text)
    assert.equal(result.ok, false, text)
    return result.ok ? '' : result.reason
  }
  assert.match(reasonOf('20h00 GMT'), /Fuseau non reconnu/)
  assert.match(reasonOf('20h00 PST'), /Fuseau non reconnu/)
  assert.match(reasonOf('20h00 UTC+'), /Fuseau non reconnu/)
  assert.match(reasonOf('20h00 UTC+1:75'), /Fuseau non reconnu/)
  assert.match(reasonOf('20h00 UTC+15'), /hors plage/)
  assert.match(reasonOf('20h00 UTC-13'), /hors plage/)
  assert.match(reasonOf('20h00 UTC+14:30'), /hors plage/)
  assert.match(reasonOf('24:00'), /Heure invalide/)
  assert.match(reasonOf('20h60'), /Heure invalide/)
  assert.match(reasonOf('20h00EST'), /espace/)
  assert.match(reasonOf('2000UTC+1'), /espace/)
  assert.match(reasonOf('abc'), /Heure non reconnue/)
})

test('filterZoneChoices', () => {
  assert.deepEqual(filterZoneChoices('U').map((c) => c.code), ['UTC'])
  assert.deepEqual(filterZoneChoices('c').map((c) => c.code), ['CET', 'CST'])
  assert.deepEqual(filterZoneChoices('').map((c) => c.code), ['UTC', 'CET', 'EST', 'CST'])
  assert.deepEqual(filterZoneChoices('X'), [])
})
