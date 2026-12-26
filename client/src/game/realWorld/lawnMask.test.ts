import { describe, expect, it } from 'vitest'
import { lawnMask, offStreet } from './lawnMask'

const square = (x0: number, z0: number, x1: number, z1: number) => [x0, z0, x1, z0, x1, z1, x0, z0, x1, z1, x0, z1]

describe('lawnMask', () => {
  const mask = lawnMask({ grass: square(0, 0, 20, 20), paths: square(8, 0, 12, 20) })
  it('grows on lawn and never on or right beside a path', () => {
    expect(mask.has(3, 5)).toBe(true)
    expect(mask.has(17, 15)).toBe(true)
    expect(mask.has(10, 5)).toBe(false)
    expect(mask.has(7.9, 5)).toBe(false)
    expect(mask.has(30, 5)).toBe(false)
  })
})

describe('offStreet', () => {
  it('keeps the carriageway and its sidewalks bare', () => {
    const roads = [{ id: 'r', kind: 'primary' as const, width: 10, points: [0, 0, 100, 0] }]
    expect([0, 6, 7.5, 9].map((z) => offStreet(roads, 50, z))).toEqual([false, false, false, true])
  })
})
