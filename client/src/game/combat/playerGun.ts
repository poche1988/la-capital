import { Vector3, type Camera } from 'three'
import { sfx } from '../audio/sfx'
import { cameraRig, consumeFire, consumeReload, consumeTool, input } from '../input/input'
import { playerRig } from '../player/rig'
import { reliefAt } from '../../world/relief'
import { combat } from './combat'
import { hold, isSpray, nextTool, tools } from './tools'
import { AIM_HOLD, gun, holster, pickTarget, publishGun, startReload, stepTimers, trigger } from './gun'

const look = new Vector3()
const eye = new Vector3()
const from = new Vector3()
const CHEST = 1.25
/** A quick tap on a phone shoots whoever is within this half-angle of the view; a held button only nudges the aim. */
const TAP_CONE = 0.75
const TAP_RANGE = 32
const ASSIST_CONE = 0.14
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))

function* people(): Generator<{ x: number; z: number; armed?: boolean }> {
  for (const p of combat.nearby) if (!combat.removed.has(p.id)) yield p
  yield* combat.actors
}

/** Weapon input of the frame. `able`: on foot and conscious. Returns whether the player is aiming. */
export function stepPlayerGun(dt: number, camera: Camera, able: boolean): boolean {
  const choice = consumeTool()
  const reload = consumeReload()
  const fire = consumeFire()
  if (!able) {
    // Out of sight while the hands are busy; back in the hand afterwards.
    holster()
    tools.painting = false
    publishGun()
    return false
  }
  if (choice) {
    const tool = choice === 'next' ? nextTool(tools.held) : choice
    if (tool !== tools.held) {
      holster()
      hold(tool)
      input.sprayHeld = false
      if (tool === 'gun') sfx.draw()
      else if (tool === 'knife') sfx.blade(false)
      else if (isSpray(tool)) sfx.rattle()
    }
  }
  gun.drawn = tools.held === 'gun'
  if (isSpray(tools.held)) {
    tools.painting = (input.sprayHeld || input.keys.has('KeyF')) && combat.player.hurtT > 0.7
    input.punchQueued = false
    gun.aimT = tools.painting ? AIM_HOLD : Math.max(0, gun.aimT - dt)
    gun.aiming = tools.painting || input.aimHeld || gun.aimT > 0
    if (gun.aiming) {
      gun.yaw = wrap(cameraRig.yaw + Math.PI)
      gun.pitch = cameraRig.pitch
    }
    publishGun()
    return gun.aiming
  }
  if (gun.drawn && reload && startReload()) sfx.reload()
  if (stepTimers(dt)) sfx.cock()

  const ahead = wrap(cameraRig.yaw + Math.PI)
  const here = playerRig.position
  let target: { x: number; z: number } | null = null
  if (gun.drawn && fire === 'auto') target = pickTarget(people(), here.x, here.z, ahead, TAP_RANGE, TAP_CONE)
  if (gun.drawn && input.aimHeld) {
    if (input.aimAssist) {
      const near = pickTarget(people(), here.x, here.z, ahead, TAP_RANGE, ASSIST_CONE)
      if (near) {
        const k = 1 - Math.exp(-5 * dt)
        cameraRig.yaw += wrap(Math.atan2(near.x - camera.position.x, near.z - camera.position.z) - ahead) * k
        cameraRig.pitch += (Math.atan2(camera.position.y - reliefAt(camera.position.x, camera.position.z) - here.y - CHEST, Math.hypot(near.x - camera.position.x, near.z - camera.position.z)) - cameraRig.pitch) * k
      }
    }
    gun.yaw = ahead
    gun.pitch = cameraRig.pitch
  }

  if (fire) {
    const result = trigger()
    if (result === 'empty') sfx.reload()
    if (result === 'shot') {
      if (target) {
        from.set(here.x, here.y + 1.4, here.z)
        look.set(target.x - from.x, here.y + CHEST - from.y, target.z - from.z).normalize()
      } else {
        // The view is on the relief and bullets fly over flat ground: aim at the same spot 30 m ahead.
        camera.getWorldDirection(look)
        eye.copy(camera.position)
        look.multiplyScalar(30).add(eye)
        look.y -= reliefAt(look.x, look.z)
        eye.y -= reliefAt(eye.x, eye.z)
        look.sub(eye).normalize()
        // Start level with the player so nothing between them and the camera is hit.
        const gap = look.dot(from.set(here.x, here.y + 1.4, here.z).sub(eye))
        from.copy(eye).addScaledVector(look, Math.max(0, gap))
      }
      gun.yaw = Math.atan2(look.x, look.z)
      gun.pitch = -Math.asin(look.y)
      gun.shots.push({ x: from.x, y: from.y, z: from.z, dx: look.x, dy: look.y, dz: look.z })
      sfx.gunshot(1)
      cameraRig.pitch = Math.max(-0.5, cameraRig.pitch - 0.012)
      combat.shake = Math.max(combat.shake, 0.07)
    }
  }
  gun.aiming = gun.drawn && gun.reloadT < 0 && (input.aimHeld || gun.aimT > 0)
  publishGun()
  return gun.aiming
}

