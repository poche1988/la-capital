import { useCast, type HeroId } from '../player/cast'
import { combat } from '../combat/combat'
import { tools } from '../combat/tools'
import { fly } from '../fly/fly'
import { starsFor, wanted } from '../police/wanted'
import { playerRig } from '../player/rig'
import { boarding } from '../vehicle/fleet'
import { drive } from '../vehicle/vehicleStore'
import { bankReady, pickTake, speak, VOICES } from './bank'

/** What the player says, and when: things that just happened to them, never a commentary. */
export type Remark = 'meStart' | 'meFight' | 'meWin' | 'meHurt' | 'meDown' | 'mePaint' | 'meCar' | 'meCop' | 'meThanks' | 'meHi' | 'meRival' | 'meCrash' | 'meDrive'
/** Chance of saying it at all, and seconds before saying the same kind of thing again. */
export const REMARKS: Readonly<Record<Remark, readonly [chance: number, again: number]>> = {
  meStart: [1, 1e9], meFight: [0.8, 14], meWin: [0.7, 8], meHurt: [0.45, 9], meDown: [1, 5], mePaint: [0.8, 30], meCar: [1, 6], meCop: [1, 40],
  meThanks: [1, 20], meHi: [0.6, 35], meRival: [0.6, 30], meCrash: [0.5, 12], meDrive: [0.6, 90],
}
/** Seconds of silence between two lines. */
const BREATH = 1.6
export const letterOf = (id: HeroId): 'L' | 'K' => (id === 'logo' ? 'L' : 'K')

const again = new Map<Remark, number>()
let until = 0
const clock = (): number => performance.now() / 1000

/** Says it if it is time to; `roll` 0…1. */
export function remark(what: Remark, now = clock(), roll = Math.random()): boolean {
  const [chance, wait] = REMARKS[what]
  if (now < until || (again.get(what) ?? 0) > now) return false
  // Not this time: nor on the next frame.
  if (roll >= chance) {
    again.set(what, now + wait * 0.4)
    return false
  }
  const group = what + letterOf(useCast.getState().id)
  const seconds = speak(group, { at: null, v: 0.95, take: pickTake(group, VOICES[group]?.length ?? 1) })
  if (!seconds) return false
  until = now + seconds + BREATH
  again.set(what, now + seconds + wait)
  return true
}

const seen = { hurt: 99, down: false, won: 0, allies: 0, stars: 0, stealing: false, foe: false, paint: 0, wheel: 0, people: 0, ready: 0 }
/** Once a frame: notices what changed since the last one. */
export function stepPlayerVoice(dt: number): void {
  if (!bankReady() || !useCast.getState().chosen) return
  const P = combat.player
  const stars = starsFor(wanted.heat)
  const stealing = boarding.victim.active
  const down = P.downT >= 0
  if (down) {
    if (!seen.down) remark('meDown')
  } else {
    seen.ready += dt
    if (seen.ready > 1.5 && seen.ready - dt <= 1.5) remark('meStart')
    if (stealing && !seen.stealing) remark('meCar')
    if (stars > 0 && seen.stars === 0) remark('meCop')
    if (combat.allies > seen.allies) remark('meThanks')
    if (combat.felled > seen.won) remark('meWin')
    if (P.hurtT < seen.hurt && P.hurtT < 0.3) remark('meHurt')
    if (combat.foe !== null && !seen.foe) remark('meFight')
    seen.paint = tools.painting ? seen.paint + dt : 0
    if (seen.paint > 1.6) remark('mePaint')
    seen.wheel = drive.driving && Math.abs(drive.car.speed) > 14 ? seen.wheel + dt : 0
    if (seen.wheel > 7) remark('meDrive')
    seen.people += dt
    if (seen.people > 0.5) {
      seen.people = 0
      greet()
    }
  }
  Object.assign(seen, { hurt: P.hurtT, down, won: combat.felled, allies: combat.allies, stars, stealing, foe: combat.foe !== null })
}

/** One of their own goes past, or one of the others. */
function greet(): void {
  if (drive.driving || fly.on || combat.foe || starsFor(wanted.heat) > 0) return
  const { x, z } = playerRig.position
  const mine = useCast.getState().id === 'logo' ? 'fiebre' : 'guerreros'
  const who = combat.nearby.find((p) => p.club && Math.hypot(p.x - x, p.z - z) < 4.5 && !combat.removed.has(p.id))
  if (who) remark(who.club === mine ? 'meHi' : 'meRival')
}
