import { describe, expect, it } from 'vitest'
import { aerialView, AERIAL_PITCH, createGlide } from './chase'

describe('aerial view', () => {
  it('is the street view at 0 and looks down from above the roofs at 1', () => {
    expect(aerialView(0, 10, 5, 0.2)).toEqual({ distance: 5, pitch: 0.2, lead: 0 })
    const up = aerialView(1, 10, 5, 0.2)
    expect(up.pitch).toBeCloseTo(AERIAL_PITCH)
    expect(up.distance).toBeGreaterThan(25)
    expect(up.lead).toBeGreaterThan(0)
  })
  it('climbs with speed, up to a limit', () => {
    const at = (speed: number) => aerialView(1, speed, 5, 0.2).distance
    expect(at(20)).toBeGreaterThan(at(0))
    expect(at(26)).toBe(at(60))
  })
})

describe('glide', () => {
  it('turns a jump of the focus into a slide', () => {
    const glide = createGlide()
    glide({ x: 0, y: 0, z: 0 }, 1 / 60)
    let last = 0
    let longest = 0
    for (let i = 0; i < 180; i++) {
      const p = glide({ x: 2, y: 0, z: 0 }, 1 / 60)
      longest = Math.max(longest, p.x - last)
      last = p.x
    }
    expect(longest).toBeLessThan(0.15)
    expect(last).toBeCloseTo(2, 2)
  })
  it('follows driving exactly and cuts on long jumps', () => {
    const glide = createGlide()
    for (let i = 0; i < 30; i++) expect(glide({ x: i * 0.5, y: 0, z: 0 }, 1 / 60).x).toBeCloseTo(i * 0.5)
    const far = glide({ x: 300, y: 0, z: 0 }, 1 / 60)
    expect(far).toMatchObject({ x: 300, cut: true })
  })
})
