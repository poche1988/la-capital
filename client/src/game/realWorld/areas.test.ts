import { describe, expect, it } from 'vitest'
import { buildAreas } from './areas'

describe('buildAreas', () => {
  it('faces every triangle up whichever way the ring runs', () => {
    const ring = [0, 0, 10, 0, 10, 10, 0, 10]
    const reversed = [0, 10, 10, 10, 10, 0, 0, 0]
    for (const points of [ring, reversed]) {
      const { positions: p } = buildAreas([{ id: 'a', kind: 'grass', ring: points }], false)
      for (let i = 0; i < p.length; i += 9) {
        const normalY = (p[i + 5]! - p[i + 2]!) * (p[i + 6]! - p[i]!) - (p[i + 3]! - p[i]!) * (p[i + 8]! - p[i + 2]!)
        expect(normalY).toBeGreaterThan(0)
      }
    }
  })
})
