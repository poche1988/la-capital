import type { Block } from './layout'
import { pick, range, type Rng } from './rng'
import { emptyPropSet, type PropSet } from './props'
import { column, segment, type Box, type Vec3 } from './types'
import { SIDEWALK_HEIGHT } from './buildings'

const CAR_COLORS = ['#c8554a', '#e0b84a', '#7fa6b8', '#cfc6b4', '#6f8f6a', '#a58bb8', '#d98a52', '#4d5b73'] as const
const GLASS = '#2c3b4a'
const TIRE = '#1d1d1f'
const WIRE = '#26211f'
const POLE = '#6a5240'
const BIN_COLORS = ['#3d6b4a', '#4b5258', '#8a3b34'] as const

const CAR_LENGTH = 4.2
const CAR_WIDTH = 1.8
const CAR_SLOT = 6.5
const KERB_GAP = 1.15 // distance from the block edge (kerb) to the car's centre line

/** Parked car, built from boxes. `along` is the axis it points along. */
function car(props: PropSet, cx: number, cz: number, along: 'x' | 'z', color: string): void {
  const dims = (l: number, h: number, w: number): Vec3 => (along === 'x' ? [l, h, w] : [w, h, l])
  const at = (dl: number, dw: number, y: number): Vec3 => (along === 'x' ? [cx + dl, y, cz + dw] : [cx + dw, y, cz + dl])
  const solids = props.solids
  solids.push({ position: at(0, 0, 0.6), scale: dims(CAR_LENGTH, 0.7, CAR_WIDTH), color })
  solids.push({ position: at(-0.2, 0, 1.15), scale: dims(2.3, 0.6, CAR_WIDTH - 0.2), color })
  solids.push({ position: at(-0.2, 0, 1.2), scale: dims(2.35, 0.4, CAR_WIDTH - 0.14), color: GLASS })
  for (const dl of [-1.3, 1.3]) {
    for (const dw of [-0.85, 0.85]) {
      solids.push({ position: at(dl, dw, 0.3), scale: dims(0.65, 0.6, 0.25), color: TIRE })
    }
  }
  props.colliders.push({ position: at(0, 0, 0.8), scale: dims(CAR_LENGTH, 1.6, CAR_WIDTH), color })
}

function pole(props: PropSet, x: number, z: number, height: number, arm: 'x' | 'z'): void {
  const base = SIDEWALK_HEIGHT
  props.solids.push(column(x, z, 0.28, 0.28, base, base + height, POLE))
  props.colliders.push(column(x, z, 0.28, 0.28, base, base + height, POLE))
  const armBox: Box = {
    position: [x, base + height - 0.6, z],
    scale: arm === 'x' ? [2.4, 0.14, 0.14] : [0.14, 0.14, 2.4],
    color: POLE,
  }
  props.solids.push(armBox)
}

/** Three sagging wire spans between two points. */
function wire(props: PropSet, a: Vec3, b: Vec3, sag: number): void {
  const steps = 4
  let prev: Vec3 = a
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    const y = a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t)
    const next: Vec3 = [a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]
    props.solids.push(segment(prev, next, 0.05, WIRE))
    prev = next
  }
}

/** Parked cars, utility poles with sagging wires, bins and rubbish along a built block's edges. */
export function streetLife(block: Block, rng: Rng): PropSet {
  const props = emptyPropSet()
  if (block.kind !== 'built') return props
  const r = block.rect

  // Parked cars along each block edge, clear of the crossings at the corners.
  const edge = (from: number, to: number, fixed: number, along: 'x' | 'z', side: -1 | 1): void => {
    for (let t = from + 11; t < to - 11 - CAR_SLOT * 0.5; t += CAR_SLOT) {
      if (rng() < 0.45) continue
      const lateral = fixed + side * KERB_GAP
      const jitter = range(rng, -0.4, 0.4)
      if (along === 'x') car(props, t + jitter, lateral, 'x', pick(rng, CAR_COLORS))
      else car(props, lateral, t + jitter, 'z', pick(rng, CAR_COLORS))
    }
  }
  edge(r.x0, r.x1, r.z0, 'x', -1)
  edge(r.x0, r.x1, r.z1, 'x', 1)
  edge(r.z0, r.z1, r.x0, 'z', -1)
  edge(r.z0, r.z1, r.x1, 'z', 1)

  // Utility poles on the north and south edges, wired together.
  const poleHeight = 8
  const wireY = SIDEWALK_HEIGHT + poleHeight - 0.65
  for (const z of [r.z0 + 0.5, r.z1 - 0.5]) {
    let previous: number | undefined
    for (let x = r.x0 + 29; x < r.x1 - 6; x += 28) {
      pole(props, x, z, poleHeight, 'z')
      if (previous !== undefined) {
        for (const dz of [-0.95, 0.95]) wire(props, [previous, wireY, z + dz], [x, wireY, z + dz], 0.55)
      }
      previous = x
    }
  }

  // Bins and rubbish bags near the kerb.
  for (let i = 0; i < 5; i++) {
    const onX = rng() < 0.5
    const x = onX ? range(rng, r.x0 + 12, r.x1 - 12) : rng() < 0.5 ? r.x0 + 2.3 : r.x1 - 2.3
    const z = onX ? (rng() < 0.5 ? r.z0 + 2.3 : r.z1 - 2.3) : range(rng, r.z0 + 12, r.z1 - 12)
    if (rng() < 0.5) props.solids.push(column(x, z, 0.6, 0.6, SIDEWALK_HEIGHT, SIDEWALK_HEIGHT + 1, pick(rng, BIN_COLORS)))
    else props.solids.push(column(x, z, 0.55, 0.45, SIDEWALK_HEIGHT, SIDEWALK_HEIGHT + 0.5, '#26262b'))
  }
  return props
}
