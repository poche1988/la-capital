import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import type { LiveVehicle } from './fleet'
import { VEHICLES } from './kinds'
import { startWreck } from './moto'

beforeAll(() => RAPIER.init())

/** Lets a motorbike go down on flat ground and returns its tilt (degrees) every quarter of a second, and how far it slid. */
function goDown(kind: 'moto110' | 'moto150', speed: number, roll = 0) {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  world.createCollider(RAPIER.ColliderDesc.cuboid(100, 1, 100).setTranslation(0, -1, 0))
  const spec = VEHICLES[kind]
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.05, 0))
  const [x, y, z] = spec.collider.halfExtents
  const main = world.createCollider(RAPIER.ColliderDesc.cuboid(x, y, z).setTranslation(0, spec.collider.centreY, 0), body)
  world.step()
  const v = { spec, car: { yaw: 0.7, roll }, fall: { vx: Math.sin(0.7) * speed, vy: 0.4, vz: Math.cos(0.7) * speed, spin: 0.5 } } as LiveVehicle
  const wreck = startWreck(world, RAPIER, body, main, v)
  const tilts: number[] = []
  for (let i = 0; i < 240; i++) {
    world.step()
    if (i % 15) continue
    const q = body.rotation()
    tilts.push((Math.acos(Math.min(1, new Vector3(0, 1, 0).applyQuaternion(new Quaternion(q.x, q.y, q.z, q.w)).y)) * 180) / Math.PI)
  }
  const p = body.translation()
  return { tilts, slid: Math.hypot(p.x, p.z), y: p.y, wreck, body, main }
}

describe('a motorbike going down', () => {
  it.each([0, 5, 12, 20])('ends on its side at %i m/s', (speed) => {
    for (const kind of ['moto110', 'moto150'] as const) {
      const { tilts, slid, y } = goDown(kind, speed)
      expect(tilts.at(-1), tilts.map(Math.round).join(' ')).toBeGreaterThan(55)
      expect(tilts.at(-1)).toBeLessThan(110)
      expect(slid).toBeLessThan(6 + speed * speed * 0.12)
      expect(y).toBeGreaterThan(-0.1)
    }
  })
  it('slides further the faster it was going', () => {
    expect(goDown('moto110', 14).slid).toBeGreaterThan(goDown('moto110', 6).slid + 1)
  })
  it('is an ordinary vehicle again once it is stood up', () => {
    const { wreck, body, main } = goDown('moto110', 5)
    wreck.end()
    expect(body.isKinematic()).toBe(true)
    expect(main.halfExtents().y).toBeCloseTo(VEHICLES.moto110.collider.halfExtents[1])
    expect(main.collisionGroups()).not.toBe(0)
    expect(body.numColliders()).toBe(1)
  })
})
