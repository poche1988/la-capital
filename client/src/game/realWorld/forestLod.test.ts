import { describe, expect, it } from 'vitest'
import { lodFor, SPECIES } from './forestLod'

const ranges = { near: 40, mid: 100, far: 300 }

describe('lodFor', () => {
  it('steps down with distance and hides past the far range', () => {
    expect([10, 70, 200, 400].map((d) => lodFor(d * d, SPECIES.tipa, ranges))).toEqual([0, 1, 2, -1])
  })
  it('never gives bushes an impostor', () => {
    expect([10, 50, 90, 200].map((d) => lodFor(d * d, SPECIES.bush, ranges))).toEqual([0, 1, -1, -1])
  })
})
