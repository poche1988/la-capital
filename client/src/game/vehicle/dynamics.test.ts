import { describe, expect, it } from 'vitest'
import { COMPACT_CAR, createCar, forward, stepCar, type CarConfig, type CarControls, type CarState } from './dynamics'

const drive = (controls: CarControls, seconds: number, car = createCar()) => {
  for (let t = 0; t < seconds; t += 1 / 60) stepCar(car, controls, COMPACT_CAR, 1 / 60)
  return car
}
const gas = { throttle: 1, steer: 0 }

describe('car dynamics', () => {
  it('accelerates toward but never beyond top speed', () => {
    const a = drive(gas, 3)
    expect(a.speed).toBeGreaterThan(10)
    expect(drive(gas, 60).speed).toBeLessThanOrEqual(COMPACT_CAR.maxSpeed)
    expect(drive(gas, 60).speed).toBeGreaterThan(COMPACT_CAR.maxSpeed * 0.95)
  })
  it('brakes harder than it coasts and reverses from a stop', () => {
    const fast = drive(gas, 6)
    const coast = drive({ throttle: 0, steer: 0 }, 2, { ...fast })
    const brake = drive({ throttle: -1, steer: 0 }, 2, { ...fast })
    expect(brake.speed).toBeLessThan(coast.speed)
    const rev = drive({ throttle: -1, steer: 0 }, 3)
    expect(rev.speed).toBeLessThan(-3)
    expect(rev.speed).toBeGreaterThanOrEqual(-COMPACT_CAR.maxReverse)
  })
  it('coasts to a stop without reversing', () => {
    const car = drive({ throttle: 0, steer: 0 }, 30, drive(gas, 4))
    expect(car.speed).toBe(0)
  })
  it('turns left for positive steer, right for negative, and not when standing still', () => {
    expect(drive({ throttle: 1, steer: 1 }, 2).yaw).toBeGreaterThan(0.3)
    expect(drive({ throttle: 1, steer: -1 }, 2).yaw).toBeLessThan(-0.3)
    expect(drive({ throttle: 0, steer: 1 }, 2).yaw).toBe(0)
  })
  it('has less steering lock at speed', () => {
    const slow = drive({ throttle: 0, steer: 1 }, 1, { ...createCar(), speed: 3 })
    const fast = drive({ throttle: 0, steer: 1 }, 1, { ...createCar(), speed: 25 })
    expect(Math.abs(fast.steer)).toBeLessThan(Math.abs(slow.steer))
  })
  it('reverses the yaw direction when going backwards, like a real car', () => {
    expect(drive({ throttle: -1, steer: 1 }, 3).yaw).toBeLessThan(0)
  })
  it('pitches nose-up under power, leans outward in a corner, spins wheels with distance', () => {
    const car = createCar()
    for (let i = 0; i < 20; i++) stepCar(car, gas, COMPACT_CAR, 1 / 60)
    expect(car.pitch).toBeLessThan(0)
    const turn = drive({ throttle: 1, steer: 1 }, 2)
    expect(turn.roll).toBeGreaterThan(0)
    expect(turn.wheelSpin).toBeGreaterThan(5)
  })
  it('forward vector matches the heading', () => {
    expect(forward(0)).toEqual([0, 1])
    expect(forward(Math.PI / 2)[0]).toBeCloseTo(1)
  })
  it('holds its line on dry asphalt at gentle speeds', () => {
    const car = drive({ throttle: 0, steer: 0.3 }, 1, { ...createCar(), speed: 8 })
    // The middle of the car always cuts the bend a little: only that, no slide.
    expect(Math.abs(car.slip)).toBeLessThan(0.13)
    expect(car.skid).toBe(0)
  })
  it('slides and skids in a full-lock turn at speed, more on a wet street', () => {
    const dry = drive({ throttle: 1, steer: 1 }, 1, { ...createCar(), speed: 24 })
    const wet = drive({ throttle: 1, steer: 1, grip: 0.6 }, 1, { ...createCar(), speed: 24 })
    expect(Math.abs(wet.slip)).toBeGreaterThan(Math.abs(dry.slip))
    expect(wet.skid).toBeGreaterThan(0)
  })
  it('the handbrake kicks the tail out and scrubs speed', () => {
    const plain = drive({ throttle: 0, steer: 1 }, 0.8, { ...createCar(), speed: 18 })
    const hand = drive({ throttle: 0, steer: 1, handbrake: true }, 0.8, { ...createCar(), speed: 18 })
    expect(Math.abs(hand.yaw)).toBeGreaterThan(Math.abs(plain.yaw))
    expect(hand.speed).toBeLessThan(plain.speed)
    expect(hand.skid).toBeGreaterThan(0.5)
  })
  it('stops longer on a wet street', () => {
    const dry = drive({ throttle: -1, steer: 0 }, 1, { ...createCar(), speed: 20 })
    const wet = drive({ throttle: -1, steer: 0, grip: 0.6 }, 1, { ...createCar(), speed: 20 })
    expect(wet.speed).toBeGreaterThan(dry.speed)
  })
})

describe('what each layout does', () => {
  const run = (cfg: CarConfig, from: number, c: CarControls, seconds: number): CarState => {
    const s = { ...createCar(), speed: from }
    for (let i = 0; i < seconds * 60; i++) stepCar(s, c, cfg, 1 / 60)
    return s
  }
  it('turns round on the handbrake at speed and keeps sliding the way it was going', () => {
    const s = run(COMPACT_CAR, 24, { throttle: 0, steer: 1, handbrake: true }, 1)
    expect(Math.abs(s.slip)).toBeGreaterThan(0.6)
    expect(Math.abs(s.speed)).toBeGreaterThan(8)
  })
  it('steps out at the back under power with rear-wheel drive, and not with front-wheel drive', () => {
    const c = { throttle: 1, steer: 1 }
    expect(run({ ...COMPACT_CAR, rear: 1, accel: 10 }, 12, c, 1.6).slip).toBeLessThan(-0.15)
    expect(Math.abs(run(COMPACT_CAR, 12, c, 1.6).slip)).toBeLessThan(0.1)
  })
  it('straightens out by itself once the wheel is let go', () => {
    const s = run(COMPACT_CAR, 20, { throttle: 0.6, steer: 1 }, 1.5)
    for (let i = 0; i < 60; i++) stepCar(s, { throttle: 0.5, steer: 0 }, COMPACT_CAR, 1 / 60)
    expect(Math.abs(s.yawRate)).toBeLessThan(0.05)
    expect(Math.abs(s.slip)).toBeLessThan(0.03)
  })
  it('changes up through the gears and the revs drop at each change', () => {
    const s = createCar()
    let [top, drops, last] = [1, 0, 0]
    for (let i = 0; i < 900; i++) {
      stepCar(s, { throttle: 1, steer: 0 }, COMPACT_CAR, 1 / 60)
      if (s.gear > top) [top, last] = [s.gear, s.revs]
      if (last && s.revs < last - 0.08) [drops, last] = [drops + 1, 0]
    }
    expect(top).toBe(5)
    expect(drops).toBeGreaterThan(2)
  })
  it('dives under braking and settles afterwards', () => {
    const s = run(COMPACT_CAR, 22, { throttle: -1, steer: 0 }, 0.5)
    expect(s.pitch).toBeGreaterThan(0.03)
    for (let i = 0; i < 240; i++) stepCar(s, { throttle: 0, steer: 0 }, COMPACT_CAR, 1 / 60)
    expect(Math.abs(s.pitch)).toBeLessThan(0.01)
  })
})
