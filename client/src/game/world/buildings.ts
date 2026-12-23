import type { Block } from './layout'
import { intRange, pick, range, type Rng } from './rng'
import type { Box, Facing, Rect } from './types'

export const SIDEWALK_WIDTH = 3
export const SIDEWALK_HEIGHT = 0.15
const FLOOR_HEIGHT = 3
const GROUND_FLOOR_HEIGHT = 3.6

/** Muted facade colours typical of Rosario's low and mid-rise streets. */
const FACADE_COLORS = [
  '#e8b86f', '#f0d9a8', '#d9704c', '#8fb3b0', '#e59a86', '#a9c18a', '#f2c25b', '#d8b9a0', '#c8604a', '#9db4c9',
] as const
const ROOF_TILE_COLORS = ['#b4553a', '#a84b33', '#c0653f'] as const
const AWNING_COLORS = ['#c8423a', '#2f7f8f', '#e2a93b', '#4c8a5a', '#d9d2c0'] as const
const TANK_COLOR = '#6f93a8'
const BALCONY_COLOR = '#5a3b2a'
const WINDOW_COLORS = ['#2f4254', '#34495e', '#27394a'] as const

export interface Building {
  /** Stable id derived from the block and plot index (will become the persistent world-object id). */
  readonly id: string
  readonly cx: number
  readonly cz: number
  readonly w: number
  readonly d: number
  readonly h: number
  readonly floors: number
  readonly color: string
  readonly facing: Facing
}

function subdivide(rng: Rng, start: number, end: number): [number, number][] {
  const plots: [number, number][] = []
  let cursor = start
  while (end - cursor > 0.01) {
    let width = range(rng, 9, 16)
    if (end - cursor - width < 7) width = end - cursor
    plots.push([cursor, cursor + width])
    cursor += width
  }
  return plots
}

function floorsFor(rng: Rng, block: Block): number {
  if (block.nextToBoulevard) return intRange(rng, 4, 8)
  const roll = rng()
  if (roll < 0.35) return 1
  if (roll < 0.75) return 2
  return intRange(rng, 3, 4)
}

export function lotOf(block: Block): Rect {
  const r = block.rect
  return {
    x0: r.x0 + SIDEWALK_WIDTH,
    x1: r.x1 - SIDEWALK_WIDTH,
    z0: r.z0 + SIDEWALK_WIDTH,
    z1: r.z1 - SIDEWALK_WIDTH,
  }
}

/** Fills the perimeter of a block with party-wall buildings facing the street. */
export function generateBuildings(block: Block, rng: Rng): Building[] {
  const lot = lotOf(block)
  const depthN = range(rng, 14, 18)
  const depthS = range(rng, 14, 18)
  const depthW = range(rng, 14, 18)
  const depthE = range(rng, 14, 18)

  const result: Building[] = []
  const add = (rect: Rect, facing: Facing): void => {
    const floors = floorsFor(rng, block)
    result.push({
      id: `${block.id}-${result.length}`,
      cx: (rect.x0 + rect.x1) / 2,
      cz: (rect.z0 + rect.z1) / 2,
      w: rect.x1 - rect.x0,
      d: rect.z1 - rect.z0,
      h: GROUND_FLOOR_HEIGHT + (floors - 1) * FLOOR_HEIGHT,
      floors,
      color: pick(rng, FACADE_COLORS),
      facing,
    })
  }

  for (const [a, b] of subdivide(rng, lot.x0, lot.x1)) add({ x0: a, x1: b, z0: lot.z0, z1: lot.z0 + depthN }, 'n')
  for (const [a, b] of subdivide(rng, lot.x0, lot.x1)) add({ x0: a, x1: b, z0: lot.z1 - depthS, z1: lot.z1 }, 's')
  for (const [a, b] of subdivide(rng, lot.z0 + depthN, lot.z1 - depthS)) {
    add({ x0: lot.x0, x1: lot.x0 + depthW, z0: a, z1: b }, 'w')
  }
  for (const [a, b] of subdivide(rng, lot.z0 + depthN, lot.z1 - depthS)) {
    add({ x0: lot.x1 - depthE, x1: lot.x1, z0: a, z1: b }, 'e')
  }
  return result
}

/** A box attached to a building's street-facing wall. `along` is the offset from the facade centre. */
function onFacade(b: Building, along: number, y: number, sizeAlong: number, sizeY: number, sizeOut: number, color: string): Box {
  const off = (facing: Facing): number => (facing === 'n' || facing === 's' ? b.d : b.w) / 2 + sizeOut / 2 - 0.03
  switch (b.facing) {
    case 'n':
      return { position: [b.cx + along, y, b.cz - off('n')], scale: [sizeAlong, sizeY, sizeOut], color }
    case 's':
      return { position: [b.cx + along, y, b.cz + off('s')], scale: [sizeAlong, sizeY, sizeOut], color }
    case 'w':
      return { position: [b.cx - off('w'), y, b.cz + along], scale: [sizeOut, sizeY, sizeAlong], color }
    case 'e':
      return { position: [b.cx + off('e'), y, b.cz + along], scale: [sizeOut, sizeY, sizeAlong], color }
  }
}

export interface BuildingExtras {
  /** Opaque boxes: rooftop props, awnings, balconies. */
  readonly solids: Box[]
  /** Pitched roofs, rendered with a prism geometry (ridge along local x). */
  readonly roofs: Box[]
}

/** Rooftop and street-side extras that give a building character: pitched tiles, tank, dish, awning, balcony. */
export function buildingExtras(b: Building, baseY: number, rng: Rng): BuildingExtras {
  const solids: Box[] = []
  const roofs: Box[] = []
  const top = baseY + b.h + 0.5 // above the cornice
  const wide = b.facing === 'n' || b.facing === 's' ? b.w : b.d
  const lowRise = b.floors <= 2

  if (lowRise && rng() < 0.75) {
    const rise = range(rng, 1.8, 2.6)
    const alongX = b.w >= b.d
    const length = (alongX ? b.w : b.d) + 0.8
    const span = (alongX ? b.d : b.w) + 0.8
    roofs.push({
      position: [b.cx, top + rise / 2, b.cz],
      scale: [length, rise, span],
      color: pick(rng, ROOF_TILE_COLORS),
      rot: [0, alongX ? 0 : Math.PI / 2, 0],
    })
  } else {
    solids.push({ position: [b.cx + range(rng, -1.5, 1.5), top + 1.1, b.cz + range(rng, -1.5, 1.5)], scale: [2.2, 2.2, 2.2], color: b.color })
    if (rng() < 0.75) {
      const x = b.cx + range(rng, -b.w / 4, b.w / 4)
      const z = b.cz + range(rng, -b.d / 4, b.d / 4)
      solids.push({ position: [x, top + 0.4, z], scale: [0.2, 0.8, 0.2], color: '#4a4a4a' })
      solids.push({ position: [x, top + 1.5, z], scale: [1.5, 1.5, 1.5], color: TANK_COLOR })
    }
  }
  if (rng() < 0.55) {
    const x = b.cx + range(rng, -b.w / 3, b.w / 3)
    const z = b.cz + range(rng, -b.d / 3, b.d / 3)
    solids.push({ position: [x, top + (lowRise ? 3.2 : 1.6), z], scale: [0.9, 0.9, 0.12], color: '#e8e8e8' })
  }

  // Awning over the door on the ground floor.
  solids.push(onFacade(b, 0, baseY + 2.9, 2.6, 0.2, 1.1, pick(rng, AWNING_COLORS)))
  // Balcony on the second floor for taller buildings.
  if (b.floors >= 2 && wide > 10 && rng() < 0.6) {
    const along = range(rng, -wide / 4, wide / 4)
    solids.push(onFacade(b, along, baseY + GROUND_FLOOR_HEIGHT + 0.5, 3, 0.2, 1.1, BALCONY_COLOR))
    solids.push(onFacade(b, along, baseY + GROUND_FLOOR_HEIGHT + 1.1, 3, 1, 0.1, BALCONY_COLOR))
  }
  return { solids, roofs }
}

export interface FacadeDetails {
  readonly windows: Box[]
  readonly door: Box
}

export function facadeDetails(b: Building, baseY: number): FacadeDetails {
  const facadeWidth = b.facing === 'n' || b.facing === 's' ? b.w : b.d
  const perFloor = Math.max(1, Math.floor((facadeWidth - 2) / 3.2))
  const spacing = facadeWidth / perFloor
  const windows: Box[] = []
  for (let floor = 0; floor < b.floors; floor++) {
    for (let i = 0; i < perFloor; i++) {
      const along = (i + 0.5) * spacing - facadeWidth / 2
      if (floor === 0 && Math.abs(along) < 1.8) continue // leave room for the door
      const color = WINDOW_COLORS[(i + floor) % WINDOW_COLORS.length] ?? WINDOW_COLORS[0]
      windows.push(onFacade(b, along, baseY + 1.9 + floor * FLOOR_HEIGHT, 1.3, 1.6, 0.12, color))
    }
  }
  const door = onFacade(b, 0, baseY + 1.2, 1.4, 2.4, 0.15, '#4a3326')
  return { windows, door }
}
