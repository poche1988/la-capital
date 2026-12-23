import { describe, expect, it } from 'vitest'
import { COMPACT_CAR, createCar, forward, stepCar, type CarControls } from './dynamics'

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
})
