import test from 'node:test'
import assert from 'node:assert/strict'
import { LAYOUT, layoutTree } from '../src/features/competition/tableau/tableauLayout.ts'
import type { TieView, TreeNode, TreeStage } from '../src/features/competition/tableau/tableauTypes.ts'

const { BOX_W, GAP, BOX_H, HEAD, TROPHY_H, THIRD_GAP } = LAYOUT

const tie = (key: string, tourId: number): TieView => ({
  key,
  tourId,
  lines: [
    { clubId: `${key}a`, clubName: `${key}a`, legs: [], agg: null, tab: null, qualified: false, origin: null, issue: null },
    { clubId: `${key}b`, clubName: `${key}b`, legs: [], agg: null, tab: null, qualified: false, origin: null, issue: null },
  ],
  lastRencontreId: null,
  hasIssue: false,
})
const node = (key: string, tourId: number, kids: [TreeNode | null, TreeNode | null] = [null, null]): TreeNode => ({
  tie: tie(key, tourId),
  kids,
})

function bracket8(): TreeStage {
  const q = ['q1', 'q2', 'q3', 'q4'].map((k) => node(k, 1))
  const s1 = node('s1', 2, [q[0], q[1]])
  const s2 = node('s2', 2, [q[2], q[3]])
  return {
    kind: 'tree',
    title: 'Phase finale',
    rounds: [
      { tourId: 1, nom: 'Quarts' },
      { tourId: 2, nom: 'Demies' },
      { tourId: 3, nom: 'Finale' },
    ],
    centered: true,
    roots: [node('f', 3, [s1, s2])],
    third: tie('t', 4),
    final: true,
    winner: null,
    outside: [],
  }
}

const box = (l: ReturnType<typeof layoutTree>, key: string) => {
  const b = l.boxes.find((x) => x.tie.key === key)
  assert.ok(b, `box ${key}`)
  return b
}

test('final sits in the centre column', () => {
  const l = layoutTree(bracket8())
  assert.equal(box(l, 'f').x, 2 * (BOX_W + GAP))
  assert.equal(l.width, 5 * (BOX_W + GAP) - GAP)
  assert.equal(box(l, 'q1').x, 0)
  assert.equal(box(l, 'q3').x, 4 * (BOX_W + GAP))
  assert.equal(box(l, 's2').x, 3 * (BOX_W + GAP))
  assert.equal(box(l, 'f').variant, 'final')
})

test('parent centred on its kids', () => {
  const l = layoutTree(bracket8())
  assert.equal(box(l, 's1').y, (box(l, 'q1').y + box(l, 'q2').y) / 2)
})

test('missing kid does not take a slot', () => {
  const s = bracket8()
  const f = s.roots[0]
  f.kids[0] = node('s1', 2, [node('q1', 1), null])
  const l = layoutTree(s)
  assert.equal(box(l, 's1').y, box(l, 'q1').y)
})

test('third place under the final', () => {
  const l = layoutTree(bracket8())
  const f = box(l, 'f')
  const t = box(l, 't')
  assert.equal(t.y, f.y + BOX_H + THIRD_GAP)
  assert.equal(t.x, f.x)
  assert.equal(t.variant, 'third')
})

test('room for the trophy', () => {
  const l = layoutTree(bracket8())
  const f = box(l, 'f')
  assert.ok(f.y >= HEAD + TROPHY_H)
  assert.ok(l.trophy)
  assert.equal(l.trophy.y, f.y - TROPHY_H + 4)
  assert.equal(l.trophy.x, f.x)
})

test('three connector segments per edge', () => {
  assert.equal(layoutTree(bracket8()).lines.length, 18)
})

test('startDepth trims outer rounds', () => {
  const l = layoutTree(bracket8(), { startDepth: 1 })
  assert.deepEqual(l.boxes.map((b) => b.tie.key).sort(), ['f', 's1', 's2', 't'])
  assert.equal(box(l, 'f').x, 1 * (BOX_W + GAP))
  assert.equal(l.width, 3 * (BOX_W + GAP) - GAP)
  assert.equal(l.lines.length, 6)
})

test('forest stacks trees left to right', () => {
  const s = bracket8()
  const other = node('g', 3, [node('s3', 2), null])
  const stage: TreeStage = { ...s, centered: false, third: null, roots: [s.roots[0], other] }
  const l = layoutTree(stage)
  assert.equal(box(l, 'f').x, 2 * (BOX_W + GAP))
  assert.equal(l.trophy, null)
  assert.ok(box(l, 'g').y > box(l, 'f').y)
  assert.equal(l.width, 3 * (BOX_W + GAP) - GAP)
})
