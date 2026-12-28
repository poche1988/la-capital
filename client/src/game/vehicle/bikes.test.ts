import { describe, expect, it } from 'vitest'
import { STATIONS, slotAt, TAKEN } from '../world/stations'
import { bikeGeometry } from './bikes'
import { bikeSpecs, type BikeId } from './bikeSpecs'
import { harm, newCondition, smokeOf } from './condition'
import { createCar, stepCar } from './dynamics'
import { HARD_PEDAL, VEHICLES } from './kinds'

const IDS = Object.keys(bikeSpecs) as BikeId[]

describe('bicycles', () => {
  it.each(IDS)('%s is about the size of a real one and stands on its wheels', (id) => {
    const g = bikeGeometry(id)
    g.Wheel.computeBoundingBox()
    expect(g.Wheel.boundingBox!.max.y).toBeCloseTo(bikeSpecs[id].wheelRadius, 2)
    let [low, high] = [Infinity, -Infinity]
    for (const part of [g.Paint, g.Trim, g.ForkPaint, g.ForkTrim]) {
      part.computeBoundingBox()
      low = Math.min(low, part.boundingBox!.min.y)
      high = Math.max(high, part.boundingBox!.max.y)
    }
    expect(low).toBeGreaterThan(0.1)
    expect(high).toBeGreaterThan(0.95)
    expect(high).toBeLessThan(1.2)
    // The pedals clear the road.
    expect(bikeSpecs[id].peg[1] - bikeSpecs[id].crank).toBeGreaterThan(0.09)
  })
  it('get up to speed much more slowly than a motorbike', () => {
    const pace = (kind: 'bici' | 'moto110', seconds: number): number => {
      const s = createCar()
      for (let t = 0; t < seconds; t += 1 / 60) stepCar(s, { throttle: 1, steer: 0 }, VEHICLES[kind].config, 1 / 60)
      return s.speed
    }
    expect(pace('bici', 2)).toBeLessThan(pace('moto110', 2) * 0.6)
    expect(pace('bici', 8)).toBeGreaterThan(HARD_PEDAL * 0.9)
  })
  it('never smoke or burn', () => {
    const c = newCondition(true)
    harm(c, 5000)
    expect(smokeOf(c)).toBe('none')
    expect(c.fuse).toBe(Infinity)
  })
})

describe('public bicycles', () => {
  it('have their docks all over the city, apart from each other', () => {
    expect(STATIONS.length).toBeGreaterThan(80)
    for (const s of STATIONS) for (const o of STATIONS) if (s.id < o.id) expect(Math.hypot(s.x - o.x, s.z - o.z)).toBeGreaterThan(8)
  })
  it('stand with the front wheel in the dock', () => {
    const s = STATIONS[0]!
    for (const i of TAKEN) {
      const b = slotAt(s, i)
      const nose = { x: b.x + Math.sin(b.yaw) * 0.6, z: b.z + Math.cos(b.yaw) * 0.6 }
      const along = (p: { x: number; z: number }): number => (p.x - s.x) * Math.sin(s.yaw) + (p.z - s.z) * Math.cos(s.yaw)
      expect(along(nose)).toBeLessThan(along(b))
    }
  })
})
