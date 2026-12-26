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

  it('keeps footpaths and ordinary avenues in the pedestrian network', () => {
    const path: ChunkRoad = { ...avenue, id: 'w2', kind: 'footway' }
    const service: ChunkRoad = { ...avenue, id: 'w3', kind: 'service' }
    const roads = [motorway, path, service, avenue, { ...avenue, points: [10, 10] }]
    expect(roads.filter(isPedestrianRoute)).toEqual([path, avenue])
  })
})
