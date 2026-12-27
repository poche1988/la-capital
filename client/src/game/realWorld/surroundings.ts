import type { ChunkBuilding, ChunkRoad } from './types'

/**
 * What stands around a wall, so facades follow the city block: walls against a neighbour are blind party walls
 * (medianeras), hidden ones are not built at all, and only street fronts get shops, balconies and cornices.
 */
const CELL = 16
/** A facade further than this from the kerb is not a street front. */
const FRONT_DEPTH = 20
const STREETS = new Set(['primary', 'secondary', 'residential'])

interface Solid {
  readonly owner: number
  readonly ring: readonly number[]
  readonly height: number
}

interface Street {
  readonly x: number
  readonly z: number
  readonly dx: number
  readonly dz: number
  readonly half: number
  readonly kind: 1 | 2 | 3
}

function inside(ring: readonly number[], x: number, z: number): boolean {
  let hit = false
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const [a, b, c, d] = [ring[i]!, ring[i + 1]!, ring[j]!, ring[j + 1]!]
    if (b > z !== d > z && x < ((c - a) * (z - b)) / (d - b) + a) hit = !hit
  }
  return hit
}

const key = (x: number, z: number) => Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)

export class Surroundings {
  private readonly solids = new Map<number, Solid[]>()
  private readonly streets: Street[] = []

  constructor(buildings: readonly ChunkBuilding[], roads: readonly ChunkRoad[]) {
    buildings.forEach((b, owner) => {
      const f = b.footprint
      if (f.length < 6) return
      let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
      for (let i = 0; i + 1 < f.length; i += 2) [x0, z0, x1, z1] = [Math.min(x0, f[i]!), Math.min(z0, f[i + 1]!), Math.max(x1, f[i]!), Math.max(z1, f[i + 1]!)]
      const solid = { owner, ring: f, height: b.height }
      for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++)
        for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
          const k = cx * 65536 + cz
          const list = this.solids.get(k)
          if (list) list.push(solid)
          else this.solids.set(k, [solid])
        }
    })
    for (const r of roads) {
      if (!r.mall && (!STREETS.has(r.kind) || r.motorway)) continue
      for (let i = 2; i + 1 < r.points.length; i += 2) {
        const [x, z] = [r.points[i - 2]!, r.points[i - 1]!]
        this.streets.push({ x, z, dx: r.points[i]! - x, dz: r.points[i + 1]! - z, half: r.width / 2, kind: r.mall ? 3 : r.kind === 'residential' ? 1 : 2 })
      }
    }
  }

  /** Height of the tallest other building over a point, 0 in the open. */
  heightAt(owner: number, x: number, z: number): number {
    let top = 0
    for (const s of this.solids.get(key(x, z)) ?? []) if (s.owner !== owner && s.height > top && inside(s.ring, x, z)) top = s.height
    return top
  }

  /** The street a wall looks at (0 none, 1 a quiet one, 2 an avenue, 3 a pedestrian shopping street) and how far its kerb is. `(nx, nz)` points out of the wall. */
  facing(owner: number, x: number, z: number, nx: number, nz: number): { readonly kind: 0 | 1 | 2 | 3; readonly gap: number } {
    let best = Infinity
    let gap = Infinity
    let kind: 0 | 1 | 2 | 3 = 0
    for (const s of this.streets) {
      const len2 = s.dx * s.dx + s.dz * s.dz
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - s.x) * s.dx + (z - s.z) * s.dz) / len2)) : 0
      const [ox, oz] = [s.x + s.dx * t - x, s.z + s.dz * t - z]
      const d = Math.hypot(ox, oz)
      if (d - s.half > FRONT_DEPTH || d >= best || ox * nx + oz * nz < 0.6 * d) continue
      best = d
      gap = d - s.half
      kind = s.kind
    }
    // Another building in between: it is the back of the lot, not the front.
    const open = kind && !this.heightAt(owner, x + nx * 3.5, z + nz * 3.5) && !this.heightAt(owner, x + nx * 8, z + nz * 8)
    return open ? { kind, gap } : { kind: 0, gap: Infinity }
  }
}
