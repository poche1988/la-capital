import { describe, expect, it } from 'vitest'
import { climbAt, climbTime, newJumper, stepJump } from './jump'

const DT = 1 / 60
/** Highest point of a jump from flat ground. */
function leap(pace: number, hold: number): { top: number; time: number } {
  const j = newJumper()
  let [y, vy, top, t] = [0, 0, 0, 0]
  do {
    const r = stepJump(j, vy, { grounded: y <= 0 && vy <= 0, asked: t === 0, held: t < hold, pace, able: true }, DT)
    vy = r.vy
    y = Math.max(0, y + vy * DT)
    top = Math.max(top, y)
    t += DT
  } while (y > 0 && t < 3)
  return { top, time: t }
}

describe('jump', () => {
  it('goes higher from a run and with the key held', () => {
    expect(leap(0, 1).top).toBeGreaterThan(1)
    expect(leap(8, 1).top).toBeGreaterThan(leap(0, 1).top + 0.2)
    expect(leap(0, 0.05).top).toBeLessThan(leap(0, 1).top * 0.6)
    expect(leap(8, 1).time).toBeLessThan(0.9)
  })
  it('still counts just after the edge, not later', () => {
    const late = (after: number): boolean => {
      const j = newJumper()
      stepJump(j, 0, { grounded: true, asked: false, held: false, pace: 3, able: true }, DT)
      for (let t = 0; t < after; t += DT) stepJump(j, -1, { grounded: false, asked: false, held: false, pace: 3, able: true }, DT)
      return stepJump(j, -1, { grounded: false, asked: true, held: true, pace: 3, able: true }, DT).jumped
    }
    expect(late(0.06)).toBe(true)
    expect(late(0.3)).toBe(false)
  })
  it('remembers a key pressed just before landing', () => {
    const j = newJumper()
    stepJump(j, -4, { grounded: false, asked: true, held: true, pace: 0, able: true }, DT)
    for (let i = 0; i < 4; i++) stepJump(j, -4, { grounded: false, asked: false, held: true, pace: 0, able: true }, DT)
    expect(stepJump(j, 0, { grounded: true, asked: false, held: true, pace: 0, able: true }, DT).jumped).toBe(true)
  })
  it('jumps once per press', () => {
    const j = newJumper()
    expect(stepJump(j, 0, { grounded: true, asked: true, held: true, pace: 0, able: true }, DT).jumped).toBe(true)
    expect(stepJump(j, 7, { grounded: true, asked: false, held: true, pace: 0, able: true }, DT).jumped).toBe(false)
  })
})

describe('climbing', () => {
  it('goes up before it goes over', () => {
    expect(climbAt(0)).toEqual({ up: 0, ahead: 0 })
    expect(climbAt(0.4).ahead).toBe(0)
    expect(climbAt(0.4).up).toBeGreaterThan(0.4)
    expect(climbAt(1)).toEqual({ up: 1, ahead: 1 })
    expect(climbTime(2.2)).toBeGreaterThan(climbTime(0.6))
  })
})
