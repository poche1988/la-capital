import { describe, expect, it } from 'vitest'
import { FIRST_STEP, newTuner, SCALES, tune } from './sharpness'

/** Plays `windows` decisions on a computer whose card needs `card` ms at full size and whose processor needs `cpu`. */
function play(card: number, cpu: number, windows = 40, from = FIRST_STEP) {
  const t = newTuner(from)
  let changes = 0
  for (let i = 0; i < windows; i++) if (tune(t, Math.max(16.7, cpu, card * SCALES[t.step]! ** 2))) changes++
  return { step: t.step, changes }
}

describe('the pixels Ultra draws', () => {
  it('goes all the way up on a fast card and stays there', () => expect(play(10, 8)).toEqual({ step: SCALES.length - 1, changes: SCALES.length - 1 - FIRST_STEP }))
  it('goes down on a slow card until it runs well', () => {
    const { step } = play(40, 10, 40, SCALES.length - 1)
    expect(40 * SCALES[step]! ** 2).toBeLessThan(1000 / 42)
  })
  it('does not blur the picture when the processor is what is slow', () => {
    const { step, changes } = play(20, 40, 30, 2)
    expect(step).toBe(2)
    expect(changes).toBeLessThanOrEqual(2)
  })
  it('never draws less than two thirds, where people in motion start to break up', () => expect(SCALES[play(900, 10).step]).toBeGreaterThan(0.66))
  it('never leaves the list', () => {
    expect(newTuner(NaN).step).toBe(0)
    expect(newTuner(99).step).toBe(SCALES.length - 1)
    expect(play(900, 10).step).toBeGreaterThanOrEqual(0)
  })
})
