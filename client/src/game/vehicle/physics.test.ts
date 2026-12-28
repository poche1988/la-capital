import { describe, expect, it } from 'vitest'
import { blastAt, detonate, felt, newestBlast } from '../combat/blasts'
import { bulletHit, burn, crashCost, FUSE, harm, newCondition, smokeOf, tyres } from './condition'
import { footCost, landingCost, newFlight, ride } from './flight'
import { VEHICLES } from './kinds'
import { exchange, push, shoved, slide } from './shove'
import { BALANCE, judgeJump, newOneWheel, wheelStep } from './stunts'

describe('condition of a vehicle', () => {
  it('goes through the smokes of San Andreas', () => {
    expect([1000, 640, 540, 380, 240].map((health) => smokeOf({ health }))).toEqual(['none', 'white', 'grey', 'black', 'fire'])
  })
  it('burns for a few seconds and explodes once', () => {
    const c = newCondition()
    harm(c, 800, true)
    let t = 0
    while (!burn(c, false, 0.1)) t += 0.1
    expect(t).toBeCloseTo(FUSE, 0)
    expect(c).toMatchObject({ burnt: true, byPlayer: true })
    expect(burn(c, false, 10)).toBe(false)
  })
  it('water puts the fire out', () => {
    const c = newCondition()
    harm(c, 900)
    expect(burn(c, true, 9)).toBe(false)
    expect(c.fuse).toBe(Infinity)
  })
  it('parking bumps are free and crashes are not', () => {
    expect(crashCost(2)).toBe(0)
    expect(crashCost(17)).toBeGreaterThan(300)
    expect(crashCost(17)).toBeLessThan(500)
  })
  it('burst tyres hold less and pull to their side', () => {
    expect(tyres([true, false, false, false]).pull).toBeGreaterThan(0)
    expect(tyres([false, true, false, false]).pull).toBeLessThan(0)
    expect(tyres([true, true, true, true]).grip).toBeLessThan(0.5)
  })
  it('tells a tyre and the petrol cap from the bodywork', () => {
    const v = VEHICLES.gol
    const w = v.collider.halfExtents[0]
    expect(bulletHit(v, w, v.wheelRadius, v.axleFront)).toEqual({ tyre: 0 })
    expect(bulletHit(v, -w, v.wheelRadius, v.axleRear)).toEqual({ tyre: 3 })
    expect(bulletHit(v, w, v.wheelRadius * 2 + 0.22, v.axleRear - 0.1)).toBe('cap')
    expect(bulletHit(v, 0, 0.9, v.collider.halfExtents[2])).toBe('body')
  })
})

describe('shoves', () => {
  it('keep the momentum, whoever weighs more', () => {
    const { gained, lost } = exchange(2100, 175, 10)
    expect(gained).toBeGreaterThan(10)
    expect(lost).toBeLessThan(1.2)
    expect(gained * 175).toBeCloseTo(lost * 2100)
  })
  it('spin a car hit off centre towards the push, and die out', () => {
    const s = { x: 0, z: 0, spin: 0 }
    push(s, 5, 1, 0, 0, 2, 2.1) // from the left, at the nose
    expect(s.spin).toBeGreaterThan(0)
    for (let i = 0; i < 300; i++) slide(s, 1 / 60)
    expect(shoved(s)).toBe(false)
  })
})

describe('leaving the ground', () => {
  const DT = 1 / 60
  it('a ramp launches the car and the ground stops it', () => {
    const f = newFlight()
    for (let i = 0; i < 40; i++) ride(f, true, 8, DT)
    expect(f.air).toBe(false)
    ride(f, true, -60, DT) // past the lip
    expect(f.air).toBe(true)
    expect(f.vy).toBeGreaterThan(7)
    f.vy = -9
    expect(ride(f, true, 0, DT)).toBeCloseTo(9)
    expect(f.air).toBe(false)
  })
  it('kerbs and gentle hills do not', () => {
    const f = newFlight()
    for (let i = 0; i < 200; i++) ride(f, i % 9 !== 0, Math.sin(i / 20), DT)
    expect(f.air).toBe(false)
  })
  it('hurts from a certain height on', () => {
    expect(landingCost(8)).toBe(0)
    expect(landingCost(20)).toBeGreaterThan(100)
    expect(footCost(8.5)).toBe(0) // a plain jump
    expect(footCost(33)).toBeGreaterThan(100)
  })
})

describe('stunts', () => {
  const from = { x: 0, z: 0, top: 3, turned: 0 }
  it('count from 41 m, 4.9 m or a full turn, and multiply', () => {
    expect(judgeJump(from, 20, 0, 0)).toBeNull()
    expect(judgeJump(from, 45, 0, 0)?.text).toMatch(/^ACROBACIA:/)
    expect(judgeJump({ ...from, top: 6 }, 45, 0, 0)?.text).toContain('DOBLE')
    expect(judgeJump({ ...from, top: 6, turned: -7 }, 45, 0, 0)?.text).toContain('TRIPLE')
  })
  it('a wheelie held with care scores; holding on too long ends on the ground', () => {
    const w = newOneWheel()
    let out: ReturnType<typeof wheelStep> = null
    for (let i = 0; i < 240 && !out; i++) out = wheelStep(w, w.angle < BALANCE * 0.8, 1, 15, 0.3, 1 / 60)
    expect(out).toBeNull()
    for (let i = 0; i < 240 && !out; i++) out = wheelStep(w, false, 1, 15, 0.3, 1 / 60)
    expect(out).toMatchObject({ text: expect.stringContaining('WILLY') as string })
    out = null
    for (let i = 0; i < 600 && !out; i++) out = wheelStep(w, true, 1, 15, 0, 1 / 60)
    expect(out).toBe('fall')
  })
  it('an expert can hold it', () => {
    const w = newOneWheel()
    for (let i = 0; i < 600; i++) expect(wheelStep(w, true, 1, 15, 1, 1 / 60)).toBeNull()
    expect(w.angle).toBeGreaterThan(0.4)
  })
})

describe('explosions', () => {
  it('are felt once, less with distance', () => {
    const seen = newestBlast()
    detonate({ x: 0, y: 0, z: 0, byPlayer: false, source: 1 }, performance.now())
    let n = 0
    const now = felt(seen, () => n++)
    felt(now, () => n++)
    expect(n).toBe(1)
    const b = { x: 0, y: 0, z: 0 }
    expect(blastAt(b, 2, 0, 0)).toBeGreaterThan(blastAt(b, 6, 0, 0))
    expect(blastAt(b, 12, 0, 0)).toBe(0)
  })
})
