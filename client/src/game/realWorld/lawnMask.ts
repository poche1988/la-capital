import type { ChunkRoad } from './types'

/** Point lookup over the park's surface layers (flat triangle lists: x, z, x, z, x, z). */
export interface Mask {
  has(x: number, z: number): boolean
}

const CELL = 8

export function triangleMask(layers: readonly (readonly number[])[]): Mask {
  const cells = new Map<string, number[][]>()
  for (const coords of layers)
    for (let i = 0; i + 5 < coords.length; i += 6) {
      const t = coords.slice(i, i + 6)
      const [ax, az, bx, bz, cx, cz] = t as [number, number, number, number, number, number]
      for (let x = Math.floor(Math.min(ax, bx, cx) / CELL); x <= Math.floor(Math.max(ax, bx, cx) / CELL); x++)
        for (let z = Math.floor(Math.min(az, bz, cz) / CELL); z <= Math.floor(Math.max(az, bz, cz) / CELL); z++) {
          const key = x + ',' + z
          const list = cells.get(key)
          if (list) list.push(t)
          else cells.set(key, [t])
        }
    }
  return {
    has(x, z) {
      const list = cells.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL))
      if (!list) return false
      return list.some(([ax, az, bx, bz, cx, cz]) => {
        const d1 = (x - bx!) * (az! - bz!) - (ax! - bx!) * (z - bz!)
        const d2 = (x - cx!) * (bz! - cz!) - (bx! - cx!) * (z - cz!)
        const d3 = (x - ax!) * (cz! - az!) - (cx! - ax!) * (z - az!)
        return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
      })
    },
  }
}

const GROWS = ['grass', 'garden', 'infield']
const BARE = ['paths', 'walk', 'water', 'shore', 'apron', 'parking', 'tiles', 'sand', 'track', 'lanes', 'field', 'calendarLawn']

/** Where blades may grow: on surveyed lawn and not under anything paved, wet or played on. */
export function lawnMask(layers: Readonly<Record<string, readonly number[]>>): Mask {
  const pick = (names: string[]) => triangleMask(names.flatMap((n) => (layers[n] ? [layers[n]!] : [])))
  const grows = pick(GROWS)
  const bare = pick(BARE)
  // A small margin keeps blades from poking over path edges.
  const clear = (x: number, z: number) => !bare.has(x, z)
  return {
    has: (x, z) => grows.has(x, z) && clear(x, z) && clear(x + 0.22, z) && clear(x - 0.22, z) && clear(x, z + 0.22) && clear(x, z - 0.22),
  }
}

const SIDEWALK = 2.65
const PAVED: ReadonlySet<string> = new Set(['primary', 'secondary', 'residential'])

/** True where the streets of a chunk, with their sidewalks, leave the ground free. */
export function offStreet(roads: readonly ChunkRoad[], x: number, z: number): boolean {
  for (const r of roads) {
    const clear = r.width / 2 + (PAVED.has(r.kind) && !r.motorway ? SIDEWALK : 0.2)
    const p = r.points
    for (let i = 2; i + 1 < p.length; i += 2) {
      const [ax, az] = [p[i - 2]!, p[i - 1]!]
      const [dx, dz] = [p[i]! - ax, p[i + 1]! - az]
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 < clear * clear) return false
    }
  }
  return true
}
