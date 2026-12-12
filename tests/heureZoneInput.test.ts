import test from 'node:test'
import assert from 'node:assert/strict'
import {
  REFERENCE_ZONE,
  convertWallTimeWithShift,
  formatUserHeure,
  parisWallTimeToDate,
} from '../src/components/heureTimeZone.ts'
import {
  applyZoneChoice,
  describeZonePreview,
  formatHeureInputText,
  getZoneSuggestions,
  heureValueToInputText,
  isInZonePart,
  resolveHeureInput,
} from '../src/components/heureZoneInput.ts'

const NY = 'America/New_York'
const PARIS = 'Europe/Paris'
// Winter reference: Paris = UTC+1, New York = UTC-5.
const NOW = new Date(Date.UTC(2026, 0, 15, 12, 0))

test('convertWallTimeWithShift reports the day shift, also date-less', () => {
  assert.deepEqual(
    convertWallTimeWithShift({ date: '2026-01-15', time: '03:00' }, REFERENCE_ZONE, { kind: 'iana', id: NY }),
    { date: '2026-01-14', time: '21:00', dayShift: -1 },
  )
  assert.deepEqual(
    convertWallTimeWithShift({ date: '', time: '21:00' }, { kind: 'iana', id: NY }, REFERENCE_ZONE, NOW),
    { date: '', time: '03:00', dayShift: 1 },
  )
  assert.deepEqual(
    convertWallTimeWithShift({ date: '2026-01-15', time: '' }, REFERENCE_ZONE, REFERENCE_ZONE),
    { date: '2026-01-15', time: '', dayShift: 0 },
  )
})

test('formatUserHeure converts DB values to the user zone with the shifted date', () => {
  assert.deepEqual(formatUserHeure({ date: '2026-01-15', time: '20:45' }, PARIS), { label: '20h45', date: '2026-01-15', dayShift: 0 })
  assert.deepEqual(formatUserHeure({ date: '2026-01-15', time: '03:00:00' }, NY), { label: '21h00', date: '2026-01-14', dayShift: -1 })
  assert.deepEqual(formatUserHeure({ date: '2026-01-15', time: '2045' }, NY), { label: '14h45', date: '2026-01-15', dayShift: 0 })
  assert.deepEqual(formatUserHeure({ date: '', time: '03:00' }, NY, NOW), { label: '21h00', date: '', dayShift: -1 })
  assert.deepEqual(formatUserHeure({ time: '20:00' }, PARIS, NOW), { label: '20h00', date: '', dayShift: 0 })
  assert.deepEqual(formatUserHeure({ date: '2026-01-15', time: null }, NY), { label: '', date: '2026-01-15', dayShift: 0 })
  assert.deepEqual(formatUserHeure({ date: '2026-01-15', time: '' }, NY), { label: '', date: '2026-01-15', dayShift: 0 })
  assert.deepEqual(formatUserHeure({ date: '2026-01-15', time: 'null' }, NY), { label: '', date: '2026-01-15', dayShift: 0 })
  assert.deepEqual(formatUserHeure({ date: '2026-01-15', time: 'n/a' }, NY), { label: 'n/a', date: '2026-01-15', dayShift: 0 })
})

test('parisWallTimeToDate returns the instant of a Paris wall time', () => {
  assert.equal(parisWallTimeToDate('2026-01-15', '20:45')?.toISOString(), '2026-01-15T19:45:00.000Z')
  assert.equal(parisWallTimeToDate('2026-07-15', '20:45:00')?.toISOString(), '2026-07-15T18:45:00.000Z')
  assert.equal(parisWallTimeToDate('', '20:45'), null)
  assert.equal(parisWallTimeToDate('2026-01-15', ''), null)
  assert.equal(parisWallTimeToDate('2026-01-15', null), null)
})

test('formatHeureInputText keeps the digit behaviour and upper-cases the zone suffix', () => {
  assert.equal(formatHeureInputText('2'), '2')
  assert.equal(formatHeureInputText('20'), '20')
  assert.equal(formatHeureInputText('200'), '20h0')
  assert.equal(formatHeureInputText('2000'), '20h00')
  assert.equal(formatHeureInputText('20h005'), '20h00')
  assert.equal(formatHeureInputText('2599'), '23h59')
  assert.equal(formatHeureInputText('20h00 '), '20h00 ')
  assert.equal(formatHeureInputText('20h00   utc-5'), '20h00 UTC-5')
  assert.equal(formatHeureInputText('20h00est'), '20h00est')
  assert.equal(formatHeureInputText(''), '')
})

test('isInZonePart detects the caret after the first space', () => {
  assert.equal(isInZonePart('20h00 UTC', 3), false)
  assert.equal(isInZonePart('20h00 UTC', 9), true)
})

test('getZoneSuggestions opens after HHhMM + space and filters by prefix', () => {
  assert.deepEqual(getZoneSuggestions('20h00'), [])
  assert.deepEqual(getZoneSuggestions('20h0 '), [])
  assert.deepEqual(getZoneSuggestions('20h00 ').map((c) => c.code), ['UTC', 'CET', 'EST', 'CST'])
  assert.deepEqual(getZoneSuggestions('20h00 U').map((c) => c.code), ['UTC'])
  assert.deepEqual(getZoneSuggestions('20h00 C').map((c) => c.code), ['CET', 'CST'])
  assert.deepEqual(getZoneSuggestions('20h00 CET'), [])
  assert.deepEqual(getZoneSuggestions('20h00 UTC'), [])
  assert.deepEqual(getZoneSuggestions('20h00 UTC+'), [])
  assert.deepEqual(getZoneSuggestions('20h00 X'), [])
})

test('applyZoneChoice replaces the suffix', () => {
  assert.equal(applyZoneChoice('20h00 C', 'CET'), '20h00 CET')
  assert.equal(applyZoneChoice('20h00 ', 'UTC'), '20h00 UTC')
})

test('heureValueToInputText shows the stored Paris value in the user zone', () => {
  assert.equal(heureValueToInputText({ value: '', date: '2026-01-15' }, NY), '')
  assert.equal(heureValueToInputText({ value: '20:45', date: '2026-01-15' }, NY), '14h45')
  assert.equal(heureValueToInputText({ value: '03:00', date: '2026-01-15' }, NY), '21h00')
})

test('describeZonePreview shows the Paris conversion only with a suffix', () => {
  const ctx = { value: '', date: '2026-01-15' }
  assert.equal(describeZonePreview('21h00', ctx, PARIS), '')
  assert.equal(describeZonePreview('21h00 UTC-5', ctx, PARIS), 'UTC-5 → 03h00 heure de Paris, le lendemain')
  assert.equal(describeZonePreview('20h00 est', ctx, PARIS), 'EST → 02h00 heure de Paris, le lendemain')
  assert.equal(describeZonePreview('00h30 UTC+3', ctx, PARIS), 'UTC+3 → 22h30 heure de Paris, la veille')
  assert.equal(describeZonePreview('20h00 CET', ctx, NY), 'CET → 20h00 heure de Paris')
  assert.equal(describeZonePreview('20h00 XYZ', ctx, PARIS), '')
  assert.equal(describeZonePreview('20h00 UTC-5', { value: '', date: '' }, PARIS, NOW), 'UTC-5 → 02h00 heure de Paris, le lendemain')
})

test('resolveHeureInput converts the entry to Paris with the date shift', () => {
  const ctx = { value: '', date: '2026-01-15' }
  assert.deepEqual(resolveHeureInput('20h00', ctx, PARIS), { ok: true, parisTime: '20:00', dayShift: 0, displayText: '20h00' })
  assert.deepEqual(resolveHeureInput('21h00', ctx, NY), { ok: true, parisTime: '03:00', dayShift: 1, displayText: '21h00' })
  assert.deepEqual(resolveHeureInput('20h00 EST', ctx, PARIS), { ok: true, parisTime: '02:00', dayShift: 1, displayText: '02h00' })
  assert.deepEqual(resolveHeureInput('', { value: '20:00', date: '2026-01-15' }, PARIS), { ok: true, parisTime: '', dayShift: 0, displayText: '' })
  assert.deepEqual(resolveHeureInput('20h00 XYZ', ctx, PARIS), { ok: false, reason: 'Fuseau non reconnu (ex. : UTC+1, CET, EST, CST)' })
  assert.equal(resolveHeureInput('20h0', ctx, PARIS).ok, false)
})

test('resolveHeureInput anchors on the user-zone date of the current value (no shift on round trip)', () => {
  // Paris 2026-01-15 03:00 is shown as 21h00 on 2026-01-14 in New York.
  const ctx = { value: '03:00', date: '2026-01-15' }
  assert.deepEqual(resolveHeureInput('21h00', ctx, NY), { ok: true, parisTime: '03:00', dayShift: 0, displayText: '21h00' })
  assert.deepEqual(resolveHeureInput('17h00', ctx, NY), { ok: true, parisTime: '23:00', dayShift: -1, displayText: '17h00' })
  // Clearing an hour shown on the previous day in the user zone never moves the date.
  assert.deepEqual(resolveHeureInput('', ctx, NY), { ok: true, parisTime: '', dayShift: 0, displayText: '' })
})

test('resolveHeureInput date-less: hour-only conversion, no shift', () => {
  assert.deepEqual(resolveHeureInput('21h00', { value: '', date: '' }, NY, NOW), { ok: true, parisTime: '03:00', dayShift: 0, displayText: '21h00' })
})
