import { describe, expect, it } from 'vitest'
import { buildChunk } from './chunkBuild'
import { applyPark, inPark } from './parkRules'
import data from './parkData.json'
import type { ChunkData } from './types'
import { addTree } from './trees'

const chunk: ChunkData = {
  cx: -11,
  cz: 4,
  id: '-11_4',
  trees: [],
  areas: [],
  roads: [{ id: Object.keys(data.widths)[0]!, width: 14, points: [-2600, 1000, -2600, 1250], kind: 'primary' }],
  buildings: [{ id: data.hide[0]!, height: 7, kind: 'yes', footprint: [-2600, 1000, -2590, 1000, -2590, 1010, -2600, 1010] }],
}

describe('Parque Independencia', () => {
  it('never fills open parcels and never renders suppressed footprints', () => {
    const filtered = applyPark(chunk)
    expect(filtered.buildings).toHaveLength(0)
    expect(buildChunk(filtered, { chunkSize: 250, exclusions: [] }).buildingCount).toBe(0)
    expect(filtered.roads[0]!.width).toBeLessThan(14)
    expect(chunk.roads[0]!.width).toBe(14)
  })
  it('keeps the old roadside and park generators out of the surveyed area', () => {
    const trees = { trunks: [], crowns: [], cones: [], forest: [] }
    addTree(trees, -2600, 1000, () => 0.5)
    expect(trees.trunks).toHaveLength(0)
    expect(inPark(0, 0)).toBe(false)
  })
  it('provides four distinct surveyed mast bases', () => {
    expect(data.towers).toHaveLength(16)
    expect(new Set(data.towers.filter((_, i) => i % 4 === 0)).size).toBe(4)
  })
})
