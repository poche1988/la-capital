import { Vector3 } from 'three'
import { playerRig } from '../player/rig'
import { combat } from '../combat/combat'
import { sfx } from '../audio/sfx'
import { commitCrime } from '../police/wanted'
import { boardingSpots, doorHandle, HIPS_BACK, ramp, waysAround, type Spot } from './boardPath'
import { boarding, fleet, type BoardPhase, type LiveVehicle } from './fleet'
import { AFLOAT } from './floating'
import { travelYaw } from './dynamics'
import { toWorld } from './kinds'
import { drive } from './vehicleStore'

/** Pace to the door, and the longest the player may be from a vehicle to start getting in. */
const PACE = 4
const REACH = 3.2
const MAX_EXIT_SPEED = 5
/** How long each step of the sequence lasts (seconds). */
const T = { open: 0.62, step: 0.34, pull: 1.3, sit: 0.62, swing: 0.42, close: 0.3, exitOpen: 0.42, swingOut: 0.38, stand: 0.6, leave: 0.4, lift: 1, mount: 0.7, dismount: 0.62 } as const
/** Moment of `pull` when the driver leaves the player's hands. */
const THROW_AT = 0.92
const OUT = Math.PI / 2
/** The figures stand 5 cm above the root of the avatar (Avatar.tsx). */
const LIFT = 0.05

/** What the sequence asks the physics world: ground height, and whether a wall is between two points. */
export interface Probe {
  floor(x: number, z: number): number
  blocked(ax: number, az: number, bx: number, bz: number): boolean
}

let path: Spot[] = []
let leg = 1
/** Where the player stood when the step began (car frame) and which way they looked. */
const start = { x: 0, z: 0, yaw: 0 }

function go(phase: BoardPhase, clip: string | null = null, rate = 1): void {
  boarding.phase = phase
  boarding.t = 0
  boarding.clip = clip
  boarding.clipRate = rate
  boarding.restart = clip !== null
}

const frameOf = (v: LiveVehicle) => ({ x: v.x, z: v.z, yaw: v.car.yaw })

/** World point to the car frame. */
function toLocal(x: number, z: number, car: { x: number; z: number; yaw: number }): Spot {
  const dx = x - car.x
  const dz = z - car.z
  const s = Math.sin(car.yaw)
  const c = Math.cos(car.yaw)
  return [dx * c - dz * s, dx * s + dz * c]
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a))
const mix = (a: number, b: number, k: number): number => a + (b - a) * k

/** The vehicle the player could get into from where they stand, nearest door first. */
export function nearestEnterable(px: number, pz: number): LiveVehicle | null {
  let best: LiveVehicle | null = null
  let bestD = REACH
  for (const v of fleet.live.values()) {
    // Nobody gets into a wreck, or into a car that is going under.
    if (v.occupant === 'player' || v.condition.burnt || v.flood.draft > AFLOAT || v.flood.water > 0.3) continue
    const [lx, lz] = toLocal(px, pz, frameOf(v))
    const [sx, sz] = boardingSpots(v.spec).handle
    const [hx, , hz] = v.spec.collider.halfExtents
    // The door counts most; any side of the car will do, the player walks round it.
    const body = Math.hypot(Math.max(0, Math.abs(lx) - hx), Math.max(0, Math.abs(lz) - hz)) + 1
    const d = Math.min(Math.hypot(lx - sx, lz - sz), body)
    if (d < bestD) [best, bestD] = [v, d]
  }
  return best
}

/** Out of a moving vehicle: the player lands on the street with the speed they had, and it rolls on by itself. */
function jumpOut(v: LiveVehicle): void {
  const yaw = travelYaw(v.car)
  const [s, c] = [Math.sin(v.car.yaw), Math.cos(v.car.yaw)]
  const { speed } = v.car
  const aside = v.spec.collider.halfExtents[0] - v.spec.seat[0] + 0.5
  combat.player.fall = {
    vx: Math.sin(yaw) * speed + c * 2.4,
    vy: 1.4 + Math.max(0, v.flight.vy),
    vz: Math.cos(yaw) * speed - s * 2.4,
    from: fleet.hero,
    harm: Math.min(70, Math.max(0, Math.abs(speed) - 4) * 1.7),
    stand: null,
    shift: { x: c * aside, z: -s * aside },
  }
  forceOut(true)
  if (!v.spec.moto) v.doorTarget = 1
  else v.fall = { vx: Math.sin(yaw) * speed, vy: 0.5, vz: Math.cos(yaw) * speed, spin: 0.6 }
}

/** E / «Subir»/«Bajar»: start getting in or out. Returns whether something started. */
export function interact(probe: Probe): boolean {
  if (boarding.phase === 'driving') {
    const v = boarding.carId === null ? null : fleet.live.get(boarding.carId)
    if (!v) return false
    if (v.flood.draft > AFLOAT) {
      forceOut() // out of the window and swim
      return true
    }
    if (Math.abs(v.car.speed) > MAX_EXIT_SPEED || v.flight.air) {
      jumpOut(v)
      return true
    }
    v.hold = true
    drive.driving = false
    go(v.spec.body === 'moto' ? 'dismount' : 'exitOpen')
    return true
  }
  if (boarding.phase !== 'none' || combat.player.downT >= 0 || combat.player.fall) return false
  const v = nearestEnterable(playerRig.position.x, playerRig.position.z)
  if (!v) return false
  const car = frameOf(v)
  const from = toLocal(playerRig.position.x, playerRig.position.z, car)
  const [hx, , hz] = v.spec.collider.halfExtents
  const free = waysAround(from, boardingSpots(v.spec).handle, hx, hz).find((way) =>
    way.every((p, i) => i === 0 || !probe.blocked(...toWorld(...way[i - 1]!, car), ...toWorld(...p, car))),
  )
  if (!free) return false // walled in: nobody can reach that door
  path = free
  leg = 1
  boarding.carId = v.id
  boarding.x = playerRig.position.x
  boarding.y = playerRig.position.y
  boarding.z = playerRig.position.z
  boarding.facing = combat.player.facing
  boarding.lean = 0
  boarding.onFoot = true
  v.hold = true // traffic stops, patrols wait
  go('approach', 'Jog_Fwd_Loop')
  return true
}

function clearHolds(): void {
  for (const h of Object.values(boarding.holds)) h.weight = 0
  for (const h of Object.values(boarding.victim.holds)) h.weight = 0
}

/** Ends the sequence wherever it is; a driver in the player's hands is dropped. */
function abandon(v: LiveVehicle | undefined): void {
  if (v) {
    v.hold = false
    v.doorTarget = 0
  }
  if (boarding.victim.active) boarding.victim.throw ??= { x: 0, y: 0, z: 0 }
  clearHolds()
  boarding.phase = 'none'
  boarding.onFoot = true
  boarding.carId = null
}

const grip = new Vector3()

/** Advances the sequence; the player controller, the avatar and StreetFights (the victim) read `boarding`. */
export function stepBoarding(dt: number, probe: Probe): void {
  if (boarding.phase === 'none') return
  const v = boarding.carId === null ? undefined : fleet.live.get(boarding.carId)
  if (!v || (combat.player.downT >= 0 && boarding.phase !== 'driving')) {
    abandon(v)
    return
  }
  const { spec } = v
  const car = frameOf(v)
  const spots = boardingSpots(spec)
  const [seatX, seatY, seatZ] = spec.seat
  const ground = Math.max(v.y - 0.05, 0)
  clearHolds()
  boarding.lean = 0
  boarding.t += dt
  const t = boarding.t

  /** Player at a car-frame point and heading, `up` above the ground. */
  const place = (x: number, z: number, yaw: number, up = 0): void => {
    const [wx, wz] = toWorld(x, z, car)
    boarding.x = wx
    boarding.z = wz
    boarding.y = Math.max(ground, probe.floor(wx, wz)) + up
    boarding.facing = car.yaw + yaw
  }
  const world = (out: Vector3, x: number, y: number, z: number): Vector3 => {
    const [wx, wz] = toWorld(x, z, car)
    return out.set(wx, v.y + y, wz)
  }
  /** Remembers where the player is, as the start of the next step. */
  const from = (): void => {
    ;[start.x, start.z] = toLocal(boarding.x, boarding.z, car)
    start.yaw = wrap(boarding.facing - car.yaw)
  }
  const seated = (): void => {
    const [wx, wz] = toWorld(seatX, seatZ, car)
    Object.assign(boarding, { x: wx, z: wz, y: v.y + seatY - LIFT, facing: car.yaw })
  }
  const takeSeat = (): void => {
    v.occupant = 'player'
    v.role = 'player'
    v.siren = false
    v.gang = null
    fleet.playerCarId = v.id
    boarding.onFoot = false
    drive.driving = true
    seated()
  }
  const letGo = (): void => {
    v.hold = false
    v.role = 'parked'
    drive.exitTo = { x: boarding.x, y: boarding.y, z: boarding.z }
    boarding.phase = 'none'
    boarding.carId = null
  }
  /** Feet follow the seated pose, lifted over the sill. */
  const tuck = (lift: number, weight: number): void => {
    const s = Math.sin(boarding.facing)
    const c = Math.cos(boarding.facing)
    for (const [name, side] of [['legL', 0.15], ['legR', -0.17]] as const) {
      const h = boarding.holds[name]
      h.at.set(boarding.x + side * c + 0.13 * s, Math.max(boarding.y + LIFT + 0.09, v.y + spec.feet) + lift, boarding.z - side * s + 0.13 * c)
      h.weight = weight
    }
  }

  switch (boarding.phase) {
    case 'approach': {
      const next = path[leg] ?? spots.handle
      const [gx, gz] = toWorld(...next, car)
      const dx = gx - boarding.x
      const dz = gz - boarding.z
      const d = Math.hypot(dx, dz)
      const step = Math.min(d, PACE * dt)
      if (d > 1e-3) {
        boarding.x += (dx / d) * step
        boarding.z += (dz / d) * step
        boarding.facing += wrap(Math.atan2(dx, dz) - boarding.facing) * (1 - Math.exp(-14 * dt))
      }
      boarding.y = probe.floor(boarding.x, boarding.z)
      if (d < 0.1) {
        if (leg < path.length - 1) leg++
        else {
          from()
          if (spec.body === 'moto') go(v.down ? 'lift' : v.occupant === 'none' ? 'mount' : 'pull', 'Idle_Loop')
          else if (spec.open) go('step', 'Walk_Loop', 1.4)
          else go('open', 'Idle_Loop')
        }
      } else if (t > 7) abandon(v)
      break
    }
    case 'open': {
      // Hand on the handle; the door comes with it until the arm runs out.
      place(mix(start.x, spots.handle[0], ramp(t, 0, 0.15)), mix(start.z, spots.handle[1], ramp(t, 0, 0.15)), start.yaw + wrap(-0.75 - start.yaw) * ramp(t, 0, 0.2))
      const h = boarding.holds.armL
      world(h.at, ...doorHandle(spec, v.door))
      h.weight = ramp(t, 0, 0.2) * (1 - ramp(v.door, 0.45, 0.85))
      if (t > 0.24) v.doorTarget = 1
      if (t > T.open) {
        from()
        go('step', 'Walk_Loop', 1.4)
      }
      break
    }
    case 'step': {
      const k = ramp(t, 0, T.step)
      const taken = v.occupant === 'npc' || v.occupant === 'cop'
      place(mix(start.x, spots.doorway[0], k), mix(start.z, spots.doorway[1], k), start.yaw + wrap((taken ? -OUT : 0.2) - start.yaw) * k)
      if (t > T.step) {
        from()
        if (taken) go('pull', 'Idle_Loop')
        else go('sit', 'Sitting_Enter', 1.29 / T.sit)
      }
      break
    }
    case 'pull': {
      // Grab the driver's arm, drag them through the doorway walking backwards, and swing them to the ground.
      const M = boarding.victim
      if (!M.active && !M.throw && v.occupant !== 'none') {
        const cop = v.occupant === 'cop'
        combat.spawns.push({ x: v.x, z: v.z, yaw: car.yaw, shirt: v.driverShirt, cop, start: 'held', vx: 0, vz: 0, from: v.riders[0], chorro: v.gang ? 0 : undefined })
        M.active = true
        v.occupant = 'none'
        v.siren = false
        commitCrime(cop ? 'copCarjack' : 'carjack')
        if (v.gang?.passenger) v.fall = { vx: 0, vy: 0, vz: 0, spin: 0 } // the bike goes over with the other one
      }
      const [dx, dz] = spots.doorway
      const back = ramp(t, 0.28, 0.78)
      const twist = ramp(t, 0.7, 1)
      const away = 1 - ramp(t, 1.02, T.pull)
      place(mix(start.x, dx + 0.5 * away, Math.max(back, ramp(t, 1.02, T.pull))), mix(start.z, dz + 0.1 * away, back), -OUT - 0.85 * twist * away)
      boarding.lean = 0.5 * ramp(t, 0, 0.25) * (1 - ramp(t, 0.35, 0.75))
      if (t > 0.3 && t < 0.78) [boarding.clip, boarding.clipRate] = ['Walk_Loop', -1.5]
      else [boarding.clip, boarding.clipRate] = ['Idle_Loop', 1]

      if (M.active && !M.throw) {
        const out = ramp(t, 0.42, 0.8)
        const turn = ramp(t, 0.25, 0.6)
        const swung = ramp(t, 0.74, THROW_AT)
        const doorX = spec.door.side
        // The hips slide to the doorway first and then come out, so the body never crosses the pillar.
        const hipX = mix(mix(spots.hips[0], spots.edge[0], turn), doorX + 0.12, out) + 0.3 * swung
        const hipZ = mix(spots.hips[1], mix(spots.edge[1], dz, out), turn) - 0.5 * swung
        const yaw = OUT * turn + 0.9 * swung
        M.yaw = car.yaw + yaw
        const [wx, wz] = toWorld(hipX + Math.sin(yaw) * HIPS_BACK, hipZ + Math.cos(yaw) * HIPS_BACK, car)
        M.x = wx
        M.z = wz
        M.y = mix(v.y + seatY + (spots.tuck + 0.02) * turn, probe.floor(wx, wz) + 0.05, out)
        ;[M.clip, M.rate] = turn > 0.2 ? ['Sitting_Exit', 1.7] : ['Driving_Loop', 1]
        // The victim's left wrist: from the wheel to the player's hands, then round and down.
        const reachIn = ramp(t, 0.05, 0.28)
        world(grip, mix(seatX + 0.16, dx + 0.12, back) - 0.05 * twist, mix(seatY + 0.84, 1.12, back) - 0.25 * twist, mix(seatZ + 0.02, dz, back) - 0.45 * twist)
        M.holds.armL.at.copy(grip)
        M.holds.armL.weight = ramp(t, 0.15, 0.32)
        for (const name of ['armL', 'armR'] as const) {
          boarding.holds[name].at.copy(grip)
          boarding.holds[name].at.y += name === 'armL' ? 0.06 : -0.03
          boarding.holds[name].weight = reachIn * (name === 'armL' ? 0.9 : 1)
        }
        if (t > THROW_AT) {
          const s = Math.sin(car.yaw)
          const c = Math.cos(car.yaw)
          const [lx, lz] = [1.5, -3.6]
          M.throw = { x: lx * c + lz * s, y: 0.9, z: -lx * s + lz * c }
          sfx.punch(0.8)
          sfx.fall(0.7)
          combat.shake = Math.max(combat.shake, 0.1)
        }
      }
      if (t > T.pull) {
        from()
        if (spec.body !== 'moto') go('sit', 'Sitting_Enter', 1.29 / T.sit)
        else go(v.down ? 'lift' : 'mount', 'Idle_Loop')
      }
      break
    }
    case 'sit': {
      // Back to the seat, then down on its edge with the head under the roof before it goes in.
      const [ex, ez] = spots.edge
      const k = ramp(t, 0.12, T.sit)
      const yaw = start.yaw + wrap(OUT - start.yaw) * ramp(t, 0, 0.3)
      place(mix(start.x, ex + HIPS_BACK, k), mix(start.z, ez, ramp(t, 0, 0.35)), yaw)
      boarding.y = mix(boarding.y, v.y + seatY - LIFT, ramp(t, 0.25, T.sit))
      boarding.lean = 0.45 * ramp(t, 0.1, 0.3) * (1 - ramp(t, 0.5, T.sit))
      if (t > T.sit) go('swing', 'Driving_Loop')
      break
    }
    case 'swing':
    case 'swingOut': {
      const inwards = boarding.phase === 'swing'
      const time = inwards ? T.swing : T.swingOut
      const k = inwards ? ramp(t, 0, time) : 1 - ramp(t, 0, time)
      const yaw = OUT * (1 - k)
      const hx = mix(spots.edge[0], spots.hips[0], k)
      const hz = mix(spots.edge[1], spots.hips[1], k)
      place(hx + Math.sin(yaw) * HIPS_BACK, hz + Math.cos(yaw) * HIPS_BACK, yaw)
      boarding.y = v.y + seatY - LIFT
      tuck(spots.tuck * Math.sin(Math.PI * Math.min(1, k * 1.05)), ramp(k, 0, 0.4))
      if (t <= time) break
      if (inwards) {
        takeSeat()
        v.doorTarget = 0
        go('close')
      } else {
        from()
        go('stand', 'Sitting_Exit', 1 / T.stand)
      }
      break
    }
    case 'close':
      seated()
      if (t > T.close) {
        v.hold = false
        go('driving')
      }
      break
    case 'driving':
      seated()
      break
    case 'exitOpen': {
      seated()
      if (t < dt * 1.5) {
        // A wall against the door: out through the other side, or behind the car.
        const [bx, bz] = spots.doorway
        if (probe.blocked(...toWorld(0, bz, car), ...toWorld(bx + 0.35, bz, car))) {
          const other = !probe.blocked(...toWorld(0, bz, car), ...toWorld(-bx - 0.35, bz, car))
          place(...(other ? ([-bx, bz] as const) : ([0, -spec.collider.halfExtents[2] - 0.7] as const)), -OUT)
          v.occupant = 'none'
          boarding.onFoot = true
          letGo()
          break
        }
      }
      v.doorTarget = 1
      if (spec.open || t > T.exitOpen) {
        v.occupant = 'none'
        boarding.onFoot = true
        go('swingOut', 'Driving_Loop')
      }
      break
    }
    case 'stand': {
      const k = ramp(t, 0.1, T.stand)
      place(mix(spots.edge[0] + HIPS_BACK, spots.doorway[0], k), mix(spots.edge[1], spots.doorway[1], k), OUT)
      boarding.y = mix(v.y + seatY - LIFT, boarding.y, ramp(t, 0, T.stand * 0.6))
      boarding.lean = 0.3 * Math.sin(Math.PI * Math.min(1, t / T.stand))
      if (t > T.stand) {
        from()
        go('leave', 'Walk_Loop', 1.3)
      }
      break
    }
    case 'leave': {
      // Out of the doorway backwards along the car, pushing the door shut.
      const k = ramp(t, 0, T.leave)
      place(mix(start.x, spots.handle[0] + 0.1, k), mix(start.z, spots.handle[1], k), start.yaw + (Math.PI * 0.95 - start.yaw) * ramp(t, 0, T.leave * 0.6))
      if (t > T.leave * 0.55) v.doorTarget = 0
      if (t > T.leave) letGo()
      break
    }
    case 'lift': {
      // The motorbike is on its side: both hands on the bars and up with it.
      place(mix(start.x, spots.handle[0] + 0.12, ramp(t, 0, 0.25)), mix(start.z, spots.handle[1] + 0.12, ramp(t, 0, 0.25)), start.yaw + wrap(-OUT - start.yaw) * ramp(t, 0, 0.25))
      v.lift = ramp(t, 0.25, T.lift)
      boarding.lean = 0.95 * ramp(t, 0, 0.25) * (1 - v.lift * 0.85)
      const m = spec.moto!
      for (const [name, z, side] of [['armL', m.grip[2], 1], ['armR', seatZ - 0.35, 0.6]] as const) {
        world(boarding.holds[name].at, m.grip[0] * side, mix(0.42, m.grip[1] * (side === 1 ? 1 : 0.8), v.lift), z)
        boarding.holds[name].weight = ramp(t, 0.05, 0.25)
      }
      if (t > T.lift) {
        v.lift = 1
        from()
        go('mount', 'Idle_Loop')
      }
      break
    }
    case 'mount':
    case 'dismount': {
      const on = boarding.phase === 'mount'
      if (!on && boarding.onFoot === false) {
        v.occupant = 'none'
        boarding.onFoot = true
        boarding.clip = 'Driving_Loop'
        boarding.restart = true
        start.x = spots.handle[0]
        start.z = spots.handle[1]
        start.yaw = 0
      }
      const time = on ? T.mount : T.dismount
      const k = on ? t / time : 1 - t / time
      const m = spec.moto!
      const over = ramp(k, 0.3, 0.95)
      place(mix(start.x, seatX, over), mix(start.z, seatZ, ramp(k, 0, 0.6)), start.yaw + wrap(0 - start.yaw) * ramp(k, 0, 0.35))
      boarding.y = mix(boarding.y, v.y + seatY - LIFT, ramp(k, 0.35, 1)) + 0.05 * Math.sin(Math.PI * over)
      boarding.clip = k > 0.45 ? 'Driving_Loop' : 'Idle_Loop'
      boarding.lean = 0.35 * Math.sin(Math.PI * Math.min(1, k))
      for (const [name, side] of [['armL', 1], ['armR', -1]] as const) {
        world(boarding.holds[name].at, side * m.grip[0], m.grip[1], m.grip[2])
        boarding.holds[name].weight = side === 1 ? ramp(k, 0.1, 0.35) : ramp(k, 0.4, 0.8)
      }
      // The right leg goes over the tail of the seat; the left foot stays down until the end.
      const L = boarding.holds.legL
      world(L.at, mix(m.peg[0] + 0.16, m.peg[0], ramp(k, 0.75, 1)), mix(0.1, m.peg[1] + 0.08, ramp(k, 0.75, 1)), m.peg[2])
      L.weight = ramp(k, 0.35, 0.6)
      const R = boarding.holds.legR
      const swing = ramp(k, 0.3, 0.8)
      world(R.at, mix(spots.handle[0], -m.peg[0], swing), mix(0.1, m.peg[1] + 0.08, ramp(k, 0.75, 1)) + 1.02 * Math.sin(Math.PI * Math.min(1, swing)) ** 0.8, mix(seatZ, m.peg[2], ramp(k, 0.6, 1)) - 0.55 * Math.sin(Math.PI * swing))
      R.weight = ramp(k, 0.28, 0.4)
      if (t <= time) break
      if (on) {
        takeSeat()
        v.hold = false
        go('driving')
      } else letGo()
      break
    }
  }
}

/** Pulls the player out at once (arrested in the car, or thrown off a motorbike): no animation. */
export function forceOut(thrown = false): void {
  const v = boarding.carId === null ? undefined : fleet.live.get(boarding.carId)
  if (v) {
    v.occupant = 'none'
    v.role = 'parked'
    v.hold = false
    v.doorTarget = 0
    if (!thrown) {
      const [sx, sz] = toWorld(...boardingSpots(v.spec).handle, frameOf(v))
      drive.exitTo = { x: sx, y: v.flood.draft > AFLOAT ? v.y + 0.25 : Math.max(0, v.y - 0.05), z: sz }
    }
  }
  drive.driving = false
  abandon(v)
}

