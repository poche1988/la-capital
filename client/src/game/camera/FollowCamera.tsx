import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useRef } from 'react'
import { Vector3 } from 'three'
import { cameraRig, clamp, input } from '../input/input'
import { playerRig } from '../player/rig'
import { drive } from '../vehicle/vehicleStore'
import { chaseYaw, wrapAngle } from './chase'
import { combat } from '../combat/combat'

const HEAD_HEIGHT = 1.5
const KEY_TURN_SPEED = 1.8
const MIN_DISTANCE = 0.6
const WALL_MARGIN = 0.25
const RECENTRE_DELAY_MS = 1500
const RECENTRE_RATE = 2.2


/** Orbiting third-person camera that pulls in when geometry is between it and the player. */
export function FollowCamera() {
  const { world, rapier } = useRapier()
  const state = useRef({ distance: cameraRig.distance, target: new Vector3(), initialised: false })
  const direction = useRef(new Vector3())

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.1)
    const s = state.current

    if (input.keys.has('ArrowLeft')) cameraRig.yaw += KEY_TURN_SPEED * dt
    if (input.keys.has('ArrowRight')) cameraRig.yaw -= KEY_TURN_SPEED * dt
    if (input.keys.has('ArrowUp')) cameraRig.pitch = clamp(cameraRig.pitch - KEY_TURN_SPEED * dt * 0.5, -0.15, 1.2)
    if (input.keys.has('ArrowDown')) cameraRig.pitch = clamp(cameraRig.pitch + KEY_TURN_SPEED * dt * 0.5, -0.15, 1.2)
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].some((k) => input.keys.has(k))) cameraRig.lastLook = performance.now()
    // Chase camera: while driving, swing back behind the car once the player stops aiming the camera.
    if (drive.driving && Math.abs(drive.car.speed) > 2 && performance.now() - cameraRig.lastLook > RECENTRE_DELAY_MS) {
      cameraRig.yaw += wrapAngle(chaseYaw(drive.car.yaw) - cameraRig.yaw) * (1 - Math.exp(-RECENTRE_RATE * dt))
    }

    const goal = playerRig.position
    if (!s.initialised) {
      s.target.copy(goal)
      s.initialised = true
    }
    s.target.lerp(goal, 1 - Math.exp(-20 * dt))
    const focus = s.target.clone()
    focus.y += HEAD_HEIGHT

    const cp = Math.cos(cameraRig.pitch)
    const dir = direction.current.set(Math.sin(cameraRig.yaw) * cp, Math.sin(cameraRig.pitch), Math.cos(cameraRig.yaw) * cp)

    let wanted = cameraRig.distance
    // Buildings and terrain pull the camera in; cars (kinematic) do not, so it never ends up inside one.
    const hit = world.castRay(new rapier.Ray(focus, dir), wanted, true, rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, playerRig.body ?? undefined)
    if (hit) wanted = Math.max(MIN_DISTANCE, hit.timeOfImpact - WALL_MARGIN)

    const rate = wanted < s.distance ? 30 : 5
    s.distance += (wanted - s.distance) * (1 - Math.exp(-rate * dt))

    camera.position.copy(focus).addScaledVector(dir, s.distance)
    // Impacts (punches landing, run-overs, getting hit) shake the camera briefly.
    if (combat.shake > 0) {
      const k = combat.shake * 0.5
      camera.position.x += (Math.random() - 0.5) * k
      camera.position.y += (Math.random() - 0.5) * k
      camera.position.z += (Math.random() - 0.5) * k
    }
    camera.lookAt(focus)
  })

  return null
}
