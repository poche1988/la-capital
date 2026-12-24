import { describe, expect, it } from 'vitest'
import type { Vector3 } from 'three'
import { sunDirectionWorld } from './sun'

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
