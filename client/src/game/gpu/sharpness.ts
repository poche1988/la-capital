/**
 * Ultra draws fewer pixels than the screen has and rebuilds the rest from the frames before (TAAU). How many fewer is
 * decided here, from how long frames take. Pure, so it can be tested.
 */
export const SCALES = [0.67, 0.77, 0.88, 1] as const
/** Where a computer that never played starts. */
export const FIRST_STEP = 0
/** Seconds every decision looks at, and after a change that did not help, how long it takes to try again. */
export const WINDOW = 2.5
const PATIENCE = 90
/** Frames slower than this (ms) ask for fewer pixels; faster than that, for more. */
const SLOW = 1000 / 42
const FAST = 1000 / 57
/** A change downwards has to win this much time, or the pixels were not to blame. */
const WORTH = 0.93

export interface Tuner {
  step: number
  /** Frame time before the last step down, to see whether it helped; 0 when there is nothing to check. */
  before: number
  /** Seconds left in which it does not go down again, or up. */
  noDown: number
  noUp: number
}
export const newTuner = (step: number = FIRST_STEP): Tuner => ({ step: Math.max(0, Math.min(SCALES.length - 1, Math.round(step) || 0)), before: 0, noDown: 0, noUp: 0 })

/** Takes the median frame time (ms) of the last WINDOW seconds; true when the scale changed. */
export function tune(t: Tuner, frame: number): boolean {
  t.noDown = Math.max(0, t.noDown - WINDOW)
  t.noUp = Math.max(0, t.noUp - WINDOW)
  if (t.before) {
    const helped = frame < t.before * WORTH
    t.before = 0
    if (!helped) {
      // The processor sets the pace: give the sharpness back.
      t.step++
      t.noDown = PATIENCE
      return true
    }
  }
  if (frame > SLOW && t.step > 0 && !t.noDown) {
    t.step--
    t.before = frame
    t.noUp = PATIENCE / 3
    return true
  }
  if (frame < FAST && t.step < SCALES.length - 1 && !t.noUp) {
    t.step++
    t.noUp = WINDOW * 3
    return true
  }
  return false
}
