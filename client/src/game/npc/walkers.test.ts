import { describe, expect, it } from 'vitest'
import { loopLength, loopPosition } from './walkers'

const rect = { x0: 0, x1: 70, z0: 0, z1: 70 }

describe('sidewalk loop', () => {
  it('stays on the sidewalk ring and wraps around', () => {
    const len = loopLength(rect, 1.5)
    for (let s = -50; s < len * 2; s += 7.3) {
      const p = loopPosition(rect, 1.5, s)
      const onRing = Math.abs(p.x - 1.5) < 1e-9 || Math.abs(p.x - 68.5) < 1e-9 || Math.abs(p.z - 1.5) < 1e-9 || Math.abs(p.z - 68.5) < 1e-9
      expect(onRing).toBe(true)
      expect(p.x).toBeGreaterThanOrEqual(1.5 - 1e-9)
      expect(p.x).toBeLessThanOrEqual(68.5 + 1e-9)
    }
    expect(loopPosition(rect, 1.5, 0)).toEqual(loopPosition(rect, 1.5, len))
  })
})
