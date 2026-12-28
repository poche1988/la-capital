import { describe, expect, it } from 'vitest'
import { breathe, DIVE_SPEED, FLOAT, newSwim, swims, swimStep } from './swim'

const play = (dive: number, depth: number, seconds: number, s = newSwim()) => {
  for (let i = 0; i < seconds * 60; i++) swimStep(s, dive, depth, 1 / 60)
  return s
}
describe('swimming', () => {
  it('starts out of one’s depth and ends where one can stand', () => {
    expect(swims(false, 1.2, 1.2)).toBe(false)
    expect(swims(false, 1.4, 3)).toBe(true)
    expect(swims(true, 1.2, 1.2)).toBe(true)
    expect(swims(true, 1, 1)).toBe(false)
  })
  it('floats with the head out', () => {
    expect(play(0, 6, 4, { ...newSwim(), deep: 1.8 }).deep).toBeCloseTo(FLOAT, 1)
  })
  it('dives while asked to, never below the bed, and comes up again', () => {
    const s = play(1, 6, 1.5, { ...newSwim(), deep: FLOAT })
    expect(s.deep).toBeGreaterThan(FLOAT + DIVE_SPEED)
    expect(play(1, 6, 5, s).deep).toBeCloseTo(6)
    expect(play(0, 6, 9, s).deep).toBeLessThan(FLOAT + 0.1)
  })
  it('drowns once the air is gone, and gets it back at the surface', () => {
    const s = newSwim()
    let lost = 0
    for (let i = 0; i < 60 * 17; i++) lost += breathe(s, true, 18, 1 / 60)
    expect(lost).toBe(0)
    for (let i = 0; i < 60 * 9; i++) lost += breathe(s, true, 18, 1 / 60)
    expect(lost).toBeGreaterThanOrEqual(100)
    for (let i = 0; i < 60 * 3; i++) breathe(s, false, 18, 1 / 60)
    expect(s.breath).toBe(1)
  })
})
