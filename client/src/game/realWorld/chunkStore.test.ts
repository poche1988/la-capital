import { expect, it } from 'vitest'
import { clearOfBuildings } from './chunkStore'
import type { ChunkData } from './types'

const chunk: ChunkData = {
  id: '0_0', cx: 0, cz: 0, areas: [], trees: [],
  roads: [{ id: 'r', kind: 'residential', width: 8, points: [0, 0, 100, 0] }],
  buildings: [{ id: 'b', kind: 'house', height: 4, footprint: [40, 5, 60, 5, 60, 20, 40, 20] }],
}

it('moves a starting place out of a building, towards the street', () => {
  expect(clearOfBuildings([chunk], 20, 6)).toEqual({ x: 20, z: 6 })
  const out = clearOfBuildings([chunk], 50, 7)
  expect(out.x).toBeCloseTo(50)
  expect(out.z).toBeLessThan(5 - 0.5)
  expect(out.z).toBeGreaterThan(3)
})
