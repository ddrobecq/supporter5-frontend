import type { TieView, TreeNode, TreeStage } from './tableauTypes.ts'

export const LAYOUT = { BOX_W: 236, GAP: 52, SLOT_H: 70, BOX_H: 58, HEAD: 34, TROPHY_H: 190, THIRD_GAP: 64 } as const

const { BOX_W, GAP, SLOT_H, BOX_H, HEAD, TROPHY_H, THIRD_GAP } = LAYOUT
const COL_W = BOX_W + GAP

export interface PlacedBox {
  tie: TieView
  x: number
  y: number
  title: string | null
  titleTourId: number | null
  variant: 'normal' | 'final' | 'third'
}

export interface PlacedLine {
  x: number
  y: number
  w: number
  h: number
}

export interface TreeLayout {
  width: number
  height: number
  boxes: PlacedBox[]
  lines: PlacedLine[]
  titles: { x: number; label: string; tourId: number | null }[]
  trophy: { x: number; y: number } | null
}

type Side = 'L' | 'R'

/** Node with its computed position (y before the vertical offset). */
interface Placed {
  node: TreeNode
  level: number
  x: number
  y: number
  side: Side
  kids: Placed[]
}

interface Slots {
  next: number
}

/** Post-order: leaves take the next slot, a parent sits at the mean of its drawn kids. */
function place(slots: Slots, node: TreeNode, level: number, first: number, colOf: (level: number) => number, side: Side): Placed {
  const drawn = level <= first ? [] : node.kids.filter((k): k is TreeNode => k !== null)
  const kids = drawn.map((k) => place(slots, k, level - 1, first, colOf, side))
  let y: number
  if (kids.length === 0) {
    y = slots.next * SLOT_H
    slots.next += 1
  } else {
    y = kids.reduce((sum, k) => sum + k.y, 0) / kids.length
  }
  return { node, level, x: colOf(level) * COL_W, y, side, kids }
}

function emit(out: TreeLayout, p: Placed, dy: number, parent: { x: number; y: number } | null): void {
  const y = p.y + dy
  out.boxes.push({ tie: p.node.tie, x: p.x, y, title: null, titleTourId: null, variant: 'normal' })
  if (parent) {
    const cy = y + BOX_H / 2
    const py = parent.y + BOX_H / 2
    const top = Math.min(cy, py)
    const h = Math.abs(py - cy)
    if (p.side === 'L') {
      const x1 = p.x + BOX_W
      const xm = x1 + GAP / 2
      out.lines.push({ x: x1, y: cy, w: xm - x1, h: 0 }, { x: xm, y: top, w: 0, h }, { x: xm, y: py, w: parent.x - xm, h: 0 })
    } else {
      const xm = p.x - GAP / 2
      const x2 = parent.x + BOX_W
      out.lines.push({ x: xm, y: cy, w: p.x - xm, h: 0 }, { x: xm, y: top, w: 0, h }, { x: x2, y: py, w: xm - x2, h: 0 })
    }
  }
  for (const k of p.kids) emit(out, k, dy, { x: p.x, y })
}

function emptyLayout(): TreeLayout {
  return { width: 0, height: 0, boxes: [], lines: [], titles: [], trophy: null }
}

function centeredBracket(stage: TreeStage, startDepth: number | undefined): TreeLayout {
  const out = emptyLayout()
  const root = stage.roots[0]
  if (!root) return out
  const L = stage.rounds.length - 1
  const first = startDepth === undefined ? 0 : Math.max(0, L - startDepth)
  const nside = L - first
  const label = (lv: number): string => stage.rounds[lv]?.nom ?? ''
  const tourOf = (lv: number): number | null => stage.rounds[lv]?.tourId ?? null

  const [left, right] = root.kids
  const lSlots: Slots = { next: 0 }
  const rSlots: Slots = { next: 0 }
  const pl = nside > 0 && left ? place(lSlots, left, L - 1, first, (lv) => lv - first, 'L') : null
  const pr = nside > 0 && right ? place(rSlots, right, L - 1, first, (lv) => nside + (L - lv), 'R') : null

  const finalX = nside * COL_W
  const finalY = ((pl?.y ?? 0) + (pr?.y ?? 0)) / 2
  const dy = HEAD + Math.max(0, TROPHY_H - finalY)
  const fy = finalY + dy

  for (let lv = first; lv < L; lv++) {
    out.titles.push(
      { x: (lv - first) * COL_W, label: label(lv), tourId: tourOf(lv) },
      { x: (nside + L - lv) * COL_W, label: label(lv), tourId: tourOf(lv) },
    )
  }

  out.boxes.push({ tie: root.tie, x: finalX, y: fy, title: label(L), titleTourId: tourOf(L), variant: 'final' })
  const rootPos = { x: finalX, y: fy }
  for (const p of [pl, pr]) if (p) emit(out, p, dy, rootPos)

  let bottom = Math.max(lSlots.next, rSlots.next) * SLOT_H + dy
  if (stage.third) {
    const ty = fy + BOX_H + THIRD_GAP
    out.boxes.push({ tie: stage.third, x: finalX, y: ty, title: 'Match pour la 3e place', titleTourId: stage.third.tourId, variant: 'third' })
    bottom = Math.max(bottom, ty + BOX_H + 10)
  }
  out.trophy = { x: finalX, y: fy - TROPHY_H + 4 }
  out.width = (2 * nside + 1) * COL_W - GAP
  out.height = bottom + 10
  return out
}

/** One-sided trees (left to right), one per root, stacked vertically. */
function forest(stage: TreeStage): TreeLayout {
  const out = emptyLayout()
  const L = stage.rounds.length - 1
  const slots: Slots = { next: 0 }
  const placed = stage.roots.map((r) => {
    const p = place(slots, r, L, 0, (lv) => lv, 'L')
    slots.next += 0.35 // breathing space between paths
    return p
  })
  stage.rounds.forEach((r, lv) => out.titles.push({ x: lv * COL_W, label: r.nom, tourId: r.tourId }))
  for (const p of placed) {
    out.boxes.push({ tie: p.node.tie, x: p.x, y: p.y + HEAD, title: null, titleTourId: null, variant: 'normal' })
    for (const k of p.kids) emit(out, k, HEAD, { x: p.x, y: p.y + HEAD })
  }
  out.width = (L + 1) * COL_W - GAP
  out.height = slots.next * SLOT_H + HEAD + 10
  return out
}

export function layoutTree(stage: TreeStage, opts: { startDepth?: number } = {}): TreeLayout {
  return stage.centered ? centeredBracket(stage, opts.startDepth) : forest(stage)
}
