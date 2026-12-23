import { describe, expect, it } from 'vitest'
import { generateLayout } from './layout'
import { generateNeighborhood } from './neighborhoodData'
import { createRng, deriveSeed } from './rng'

describe('rng', () => {
  it('is deterministic per seed', () => {
    const a = createRng(42)
    const b = createRng(42)
    expect([a(), a(), a()]).toEqual([b(), b(), b()])
  })

  it('differs between seeds and stays in [0,1)', () => {
    const a = createRng(1)
    const b = createRng(2)
    expect(a()).not.toBe(b())
    const r = createRng(7)
    for (let i = 0; i < 1000; i++) {
      const v = r()
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('derives distinct seeds per key', () => {
    expect(deriveSeed(1, 1)).not.toBe(deriveSeed(1, 2))
  })
})

describe('layout', () => {
  const layout = generateLayout()

  it('has the configured grid', () => {
    expect(layout.blocks).toHaveLength(12)
    expect(layout.streets.filter((s) => s.axis === 'z')).toHaveLength(5)
    expect(layout.streets.filter((s) => s.axis === 'x')).toHaveLength(4)
  })

  it('is centred on the boulevard', () => {
    expect(layout.boulevard.center).toBeCloseTo(0)
    expect(layout.bounds.x0).toBeCloseTo(-layout.bounds.x1)
  })

  it('keeps blocks clear of streets', () => {
    for (const block of layout.blocks) {
      for (const street of layout.streets) {
        const half = street.width / 2
        if (street.axis === 'z') {
          const overlaps = block.rect.x0 < street.center + half && block.rect.x1 > street.center - half
          expect(overlaps).toBe(false)
        } else {
          const overlaps = block.rect.z0 < street.center + half && block.rect.z1 > street.center - half
          expect(overlaps).toBe(false)
        }
      }
    }
  })
})

describe('neighborhood', () => {
  const data = generateNeighborhood(1234)

  it('is deterministic for a seed and varies across seeds', () => {
    expect(JSON.stringify(generateNeighborhood(1234))).toBe(JSON.stringify(data))
    expect(JSON.stringify(generateNeighborhood(99))).not.toBe(JSON.stringify(data))
  })

  it('gives every building a unique stable id', () => {
    const ids = new Set(data.buildings.map((b) => b.id))
    expect(ids.size).toBe(data.buildings.length)
    expect(data.buildings.length).toBeGreaterThan(100)
  })

  it('keeps buildings inside their block and out of the plaza', () => {
    const plazaBlock = data.layout.blocks.find((b) => b.kind === 'plaza')
    expect(plazaBlock).toBeDefined()
    for (const b of data.buildings) {
      expect(b.id.startsWith(plazaBlock!.id + '-')).toBe(false)
      const block = data.layout.blocks.find((bl) => b.id.startsWith(bl.id + '-'))!
      expect(b.cx - b.w / 2).toBeGreaterThanOrEqual(block.rect.x0)
      expect(b.cx + b.w / 2).toBeLessThanOrEqual(block.rect.x1)
      expect(b.cz - b.d / 2).toBeGreaterThanOrEqual(block.rect.z0)
      expect(b.cz + b.d / 2).toBeLessThanOrEqual(block.rect.z1)
    }
  })

  it('never overlaps buildings', () => {
    const eps = 1e-6
    const bs = data.buildings
    for (let i = 0; i < bs.length; i++) {
      for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i]!
        const b = bs[j]!
        const overlapX = Math.abs(a.cx - b.cx) < (a.w + b.w) / 2 - eps
        const overlapZ = Math.abs(a.cz - b.cz) < (a.d + b.d) / 2 - eps
        expect(overlapX && overlapZ).toBe(false)
      }
    }
  })

  it('spawns on open road', () => {
    const [x, , z] = data.spawn
    const onBlock = data.layout.blocks.some((b) => x > b.rect.x0 && x < b.rect.x1 && z > b.rect.z0 && z < b.rect.z1)
    expect(onBlock).toBe(false)
  })
})

