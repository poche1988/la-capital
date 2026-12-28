import { createRng, deriveSeed } from '../world/rng'
import type { Box } from '../world/types'
import { hashString } from './mesh'
import { inPark } from './parkRules'
import { isPedestrianRoute, streetIndex } from './pedestrianRoutes'
import { addTree, nearRoad } from './trees'
import { clubZone, dangerAt } from './barrios'
import type { ForestTree } from './forestLod'
import type { ChunkData, RoadKind } from './types'

export interface Furniture {
  readonly poles: Box[]
  readonly arms: Box[]
  readonly heads: Box[]
  /** Pools of lamp light on the pavement (flat glow quads, visible at night). */
  readonly pools: Box[]
  readonly benches: Box[]
  readonly trunks: Box[]
  readonly crowns: Box[]
  readonly cones: Box[]
  readonly forest: ForestTree[]
}

const LAMP_SPACING = 30
const TREE_SPACING = 17
const BENCH_EVERY = 4
const KINDS: ReadonlySet<RoadKind> = new Set(['primary', 'secondary', 'residential'])
const SIDEWALK_OFFSET = 1.3
const CELL = 32
const WOOD = '#7a5a38'
const IRON = '#33373a'
const BENCH = { long: 1.7, deep: 0.46 } as const

function insidePolygon(fp: readonly number[], x: number, z: number): boolean {
  let inside = false
  for (let i = 0, j = fp.length - 2; i + 1 < fp.length; j = i, i += 2) {
    const [xi, zi, xj, zj] = [fp[i] ?? 0, fp[i + 1] ?? 0, fp[j] ?? 0, fp[j + 1] ?? 0]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

export function footprintIndex(buildings: readonly ChunkData['buildings'][number][]) {
  // Buildings bucketed by 32 m cells so each placement only tests its neighbours (the city has thousands).
  const cells = new Map<string, (readonly number[])[]>()
  for (const b of buildings) {
    let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
    for (let i = 0; i + 1 < b.footprint.length; i += 2) {
      const [x, z] = [b.footprint[i] ?? 0, b.footprint[i + 1] ?? 0]
      ;[x0, z0, x1, z1] = [Math.min(x0, x), Math.min(z0, z), Math.max(x1, x), Math.max(z1, z)]
    }
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        const key = `${cx},${cz}`
        const list = cells.get(key)
        if (list) list.push(b.footprint)
        else cells.set(key, [b.footprint])
      }
  }
  return (x: number, z: number) =>
    cells.get(`${Math.floor(x / CELL)},${Math.floor(z / CELL)}`)?.some(fp => insidePolygon(fp,x,z)) ?? false
}

/**
 * Street lamps, shade trees and benches along the sidewalks of the loaded roads.
 * Placement walks each road centreline at a fixed spacing, alternating sides, so it is deterministic; each road is processed once
 * even if several chunks list it, and nothing is placed inside a building footprint.
 */
export function buildFurniture(chunks: readonly ChunkData[]): Furniture {
  const out: { -readonly [K in keyof Furniture]: Furniture[K] } = { poles: [], arms: [], heads: [], pools: [], benches: [], trunks: [], crowns: [], cones: [], forest: [] }
  const roads = new Map<string, ChunkData['roads'][number]>()
  const buildings = chunks.flatMap((c) => c.buildings)
  for (const c of chunks) for (const r of c.roads) roads.set(r.id, r)
  const occupied = footprintIndex(buildings)
  // Avoid planting trees on the cross street at intersections.
  const grid = new Map(chunks.map((chunk) => [chunk.cx + ',' + chunk.cz, chunk]))
  const onRoad = (x: number, z: number) => {
    const chunk = grid.get(Math.floor(x / 250) + ',' + Math.floor(z / 250))
    return chunk && nearRoad(chunk, x, z, 0.35)
  }
  // Benches are long: every corner has to be off every carriageway, those of the sectors next door included.
  const offStreets = streetIndex([...roads.values()])
  const blocked = (x: number, z: number): boolean => onRoad(x, z) || occupied(x,z)

  for (const road of roads.values()) {
    if (!KINDS.has(road.kind) || road.heights) continue
    const seed = hashString(road.id)
    const offset = road.width / 2 + SIDEWALK_OFFSET
    let travelled = 0
    let nextLamp = (seed % LAMP_SPACING) + 5
    // Keep roadside lighting on motorways, but skip the sidewalk tree and bench sequence.
    let nextTree = isPedestrianRoute(road) ? (seed % TREE_SPACING) + 3 : Infinity
    let lampIndex = 0
    let treeIndex = 0
    for (let i = 2; i + 1 < road.points.length; i += 2) {
      const [x0, z0, x1, z1] = [road.points[i - 2] ?? 0, road.points[i - 1] ?? 0, road.points[i] ?? 0, road.points[i + 1] ?? 0]
      const len = Math.hypot(x1 - x0, z1 - z0)
      if (len < 0.01) continue
      const [dx, dz] = [(x1 - x0) / len, (z1 - z0) / len]
      const [nx, nz] = [-dz, dx]
      const at = (d: number, side: number, extra = 0): [number, number] => [x0 + dx * d + nx * side * (offset + extra), z0 + dz * d + nz * side * (offset + extra)]
      for (; nextLamp - travelled < len; nextLamp += LAMP_SPACING, lampIndex++) {
        const side = lampIndex % 2 === 0 ? 1 : -1
        const [x, z] = at(nextLamp - travelled, side)
        if (blocked(x, z)) continue
        out.poles.push({ position: [x, 3.6, z], scale: [0.16, 7.2, 0.16], color: '#3b3f44' })
        // In the neighbourhoods the posts wear the colours of the club.
        const zone = clubZone(x, z)
        if ((dangerAt(x, z) > 0.3 && (seed + lampIndex) % 5 < 3) || (zone.strength > 0.5 && (seed + lampIndex) % 7 < 6)) {
          const [low, high] = zone.club === 'fiebre' ? ['#a3181c', '#191613'] : ['#1b3f9c', '#e9bd1f']
          out.benches.push({ position: [x, 0.55, z], scale: [0.25, 1.1, 0.25], color: low! }, { position: [x, 1.6, z], scale: [0.24, 1, 0.24], color: high! })
        }
        // arm reaches over the street; head hangs at its end
        const [ax, az] = [x - nx * side * 0.9, z - nz * side * 0.9]
        out.arms.push({ position: [(x + ax) / 2, 7.15, (z + az) / 2], scale: [0.1, 0.1, 1.8], color: '#3b3f44', rot: [0, Math.atan2(-nx * side, -nz * side), 0] })
        out.heads.push({ position: [ax - nx * side * 0.2, 7.0, az - nz * side * 0.2], scale: [0.45, 0.14, 0.9], color: '#fff2c4', rot: [0, Math.atan2(-nx * side, -nz * side), 0] })

        out.pools.push({ position: [ax - nx * side * 0.2, 0.07, az - nz * side * 0.2], scale: [11, 11, 1], color: '#ffc477', rot: [-Math.PI / 2, 0, 0] })
      }
      for (; nextTree - travelled < len; nextTree += TREE_SPACING, treeIndex++) {
        const side = treeIndex % 2 === 0 ? -1 : 1
        const [x, z] = at(nextTree - travelled, side, 0.5)
        if (blocked(x, z)) continue
        const rng = createRng(deriveSeed(seed, treeIndex * 7919 + 1))
        if (treeIndex % BENCH_EVERY === 0) {
          // Lengthwise along the kerb, back to the houses, on two iron legs.
          const yaw = Math.atan2(dx, dz)
          const spot = (along: number, out: number): [number, number] => [x + dx * along + nx * side * out, z + dz * along + nz * side * out]
          const corners = [-1, 0, 1].flatMap((a) => [-1, 1].map((b) => spot((a * BENCH.long) / 2, (b * BENCH.deep) / 2)))
          if (inPark(x, z) || corners.some(([cx, cz]) => !offStreets(cx, cz) || occupied(cx, cz))) continue
          const part = (along: number, y: number, back: number, scale: [number, number, number], color: string): void => {
            const [px, pz] = spot(along, back)
            out.benches.push({ position: [px, y, pz], scale, color, rot: [0, yaw, 0] })
          }
          part(0, 0.45, 0, [BENCH.deep, 0.06, BENCH.long], WOOD)
          part(0, 0.76, BENCH.deep / 2, [0.05, 0.32, BENCH.long], WOOD)
          for (const end of [-0.65, 0.65]) {
            part(end, 0.21, 0, [BENCH.deep - 0.04, 0.42, 0.07], IRON)
            part(end, 0.5, BENCH.deep / 2 + 0.03, [0.06, 0.8, 0.07], IRON)
          }
          continue
        }
        addTree(out, x, z, rng)
      }
      travelled += len
      nextLamp = Math.max(nextLamp, travelled)
      nextTree = Math.max(nextTree, travelled)
    }
  }
  return out
}
