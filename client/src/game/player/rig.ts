import { Vector3 } from 'three'
import type { RapierRigidBody } from '@react-three/rapier'

/** Shared, mutable view of the local player for camera and lighting (updated every frame). */
export const playerRig: { position: Vector3; body: RapierRigidBody | null } = {
  position: new Vector3(),
  body: null,
}

/** Dev-only hook (exposed on `window.__lc` in development) to force the animation input, e.g. for screenshots. */
export const locomotionDebug: { override: { speed: number; grounded: boolean; vy: number } | null } = { override: null }
