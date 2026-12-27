import { describe, expect, it } from 'vitest'
import { buildBuildings, buildRoadDetails, buildRoads } from './mesh'

const square = { id: 'pitched2', footprint: [0, 0, 10, 0, 10, 20, 0, 20], height: 6, kind: 'house' }
const lShape = { id: 'w2', footprint: [0, 0, 20, 0, 20, 10, 10, 10, 10, 20, 0, 20], height: 12, kind: 'block' }

describe('buildBuildings', () => {
  it('builds walls and a gable roof for a small rectangle', () => {
    const { positions, colors } = buildBuildings([square])
    // 4 wall quads (8 tris) + 2 slopes (4 tris) + 2 gables = 14 triangles
    expect(positions.length / 9).toBe(14)
    expect(colors.length).toBe(positions.length)
    const ys = Array.from(positions).filter((_, i) => i % 3 === 1)
    expect(Math.max(...ys)).toBeGreaterThan(6)
    expect(Math.min(...ys)).toBe(0)
  })

  it('puts the gable ridge along the long axis', () => {
    const { positions } = buildBuildings([square])
    const ridge: number[][] = []
    for (let i = 0; i < positions.length; i += 3) if ((positions[i + 1] ?? 0) > 7) ridge.push([positions[i] ?? 0, positions[i + 2] ?? 0])
    const xs = ridge.map((p) => p[0] ?? 0)
    const zs = ridge.map((p) => p[1] ?? 0)
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(20 - 0, 0) // ridge spans the 20 m side's midpoints (z 0..20)
    expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.01)
  })

  it('triangulates a concave tall building with a flat roof', () => {
    const { positions } = buildBuildings([lShape])
    // 6 wall quads (12 tris) + 4 roof tris for a 6-gon
    expect(positions.length / 9).toBe(16)
  })

  it('ignores degenerate footprints', () => {
    expect(buildBuildings([{ id: 'x', footprint: [0, 0, 1, 1], height: 5, kind: 'b' }]).positions.length).toBe(0)
  })
})

describe('buildRoads', () => {
  it('marks both edges and two dashes on 24 m of motorway, without sidewalks', () => {
    const { paint, sidewalk } = buildRoadDetails([{ id: 'a', kind: 'primary', width: 14, motorway: true, points: [0, 0, 24, 0] }])
    expect(sidewalk.positions.length).toBe(0)
    expect(paint.positions.length).toBe(4 * 6 * 3)
  })

  it('splits a dash at a road vertex without restarting the pattern', () => {
    const { paint } = buildRoadDetails([{ id: 'a', kind: 'residential', width: 8, points: [0, 0, 2, 0, 14, 0] }])
    const xs = Array.from(paint.positions).filter((_, i, p) => i % 3 === 0 && Math.abs(p[i + 2]!) < 0.1)
    expect([...new Set(xs)]).toEqual([0, 2, 3, 7, 10])
  })

  it('makes one quad per segment, as wide as the road', () => {
    const { positions } = buildRoads([{ id: 'r', kind: 'residential', width: 8, points: [0, 0, 100, 0, 100, 50] }])
    expect(positions.length / 9).toBe(4)
    const zs = Array.from(positions).filter((_, i) => i % 3 === 2).slice(0, 6)
    expect(Math.max(...zs) - Math.min(...zs)).toBeCloseTo(8)
  })
})
