import { beforeEach, describe, expect, it } from 'vitest'
import { MOVES } from './moves'
import {
  carContact,
  combat,
  hurtPlayer,
  impactVelocity,
  inFront,
  pickBrawl,
  PLAYER_MAX_HEALTH,
  blowDamage,
  queuePunch,
  reactsByFighting,
  type NearbyPed,
} from './combat'

function ped(id: string, x: number, z: number, club: NearbyPed['club'] = null): NearbyPed {
  return { id, x, z, heading: 0, phase: 0, scale: 1, shirt: '#fff', club }
}

describe('combat rules', () => {
  beforeEach(() => {
    Object.assign(combat.player, { health: PLAYER_MAX_HEALTH, punchT: -1, move: null, moveT: 9, hurtT: 99, downT: -1, punchId: 0 })
    combat.shake = 0
  })

  it('only lands punches on someone in front and within reach', () => {
    // Facing +z (yaw 0).
    expect(inFront(0, 0, 0, 0, 1.2, 1.6, 0.75)).toBe(true)
    expect(inFront(0, 0, 0, 0, -1.2, 1.6, 0.75)).toBe(false)
    expect(inFront(0, 0, 0, 1.2, 0.2, 1.6, 0.75)).toBe(false)
    expect(inFront(0, 0, 0, 0, 2.5, 1.6, 0.75)).toBe(false)
    // Facing +x.
    expect(inFront(0, 0, Math.PI / 2, 1.2, 0, 1.6, 0.75)).toBe(true)
  })

  it('detects pedestrians under the car footprint, in its own frame', () => {
    const car = { x: 10, z: 10, yaw: 0 }
    expect(carContact(car, 10, 12)).toBeCloseTo(2)
    expect(carContact(car, 10, 7.9)).toBeCloseTo(-2.1)
    expect(carContact(car, 11.2, 10)).not.toBeNull()
    expect(carContact(car, 12, 10)).toBeNull()
    // Turned 90°: the long axis now runs along x.
    expect(carContact({ ...car, yaw: Math.PI / 2 }, 12, 10)).toBeCloseTo(2)
  })

  it('throws people forward and up, harder with speed, backwards when reversing', () => {
    const slow = impactVelocity(0, 6, 0)
    const fast = impactVelocity(0, 18, 0)
    expect(fast.z).toBeGreaterThan(slow.z)
    expect(fast.y).toBeGreaterThan(slow.y)
    expect(slow.y).toBeGreaterThan(0)
    expect(impactVelocity(0, -5, 0).z).toBeLessThan(0)
  })

  it('makes the cross hit harder and fans fight back more often', () => {
    expect(blowDamage('cross', 0)).toBeGreaterThan(blowDamage('jab', 0))
    expect(reactsByFighting('fiebre', 0.7)).toBe(true)
    expect(reactsByFighting(null, 0.7)).toBe(false)
  })

  it('alternates jab and cross and ignores button mashing mid-punch', () => {
    expect(queuePunch()).toBe(true)
    expect(combat.player.move).toBe('jab')
    combat.player.punchT = 0.1
    expect(queuePunch()).toBe(false)
    combat.player.moveT = MOVES.jab.time
    expect(queuePunch()).toBe(true)
    expect(combat.player.move).toBe('cross')
    expect(combat.player.punchId).toBe(2)
  })

  it('knocks the player out at zero health and stops further damage', () => {
    hurtPlayer(60)
    expect(combat.player.health).toBe(40)
    expect(combat.player.downT).toBe(-1)
    hurtPlayer(60)
    expect(combat.player.health).toBe(0)
    expect(combat.player.downT).toBe(0)
    expect(combat.banner.text).toBe('TE DESMAYASTE')
    expect(queuePunch()).toBe(false)
  })

  it('starts brawls between the lads of a club and rival fans first, and street fights only by chance and up close', () => {
    const peds = [{ ...ped('a', 0, 0, 'fiebre'), barra: true }, ped('b', 12, 0, 'guerreros'), ped('c', 1, 1), ped('d', 2, 1)]
    // Two supporters going about their business leave each other alone.
    expect(pickBrawl([ped('a', 0, 0, 'fiebre'), ped('b', 2, 0, 'guerreros')], 0, 0, 45, 0)).toBeNull()
    expect(pickBrawl(peds, 0, 0, 45, 0.9)?.map((p) => p.id)).toEqual(['a', 'b'])
    const calm = [ped('c', 1, 1), ped('d', 2, 1), ped('e', 30, 0)]
    expect(pickBrawl(calm, 0, 0, 45, 0.9)).toBeNull()
    expect(pickBrawl(calm, 0, 0, 45, 0.05)?.map((p) => p.id)).toEqual(['c', 'd'])
    // Out of sight of the player: nothing.
    expect(pickBrawl(peds, 200, 0, 45, 0.05)).toBeNull()
  })
})
