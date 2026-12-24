import { describe, expect, it } from 'vitest'
import type { Vector3 } from 'three'
import { rosarioHour, skyHourAt, sunDirectionAt, sunDirectionWorld } from './sun'

const elevation = (d: Vector3): number => (Math.asin(d.y) * 180) / Math.PI
/** Degrees clockwise from north; north is -z, east is +x. */
const azimuth = (d: Vector3): number => ((Math.atan2(d.x, -d.z) * 180) / Math.PI + 360) % 360

describe('sun over Rosario on a summer day', () => {
  it('stands high in the north at midday (southern hemisphere)', () => {
    const noon = sunDirectionWorld(13.2)
    expect(elevation(noon)).toBeGreaterThan(75)
    expect(noon.z).toBeLessThan(0.05)
  })

  it('rises in the south-east around 05:45 and sets in the south-west around 20:18', () => {
    const dawn = sunDirectionWorld(5.75)
    expect(Math.abs(elevation(dawn))).toBeLessThan(2.5)
    expect(azimuth(dawn)).toBeGreaterThan(105)
    expect(azimuth(dawn)).toBeLessThan(130)
    const dusk = sunDirectionWorld(20.3)
    expect(Math.abs(elevation(dusk))).toBeLessThan(2.5)
    expect(azimuth(dusk)).toBeGreaterThan(230)
    expect(azimuth(dusk)).toBeLessThan(255)
  })

  it('is well below the horizon at midnight and returns unit vectors', () => {
    const night = sunDirectionWorld(0)
    expect(elevation(night)).toBeLessThan(-20)
    expect(night.length()).toBeCloseTo(1)
  })
})

describe('real clock', () => {
  it('reads Rosario local time (UTC−3, no daylight saving)', () => {
    expect(rosarioHour(new Date('2026-07-01T15:30:00Z'))).toBeCloseTo(12.5)
    expect(rosarioHour(new Date('2026-01-01T01:00:00Z'))).toBeCloseTo(22)
  })

  it('maps the real sun to the summer palette on the same side of noon', () => {
    // Midsummer: the same day, so the hour maps (almost) to itself.
    expect(skyHourAt(new Date('2026-12-24T22:48:00Z'))).toBeCloseTo(19.8, 0)
    // Midwinter dusk, 18:00 local: the sun is already setting, so it gets the summer sunset colours, not daylight.
    const winterDusk = skyHourAt(new Date('2026-06-21T21:00:00Z'))
    expect(winterDusk).toBeGreaterThan(19.9)
    expect(winterDusk).toBeLessThan(21)
    // Midwinter morning, 09:00 local: rising sun, morning side.
    const winterMorning = skyHourAt(new Date('2026-06-21T12:00:00Z'))
    expect(winterMorning).toBeGreaterThan(5.5)
    expect(winterMorning).toBeLessThan(8)
    // Midwinter midnight is deeper than any summer night: clamped to the darkest summer hour.
    expect(skyHourAt(new Date('2026-06-22T03:00:00Z'))).toBeLessThan(3)
    expect(sunDirectionAt(new Date('2026-06-21T16:00:00Z')).z).toBeLessThan(0) // winter noon: sun in the north
  })
})
