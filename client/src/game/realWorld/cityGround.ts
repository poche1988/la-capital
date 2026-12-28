import type { RapierContext } from '@react-three/rapier'

/** A city-sized cuboid loses contact precision under a walking capsule. Keep the physical surface exactly at y = 0. */
/** Where there is water the plane does not count (waterField.ts); movers leave this collider out of their queries. */
export const cityGround = { handle: -1 }

export function installCityGround(world: RapierContext['world'], rapier: RapierContext['rapier']): () => void {
  const shape = new rapier.HalfSpace({ x: 0, y: 1, z: 0 })
  const ground = world.createCollider(new rapier.ColliderDesc(shape))
  cityGround.handle = ground.handle
  return () => world.removeCollider(ground, true)
}
