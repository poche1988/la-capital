import { cameraRig } from '../input/input'
import { playerRig } from '../player/rig'
import { combat } from '../combat/combat'
import { sfx } from '../audio/sfx'
import { commitCrime } from '../police/wanted'
import { boarding, fleet, type BoardPhase, type LiveVehicle } from './fleet'
import { doorStand, toWorld } from './kinds'
import { drive } from './vehicleStore'

/** Walking pace to the door, and the longest the player may be from a car to start getting in. */
const WALK = 3.4
const REACH = 3.2
const MAX_EXIT_SPEED = 5
const CHASE_DISTANCE = 8.5
/** How long each step of the sequence lasts (seconds). */
const T = { open: 0.55, pull: 0.75, enter: 0.85, close: 0.35, exitOpen: 0.4, exit: 0.85, exitClose: 0.35 } as const

let savedDistance = cameraRig.distance

function go(phase: BoardPhase, clip: string | null = null, rate = 1): void {
  boarding.phase = phase
  boarding.t = 0
  boarding.clip = clip
  boarding.clipRate = rate
  boarding.restart = clip !== null
}

/** The car the player could get into from where they stand, nearest door first. */
export function nearestEnterable(px: number, pz: number): LiveVehicle | null {
  let best: LiveVehicle | null = null
  let bestD = REACH
  for (const v of fleet.live.values()) {
    if (v.occupant === 'player') continue
    const [sx, sz] = toWorld(...doorStand(v.spec), { x: v.x, z: v.z, yaw: v.car.yaw })
    const d = Math.min(Math.hypot(px - sx, pz - sz), Math.hypot(px - v.x, pz - v.z) - v.spec.collider.halfExtents[2] + 1)
    if (d < bestD) [best, bestD] = [v, d]
  }
  return best
}

/** E / «Subir»/«Bajar»: start getting in or out. Returns whether something started. */
export function interact(): boolean {
  if (boarding.phase === 'driving') {
    const v = boarding.carId === null ? null : fleet.live.get(boarding.carId)
    if (!v || Math.abs(v.car.speed) > MAX_EXIT_SPEED) return false
    v.hold = true
    drive.driving = false
    go('exitOpen')
    return true
  }
  if (boarding.phase !== 'none' || combat.player.downT >= 0) return false
  const v = nearestEnterable(playerRig.position.x, playerRig.position.z)
  if (!v) return false
  boarding.carId = v.id
  boarding.x = playerRig.position.x
  boarding.y = v.y
  boarding.z = playerRig.position.z
  boarding.facing = combat.player.facing
  boarding.onFoot = true
  v.hold = true // traffic stops, patrols wait
  go('approach', 'Walk_Loop')
  return true
}

/** Advances the sequence; the player controller and avatar read `boarding`. */
export function stepBoarding(dt: number): void {
  if (boarding.phase === 'none') return
  const v = boarding.carId === null ? undefined : fleet.live.get(boarding.carId)
  if (!v || (combat.player.downT >= 0 && boarding.phase !== 'driving')) {
    if (v) {
      v.hold = false
      v.doorTarget = 0
    }
    boarding.phase = 'none'
    boarding.onFoot = true
    return
  }
  const car = { x: v.x, z: v.z, yaw: v.car.yaw }
  const [sx, sz] = toWorld(...doorStand(v.spec), car)
  const [ix, iz] = toWorld(v.spec.door.side - 0.3, v.spec.seat[2], car)
  // Facing the car's flank (towards −x in the car frame), and facing the street (+x).
  const towardCar = Math.atan2(-Math.cos(car.yaw), Math.sin(car.yaw))
  const awayFromCar = Math.atan2(Math.cos(car.yaw), -Math.sin(car.yaw))
  boarding.t += dt
  boarding.y = v.y
  const t = boarding.t
  const lerpTo = (ax: number, az: number, bx: number, bz: number, f: number): void => {
    const k = Math.min(1, Math.max(0, f))
    const e = k * k * (3 - 2 * k)
    boarding.x = ax + (bx - ax) * e
    boarding.z = az + (bz - az) * e
  }

  switch (boarding.phase) {
    case 'approach': {
      const dx = sx - boarding.x
      const dz = sz - boarding.z
      const d = Math.hypot(dx, dz)
      const stepLen = Math.min(d, WALK * dt)
      if (d > 1e-3) {
        boarding.x += (dx / d) * stepLen
        boarding.z += (dz / d) * stepLen
        boarding.facing = Math.atan2(dx, dz)
      }
      if (d < 0.12 || t > 2.2) {
        boarding.x = sx
        boarding.z = sz
        boarding.facing = towardCar
        go('open', 'Interact', 1.3)
      }
      break
    }
    case 'open':
      boarding.facing = towardCar
      if (t > 0.15) v.doorTarget = 1
      if (t > T.open) {
        if (v.occupant === 'npc' || v.occupant === 'cop') go('pull', 'Punch_Cross', 1.2)
        else go('enter', 'Sitting_Enter', 1.6)
      }
      break
    case 'pull':
      boarding.facing = towardCar
      if (t > 0.28 && (v.occupant === 'npc' || v.occupant === 'cop')) {
        const cop = v.occupant === 'cop'
        // The driver comes out past the player and lands on the street (or staggers and decides what to do).
        const [ox, oz] = toWorld(v.spec.door.side + 0.9, v.spec.seat[2] + 0.4, car)
        const out = { x: Math.cos(car.yaw), z: -Math.sin(car.yaw) }
        const thrown = Math.random() < 0.5
        combat.spawns.push({
          x: ox,
          z: oz,
          yaw: awayFromCar,
          shirt: v.driverShirt,
          cop,
          start: cop ? 'fight' : thrown ? 'thrown' : 'stumble',
          vx: out.x * (thrown ? 4.2 : 1),
          vz: out.z * (thrown ? 4.2 : 1),
        })
        sfx.punch(0.8)
        combat.shake = Math.max(combat.shake, 0.12)
        commitCrime(cop ? 'copCarjack' : 'carjack')
        v.occupant = 'none'
        v.siren = false
      }
      if (t > T.pull) go('enter', 'Sitting_Enter', 1.6)
      break
    case 'enter':
      lerpTo(sx, sz, ix, iz, t / T.enter)
      boarding.facing = car.yaw
      if (t > T.enter) {
        v.occupant = 'player'
        v.role = 'player'
        v.siren = false
        fleet.playerCarId = v.id
        boarding.onFoot = false
        drive.driving = true
        savedDistance = cameraRig.distance
        cameraRig.distance = CHASE_DISTANCE
        v.doorTarget = 0
        go('close')
      }
      break
    case 'close':
      if (t > T.close) {
        v.hold = false
        go('driving')
      }
      break
    case 'driving':
      break
    case 'exitOpen':
      v.doorTarget = 1
      if (t > T.exitOpen) {
        v.occupant = 'none'
        boarding.onFoot = true
        boarding.x = ix
        boarding.z = iz
        boarding.facing = awayFromCar
        cameraRig.distance = savedDistance
        go('exit', 'Sitting_Exit', 1.4)
      }
      break
    case 'exit':
      lerpTo(ix, iz, sx, sz, t / T.exit)
      boarding.facing = awayFromCar
      if (t > T.exit) {
        v.doorTarget = 0
        go('exitClose')
      }
      break
    case 'exitClose':
      if (t > T.exitClose) {
        v.hold = false
        v.role = 'parked'
        drive.exitTo = { x: sx, y: v.y + 1, z: sz }
        boarding.phase = 'none'
        boarding.carId = null
      }
      break
  }
}

/** Pulls the player out at once (arrested in the car): no animation. */
export function forceOut(): void {
  const v = boarding.carId === null ? undefined : fleet.live.get(boarding.carId)
  if (v) {
    const [sx, sz] = toWorld(...doorStand(v.spec), { x: v.x, z: v.z, yaw: v.car.yaw })
    v.occupant = 'none'
    v.role = 'parked'
    v.hold = false
    v.doorTarget = 0
    drive.exitTo = { x: sx, y: v.y + 1, z: sz }
  }
  if (boarding.phase === 'driving' || boarding.phase === 'close') cameraRig.distance = savedDistance
  drive.driving = false
  boarding.phase = 'none'
  boarding.carId = null
  boarding.onFoot = true
}
