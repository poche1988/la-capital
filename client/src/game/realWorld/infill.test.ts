import { describe, expect, it } from 'vitest'
import { pointInRing } from './areas'
import { infillBuildings } from './infill'
import type { ChunkData } from './types'

/** One 250 m chunk crossed by a residential street along x = 125 and a cross street along z = 125. */
function chunk(extra: Partial<ChunkData> = {}): ChunkData {
  return {
    id: '0_0',
    cx: 0,
    cz: 0,
    buildings: [],
    roads: [
      { id: 'a', kind: 'residential', width: 8, points: [125, -50, 125, 300] },
      { id: 'b', kind: 'residential', width: 8, points: [-50, 125, 300, 125] },
    ],
    areas: [],
    trees: [],
    ...extra,
  } as ChunkData
}

const centre = (fp: readonly number[]): [number, number] => {
  let [x, z] = [0, 0]
  for (let i = 0; i < fp.length; i += 2) [x, z] = [x + (fp[i] ?? 0), z + (fp[i + 1] ?? 0)]
  return [x / (fp.length / 2), z / (fp.length / 2)]
}

describe('infillBuildings', () => {
  it('lines both sides of the streets with lots, deterministically', () => {
    const a = infillBuildings(chunk(), 250)
    expect(a.length).toBeGreaterThan(30)
    expect(infillBuildings(chunk(), 250)).toEqual(a)
  })

  it('keeps streets and sidewalks clear and lots inside the chunk', () => {
    for (const b of infillBuildings(chunk(), 250)) {
      const [x, z] = centre(b.footprint)
      expect(x >= 0 && x < 250 && z >= 0 && z < 250).toBe(true)
      for (let i = 0; i < b.footprint.length; i += 2) {
        const [px, pz] = [b.footprint[i] ?? 0, b.footprint[i + 1] ?? 0]
        const clearA = Math.abs(px - 125) >= 6.3 || pz < 119 || pz > 131
        expect(clearA || Math.abs(pz - 125) >= 6.3).toBe(true)
      }
    }
  })

  it('never overlaps a mapped building or another lot', () => {
    const mapped = { id: 'w1', footprint: [131, 20, 150, 20, 150, 40, 131, 40], height: 6, kind: 'house' }
    const lots = infillBuildings(chunk({ buildings: [mapped] }), 250)
    for (const b of lots) expect(pointInRing(mapped.footprint, ...centre(b.footprint))).toBe(false)
    for (const a of lots) for (const b of lots) if (a !== b) expect(pointInRing(a.footprint, ...centre(b.footprint))).toBe(false)
  })

  it('builds nothing along a motorway', () => {
    const c = chunk({ roads: [{ id: 'm', kind: 'primary', width: 14, points: [125, -50, 125, 300], motorway: true }] } as Partial<ChunkData>)
    expect(infillBuildings(c, 250)).toEqual([])
  })

  it('leaves parks empty', () => {
    const park = { id: 'p', kind: 'park', ring: [0, 0, 120, 0, 120, 120, 0, 120] }
    const lots = infillBuildings(chunk({ areas: [park] } as Partial<ChunkData>), 250)
    for (const b of lots) expect(pointInRing(park.ring, ...centre(b.footprint))).toBe(false)
  })
})
