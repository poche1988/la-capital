import { describe, expect, it } from 'vitest'
import { bodies } from './bodies'
import { doorStand, pickPaint, pickTrafficKind, toWorld, VEHICLES } from './kinds'

describe('vehicle kinds', () => {
  it('maps the car frame to the world: nose along the heading, driver side on +x at yaw 0', () => {
    const [x, z] = toWorld(1, 0, { x: 10, z: 5, yaw: 0 })
    expect(x).toBeCloseTo(11)
    expect(z).toBeCloseTo(5)
    const [nx, nz] = toWorld(0, 2, { x: 0, z: 0, yaw: Math.PI / 2 })
    expect(nx).toBeCloseTo(2)
    expect(nz).toBeCloseTo(0)
  })
  it('stands the player outside the driver door, behind its hinge', () => {
    for (const spec of Object.values(VEHICLES)) {
      const [x, z] = doorStand(spec)
      expect(x).toBeGreaterThan(spec.collider.halfExtents[0])
      expect(z).toBeLessThan(spec.door.front)
    }
  })
  it('colliders rest on the ground like the hatchback (bottom 3 cm below the wheels)', () => {
    for (const spec of Object.values(VEHICLES)) expect(spec.collider.centreY - spec.collider.halfExtents[1]).toBeCloseTo(-0.03)
  })
  it('mixes traffic and paints', () => {
    const seen = new Set<string>()
    for (let r = 0; r < 1; r += 0.01) seen.add(pickTrafficKind(r))
    expect([...seen].sort()).toEqual(['jeep', 'litoral', 'pickup', 'taxi'])
    expect(pickPaint(VEHICLES.litoral, 0.999)).toBe(VEHICLES.litoral.paints.at(-1))
  })
  it('builds the 4x4 and pickup bodies inside their colliders', () => {
    const b = bodies()
    for (const [which, spec] of [['jeep', VEHICLES.jeep], ['pickup', VEHICLES.pickup]] as const) {
      const g = b[which].paint
      g.computeBoundingBox()
      const box = g.boundingBox!
      expect(Number.isFinite(box.max.y)).toBe(true)
      expect(box.min.y).toBeGreaterThan(0.2)
      expect(box.max.z).toBeLessThan(spec.collider.halfExtents[2] + 0.15)
      expect(box.min.z).toBeGreaterThan(-spec.collider.halfExtents[2] - 0.15)
      expect(box.max.x).toBeLessThan(spec.collider.halfExtents[0] + 0.15)
    }
  })
})
