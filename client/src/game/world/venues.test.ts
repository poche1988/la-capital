import { describe, expect, it } from 'vitest'
import { PETROL_STATIONS } from './fuel'
import { behindFront, styleOf, VENUES } from './venues'

describe('bars and restaurants', () => {
  it('are where they are in the city', () => {
    expect(VENUES.length).toBeGreaterThan(550)
    // Santa Fe and Sarmiento; Oroño and Jujuy.
    const at = (name: string) => VENUES.find((v) => v.name === name)!.fronts[0]!
    expect(Math.hypot(at('El Cairo').x + 700, at('El Cairo').z + 302)).toBeLessThan(20)
    expect(Math.hypot(at("Rock&Feller's Oroño").x + 1972, at("Rock&Feller's Oroño").z + 1335)).toBeLessThan(25)
  })
  it('never share a wall', () => {
    const all = VENUES.flatMap((v) => v.fronts)
    for (const [i, a] of all.entries())
      for (const b of all.slice(i + 1)) {
        if (Math.abs(a.yaw - b.yaw) > 0.05 || Math.hypot(a.x - b.x, a.z - b.z) > 20) continue
        const [s, c, dx, dz] = [Math.sin(a.yaw), Math.cos(a.yaw), b.x - a.x, b.z - a.z]
        if (Math.abs(dx * s + dz * c) > 0.3) continue
        expect(Math.abs(dx * c - dz * s)).toBeGreaterThan((a.width + b.width) / 2 - 0.2)
      }
  })
  it('clear the wall behind them, and only that side of it', () => {
    const f = VENUES[0]!.fronts[0]!
    const [s, c] = [Math.sin(f.yaw), Math.cos(f.yaw)]
    expect(behindFront(f.x, f.z, s, c)).toBe(true)
    expect(behindFront(f.x, f.z, -s, -c)).toBe(false)
    expect(behindFront(f.x + s * 9, f.z + c * 9, s, c)).toBe(false)
  })
  it('always look the same', () => {
    expect(styleOf({ name: 'Rock&Feller\'s Savoy', kind: 'r' }).extra).toBe('guitar')
    for (const v of VENUES) expect(styleOf(v)).toBe(styleOf(v))
  })
})
describe('petrol stations', () => {
  it('have pumps under their roof and a sign', () => {
    expect(PETROL_STATIONS.length).toBe(90)
    expect(PETROL_STATIONS.filter((s) => s.pumps.length).length).toBeGreaterThan(85)
    expect(PETROL_STATIONS.filter((s) => s.totem).length).toBeGreaterThan(80)
  })
})
