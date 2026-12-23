import { SIDEWALK_HEIGHT } from './buildings'
import type { Block, Layout } from './layout'
import { pick, range, type Rng } from './rng'
import { column, slab, type Box, type Rect } from './types'

const ASPHALT = '#5a5d64'
const MARK_WHITE = '#e8e8e0'
const MARK_YELLOW = '#d9b43a'
const GRASS = '#5f8f4a'
const MEDIAN_WIDTH = 8
const MEDIAN_HEIGHT = 0.2
const MARK_Y0 = 0.02
const MARK_Y1 = 0.035
const LEAVES = ['#4f8a3c', '#5c9a45', '#3f7d3a', '#6aa84f'] as const

export interface PropSet {
  readonly flats: Box[]
  readonly solids: Box[]
  readonly trunks: Box[]
  readonly crowns: Box[]
  readonly colliders: Box[]
}

export function emptyPropSet(): PropSet {
  return { flats: [], solids: [], trunks: [], crowns: [], colliders: [] }
}

export function mergeInto(target: PropSet, source: PropSet): void {
  target.flats.push(...source.flats)
  target.solids.push(...source.solids)
  target.trunks.push(...source.trunks)
  target.crowns.push(...source.crowns)
  target.colliders.push(...source.colliders)
}

export function roadSurfaces(layout: Layout): Box[] {
  const b = layout.bounds
  return layout.streets.map((s) =>
    s.axis === 'z'
      ? slab({ x0: s.center - s.width / 2, x1: s.center + s.width / 2, z0: b.z0, z1: b.z1 }, 0, 0.02, ASPHALT)
      : slab({ x0: b.x0, x1: b.x1, z0: s.center - s.width / 2, z1: s.center + s.width / 2 }, 0, 0.02, ASPHALT),
  )
}

/** Dashed lane markings, skipped wherever another street crosses. */
export function laneMarkings(layout: Layout): Box[] {
  const marks: Box[] = []
  const b = layout.bounds
  const vStreets = layout.streets.filter((s) => s.axis === 'z')
  const hStreets = layout.streets.filter((s) => s.axis === 'x')

  const crossed = (pos: number, crossing: readonly { center: number; width: number }[]): boolean =>
    crossing.some((c) => Math.abs(pos - c.center) < c.width / 2 + 2)

  for (const s of vStreets) {
    const lines = s.boulevard ? [s.center - 10.5, s.center + 10.5] : [s.center]
    const color = s.boulevard ? MARK_WHITE : MARK_YELLOW
    for (let z = b.z0 + 3.5; z < b.z1; z += 7) {
      if (crossed(z, hStreets)) continue
      for (const x of lines) marks.push(column(x, z, 0.25, 3.5, MARK_Y0, MARK_Y1, color))
    }
  }
  for (const s of hStreets) {
    for (let x = b.x0 + 3.5; x < b.x1; x += 7) {
      if (crossed(x, vStreets)) continue
      marks.push(column(x, s.center, 3.5, 0.25, MARK_Y0, MARK_Y1, MARK_YELLOW))
    }
  }
  return marks
}

/** Zebra crossings on every arm of every intersection that lies inside the map. */
export function crosswalks(layout: Layout): Box[] {
  const stripes: Box[] = []
  const b = layout.bounds
  const inside = (x: number, z: number): boolean => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1
  const vStreets = layout.streets.filter((s) => s.axis === 'z')
  const hStreets = layout.streets.filter((s) => s.axis === 'x')

  for (const v of vStreets) {
    for (const h of hStreets) {
      const xs0 = v.center - v.width / 2
      const xs1 = v.center + v.width / 2
      const zs0 = h.center - h.width / 2
      const zs1 = h.center + h.width / 2
      for (const z of [zs0 - 2.2, zs1 + 2.2]) {
        if (!inside(v.center, z)) continue
        for (let x = xs0 + 1; x < xs1 - 0.5; x += 1.6) stripes.push(column(x, z, 0.8, 3, MARK_Y0, MARK_Y1, MARK_WHITE))
      }
      for (const x of [xs0 - 2.2, xs1 + 2.2]) {
        if (!inside(x, h.center)) continue
        for (let z = zs0 + 1; z < zs1 - 0.5; z += 1.6) stripes.push(column(x, z, 3, 0.8, MARK_Y0, MARK_Y1, MARK_WHITE))
      }
    }
  }
  return stripes
}

export function sidewalk(block: Block): Box {
  return slab(block.rect, 0, SIDEWALK_HEIGHT, '#b9b6ad')
}

function palm(props: PropSet, x: number, z: number, base: number): void {
  const height = 9
  props.trunks.push(column(x, z, 0.55, 0.55, base, base + height, '#8a6b4a'))
  props.colliders.push(column(x, z, 0.55, 0.55, base, base + height, '#8a6b4a'))
  props.crowns.push({ position: [x, base + height + 0.3, z], scale: [5.2, 1.5, 5.2], color: '#3f7d3a' })
  props.crowns.push({ position: [x, base + height - 0.4, z], scale: [3.8, 1.2, 3.8], color: '#2f6a30' })
}

/** The landscaped central reservation of the boulevard, with palms, one segment per block row. */
export function boulevardMedian(layout: Layout): PropSet {
  const props = emptyPropSet()
  const cx = layout.boulevard.center
  const rows = new Map<number, Rect>()
  for (const block of layout.blocks) rows.set(block.row, block.rect)
  for (const rect of rows.values()) {
    const strip = { x0: cx - MEDIAN_WIDTH / 2, x1: cx + MEDIAN_WIDTH / 2, z0: rect.z0, z1: rect.z1 }
    props.flats.push(slab(strip, 0, MEDIAN_HEIGHT, GRASS))
    props.colliders.push(slab(strip, 0, MEDIAN_HEIGHT, GRASS))
    for (let z = rect.z0 + 6; z < rect.z1 - 3; z += 11) palm(props, cx, z, MEDIAN_HEIGHT)
  }
  return props
}

function streetTree(props: PropSet, rng: Rng, x: number, z: number): void {
  const base = SIDEWALK_HEIGHT
  const trunk = column(x, z, 0.4, 0.4, base, base + 2.6, '#6b4a2f')
  props.trunks.push(trunk)
  props.colliders.push(trunk)
  const size = range(rng, 2.8, 3.6)
  props.crowns.push({ position: [x, base + 2.6 + size * 0.35, z], scale: [size, size * 0.9, size], color: pick(rng, LEAVES) })
}

function lamp(props: PropSet, x: number, z: number): void {
  props.solids.push(column(x, z, 0.15, 0.15, SIDEWALK_HEIGHT, SIDEWALK_HEIGHT + 5.5, '#2c2f33'))
  props.solids.push(column(x, z, 0.9, 0.3, SIDEWALK_HEIGHT + 5.4, SIDEWALK_HEIGHT + 5.6, '#d8d2b0'))
}

/** Trees and street lamps along the curb of a built block. */
export function streetFurniture(block: Block, rng: Rng): PropSet {
  const props = emptyPropSet()
  const r = block.rect
  const curb = 1.4
  const lampCurb = 0.7
  for (let x = r.x0 + 8; x < r.x1 - 6; x += 14) {
    streetTree(props, rng, x, r.z0 + curb)
    streetTree(props, rng, x, r.z1 - curb)
  }
  for (let z = r.z0 + 8; z < r.z1 - 6; z += 14) {
    streetTree(props, rng, r.x0 + curb, z)
    streetTree(props, rng, r.x1 - curb, z)
  }
  for (let x = r.x0 + 15; x < r.x1 - 6; x += 28) {
    lamp(props, x, r.z0 + lampCurb)
    lamp(props, x, r.z1 - lampCurb)
  }
  for (let z = r.z0 + 15; z < r.z1 - 6; z += 28) {
    lamp(props, r.x0 + lampCurb, z)
    lamp(props, r.x1 - lampCurb, z)
  }
  return props
}

/** A public square: lawn, crossing paths, a fountain, benches and trees. */
export function plaza(block: Block, rng: Rng): PropSet {
  const props = emptyPropSet()
  const r = block.rect
  const cx = (r.x0 + r.x1) / 2
  const cz = (r.z0 + r.z1) / 2
  const top = SIDEWALK_HEIGHT

  props.flats.push(slab({ x0: r.x0 + 4, x1: r.x1 - 4, z0: r.z0 + 4, z1: r.z1 - 4 }, top - 0.01, top + 0.02, GRASS))
  props.flats.push(slab({ x0: cx - 2, x1: cx + 2, z0: r.z0 + 4, z1: r.z1 - 4 }, top - 0.01, top + 0.04, '#cdbfa0'))
  props.flats.push(slab({ x0: r.x0 + 4, x1: r.x1 - 4, z0: cz - 2, z1: cz + 2 }, top - 0.01, top + 0.04, '#cdbfa0'))

  const base = column(cx, cz, 9, 9, top, top + 0.55, '#b8b2a3')
  props.solids.push(base)
  props.colliders.push(base)
  props.solids.push(column(cx, cz, 7.4, 7.4, top, top + 0.6, '#4aa3c7'))
  props.solids.push(column(cx, cz, 1, 1, top, top + 3.2, '#c9c3b4'))

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      props.solids.push(column(cx + sx * 9, cz + sz * 6, 2.2, 0.7, top, top + 0.5, '#7a5a3a'))
    }
  }

  for (const x of [-22, -12, 12, 22]) {
    for (const z of [-22, -12, 12, 22]) {
      const px = cx + x + range(rng, -1.5, 1.5)
      const pz = cz + z + range(rng, -1.5, 1.5)
      streetTree(props, rng, px, pz)
    }
  }
  return props
}

