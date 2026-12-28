import { describe, expect, it } from 'vitest'
import { doorStand, pickPaint, pickTrafficKind, toWorld, TRAFFIC, VEHICLES } from './kinds'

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
    for (let r = 0; r < 1; r += 0.001) seen.add(pickTrafficKind(r))
    expect([...seen].sort()).toEqual(TRAFFIC.map(([kind]) => kind).sort())
    expect(pickPaint(VEHICLES.gol, 0.999)).toBe(VEHICLES.gol.paints.at(-1))
  })
  it('puts every kind except the player’s 4x4, the patrol car and the public bicycles in traffic', () => {
    const missing = Object.keys(VEHICLES).filter((kind) => !TRAFFIC.some(([k]) => k === kind))
    expect(missing.sort()).toEqual(['baqueano', 'police', 'publica'])
  })
  it('keeps the cars at their published size, wheels and door inside the body', () => {
    // Length, width and wheelbase in metres.
    const published = { '208': [4.055, 1.745, 2.54], corolla: [4.63, 1.78, 2.7], hilux: [5.325, 1.855, 3.085], amarok: [5.254, 1.954, 3.097], commander: [4.769, 1.859, 2.794], gol: [3.899, 1.656, 2.465] } as const
    for (const [kind, [length, width, base]] of Object.entries(published)) {
      const s = VEHICLES[kind as keyof typeof published]
      expect(s.collider.halfExtents[2] * 2).toBeCloseTo(length, 2)
      expect(s.collider.halfExtents[0] * 2).toBeCloseTo(width, 2)
      expect(s.axleFront - s.axleRear).toBeCloseTo(base, 2)
      expect(s.config.wheelBase).toBe(base)
    }
    for (const s of Object.values(VEHICLES)) {
      expect(s.track + 0.05).toBeLessThan(s.collider.halfExtents[0])
      expect(s.axleFront + s.wheelRadius).toBeLessThan(s.nose)
      expect(s.door.front - s.door.length).toBeLessThan(s.seat[2])
      expect(s.seat[2]).toBeLessThan(s.door.front)
    }
  })
})
