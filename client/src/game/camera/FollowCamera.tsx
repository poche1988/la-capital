import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useRef } from 'react'
import { Vector3 } from 'three'
import { cameraRig, clamp, input } from '../input/input'
import { playerRig } from '../player/rig'
import { reliefAt } from '../../world/relief'
import { drive } from '../vehicle/vehicleStore'
import { aerialView, CAR_ROOM, chaseYaw, createGlide, wrapAngle } from './chase'
import { fly } from '../fly/fly'
import { boarding } from '../vehicle/fleet'
import { combat } from '../combat/combat'
import { gun } from '../combat/gun'
import { waterAt } from '../realWorld/waterField'
import { swim } from '../player/swim'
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
/** Seconds the aerial view takes to rise or come down. */
const AERIAL_TIME = 1.1

/** Orbiting third-person camera that pulls in when geometry is between it and the player. */
export function FollowCamera() {
  const { world, rapier } = useRapier()
  const state = useRef({ distance: cameraRig.distance, target: new Vector3(), initialised: false, aim: 0, room: 0, sky: 0, aerial: 0, lead: new Vector3(), speed: 0, push: 0 })
  const glide = useRef(createGlide())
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
    const flying = fly.on && fly.glide.phase === 'air'
    if (((drive.driving && Math.abs(drive.car.speed) > 2) || flying) && performance.now() - cameraRig.lastLook > RECENTRE_DELAY_MS) {
      // In a slide it looks where the car is going, not where it points.
      const slide = flying || drive.car.speed < 0 ? 0 : Math.max(-0.9, Math.min(0.9, drive.car.slip * 0.75))
      const hurry = flying ? 1 : 1 + Math.min(0.9, Math.abs(drive.car.speed) / 24)
      cameraRig.yaw += wrapAngle(chaseYaw(flying ? fly.glide.yaw : drive.car.yaw + slide) - cameraRig.yaw) * (1 - Math.exp(-RECENTRE_RATE * hurry * dt))
    }

    // Getting in or out moves the point to follow from the feet to the car and back: glide there instead of jumping.
    const goal = glide.current(playerRig.position, dt)
    if (!s.initialised || goal.cut) {
      s.target.set(goal.x, goal.y, goal.z)
      s.initialised = true
    }
    const near = 1 - Math.exp(-20 * dt)
    s.target.x += (goal.x - s.target.x) * near
    s.target.y += (goal.y - s.target.y) * near
    s.target.z += (goal.z - s.target.z) * near
    // Speed: the view opens, the car pulls away under power and comes back under the brakes.
    const v = drive.driving ? Math.abs(drive.car.speed) : 0
    const gained = dt > 0 ? clamp((v - s.speed) / dt, -14, 10) : 0
    s.push += (gained * 0.055 - s.push) * (1 - Math.exp(-3.2 * dt))
    s.speed = v
    const rush = clamp((v - 6) / 28, 0, 1)
    const focus = s.target.clone()
    focus.y += HEAD_HEIGHT

    s.room += ((boarding.onFoot ? 0 : 1) - s.room) * (1 - Math.exp(-2.6 * dt))
    // Far enough back for the wing to be in the picture.
    s.sky += ((fly.on ? (flying ? 1 : 0.45) : 0) - s.sky) * (1 - Math.exp(-1.6 * dt))
    s.aerial = clamp(s.aerial + (drive.driving && cameraRig.aerial ? dt : -dt) / AERIAL_TIME, 0, 1)
    const view = aerialView(s.aerial, drive.driving ? drive.car.speed : 0, cameraRig.distance * (1 + (CAR_ROOM - 1) * s.room + 1.05 * s.sky) + s.push * s.room + 0.5 * rush, cameraRig.pitch)
    focus.y += 2.2 * s.sky
    const ahead = 1 - Math.exp(-2.5 * dt)
    s.lead.x += (Math.sin(drive.car.yaw) * view.lead - s.lead.x) * ahead
    s.lead.z += (Math.cos(drive.car.yaw) * view.lead - s.lead.z) * ahead
    focus.x += s.lead.x
    focus.z += s.lead.z

    const cp = Math.cos(view.pitch)
    const dir = direction.current.set(Math.sin(cameraRig.yaw) * cp, Math.sin(view.pitch), Math.cos(cameraRig.yaw) * cp)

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
    const zoom = 1 + (AIM_ZOOM - 1) * Math.max(0, (s.aim - 0.35) / 0.65) - 0.17 * rush * (1 - s.aerial)
    if (Math.abs(lens.zoom - zoom) > 1e-3) {
      lens.zoom = zoom
      lens.updateProjectionMatrix()
    }

    let wanted = view.distance + (Math.min(view.distance, AIM_DISTANCE) - view.distance) * Math.max(0, (s.aim - 0.35) / 0.65)
    // Buildings and terrain pull the camera in; cars (kinematic) do not, so it never ends up inside one.
    const hit = world.castRay(new rapier.Ray(focus, dir), wanted, true, rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, playerRig.body ?? undefined)
    if (hit) wanted = Math.max(MIN_DISTANCE, hit.timeOfImpact - WALL_MARGIN)

    // Quick to get out of a wall, unhurried otherwise; the aerial view has its own timing.
    const rate = s.aerial > 0 && !hit ? 14 : wanted >= s.distance ? 5 : hit || s.aim ? 30 : 6
    s.distance += (wanted - s.distance) * (1 - Math.exp(-rate * dt))

    camera.position.copy(focus).addScaledVector(dir, s.distance)
    // Impacts (punches landing, run-overs, getting hit) shake the camera briefly.
    const tremble = combat.shake + (drive.driving && s.aerial === 0 ? 0.035 * Math.max(0, rush - 0.45) + 0.03 * drive.fx.scrape : 0)
    if (tremble > 0) {
      const k = tremble * 0.5
      camera.position.x += (Math.random() - 0.5) * k
      camera.position.y += (Math.random() - 0.5) * k
      camera.position.z += (Math.random() - 0.5) * k
    }
    // Over a pond the ground hides whatever is under the water: stay above. The river has a bed to look at.
    const water = waterAt(camera.position.x, camera.position.z)
    if (water && camera.position.y < water.surface + 0.35 && (water.bed < -0.2 || !swim.under)) camera.position.y = water.surface + 0.35
    swim.eye = water !== null && camera.position.y < water.surface
    // Everything so far is measured from the ground; the eye and what it looks at are drawn on the relief.
    // Up in the air both go with the pilot, not with the ground each has below.
    camera.position.y += flying ? reliefAt(playerRig.position.x, playerRig.position.z) : reliefAt(camera.position.x, camera.position.z)
    focus.y += flying ? reliefAt(playerRig.position.x, playerRig.position.z) : reliefAt(focus.x, focus.z)
    camera.lookAt(focus)
  })

  return null
}
