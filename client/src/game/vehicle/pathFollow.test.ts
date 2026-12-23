import { describe, expect, it } from 'vitest'
import { buildPath, laneOffset, pingPong, sampleAt } from './pathFollow'

const path = buildPath([0, 0, 0, 10, 10, 10])

describe('path following', () => {
  it('measures length and samples position and heading', () => {
    expect(path.length).toBe(20)
    const a = sampleAt(path, 5)
    expect([a.x, a.z, a.yaw]).toEqual([0, 5, 0])
    const b = sampleAt(path, 15)
    expect([b.x, b.z]).toEqual([5, 10])
    expect(b.yaw).toBeCloseTo(Math.PI / 2)
  })
  it('clamps beyond the ends', () => {
    expect(sampleAt(path, -3).z).toBe(0)
    expect(sampleAt(path, 99).x).toBe(10)
  })
  it('goes back and forth', () => {
    expect(pingPong(5, 20)).toEqual({ distance: 5, forward: true })
    expect(pingPong(25, 20)).toEqual({ distance: 15, forward: false })
    expect(pingPong(45, 20)).toEqual({ distance: 5, forward: true })
  })
  it('keeps to the right of travel', () => {
    // Heading +z (south): the right-hand side is -x (west).
    expect(laneOffset({ x: 0, z: 0, yaw: 0 }, 2).x).toBeCloseTo(-2)
    // Heading +x (east): the right-hand side is +z (south).
    expect(laneOffset({ x: 0, z: 0, yaw: Math.PI / 2 }, 2).z).toBeCloseTo(2)
  })
})
