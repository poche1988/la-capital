import { describe, expect, it } from 'vitest'
import { createLive } from '../vehicle/fleet'
import { patrolControls, STOP_RANGE } from './patrol'
import { clearWanted, commitCrime, coolDown, COOL_DELAY, starsFor, STAR_HEAT, unitsFor, wanted } from './wanted'

const patrolAt = (x: number, z: number, yaw: number) => createLive({ id: 1, kind: 'police', paint: '#fff', x, z, yaw, role: 'police' })

describe('wanted level', () => {
  it('turns crimes into stars, and a carjack is at least one star', () => {
    clearWanted()
    commitCrime('punch')
    expect(starsFor(wanted.heat)).toBe(0)
    commitCrime('carjack')
    expect(starsFor(wanted.heat)).toBeGreaterThanOrEqual(1)
    for (let i = 0; i < 20; i++) commitCrime('runover')
    expect(starsFor(wanted.heat)).toBe(5)
    expect(starsFor(STAR_HEAT[2])).toBe(3)
  })
  it('sends more patrols for more stars, capped', () => {
    expect(unitsFor(0)).toBe(0)
    expect(unitsFor(1)).toBe(1)
    expect(unitsFor(5)).toBe(3)
  })
  it('cools only after a quiet spell, and not while police are close', () => {
    clearWanted()
    commitCrime('runover')
    const start = wanted.heat
    coolDown(COOL_DELAY - 1, false)
    expect(wanted.heat).toBe(start)
    coolDown(5, true)
    expect(wanted.heat).toBe(start)
    coolDown(1, false)
    expect(wanted.heat).toBeLessThan(start)
    for (let i = 0; i < 300; i++) coolDown(1, false)
    expect(wanted.heat).toBe(0)
  })
})

describe('patrol driver', () => {
  it('steers towards the suspect (left is positive steer)', () => {
    const v = patrolAt(0, 0, 0)
    expect(patrolControls(v, { x: 30, z: 30, driving: true, calm: false }, 0.016).steer).toBeGreaterThan(0)
    expect(patrolControls(v, { x: -30, z: 30, driving: true, calm: false }, 0.016).steer).toBeLessThan(0)
  })
  it('pulls up beside a suspect on foot instead of running them down', () => {
    const v = patrolAt(0, 0, 0)
    v.car.speed = 6
    const c = patrolControls(v, { x: 0, z: STOP_RANGE - 2, driving: false, calm: false }, 0.016)
    expect(c.throttle).toBeLessThan(0)
  })
  it('brakes early when racing towards a suspect on foot', () => {
    const v = patrolAt(0, 0, 0)
    v.car.speed = 24
    expect(patrolControls(v, { x: 0, z: 35, driving: false, calm: false }, 0.016).throttle).toBe(-1)
    v.car.speed = 4
    expect(patrolControls(v, { x: 0, z: 35, driving: false, calm: false }, 0.016).throttle).toBeGreaterThan(0)
  })
  it('backs out after being stuck against a wall', () => {
    const v = patrolAt(0, 0, 0)
    for (let i = 0; i < 80; i++) patrolControls(v, { x: 0, z: 100, driving: true, calm: false }, 0.016)
    expect(v.reversing).toBeGreaterThan(0)
    expect(patrolControls(v, { x: 0, z: 100, driving: true, calm: false }, 0.016).throttle).toBe(-1)
  })
})
