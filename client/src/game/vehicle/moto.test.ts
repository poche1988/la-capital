import { describe, expect, it } from 'vitest'
import { leanFor } from './dynamics'
import { VEHICLES } from './kinds'
import { CRASH_SPEED, fallDamage } from './moto'

const motos = Object.values(VEHICLES).filter((s) => s.body === 'moto' && !s.bike)

describe('motorbikes', () => {
  it('lean into the turn, more with more lateral pull, never flat', () => {
    expect(Math.sign(leanFor(4))).toBe(-1)
    expect(leanFor(-4)).toBeCloseTo(-leanFor(4))
    expect(Math.abs(leanFor(8))).toBeGreaterThan(Math.abs(leanFor(4)))
    expect(Math.abs(leanFor(1000))).toBeLessThan(0.8)
  })
  it('hurt more the faster they go down, and a crash at town speed is survivable', () => {
    expect(fallDamage(2)).toBe(0)
    expect(fallDamage(CRASH_SPEED)).toBeGreaterThan(0)
    expect(fallDamage(14)).toBeLessThan(60)
    expect(fallDamage(100)).toBe(80)
  })
  it('carry two: grips and pegs within reach, passenger behind the driver', () => {
    expect(motos.map((s) => s.kind).sort()).toEqual(['moto110', 'moto150'])
    for (const { moto, seat, config, axleFront, axleRear } of motos) {
      expect(config.leans).toBe(true)
      expect(moto!.grip[2]).toBeGreaterThan(seat[2])
      expect(moto!.pillion[2]).toBeLessThan(seat[2])
      expect(moto!.head[1]).toBeGreaterThan(0)
      expect(axleFront - axleRear).toBeGreaterThan(1.1)
      expect(axleFront - axleRear).toBeLessThan(1.45)
    }
  })
})
