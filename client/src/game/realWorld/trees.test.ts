import { describe, expect, it } from 'vitest'
import { pointInRing } from './areas'
import { buildTrees } from './trees'
import type { ChunkData } from './types'

const park = { id: 'w1', kind: 'park' as const, ring: [10, 10, 110, 10, 110, 110, 10, 110] }
const chunk = (roads: ChunkData['roads']): ChunkData => ({ id: '0_0', cx: 0, cz: 0, buildings: [], roads, areas: [park], trees: [] })

describe('trees', () => {
  it('point in ring', () => {
    expect(pointInRing(park.ring, 50, 50)).toBe(true)
    expect(pointInRing(park.ring, 150, 50)).toBe(false)
  })
  it('fills a park, deterministically, only inside it', () => {
    const a = buildTrees([chunk([])], 250)
    const b = buildTrees([chunk([])], 250)
    expect(a.trunks.length).toBeGreaterThan(30)
    expect(a.trunks).toEqual(b.trunks)
    for (const t of a.trunks) {
      expect(pointInRing(park.ring, t.position[0], t.position[2])).toBe(true)
    }
  })
  it('plants the famous parks much thicker than a nameless green', () => {
    const named = (name: string): ChunkData => ({ ...chunk([]), areas: [{ ...park, name }] })
    const plain = buildTrees([chunk([])], 250).trunks.length
    const urquiza = buildTrees([named('Parque Urquiza')], 250).trunks
    expect(urquiza.length).toBeGreaterThan(plain * 1.5)
    // Trunks still stand apart.
    for (const [i, a] of urquiza.entries()) for (const b of urquiza.slice(i + 1)) expect(Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2])).toBeGreaterThan(1.5)
  })
  it('keeps trees off roads', () => {
    const road = { id: 'r', kind: 'residential' as const, width: 8, points: [0, 60, 200, 60] }
    const t = buildTrees([chunk([road])], 250)
    for (const trunk of t.trunks) expect(Math.abs(trunk.position[2] - 60)).toBeGreaterThanOrEqual(5.5 - 1e-9)
  })
  it('places nothing in unloaded chunks', () => {
    const far = { ...chunk([]), id: '5_5', cx: 5, cz: 5 }
    expect(buildTrees([far], 250).trunks.length).toBe(0)
  })
})
