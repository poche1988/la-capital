import { beforeEach, describe, expect, it } from 'vitest'
import { policeDraw, POLICE_GUN, THUG_GUN, bulletDamage, FIRE_EVERY, gun, hitPerson, holster, pickTarget, RELOAD_TIME, ROUNDS, startReload, stepTimers, thugAim, THUG_MAX_HEALTH, trigger } from './gun'
import { COP_MAX_HEALTH, PED_MAX_HEALTH } from './combat'

beforeEach(() => {
  holster()
  Object.assign(gun, { rounds: ROUNDS, cool: 0, aimT: 0, shotId: 0 })
})

describe('revolver', () => {
  it('does nothing while holstered', () => {
    expect(trigger()).toBeNull()
    expect(gun.rounds).toBe(ROUNDS)
  })
  it('fires six times with a pause between shots, then reloads', () => {
    gun.drawn = true
    for (let i = 0; i < ROUNDS; i++) {
      expect(trigger()).toBe('shot')
      expect(trigger()).toBeNull()
      stepTimers(FIRE_EVERY)
    }
    expect(trigger()).toBe('empty')
    expect(gun.reloadT).toBe(0)
    expect(stepTimers(RELOAD_TIME / 2)).toBe(false)
    expect(trigger()).toBeNull()
    expect(stepTimers(RELOAD_TIME)).toBe(true)
    expect(gun.rounds).toBe(ROUNDS)
  })
  it('does not reload a full cylinder, and putting it away cancels a reload', () => {
    gun.drawn = true
    expect(startReload()).toBe(false)
    trigger()
    expect(startReload()).toBe(true)
    holster()
    expect(gun.reloadT).toBe(-1)
  })
})

describe('hits', () => {
  const shot = (y: number, dx = 0, dy = 0) => ({ x: 0, y, z: 0, dx, dy, dz: 1 })
  it('tells the head from the body and misses above, beside and behind', () => {
    expect(hitPerson(shot(1.2), 0, 10, 0, 1)).toMatchObject({ head: false })
    expect(hitPerson(shot(1.2), 0, 10, 0, 1)!.t).toBeCloseTo(9.7)
    expect(hitPerson(shot(1.62), 0, 10, 0, 1)).toMatchObject({ head: true })
    expect(hitPerson(shot(1.62), 0.25, 10, 0, 1)).toBeNull()
    expect(hitPerson(shot(1.9), 0, 10, 0, 1)).toBeNull()
    expect(hitPerson(shot(1.2), 1, 10, 0, 1)).toBeNull()
    expect(hitPerson(shot(1.2), 0, -10, 0, 1)).toBeNull()
  })
  it('one shot drops a pedestrian, two a thug or an officer, one to the head anybody', () => {
    const body = bulletDamage(false, 0)
    expect(body).toBeGreaterThan(PED_MAX_HEALTH)
    for (const health of [THUG_MAX_HEALTH, COP_MAX_HEALTH]) {
      expect(body).toBeLessThan(health)
      expect(body * 2).toBeGreaterThan(health)
      expect(bulletDamage(true, 0)).toBeGreaterThan(health)
    }
  })
  it('officers draw against a gun or a serious suspect, not over a shove', () => {
    expect(policeDraw(1, false)).toBe(false)
    expect(policeDraw(1, true)).toBe(true)
    expect(policeDraw(2, false)).toBe(true)
    expect(policeDraw(0, true)).toBe(false)
  })
  it('a pair of officers is more dangerous than one thug, a single one is not', () => {
    const threat = (g: typeof THUG_GUN) => (g.aim * (g.damage[0] + g.damage[1])) / g.every
    expect(threat(POLICE_GUN)).toBeLessThan(threat(THUG_GUN))
    expect(threat(POLICE_GUN) * 2).toBeGreaterThan(threat(THUG_GUN))
  })
  it('thugs shoot worse from afar and at a runner', () => {
    expect(thugAim(3, 0)).toBeGreaterThan(thugAim(20, 0))
    expect(thugAim(10, 0)).toBeGreaterThan(thugAim(10, 8))
  })
})

describe('pickTarget', () => {
  it('prefers the armed one, and only within the cone and range', () => {
    const plain = { x: 0, z: 8 }
    const armed = { x: 2, z: 10, armed: true }
    expect(pickTarget([plain, armed], 0, 0, 0, 30, 0.6)).toBe(armed)
    expect(pickTarget([plain], 0, 0, Math.PI, 30, 0.6)).toBeNull()
    expect(pickTarget([{ x: 0, z: 40 }], 0, 0, 0, 30, 0.6)).toBeNull()
  })
})
