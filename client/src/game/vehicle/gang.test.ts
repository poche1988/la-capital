import { describe, expect, it } from 'vitest'
import type { Gang } from './fleet'
import { ARC, ATTACK_SPEED, GETAWAY, PROWL, stepGang, type GangView } from './gang'

const gang = (over: Partial<Gang> = {}): Gang => ({ passenger: true, calm: 1, shots: 0, shootIn: 0, recoil: 9, aimYaw: 0, aimPitch: 0, fleeing: false, ...over })
const view = (over: Partial<GangView> = {}): GangView => ({ distance: 10, bearing: 0.5, seen: true, provoked: false, playerDown: false, ...over })
const DT = 1 / 30
const play = (g: Gang, w: GangView, seconds: number) => {
  let fired = 0
  let cruise = 0
  for (let t = 0; t < seconds; t += DT) {
    const s = stepGang(g, w, DT, () => 0.5)
    fired += s.fire ? 1 : 0
    cruise = s.cruise
  }
  return { fired, cruise }
}

describe('motochorros', () => {
  it('ride past somebody far away', () => {
    expect(play(gang(), view({ distance: 60 }), 10)).toEqual({ fired: 0, cruise: PROWL })
  })
  it('slow down, fire a handful of shots and get away', () => {
    const g = gang()
    play(g, view(), 1.2)
    expect(stepGang(g, view(), DT).cruise).toBe(ATTACK_SPEED)
    expect(play(g, view(), 10)).toEqual({ fired: 4, cruise: GETAWAY })
    expect(g.fleeing).toBe(true)
  })
  it('answer at once when shot at', () => {
    const g = gang({ calm: 30 })
    expect(play(g, view({ provoked: true }), 1).fired).toBe(1)
  })
  it('do not shoot through walls, behind their back or at somebody on the ground', () => {
    expect(play(gang(), view({ seen: false }), 10).fired).toBe(0)
    expect(play(gang(), view({ bearing: ARC + 0.2 }), 10).fired).toBe(0)
    expect(play(gang(), view({ playerDown: true }), 10).fired).toBe(0)
  })
  it('the driver alone just runs', () => {
    expect(play(gang({ passenger: false }), view(), 5)).toEqual({ fired: 0, cruise: GETAWAY })
  })
})
