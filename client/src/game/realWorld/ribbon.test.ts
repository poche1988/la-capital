import { describe, expect, it } from 'vitest'
import { buildRoadDetails, buildRoads, type MeshData } from './mesh'
import type { ChunkRoad } from './types'

function covered({ positions: p }: MeshData, x: number, z: number): boolean {
  for (let i = 0; i < p.length; i += 9) {
    const side = (a: number, b: number) => (x - p[i + b]!) * (p[i + a + 2]! - p[i + b + 2]!) - (p[i + a]! - p[i + b]!) * (z - p[i + b + 2]!)
    const [d1, d2, d3] = [side(0, 3), side(3, 6), side(6, 0)]
    if (!((d1 < -1e-6 || d2 < -1e-6 || d3 < -1e-6) && (d1 > 1e-6 || d2 > 1e-6 || d3 > 1e-6))) return true
  }
  return false
}

/** Points just inside the outer edge all around a bend at the origin that arrives heading +x and leaves turned by `deg`. */
function gaps(roads: ChunkRoad[], deg: number, r: number, mesh: MeshData): number {
  const turn = (deg * Math.PI) / 180
  let open = 0
  for (let t = 0; t <= 1; t += 0.05) {
    const a = -Math.PI / 2 + turn * t
    if (!covered(mesh, Math.cos(a) * r, Math.sin(a) * r)) open++
  }
  expect(roads.length).toBeGreaterThan(0)
  return open
}
const out = (deg: number, len = 40) => [Math.cos((deg * Math.PI) / 180) * len, Math.sin((deg * Math.PI) / 180) * len] as const
const base = { id: 'a', kind: 'primary', width: 10 } as const

describe('road bends', () => {
  it.each([8, 30, 70, 120])('leave no open wedge on the outside of a %i° turn', (deg) => {
    const roads: ChunkRoad[] = [{ ...base, points: [-40, 0, 0, 0, ...out(deg)] }]
    expect(gaps(roads, deg, 4.8, buildRoads(roads))).toBe(0)
    expect(gaps(roads, deg, 7.2, buildRoadDetails(roads).sidewalk)).toBe(0)
  })
  it('joins two ways of the same street as if they were one', () => {
    const roads: ChunkRoad[] = [{ ...base, points: [-40, 0, 0, 0] }, { ...base, id: 'b', points: [...out(35), 0, 0] }]
    expect(gaps(roads, 35, 4.8, buildRoads(roads))).toBe(0)
    expect(gaps(roads, 35, 7.2, buildRoadDetails(roads).sidewalk)).toBe(0)
  })
  it('closes the joint between ways of different width', () => {
    const roads: ChunkRoad[] = [{ ...base, points: [-40, 0, 0, 0] }, { ...base, id: 'b', width: 7, points: [0, 0, ...out(35)] }]
    expect(gaps(roads, 35, 3.2, buildRoads(roads))).toBe(0)
  })
})
