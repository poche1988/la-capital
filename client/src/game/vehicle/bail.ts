import { combat } from '../combat/combat'
import { sfx } from '../audio/sfx'
import { playerRig } from '../player/rig'
import { doorStand, toWorld } from './kinds'
import { forceOut } from './boardingLogic'
import { fleet, type LiveVehicle } from './fleet'
import { spill, velocityOf } from './moto'

function leave(v: LiveVehicle, launch: { x: number; y: number; z: number }, harm: number, byPlayer: boolean): void {
  const [x, z] = toWorld(...doorStand(v.spec), { x: v.x, z: v.z, yaw: v.car.yaw })
  combat.spawns.push({ x, z, yaw: v.car.yaw + Math.PI / 2, shirt: v.driverShirt, cop: v.occupant === 'cop', start: 'thrown', vx: launch.x, vy: launch.y, vz: launch.z, harm, byPlayer })
}

function abandonCar(v: LiveVehicle): void {
  v.occupant = 'none'
  v.role = 'parked'
  v.siren = false
  v.gang = null
  v.hold = false
}

/** Whoever drives gets out while they can: out of a burning car, or off a motorbike that is going under. */
export function bailOut(v: LiveVehicle): void {
  if (v.occupant === 'player') {
    forceOut()
    return
  }
  const [s, c] = [Math.sin(v.car.yaw), Math.cos(v.car.yaw)]
  const u = velocityOf(v)
  leave(v, { x: u.x * 0.7 + c * 2.6, y: 1.2, z: u.z * 0.7 - s * 2.6 }, 4, v.condition.byPlayer)
  v.doorTarget = 1
  abandonCar(v)
}

/** The explosion: a charred wreck, and nobody in it survives. */
export function blowUp(v: LiveVehicle): void {
  const near = Math.hypot(v.x - playerRig.position.x, v.z - playerRig.position.z)
  sfx.explosion(near)
  combat.shake = Math.max(combat.shake, Math.min(0.9, 14 / (near + 8)))
  const byPlayer = v.condition.byPlayer
  if (v.spec.moto) spill(v, { x: 0, z: 0, harm: 300, byPlayer }, { x: 0, z: 0 }, 4)
  else if (v.occupant === 'player') {
    combat.player.fall = { vx: 0, vy: 6, vz: 0, from: fleet.hero, harm: 300, stand: null }
    forceOut(true)
  } else if (v.occupant !== 'none') leave(v, { x: (Math.random() - 0.5) * 8, y: 7, z: (Math.random() - 0.5) * 8 }, 300, byPlayer)
  abandonCar(v)
  v.car.speed *= 0.4
  v.condition.flat.fill(true)
  v.damage.severity = 1
}
