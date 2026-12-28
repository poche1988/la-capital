import { afterEach, describe, expect, it } from 'vitest'
import { HOLE, ringBody, setLake, waterAt, waterIn } from './waterField'

/** A square pond of `s` metres with its corner at (x, z). */
const square = (x: number, z: number, s: number) => [x, z, x + s, z, x + s, z + s, x, z + s]
afterEach(() => setLake(null))

describe('water', () => {
  it('is only inside the shore', () => {
    const b = ringBody(square(10, 10, 60))
    expect(waterIn(b, 5, 40)).toBeNull()
    expect(waterIn(b, 40, 40)).not.toBeNull()
  })
  it('gets deeper away from the shore, up to a limit', () => {
    const b = ringBody(square(10, 10, 60))
    const [near, mid, far] = [waterIn(b, 11, 40)!, waterIn(b, 13, 40)!, waterIn(b, 40, 40)!]
    expect(near.depth).toBeLessThan(mid.depth)
    expect(mid.depth).toBeLessThan(far.depth)
    expect(far.depth).toBeCloseTo(2.4)
    expect(far.bed).toBeCloseTo(far.surface - far.depth)
  })
  it('does not take the cut between two sectors for a shore', () => {
    const b = ringBody(square(200, 100, 50)) // its right side is the seam at x = 250
    expect(waterIn(b, 249, 125)!.depth).toBeCloseTo(2.4)
    expect(waterIn(b, 201, 125)!.depth).toBeLessThan(0.6)
  })
  it('is a hole in the flat ground, which would otherwise carry a car across', () => {
    const w = waterIn(ringBody(square(10, 10, 60)), 40, 40)!
    expect(w.surface).toBeLessThan(HOLE)
    expect(w.bed).toBeLessThan(-HOLE)
  })
  it('is shallow in fountains', () => {
    expect(waterIn(ringBody(square(10, 10, 8)), 14, 14)!.depth).toBeCloseTo(0.35)
  })
  it('knows the lake of the park from its triangles, without the island', () => {
    // A 90 m square made of eight triangles around a 30 m island.
    const [o, i] = [[0, 0, 90, 0, 90, 90, 0, 90], [30, 30, 60, 30, 60, 60, 30, 60]]
    const tri: number[] = []
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4
      const [a, b, c, d] = [o.slice(k * 2, k * 2 + 2), o.slice(n * 2, n * 2 + 2), i.slice(n * 2, n * 2 + 2), i.slice(k * 2, k * 2 + 2)] as [number[], number[], number[], number[]]
      tri.push(...a, ...b, ...c, ...a, ...c, ...d)
    }
    setLake(tri)
    expect(waterAt(15, 45)!.depth).toBeCloseTo(2.4)
    expect(waterAt(45, 45)).toBeNull()
    expect(waterAt(-5, 45)).toBeNull()
  })
})
