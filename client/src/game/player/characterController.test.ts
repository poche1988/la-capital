import RAPIER from '@dimforge/rapier3d-compat'
import { beforeAll, describe, expect, it } from 'vitest'
import { installCityGround } from '../realWorld/cityGround'
import { CAR_COLLIDER } from '../vehicle/carParts'
import { CHARACTER, createPlayerController } from './characterController'

const HALF_HEIGHT = 0.45
const RADIUS = 0.35

/** Simulates the player walking along +x at `speed` m/s for `seconds`, with gravity, like PlayerController does. */
function walk(world: RAPIER.World, seconds: number, speed = 4.5, start: [number, number, number] = [0, 1, 0]) {
  const controller = createPlayerController(world)
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(...start))
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF_HEIGHT, RADIUS), body)
  const dt = 1 / 60
  let vy = 0
  let grounded = false
  let minY = start[1]
  for (let i = 0; i < seconds / dt; i++) {
    vy -= 26 * dt
    controller.computeColliderMovement(collider, { x: speed * dt, y: vy * dt, z: 0 })
    const move = controller.computedMovement()
    const p = body.translation()
    minY = Math.min(minY, p.y)
    body.setNextKinematicTranslation({ x: p.x + move.x, y: p.y + move.y, z: p.z + move.z })
    world.step()
    grounded = controller.computedGrounded()
    if (grounded && vy < 0) vy = 0
  }
  return { position: body.translation(), grounded, minY }
}

function box(world: RAPIER.World, cx: number, cy: number, cz: number, hx: number, hy: number, hz: number): void {
  world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz))
}

describe('player character controller', () => {
  beforeAll(async () => {
    await RAPIER.init()
  })

  function newWorld(): RAPIER.World {
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
    box(world, 0, -0.5, 0, 200, 0.5, 200) // ground, top at y = 0
    return world
  }

  it('stands on the ground', () => {
    const { position, grounded } = walk(newWorld(), 1, 0)
    expect(grounded).toBe(true)
    expect(position.y).toBeCloseTo(HALF_HEIGHT + RADIUS, 1)
  })

  it.each([
    [-2876.4, 1029.5], // El Coloso spawn
    [-8552.5, 90.9], // Circunvalación
    [-4112, -3739], // Arroyito
  ])('keeps the capsule above the city floor while walking from (%f, %f)', (x, z) => {
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
    const removeGround = installCityGround(world, RAPIER)
    try {
      const { position, grounded, minY } = walk(world, 4, 4.5, [x, 3, z])
      expect(grounded).toBe(true)
      expect(position.x).toBeGreaterThan(x + 17)
      const standingY = HALF_HEIGHT + RADIUS + CHARACTER.skinWidth
      expect(position.y).toBeCloseTo(standingY, 3)
      expect(minY).toBeCloseTo(standingY, 3)
    } finally {
      removeGround()
      world.free()
    }
  })

  it('rests the parked car wheels on the asphalt near El Coloso', () => {
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
    const removeGround = installCityGround(world, RAPIER)
    try {
      const controller = createPlayerController(world)
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(-2870, 0.6, 1029))
      const shape = RAPIER.ColliderDesc.cuboid(...CAR_COLLIDER.halfExtents).setTranslation(0, CAR_COLLIDER.centreY, 0)
      const car = world.createCollider(shape, body)
      world.step()
      for (let i = 0; i < 60; i++) {
        controller.computeColliderMovement(car, { x: 0, y: -0.05, z: 0 })
        const p = body.translation()
        body.setNextKinematicTranslation({ ...p, y: p.y + controller.computedMovement().y })
        world.step()
      }
      expect(body.translation().y).toBeCloseTo(0.05, 3)
    } finally {
      removeGround()
      world.free()
    }
  })

  it('leaves the camera ray clear above ground and removes the plane on unmount', () => {
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
    try {
      const removeGround = installCityGround(world, RAPIER)
      world.step()
      const focus = { x: -2876.4, y: 1.5, z: 1029.5 }
      const above = new RAPIER.Ray(focus, { x: 0, y: 0, z: 1 })
      const below = new RAPIER.Ray(focus, { x: 0, y: -1, z: 0 })
      expect(world.castRay(above, 60, true)).toBeNull()
      expect(world.castRay(below, 60, true)?.timeOfImpact).toBeCloseTo(1.5)
      removeGround()
      world.step()
      expect(world.castRay(below, 60, true)).toBeNull()
    } finally {
      world.free()
    }
  })

  it('is stopped by a building wall', () => {
    const world = newWorld()
    box(world, 12, 5, 0, 1, 5, 20) // wall face at x = 11
    const { position } = walk(world, 6)
    expect(position.x).toBeLessThan(11 - RADIUS + 0.05)
    expect(position.x).toBeGreaterThan(9)
  })

  it('steps up a kerb', () => {
    const world = newWorld()
    box(world, 20, 0.075, 0, 15, 0.075, 20) // 0.15 m sidewalk starting at x = 5
    const { position } = walk(world, 3)
    expect(position.x).toBeGreaterThan(10)
    expect(position.y).toBeCloseTo(0.15 + HALF_HEIGHT + RADIUS, 1)
  })

  it('does not climb something taller than a step', () => {
    const world = newWorld()
    box(world, 12, 0.75, 0, 1, 0.75, 20) // 1.5 m wall
    const { position } = walk(world, 6)
    expect(position.x).toBeLessThan(11)
  })
})
