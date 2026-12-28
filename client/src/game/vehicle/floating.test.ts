import { describe, expect, it } from 'vitest'
import { floatStep, newFlood, traction, trim, wade, type Hull } from './floating'

const CAR: Hull = { height: 1.45, submerged: 0.62, fills: 7, intake: 0.82 }
const MOTO: Hull = { height: 1.04, submerged: 1.6, fills: 0.6, intake: 0.5 }
/** Drops something in water `depth` deep and returns how far down it is after each second. */
function sink(hull: Hull, depth: number, seconds: number) {
  const f = newFlood()
  let [draft, vy] = [0.1, 0]
  const trace: number[] = []
  for (let i = 0; i < seconds * 60; i++) {
    vy = floatStep(f, hull, draft, vy, 1 / 60)
    draft = Math.min(depth, draft - vy / 60)
    if (draft >= depth && vy < 0) vy = 0
    if (i % 60 === 59) trace.push(draft)
  }
  return { f, trace }
}

describe('vehicles in the water', () => {
  it('a car floats for a few seconds and then goes to the bottom', () => {
    const { f, trace } = sink(CAR, 7, 30)
    expect(trace[2]).toBeLessThan(CAR.height) // the roof still shows after three seconds
    expect(trace[29]).toBeCloseTo(7)
    expect(f.water).toBe(1)
    expect(f.sunk).toBeGreaterThan(5)
  })
  it('a motorbike goes straight down', () => {
    expect(sink(MOTO, 7, 6).trace[3]).toBeGreaterThan(2)
  })
  it('drowns the engine in deep water, not in a puddle', () => {
    expect(sink(CAR, 0.3, 20).f.drowned).toBe(false)
    const { f } = sink(CAR, 7, 5)
    expect(f.drowned).toBe(true)
    expect(traction(f)).toBe(0)
  })
  it('puddles slow the car down but leave it drivable', () => {
    const { f } = sink(CAR, 0.3, 5)
    expect(traction(f)).toBeGreaterThan(0.5)
    expect(wade(0.3, 1.45, 1)).toBeLessThan(1)
    expect(wade(1.4, 1.45, 1)).toBeLessThan(wade(0.3, 1.45, 1))
  })
  it('goes down nose first and lies level on the bottom', () => {
    const f = { ...newFlood(), draft: 1.5, aground: false, water: 0.8 }
    expect(trim(f)).toBeLessThan(-0.3)
    expect(trim({ ...f, aground: true })).toBe(0)
  })
  it('drains on land, but a drowned engine stays dead', () => {
    const { f } = sink(CAR, 7, 5)
    for (let i = 0; i < 600; i++) floatStep(f, CAR, 0, 0, 1 / 60)
    expect(f.water).toBe(0)
    expect(f.drowned).toBe(true)
  })
})
