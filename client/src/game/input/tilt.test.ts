import { afterEach, describe, expect, it } from 'vitest'
import { driveAxes, input } from './input'
import { leanOf, SENSES, wheelFrom } from './tilt'

afterEach(() => void (input.wheel = 0))

describe('steering by tilting the phone', () => {
  it('reads the lean of an upright phone, lying back or flat', () => {
    expect(leanOf(50, 0, 0)).toBeCloseTo(0)
    expect(leanOf(0, 20, 0)).toBeCloseTo(20)
    expect(leanOf(0, -20, 0)).toBeCloseTo(-20)
    expect(leanOf(45, 25, 0)).toBeGreaterThan(10)
  })

  it('follows the screen when the phone is on its side', () => {
    // Turned to the left (angle 90): its top points left, so raising the top lowers the right of the screen.
    expect(leanOf(20, -40, 90)).toBeCloseTo(20)
    expect(leanOf(20, 40, 270)).toBeCloseTo(-20)
    expect(leanOf(0, -40, 90)).toBeCloseTo(0)
  })

  it('runs straight near the centre and reaches full lock at the chosen angle', () => {
    expect(wheelFrom(1, SENSES.normal)).toBeCloseTo(0)
    expect(wheelFrom(SENSES.normal, SENSES.normal)).toBeCloseTo(1)
    expect(wheelFrom(-80, SENSES.normal)).toBeCloseTo(-1)
    expect(wheelFrom(10, SENSES.quick)).toBeGreaterThan(wheelFrom(10, SENSES.soft))
  })

  it('steers vehicles only', () => {
    input.wheel = 0.6
    expect(driveAxes(new Set(['KeyW']))).toEqual({ x: 0.6, z: 1 })
    expect(driveAxes(new Set(['KeyD'])).x).toBe(1)
  })
})
