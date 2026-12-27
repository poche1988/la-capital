import { describe, expect, it } from 'vitest'
import { buildChunk, transferables } from './chunkBuild'
import type { ChunkData } from './types'

const chunk = {
  id: '0_0',
  cx: 0,
  cz: 0,
  buildings: [{ id: 'w1', footprint: [20, 20, 40, 20, 40, 40, 20, 40], height: 9.6, kind: 'yes' }],
  roads: [{ id: 'a', kind: 'residential', width: 8, points: [125, -50, 125, 300] }],
  areas: [],
  trees: [],
} as unknown as ChunkData

describe('buildChunk', () => {
  it('produces consistent arrays, up-facing ground normals and a collider', () => {
    const b = buildChunk(chunk, { chunkSize: 250, exclusions: [] })
    expect(b.buildingCount).toBeGreaterThan(10) // mapped + infill
    for (const g of [b.facades, b.roofs, b.decks, b.roads, b.paint, b.sidewalk]) {
      expect(g.normal.length).toBe(g.position.length)
      expect(g.color.length).toBe(g.position.length)
    }
    expect(b.facades.bay?.length).toBe((b.facades.position.length / 3) * 4)
    expect(b.decks.position.length).toBeGreaterThan(0)
    expect(b.roads.normal[1]).toBe(1)
    expect(b.collider.indices.length).toBe(b.collider.vertices.length / 3)
    expect(transferables(b).length).toBeGreaterThan(10)
  })

  it('drops buildings inside an exclusion', () => {
    const b = buildChunk(chunk, { chunkSize: 250, exclusions: [{ cx: 125, cz: 125, r: 400 }] })
    expect(b.buildingCount).toBe(0)
  })
})

describe('ground surfaces', () => {
  it('turns lane paint up whichever way the road runs', () => {
    for (const points of [[0, 0, 100, 0], [100, 0, 0, 0]]) {
      const chunk = { id: '0_0', cx: 0, cz: 0, buildings: [], areas: [], trees: [], roads: [{ id: 'r', kind: 'primary' as const, width: 12, points }] }
      const p = buildChunk(chunk, { chunkSize: 250, exclusions: [] }).paint.position
      expect(p.length).toBeGreaterThan(0)
      for (let i = 0; i < p.length; i += 9)
        expect((p[i + 5]! - p[i + 2]!) * (p[i + 6]! - p[i]!) - (p[i + 3]! - p[i]!) * (p[i + 8]! - p[i + 2]!)).toBeGreaterThanOrEqual(0)
    }
  })
})
