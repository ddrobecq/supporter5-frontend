import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveUserDateEdit, toUserRowDateTime } from '../src/components/userRowDateTime.ts'
import { resolveHeureInput } from '../src/components/heureZoneInput.ts'

const NY = 'America/New_York'
const PARIS = 'Europe/Paris'
const NOW = new Date(Date.UTC(2026, 10, 15, 12, 0))

test('toUserRowDateTime shows the user-zone date and hour', () => {
  assert.deepEqual(
    toUserRowDateTime({ date: '2026-11-15', time: '01:00' }, NY, NOW),
    { date: '2026-11-14', time: '19:00', label: '19h00' },
  )
  assert.deepEqual(
    toUserRowDateTime({ date: '2026-11-15', time: '20:45' }, NY, NOW),
    { date: '2026-11-15', time: '14:45', label: '14h45' },
  )
})

test('toUserRowDateTime keeps the date when the hour is unknown', () => {
  assert.deepEqual(toUserRowDateTime({ date: '2026-11-15', time: '' }, NY, NOW), { date: '2026-11-15', time: '', label: '' })
  assert.deepEqual(toUserRowDateTime({ date: '2026-11-15', time: null }, NY, NOW), { date: '2026-11-15', time: '', label: '' })
  assert.deepEqual(toUserRowDateTime({ date: '', time: '' }, NY, NOW), { date: '', time: '', label: '' })
})

test('toUserRowDateTime is the identity for a Paris user', () => {
  assert.deepEqual(
    toUserRowDateTime({ date: '2026-11-15', time: '01:00' }, PARIS, NOW),
    { date: '2026-11-15', time: '01:00', label: '01h00' },
  )
})

test('resolveUserDateEdit combines the typed user date with the displayed user hour', () => {
  // Shown 2026-11-14 19h00 in New York; the user types 2026-11-20 -> Paris 2026-11-21 01:00.
  assert.deepEqual(
    resolveUserDateEdit({ date: '2026-11-15', time: '01:00' }, '2026-11-20', NY, NOW),
    { date: '2026-11-21', time: '01:00', timeChanged: false },
  )
})

test('resolveUserDateEdit stores the typed date as is without hour', () => {
  assert.deepEqual(
    resolveUserDateEdit({ date: '2026-11-15', time: '' }, '2026-11-20', NY, NOW),
    { date: '2026-11-20', time: '', timeChanged: false },
  )
})

test('resolveUserDateEdit reports a Paris hour change across a DST offset difference', () => {
  // 2026-03-20: New York on EDT (UTC-4), Paris on CET (UTC+1): Paris 01:00 = NY 2026-03-19 20:00.
  // Moved to 2026-03-05 (NY on EST, UTC-5): NY 20:00 = 01:00 UTC = Paris 02:00 on 2026-03-06.
  assert.deepEqual(
    resolveUserDateEdit({ date: '2026-03-20', time: '01:00' }, '2026-03-05', NY, NOW),
    { date: '2026-03-06', time: '02:00', timeChanged: true },
  )
})

test('resolveUserDateEdit is the identity for a Paris user', () => {
  assert.deepEqual(
    resolveUserDateEdit({ date: '2026-11-15', time: '01:00' }, '2026-11-20', PARIS, NOW),
    { date: '2026-11-20', time: '01:00', timeChanged: false },
  )
})

test('hour edit is anchored on the displayed user date and shifts the Paris date', () => {
  // Shown 2026-11-14 19h00 in New York (Paris 2026-11-15 01:00).
  const context = { value: '01:00', date: '2026-11-15' }
  // Unchanged text: no shift.
  assert.deepEqual(resolveHeureInput('19h00', context, NY, NOW), { ok: true, parisTime: '01:00', dayShift: 0, displayText: '19h00' })
  // 17h00 on the displayed day 2026-11-14 -> Paris 2026-11-14 23:00: Paris date moves back one day.
  assert.deepEqual(resolveHeureInput('17h00', context, NY, NOW), { ok: true, parisTime: '23:00', dayShift: -1, displayText: '17h00' })
})
