import { combat } from '../combat/combat'
import { gun } from '../combat/gun'
import { fly } from '../fly/fly'
import { inPark } from '../realWorld/parkRules'
import { dangerAt } from '../realWorld/barrios'
import { planted } from '../social/gatherings'
import { playerRig } from '../player/rig'
import { nightUniform } from '../timeOfDay'
import { fleet } from '../vehicle/fleet'
import { drive } from '../vehicle/vehicleStore'
import { chatting, inTalk, stepChats } from './chats'
import { sfx } from './sfx'
import { shout } from './voices'

/** What the place sounds like, 0…1 each. Soundscape.tsx turns it into volume. */
export const surroundings = { busy: 0, stadium: 0, park: 0, party: 0, grass: false }

/** The two grounds (x, z). */
const GROUNDS = [[-2750, 900], [-4000, -3700]] as const
const EVERY = 0.35
const clock = { t: 0, seller: 12, last: '', near: new Map<string, number>() }

/** A number that is always the same for the same person. */
export const voiceOf = (id: string): number => {
  let h = 7
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return Math.abs(h)
}

/** Who talks like the street: the lads, supporters, whoever is after your phone, and nearly everybody in a settlement. */
export const rough = (p: { readonly id: string; readonly x: number; readonly z: number; readonly club?: unknown; readonly barra?: boolean; readonly thug?: boolean }): boolean =>
  !!p.club || !!p.barra || !!p.thug || (dangerAt(p.x, p.z) > 0.8 && voiceOf(p.id) % 5 !== 0)

/** Whether there is asphalt under (x, z): only asked in the parks, where the rest is grass. */
function onStreet(x: number, z: number): boolean {
  for (const s of fleet.streets?.streets ?? []) {
    for (let i = 1; i < s.xs.length; i++) {
      const [ax, az] = [s.xs[i - 1]!, s.zs[i - 1]!]
      const [dx, dz] = [s.xs[i]! - ax, s.zs[i]! - az]
      const k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)))
      if (Math.hypot(ax + dx * k - x, az + dz * k - z) < s.width / 2 + 0.8) return true
    }
  }
  return false
}

/** The people in the street: they chat as one goes by, say hello, sell things and jump out of the way of cars. */
export function stepStreetVoices(dt: number): void {
  // Fights, guns and cars in the way end any conversation.
  const quiet = !fly.on && playerRig.position.y < 12 && !gun.drawn && !combat.foe && !combat.actors.some((a) => a.armed) && Math.abs(drive.car.speed) * (drive.driving ? 1 : 0) < 9
  stepChats(dt, quiet ? combat.nearby.filter((p) => !combat.removed.has(p.id)) : [], rough, quiet)
  clock.t += dt
  clock.seller -= dt
  if (clock.t < EVERY) return
  clock.t = 0
  const { x, z } = playerRig.position
  const up = fly.on || playerRig.position.y > 12
  const people = up ? [] : combat.nearby.filter((p) => !combat.removed.has(p.id))
  const park = inPark(x, z)
  const danger = dangerAt(x, z)
  const close = people.filter((p) => Math.hypot(p.x - x, p.z - z) < 28).length
  surroundings.busy = up ? 0 : Math.min(1, close / 14) * (1 - 0.5 * nightUniform.value)
  surroundings.stadium = Math.max(...GROUNDS.map(([gx, gz]) => Math.max(0, 1 - Math.hypot(x - gx, z - gz) / 420)))
  surroundings.park = up ? 0 : park ? 0.8 : planted.park.length && close > 3 ? 0.3 : 0
  surroundings.party = up || danger < 0.8 ? 0 : 0.35 + 0.65 * nightUniform.value

  surroundings.grass = park && !onStreet(x, z)

  const speed = Math.abs(drive.car.speed)
  if (drive.driving && speed > 7) {
    // Too close for comfort.
    const [sin, cos] = [Math.sin(drive.car.yaw), Math.cos(drive.car.yaw)]
    for (const p of people) {
      const [dx, dz] = [p.x - drive.car.x, p.z - drive.car.z]
      const along = (dx * sin + dz * cos) * Math.sign(drive.car.speed)
      const side = Math.abs(dx * cos - dz * sin)
      if (along < -2 || along > 7 || side > 2.6) continue
      if (shout('near', p, voiceOf(p.id), { female: p.female, rough: rough(p), reach: 30 }) && Math.random() < 0.25) sfx.scream(p, !!p.female, 0.5)
      return
    }
    return
  }
  if (drive.driving || !people.length || gun.drawn) return
  const who = people[Math.floor(Math.random() * people.length)]!
  const d = Math.hypot(who.x - x, who.z - z)
  if (clock.seller <= 0 && d > 6 && d < 24 && (park || close > 8)) {
    clock.seller = 25 + Math.random() * 40
    shout('seller', who, voiceOf(who.id), { female: who.female, rough: false, v: 0.9, reach: 32 })
  } else if (who.club && !who.barra && d < 12 && Math.random() < 0.3) shout(who.club === 'fiebre' ? 'red' : 'blue', who, voiceOf(who.id), { female: who.female, rough: true })
  else if (d < 3.5 && !inTalk(who.id) && Math.random() < 0.3) shout('hello', who, voiceOf(who.id), { female: who.female, rough: rough(who), v: 0.7 })
  else if (d < 13 && !chatting()) shout('talk', who, voiceOf(who.id), { female: who.female, rough: rough(who), v: 0.6, reach: 11 })
}
