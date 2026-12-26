import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useRef } from 'react'
import { Vector3 } from 'three'
import { cameraRig, clamp, input } from '../input/input'
import { playerRig } from '../player/rig'
import { drive } from '../vehicle/vehicleStore'
import { chaseYaw, wrapAngle } from './chase'
import { combat } from '../combat/combat'
import { gun } from '../combat/gun'
import type { PerspectiveCamera } from 'three'

const HEAD_HEIGHT = 1.5
const KEY_TURN_SPEED = 1.8
const MIN_DISTANCE = 0.6
const WALL_MARGIN = 0.25
const RECENTRE_DELAY_MS = 1500
const RECENTRE_RATE = 2.2
/** Aiming: over the right shoulder, closer and with a tighter view. */
const AIM_DISTANCE = 2.1
const SHOULDER = 0.62
const AIM_ZOOM = 1.28


/** Orbiting third-person camera that pulls in when geometry is between it and the player. */
export function FollowCamera() {
  const { world, rapier } = useRapier()
  const state = useRef({ distance: cameraRig.distance, target: new Vector3(), initialised: false, aim: 0 })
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

    s.aim += ((gun.aiming ? 1 : gun.drawn ? 0.35 : 0) - s.aim) * (1 - Math.exp(-11 * dt))
    if (s.aim < 0.002) s.aim = 0
    if (s.aim) {
      // Slide the view to the right of the head unless a wall is there.
      let side = SHOULDER * s.aim
      const right = { x: Math.cos(cameraRig.yaw), y: 0, z: -Math.sin(cameraRig.yaw) }
      const wall = world.castRay(new rapier.Ray(focus, right), side + 0.2, true, rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, playerRig.body ?? undefined)
      if (wall) side = Math.max(0, wall.timeOfImpact - 0.2)
      focus.x += right.x * side
      focus.z += right.z * side
      focus.y += 0.12 * s.aim
    }
    const lens = camera as PerspectiveCamera
    const zoom = 1 + (AIM_ZOOM - 1) * Math.max(0, (s.aim - 0.35) / 0.65)
    if (Math.abs(lens.zoom - zoom) > 1e-3) {
      lens.zoom = zoom
      lens.updateProjectionMatrix()
    }

    let wanted = cameraRig.distance + (Math.min(cameraRig.distance, AIM_DISTANCE) - cameraRig.distance) * Math.max(0, (s.aim - 0.35) / 0.65)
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
