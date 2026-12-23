import { describe, expect, it } from 'vitest'
import { pingPong, polylineLength } from './paths'

const L = [0, 0, 10, 0, 10, 10]

describe('pingPong', () => {
  it('measures the polyline', () => {
    expect(polylineLength(L)).toBe(20)
  })
  it('walks forward then bounces back', () => {
    expect(pingPong(L, 5, 0)).toMatchObject({ x: 5, z: 0 })
    expect(pingPong(L, 15, 0)).toMatchObject({ x: 10, z: 5 })
    const back = pingPong(L, 25, 0)
    expect(back.x).toBeCloseTo(10)
    expect(back.z).toBeCloseTo(5 + 0) // 25 = 20 + 5 -> 5 m back from the end
    expect(pingPong(L, 40, 0)).toMatchObject({ x: 0, z: 0 })
  })
  it('keeps right on both directions', () => {
    // Going east (+x), right-hand side is +z (south).
    expect(pingPong(L, 5, 1).z).toBeCloseTo(1)
    // Coming back west along the first leg, right-hand is -z.
    expect(pingPong([0, 0, 10, 0], 15, 1).z).toBeCloseTo(-1)
  })
})
