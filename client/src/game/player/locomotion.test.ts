import { describe, expect, it } from 'vitest'
import { computePose, createLocomotion, updateLocomotion, type LocomotionInput } from './locomotion'

const run = (input: LocomotionInput, seconds: number, s = createLocomotion()) => {
  for (let t = 0; t < seconds; t += 1 / 60) updateLocomotion(s, input, 1 / 60)
  return s
}
const ground = (speed: number): LocomotionInput => ({ speed, grounded: true, vy: 0 })

describe('locomotion', () => {
  it('stands still with no limb swing', () => {
    const p = computePose(run(ground(0), 2))
    expect(Math.abs(p.leftThigh)).toBeLessThan(1e-6)
    expect(Math.abs(p.leftShoulder)).toBeLessThan(1e-6)
  })
  it('swings legs and arms in opposition while walking', () => {
    const s = run(ground(4.5), 1.3)
    const p = computePose(s)
    expect(p.leftThigh * p.rightThigh).toBeLessThanOrEqual(0)
    expect(p.leftThigh * p.leftShoulder).toBeLessThanOrEqual(1e-9)
  })
  it('runs with more swing, knee flex, elbow flex and lean than walking', () => {
    const peak = (speed: number) => {
      const s = createLocomotion()
      let m = { thigh: 0, knee: 0, lean: 0, elbow: 0 }
      for (let t = 0; t < 3; t += 1 / 60) {
        updateLocomotion(s, ground(speed), 1 / 60)
        const p = computePose(s)
        m = { thigh: Math.max(m.thigh, Math.abs(p.leftThigh)), knee: Math.max(m.knee, p.leftKnee), lean: Math.max(m.lean, p.lean), elbow: Math.max(m.elbow, -p.leftElbow) }
      }
      return m
    }
    const [w, r] = [peak(4.5), peak(8.5)]
    expect(r.thigh).toBeGreaterThan(w.thigh)
    expect(r.knee).toBeGreaterThan(w.knee)
    expect(r.lean).toBeGreaterThan(w.lean)
    expect(r.elbow).toBeGreaterThan(w.elbow)
  })
  it('advances the stride with distance, not time', () => {
    expect(run(ground(0), 2).phase).toBe(0)
    expect(run(ground(8), 1).phase).toBeGreaterThan(run(ground(4), 1).phase)
  })
  it('blends smoothly into an airborne pose and back, with a landing squash', () => {
    const s = run(ground(6), 1)
    updateLocomotion(s, { speed: 6, grounded: false, vy: 5 }, 1 / 60)
    const early = computePose(s).leftKnee
    run({ speed: 6, grounded: false, vy: -8 }, 0.5, s)
    expect(s.air).toBeGreaterThan(0.95)
    expect(computePose(s).leftKnee).toBeGreaterThan(0.9)
    expect(Math.abs(computePose(s).leftKnee - early)).toBeLessThan(1)
    updateLocomotion(s, { speed: 0, grounded: true, vy: 0 }, 1 / 60)
    expect(s.landing).toBeGreaterThan(0.3)
    expect(computePose(s).hipY).toBeLessThan(-0.05)
    run(ground(0), 1.5, s)
    expect(s.landing).toBe(0)
  })
  it('lowers the hips when the legs flex so the stance foot stays on the ground', () => {
    const s = run(ground(8.5), 2)
    let min = 0
    for (let i = 0; i < 60; i++) {
      updateLocomotion(s, ground(8.5), 1 / 60)
      min = Math.min(min, computePose(s).hipY)
    }
    expect(min).toBeLessThan(-0.01)
    expect(min).toBeGreaterThan(-0.4)
  })
})
