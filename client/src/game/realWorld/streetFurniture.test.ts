import { describe, expect, it } from 'vitest'
import { isPedestrianRoute } from './pedestrianRoutes'
import { buildFurniture } from './streetFurniture'
import type { ChunkData, ChunkRoad } from './types'

const avenue: ChunkRoad = { id: 'w1', kind: 'primary', width: 14, points: [10, 10, 10, 125, 10, 240] }
const motorway: ChunkRoad = { ...avenue, motorway: true }
const chunk = (road: ChunkRoad): ChunkData => ({ id: '0_0', cx: 0, cz: 0, buildings: [], roads: [road], areas: [], trees: [] })

describe('motorway frontage', () => {
  it('keeps lighting but omits sidewalk trees and benches along the entire motorway', () => {
    const normal = buildFurniture([chunk(avenue)])
    const highway = buildFurniture([chunk(motorway)])
    expect(normal.trunks.length).toBeGreaterThan(0)
    expect(normal.benches.length).toBeGreaterThan(0)
    expect(normal.heads.length).toBeGreaterThan(0)
    expect(highway).toEqual({ ...normal, trunks: [], crowns: [], cones: [], forest: [], benches: [] })
  })

  it('leaves the crossing clear of poles and trees', () => {
    const first = buildFurniture([chunk(avenue)]).trunks[0]!
    const z = first.position[2]
    const crossing = { ...avenue, id: 'cross', points: [-50, z, 70, z] }
    const result = buildFurniture([{ ...chunk(avenue), roads: [avenue, crossing] }])
    for (const item of [...result.poles, ...result.trunks]) {
      expect(Math.abs(item.position[2] - z)).toBeGreaterThan(7)
    }
  })

  it('stands the benches along the kerb, on legs, off every street and house', () => {
    const cross: ChunkRoad = { ...avenue, id: 'x', kind: 'residential', points: [-50, 128, 70, 128] }
    const { benches } = buildFurniture([{ ...chunk(avenue), roads: [avenue, cross] }])
    const all = benches.filter((b) => b.scale[2] > 1.5 && b.scale[1] < 0.1)
    const seats = all.filter((b) => Math.abs(Math.sin(b.rot![1])) < 0.5)
    const legs = benches.filter((b) => b.color === '#33373a')
    expect(seats.length).toBeGreaterThan(1)
    expect(legs.length).toBe(all.length * 4)
    expect(Math.min(...legs.map((b) => b.position[1] - b.scale[1] / 2))).toBeCloseTo(0)
    for (const s of seats) {
      // Its length runs with the street (north to south here), wholly on the pavement.
      expect(Math.abs(Math.sin(s.rot![1]))).toBeLessThan(0.01)
      const off = Math.abs(s.position[0] - 10) - 7
      expect(off - s.scale[0] / 2).toBeGreaterThan(0.7)
      expect(off + s.scale[0] / 2).toBeLessThan(2.4)
      expect(Math.abs(s.position[2] - 128) - 0.85).toBeGreaterThan(cross.width / 2)
    }
  })

  it('keeps footpaths and ordinary avenues in the pedestrian network', () => {
    const path: ChunkRoad = { ...avenue, id: 'w2', kind: 'footway' }
    const service: ChunkRoad = { ...avenue, id: 'w3', kind: 'service' }
    const roads = [motorway, path, service, avenue, { ...avenue, points: [10, 10] }]
    expect(roads.filter(isPedestrianRoute)).toEqual([path, avenue])
  })
})
