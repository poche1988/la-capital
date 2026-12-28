import { floorAt as bridgeFloor } from '../realWorld/bridgeData'
import { gaitRate } from '../player/gait'
import { tooDeep } from '../realWorld/waterField'
import { swim } from '../player/swim'
import { BULLET, bulletHit, FIRE, harm } from '../vehicle/condition'
import { blastAt, felt, newestBlast } from './blasts'
import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useEffect, useRef } from 'react'
import { Vector3 } from 'three'
import { CITIZENS, lookOf } from '../people/looks'
import { TOPPLE } from '../people/sidestep'
import { RISE_TIME, useCastHumans, useCitizens, type Human } from '../player/humans'
import { playerRig } from '../player/rig'
import { aloft } from '../fly/fly'
import { drive } from '../vehicle/vehicleStore'
import { applyHolds, boarding, fleet, playerCar, type LiveVehicle } from '../vehicle/fleet'
import { GANG_GUN, stepGang } from '../vehicle/gang'
import { spill, throwRider, velocityOf } from '../vehicle/moto'
import { AT_ONCE, footwork, newBrawler, stepBrawler, type Brawler } from './brawler'
import { tools } from './tools'
import { calls, CALL_EVERY, comeAtOnce, defenders, patience, SHOUT_AFTER } from '../social/defend'
import { comeRunning, helpers, pickFoe, RALLY_AFTER, RALLY_EVERY, standBy, threatens } from '../social/allies'
import { coloursOf, useCast } from '../player/cast'
import { KIT } from '../player/clubKit'
import { BLOCKED, defend, isCut, MOVES, type MoveName } from './moves'
import { guardPose, kickPose } from './poses'
import { spawnBlood, spawnStain } from './bloodPool'
import {
  carContact,
  combat,
  COP_MAX_HEALTH,
  hurtPlayer,
  impactVelocity,
  inFront,
  PUNCH_CONE,
  blowDamage,
  PED_MAX_HEALTH,
  pickBrawl,
  reactsByFighting,
  RESPAWN_AFTER,
  useCombatHud,
  type Club,
  type NearbyPed,
} from './combat'
import { ALARM_RANGE, bulletDamage, gun, GUN_RANGE, hitPerson, POLICE_GUN, policeDraw, THUG_GUN, THUG_MAX_HEALTH, thugAim, useGunHud, type Marksman, type Shot } from './gun'
import { spawnImpact, spawnShot } from './gunfirePool'
import { createRagdoll, type Ragdoll } from './ragdoll'
import { commitCrime, starsFor, wanted } from '../police/wanted'
import { falloff, sfx } from '../audio/sfx'
import { rough, voiceOf } from '../audio/streetVoices'
import { shout, type Words } from '../audio/voices'
import { FIGHT_IDLE } from '../people/stance'

/** Skinned rigs for pedestrians that left the crowd: fighters, runners and bodies on the ground. */
const ACTORS = 10
const FLEE_SPEED = 5.6
const WALK_SPEED = 1.3
const GROUND_Y = 0.07
const SURFACE_Y = 0.085
/** Seconds between checks for a new fight, and how close to the player it must start (so it can be seen). */
const BRAWL_EVERY = 4
const BRAWL_RADIUS = 45

/** Modelled thugs and officers on the street at once (three patrols of two). */
const THUGS = 3
const COPS = 6
/** Robbers knocked off their motorbikes (two pairs). */
const CHORROS = 4
/** Seconds on the ground, at least, before those who can get up. */
const WAKE_MIN = 2.2
const barrel = new Vector3()
type Mode = 'hurt' | 'fight' | 'flee' | 'walkoff' | 'down' | 'held' | 'rise'

interface Actor {
  readonly id: string
  readonly human: Human
  readonly scale: number
  readonly club: Club | null
  readonly female: boolean
  x: number
  z: number
  yaw: number
  health: number
  mode: Mode
  t: number
  target: 'player' | Actor | null
  /** Who hit them last (decides whom to fight or flee from). */
  attacker: 'player' | Actor | null
  threatX: number
  threatZ: number
  readonly brawl: Brawler
  hitClip: string
  /** Seconds a blow leaves them reeling. */
  reel: number
  slideX: number
  slideZ: number
  ragdoll: Ragdoll | null
  pooled: boolean
  lastCarHit: number
  acquired: number
  /** A police officer: tougher, never runs, always goes for the player. */
  cop: boolean
  /** Carries a gun and answers with it; officers only draw it when it is called for (`drawn`). */
  readonly armed: boolean
  readonly weapon: Marksman | null
  drawn: boolean
  /** Seconds until the next shot, seconds since the last one, and whether the player is in sight. */
  shootIn: number
  recoil: number
  sight: boolean
  /** One of the player's own, here to help; and somebody an ally drew away from the player, whom they go back to. */
  ally: boolean
  grudge: boolean
  /** On the ground: when they get up (Infinity: they do not). */
  wake: number
}

type Target = { kind: 'walker'; ped: NearbyPed; x: number; z: number } | { kind: 'rider'; vehicle: LiveVehicle; seat: number; x: number; z: number; head: number } | { kind: 'actor'; actor: Actor; x: number; z: number }

let spawnSerial = 0

/** A bullet in a vehicle: dearer bodywork, a burst tyre, or the petrol cap. */
function shootCar(v: LiveVehicle, hit: ReturnType<typeof bulletHit>, byPlayer: boolean): void {
  if (hit === 'cap') {
    harm(v.condition, v.condition.health - FIRE + 1, byPlayer)
    v.condition.fuse = Math.min(v.condition.fuse, 0.35)
  }
  else if (hit === 'body') harm(v.condition, BULLET, byPlayer)
  else if (!v.condition.flat[hit.tyre]) {
    v.condition.flat[hit.tyre] = true
    sfx.puncture(falloff(Math.hypot(v.x - playerRig.position.x, v.z - playerRig.position.z)))
  }
}
const head = new Vector3()

function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a))
}

function turnTowards(a: Actor, yaw: number, dt: number, rate = 12): void {
  a.yaw += wrap(yaw - a.yaw) * (1 - Math.exp(-rate * dt))
}

/**
 * Street fights, run-overs and knockouts. Pedestrians stay cheap instanced walkers until something happens to them;
 * then one of a few skinned rigs takes their place, reacts (fights back, calls their mates, runs) and, when knocked
 * out, falls as a Rapier ragdoll and stays on the ground for a while.
 */
export function StreetFights() {
  const { world, rapier } = useRapier()
  const humans = useCitizens(ACTORS)
  const thugs = useCastHumans('thug', THUGS)
  const officers = useCastHumans('cop', COPS)
  const chorros = useCastHumans('chorro', CHORROS)
  const menace = useRef(0)
  const lastPlayer = useRef({ x: 0, z: 0 })
  const slots = useRef<(Actor | null)[]>(Array.from({ length: ACTORS }, () => null))
  /** Seconds of painting they have put up with, since the last of it, and until they can call for more people. */
  const turf = useRef({ seen: 0, idle: 9, call: 0 })
  /** Seconds somebody has been after the player, and until more of their own can come. */
  const rally = useRef({ t: 0, call: 0 })
  const brawlClock = useRef(0)
  const blast = useRef(newestBlast())
  const hud = useRef({ health: 100, banner: '', note: '' })

  useEffect(() => {
    humans.forEach((h) => h.hide())
    thugs.forEach((h) => h.hide())
    officers.forEach((h) => h.hide())
    chorros.forEach((h) => h.hide())
    const current = slots.current
    return () => {
      current.forEach((a) => a?.ragdoll?.dispose())
      current.fill(null)
      combat.removed.clear()
    }
  }, [humans, thugs, officers, chorros])

  useFrame((_, delta) => {
    // A good blow holds everybody still for an instant.
    const dt = Math.min(delta, 0.05) * (combat.freeze > 0 ? 0.1 : 1)
    const now = performance.now()
    const P = combat.player
    const px = playerRig.position.x
    const pz = playerRig.position.z
    const flags = rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_SENSORS

    /** People fight where the player is: on the street, or up on the same bridge. */
    const base = (x: number, z: number): number => bridgeFloor(x, z, playerRig.position.y)
    const floorAt = (x: number, z: number): number => {
      const from = base(x, z) + 3
      const hit = world.castRay(new rapier.Ray({ x, y: from, z }, { x: 0, y: -1, z: 0 }), from + 3, true, flags | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC)
      // Roads, footways and paint are drawn up to ~8 cm above the ground collider.
      return Math.max(hit ? from - hit.timeOfImpact : 0, SURFACE_Y)
    }
    const blocked = (x: number, z: number, dx: number, dz: number, dist: number): boolean => {
      const len = Math.hypot(dx, dz)
      if (len < 1e-4) return false
      const hit = world.castRay(new rapier.Ray({ x, y: 0.9 + base(x, z), z }, { x: dx / len, y: 0, z: dz / len }), dist + 0.3, true, flags)
      return hit !== null
    }
    const step = (a: Actor, dx: number, dz: number, speed: number): boolean => {
      const len = Math.hypot(dx, dz)
      if (len < 1e-4) return true
      const d = speed * dt
      // Nobody but the player goes for a swim.
      if (tooDeep(a.x + (dx / len) * 0.8, a.z + (dz / len) * 0.8, 0.8) && !tooDeep(a.x, a.z, 0.8)) return false
      if (blocked(a.x, a.z, dx, dz, d)) return false
      a.x += (dx / len) * d
      a.z += (dz / len) * d
      return true
    }

    const release = (a: Actor, returnIn: number): void => {
      a.ragdoll?.dispose()
      a.human.hide()
      const i = slots.current.indexOf(a)
      if (i >= 0) slots.current[i] = null
      if (a.id.startsWith('spawn-')) combat.removed.delete(a.id)
      else combat.removed.set(a.id, now + returnIn * 1000)
      disengage(a)
    }
    /** Whoever was fighting `a` loses interest, or goes back to the player if that is whom they came for. */
    const disengage = (a: Actor): void => {
      for (const o of slots.current) {
        if (!o || o.target !== a) continue
        if (o.grudge && P.downT < 0 && o.mode !== 'down') Object.assign(o, { target: 'player', grudge: false })
        else calm(o)
      }
    }
    const says = (words: Words, a: Actor, chance = 1): void => {
      if (Math.random() < chance) shout(words, a, voiceOf(a.id), { female: a.female, rough: !a.cop && (a.armed || rough(a)), reach: 26 })
    }
    const calm = (a: Actor): void => {
      if (a.mode === 'down' || a.mode === 'held' || a.mode === 'rise') return
      a.mode = 'walkoff'
      a.t = 0
      a.target = null
      a.brawl.t = -1
    }

    const acquire = (ped: NearbyPed, cop = false, chorro?: number): Actor | null => {
      let free = slots.current.indexOf(null)
      if (free < 0) {
        // Recycle the oldest body on the ground, then the oldest pedestrian walking away.
        const busy = slots.current.filter((a): a is Actor => !!a)
        const old =
          busy.filter((a) => (a.mode === 'down' ? a.t > 3 : a.mode === 'walkoff')).sort((a, b) => a.acquired - b.acquired)[0] ??
          // Somebody coming off a vehicle cannot vanish: whoever is furthest away makes room.
          (ped.id.startsWith('spawn-') ? busy.filter((a) => a.mode !== 'held').sort((a, b) => Math.hypot(b.x - px, b.z - pz) - Math.hypot(a.x - px, a.z - pz))[0] : undefined)
        if (!old) return null
        release(old, old.mode === 'down' ? RESPAWN_AFTER : 20)
        free = slots.current.indexOf(null)
      }
      const idle = (h: Human): boolean => !slots.current.some((a) => a?.human === h)
      // Out of modelled figures, an officer is a pedestrian in a navy shirt, and unarmed like one.
      const figure = chorro !== undefined ? chorros.find((h, i) => i % 2 === chorro && idle(h)) : cop ? officers.find(idle) : ped.thug ? thugs.find(idle) : undefined
      const human = figure ?? humans[free]!
      figure?.wield(false)
      const look = ped.look ?? lookOf(ped.id, { female: ped.female, top: ped.shirt, plain: cop })
      human.be(look)
      human.model.position.set(ped.x, GROUND_Y, ped.z)
      human.model.rotation.set(0, ped.heading, 0)
      human.model.scale.set(ped.build ?? 1, 1, ped.build ?? 1).multiplyScalar(ped.scale)
      human.model.visible = true
      human.pose('Walk_Loop', ped.phase)
      const a: Actor = {
        id: ped.id,
        human,
        scale: ped.scale,
        club: ped.club,
        female: !figure && CITIZENS[look.who]!.female,
        x: ped.x,
        z: ped.z,
        yaw: ped.heading,
        health: cop ? COP_MAX_HEALTH : figure ? THUG_MAX_HEALTH : ped.barra ? PED_MAX_HEALTH + 12 : PED_MAX_HEALTH,
        mode: 'walkoff',
        t: 0,
        target: null,
        attacker: null,
        threatX: px,
        threatZ: pz,
        brawl: newBrawler(cop ? 0.92 : figure ? 0.75 : ped.barra ? 0.7 + Math.random() * 0.2 : ped.club ? 0.45 + Math.random() * 0.3 : 0.1 + Math.random() * 0.4, Math.random() < 0.5 ? 1 : -1),
        hitClip: 'Hit_Chest',
        reel: 0.45,
        slideX: 0,
        slideZ: 0,
        ragdoll: null,
        pooled: false,
        lastCarHit: 0,
        acquired: now,
        cop,
        armed: figure !== undefined,
        weapon: figure ? (cop ? POLICE_GUN : THUG_GUN) : null,
        drawn: figure !== undefined && !cop,
        shootIn: 0.7 + Math.random() * 0.5,
        recoil: 9,
        sight: false,
        ally: false,
        grudge: false,
        wake: Infinity,
      }
      slots.current[free] = a
      combat.removed.set(ped.id, Infinity)
      return a
    }

    const targets = (): Exclude<Target, { kind: 'rider' }>[] => {
      const out: Exclude<Target, { kind: 'rider' }>[] = []
      for (const a of slots.current) if (a && a.mode !== 'down' && a.mode !== 'held') out.push({ kind: 'actor', actor: a, x: a.x, z: a.z })
      for (const ped of combat.nearby) if (!combat.removed.has(ped.id)) out.push({ kind: 'walker', ped, x: ped.x, z: ped.z })
      return out
    }
    /** People on motorbikes, who can be shot off them. */
    const ridersNow = (): Extract<Target, { kind: 'rider' }>[] => {
      const out: Extract<Target, { kind: 'rider' }>[] = []
      for (const v of fleet.live.values()) {
        if (!v.spec.moto || v.occupant !== 'npc') continue
        for (const seat of v.gang?.passenger ? [0, 1] : [0]) {
          const h = v.riders[seat]
          if (!h) continue
          h.bone('DEF-head', head)
          out.push({ kind: 'rider', vehicle: v, seat, x: head.x, z: head.z, head: head.y + 0.1 })
        }
      }
      return out
    }
    const asActor = (t: Exclude<Target, { kind: 'rider' }>): Actor | null => (t.kind === 'actor' ? t.actor : acquire(t.ped))

    const knockDown = (a: Actor, v: { x: number; y: number; z: number }, posed = false): void => {
      // Whoever comes off a vehicle keeps the pose and place they had on it.
      if (!posed) {
        a.human.model.position.set(a.x, GROUND_Y, a.z)
        a.human.model.rotation.set(0, a.yaw, 0)
      }
      const spin = { x: (Math.random() - 0.5) * 9, y: (Math.random() - 0.5) * 4, z: (Math.random() - 0.5) * 9 }
      a.ragdoll = createRagdoll(world, rapier, a.human.model, v, spin)
      if (!a.ragdoll) a.human.animate('Death01', 0, 1, true)
      a.mode = 'down'
      a.t = 0
      // With health left they get up after a while; otherwise that was it.
      a.wake = a.health > 0 ? WAKE_MIN + Math.random() * 1.6 : Infinity
      a.pooled = false
      a.brawl.t = -1
      disengage(a)
    }

    /** A shot or a blow to somebody on a motorbike: the driver takes the bike down, the passenger just falls off. */
    const hitRider = (t: Extract<Target, { kind: 'rider' }>, damage: number, nx: number, nz: number, bullet: boolean): void => {
      const v = t.vehicle
      const u = velocityOf(v)
      const y = t.head - 0.35
      spawnBlood(t.x, y, t.z, nx, nz, 14, 2.4, floorAt(t.x, t.z))
      commitCrime(bullet ? 'shooting' : 'punch')
      const launch = { x: u.x + nx * 1.6, z: u.z + nz * 1.6, harm: damage, byPlayer: true }
      if (t.seat === 1) {
        throwRider(v, 1, launch)
        if (v.gang) Object.assign(v.gang, { passenger: false, shots: 0, fleeing: true })
      } else spill(v, launch, u, (Math.random() - 0.5) * 2)
      sfx.fall(falloff(Math.hypot(t.x - px, t.z - pz)))
    }

    const strike = (t: Exclude<Target, { kind: 'rider' }>, damage: number, fromX: number, fromZ: number, attacker: 'player' | Actor | null, launch?: { x: number; y: number; z: number }, bullet = false, heavy = false, blade = false): Actor | null => {
      const a = asActor(t)
      if (!a || a.mode === 'down') return null
      const dx = a.x - fromX
      const dz = a.z - fromZ
      const d = Math.hypot(dx, dz) || 1
      const nx = dx / d
      const nz = dz / d
      const floor = floorAt(a.x, a.z)
      const loud = falloff(Math.hypot(a.x - px, a.z - pz))
      if (!launch && !bullet && !heavy && !blade && a.mode === 'fight' && a.brawl.plan === 'guard' && Math.abs(wrap(Math.atan2(-nx, -nz) - a.yaw)) < 1.2) {
        // Taken on the forearms.
        a.health = Math.max(1, a.health - damage * BLOCKED)
        if (loud > 0.05) sfx.block(false)
        step(a, nx, nz, 1.6)
        return a
      }
      a.health -= damage
      if (blade) sfx.blade(true)
      else if (!launch) sfx.punch(Math.min(1, damage / 16), loud)
      if (!launch && a.health <= 0) sfx.fall(loud)
      spawnBlood(a.x, floor + (launch ? 1.0 : blade ? 1.2 : 1.45) * a.scale, a.z, nx, nz, launch ? 28 : blade ? 18 : bullet ? 14 : 7, launch ? 4.8 : 2.2, floor)
      a.attacker = attacker
      if (attacker === 'player' && a.health <= 0) combat.felled++
      if (attacker === 'player') commitCrime(bullet ? (a.cop ? 'copShooting' : 'shooting') : a.cop ? 'copHit' : blade ? 'stabbing' : launch ? 'runover' : a.health <= 0 ? 'knockout' : 'punch')
      // Busy with whoever stands by the player.
      if (attacker && attacker !== 'player' && attacker.ally && a.target === 'player' && a.health > 0 && Math.random() < 0.75) Object.assign(a, { target: attacker, grudge: true })
      if ((bullet || blade) && a.health <= 0) sfx.scream(a, a.female)
      else if (attacker === 'player' && !launch && a.health > 0) says('hey', a, 0.3)
      if (launch || heavy || a.health <= 0) {
        knockDown(a, launch ?? (heavy ? { x: nx * 4.8, y: 2.5, z: nz * 4.8 } : { x: nx * 3.4, y: 1.8, z: nz * 3.4 }))
        combat.shake = Math.max(combat.shake, launch ? 0.3 : 0.15)
        return a
      }
      if (a.mode !== 'fight') a.target = null
      a.mode = 'hurt'
      a.t = 0
      a.reel = 0.45
      Object.assign(a.brawl, { plan: 'back', left: 0.35, t: -1, blows: 0 })
      a.hitClip = Math.random() < 0.5 ? 'Hit_Head' : 'Hit_Chest'
      a.slideX = nx
      a.slideZ = nz
      a.yaw = Math.atan2(-nx, -nz)
      a.human.animate(a.hitClip, 0, 1, true)
      return a
    }

    /** A blow at the player: it lands, or they stop it, turn it aside or are no longer there. */
    const hitPlayer = (a: Actor, move: MoveName, damage: number): void => {
      const [dx, dz] = [px - a.x, pz - a.z]
      const d = Math.hypot(dx, dz) || 1
      const out = defend({ guard: P.guardT, dodge: P.dodgeT }, wrap(Math.atan2(-dx, -dz) - P.facing), MOVES[move].heavy)
      if (out === 'dodged') return
      if (out === 'parried') {
        sfx.block(true)
        combat.freeze = 0.09
        combat.shake = Math.max(combat.shake, 0.06)
        Object.assign(a, { mode: 'hurt', t: 0, reel: 0.95, hitClip: 'Hit_Head', slideX: -dx / d, slideZ: -dz / d })
        Object.assign(a.brawl, { plan: 'back', left: 0.5, t: -1, blows: 0 })
        a.human.animate('Hit_Head', 0, 1, true)
        return
      }
      if (out === 'blocked') {
        P.health = Math.max(1, P.health - damage * BLOCKED)
        P.knock.x += (dx / d) * 1.2
        P.knock.z += (dz / d) * 1.2
        combat.shake = Math.max(combat.shake, 0.05)
        sfx.block(false)
        return
      }
      hurtPlayer(damage)
      P.punchT = -1
      const force = MOVES[move].heavy ? 6 : 2.4
      P.knock.x += (dx / d) * force
      P.knock.z += (dz / d) * force
      combat.freeze = 0.05
      sfx.punch(MOVES[move].heavy ? 0.9 : 0.5)
      const floor = floorAt(px, pz)
      spawnBlood(px, floor + 1.45, pz, dx / d, dz / d, 5, 2, floor)
    }

    /** Two people of a club come running to where the player is, out of sight if possible and with nothing in between. */
    const comeOver = (club: Club, start: 'fight' | 'ally'): void => {
      const from = Math.random() * Math.PI * 2
      for (let k = 0, put = 0; k < 16 && put < 2; k++) {
        const yaw = P.facing + Math.PI + (k < 8 ? (from % 1.6) - 0.8 : from) + k * 0.4
        const d = 15 + (k % 3) * 3
        const [dx, dz] = [Math.sin(yaw), Math.cos(yaw)]
        const y = playerRig.position.y + 0.9
        if (tooDeep(px + dx * d, pz + dz * d) || world.castRay(new rapier.Ray({ x: px + dx * 0.6, y, z: pz + dz * 0.6 }, { x: dx, y: 0, z: dz }), d, true, flags | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, playerRig.body ?? undefined)) continue
        put++
        combat.spawns.push({ x: px + dx * d, z: pz + dz * d, yaw: yaw + Math.PI, shirt: KIT[club][put === 1 ? 'shirt' : 'hood'], cop: false, club, start, vx: 0, vz: 0 })
      }
    }

    const fightersOnPlayer = (): number => slots.current.filter((a) => a && a.mode !== 'down' && a.target === 'player').length

    // ---- The player's punch ----
    P.moveT += dt
    if (P.punchT >= 0) {
      const thrown = P.move ?? 'jab'
      const move = MOVES[thrown]
      const before = P.punchT
      P.punchT += dt
      if (before < move.impact && P.punchT >= move.impact) {
        let best: Exclude<Target, { kind: 'rider' }> | null = null
        let bestD = Infinity
        for (const t of targets()) {
          if (!inFront(px, pz, P.facing, t.x, t.z, move.range, PUNCH_CONE)) continue
          const d = Math.hypot(t.x - px, t.z - pz)
          if (d < bestD) [best, bestD] = [t, d]
        }
        const victim = best ? strike(best, blowDamage(thrown, Math.random()), px, pz, 'player', undefined, false, move.heavy, isCut(thrown)) : null
        if (victim) {
          combat.shake = Math.max(combat.shake, move.heavy ? 0.2 : 0.08)
          combat.freeze = move.heavy ? 0.11 : 0.055
          // The victim's mates join in; some bystanders run.
          let fled = 0
          for (const t of targets()) {
            const d = Math.hypot(t.x - victim.x, t.z - victim.z)
            const other = t.kind === 'actor' ? t.actor : null
            if (other === victim || (other && other.mode !== 'walkoff')) continue
            const club = t.kind === 'actor' ? t.actor.club : t.ped.club
            if (victim.club && club === victim.club && d < 10 && fightersOnPlayer() < 3) {
              const mate = asActor(t)
              if (mate) Object.assign(mate, { mode: 'fight', target: 'player', t: 0 })
            } else if (!club && d < 9 && fled < 2 && Math.random() < (isCut(thrown) ? 0.9 : 0.35) && slots.current.filter((s) => !s).length > 2) {
              const runner = asActor(t)
              if (runner) Object.assign(runner, { mode: 'flee', t: 0, threatX: px, threatZ: pz })
              fled++
            }
          }
        }
      }
      if (P.punchT > move.time) P.punchT = -1
    }

    // ---- Explosions ----
    blast.current = felt(blast.current, (b) => {
      for (const t of targets()) {
        const k = blastAt(b, t.x, playerRig.position.y > 2 ? b.y : 0.9, t.z)
        if (k <= 0) continue
        const d = Math.hypot(t.x - b.x, t.z - b.z) || 1
        strike(t, 30 + k * 190, b.x, b.z, b.byPlayer ? 'player' : null, { x: ((t.x - b.x) / d) * (3 + 9 * k), y: 3 + 5 * k, z: ((t.z - b.z) / d) * (3 + 9 * k) })
      }
      const k = blastAt(b, px, playerRig.position.y + 0.9, pz)
      if (k <= 0 || P.fall) return
      if (boarding.phase !== 'none') hurtPlayer(k * 45)
      else if (k > 0.2 && !swim.on) {
        const d = Math.hypot(px - b.x, pz - b.z) || 1
        P.fall = { vx: ((px - b.x) / d) * (3 + 8 * k), vy: 3 + 4 * k, vz: ((pz - b.z) / d) * (3 + 8 * k), from: null, harm: k * 135, stand: null }
      } else hurtPlayer(k * 135)
    })

    // ---- Shots ----
    /** First thing a bullet meets: a wall or car, or a person. */
    const trace = (s: Shot): { t: number; person: Target | null; head: boolean } => {
      const solid = world.castRayAndGetNormal(new rapier.Ray(s, { x: s.dx, y: s.dy, z: s.dz }), GUN_RANGE, true, flags, undefined, undefined, playerRig.body ?? undefined)
      let t = solid?.timeOfImpact ?? GUN_RANGE
      let person: Target | null = null
      let onHead = false
      for (const p of targets()) {
        const hit = hitPerson(s, p.x, p.z, GROUND_Y, p.kind === 'actor' ? p.actor.scale : p.ped.scale)
        if (hit && hit.t < t) [t, person, onHead] = [hit.t, p, hit.head]
      }
      // The bike's box is as wide as its handlebars, so whoever sits on it is met a little behind its surface.
      for (const p of ridersNow()) {
        const hit = hitPerson(s, p.x, p.z, p.head - 1.62, 1, 0.32)
        if (hit && hit.t < t + (person ? 0 : 0.4)) [t, person, onHead] = [hit.t, p, hit.head]
      }
      if (solid && !person) {
        const metal = solid.collider.parent()?.isKinematic() ?? false
        const at = { x: s.x + s.dx * t, y: s.y + s.dy * t, z: s.z + s.dz * t }
        const v = fleet.handles.get(solid.collider.handle)
        if (v && !v.down) {
          const [ox, oz] = [at.x - v.x, at.z - v.z]
          const [sin, cos] = [Math.sin(v.car.yaw), Math.cos(v.car.yaw)]
          shootCar(v, bulletHit(v.spec, ox * cos - oz * sin, at.y - v.y, ox * sin + oz * cos), true)
        }
        spawnImpact(at.x, at.y, at.z, solid.normal.x, solid.normal.y, solid.normal.z, metal)
        sfx.ricochet(falloff(Math.hypot(at.x - px, at.z - pz)), metal)
      }
      return { t, person, head: onHead }
    }
    for (const s of gun.shots) {
      const { t, person, head } = trace(s)
      spawnShot(gun.muzzle.x, gun.muzzle.y, gun.muzzle.z, s.x + s.dx * t, s.y + s.dy * t, s.z + s.dz * t)
      if (combat.nearby.length || combat.actors.length) commitCrime('gunfire')
      if (person?.kind === 'rider') {
        const flat = Math.hypot(s.dx, s.dz) || 1
        hitRider(person, bulletDamage(head, Math.random()), s.dx / flat, s.dz / flat, true)
        useGunHud.setState((h) => ({ hit: h.hit + 1 }))
      } else if (person) {
        const victim = strike(person, bulletDamage(head, Math.random()), px, pz, 'player', undefined, true)
        if (victim) useGunHud.setState((h) => ({ hit: h.hit + 1 }))
      }
      // Armed thugs answer; the rest of the street runs.
      let fled = 0
      for (const p of targets()) {
        if (Math.hypot(p.x - px, p.z - pz) > ALARM_RANGE) continue
        const other = p.kind === 'actor' ? p.actor : null
        if (other ? other.armed && other.mode === 'walkoff' : p.kind === 'walker' && p.ped.thug) {
          const thug = asActor(p)
          if (thug) Object.assign(thug, thug.armed ? { mode: 'fight', target: 'player', t: 0 } : { mode: 'flee', t: 0, threatX: px, threatZ: pz })
        } else if ((!other || (other.mode === 'walkoff' && !other.cop && !other.ally)) && fled < 4 && slots.current.filter((a) => !a).length > 2) {
          const runner = asActor(p)
          if (runner) {
            Object.assign(runner, { mode: 'flee', t: 0, threatX: px, threatZ: pz })
            if (Math.random() < 0.4) sfx.scream(runner, runner.female, 0.6)
            else says('flee', runner)
          }
          fled++
        }
      }
    }
    const alarmed = gun.shots.length > 0
    gun.shots.length = 0

    // ---- Robbers on motorbikes ----
    for (const v of fleet.live.values()) {
      const g = v.gang
      if (!g || v.occupant !== 'npc') continue
      const dx = px - v.x
      const dz = pz - v.z
      const distance = Math.hypot(dx, dz)
      const bearing = wrap(Math.atan2(dx, dz) - v.car.yaw)
      const chest = playerRig.position.y + 1.2
      const from = { x: v.x, y: v.y + 1.6, z: v.z }
      const seen = distance < 40 && playerRig.position.y < 22 && world.castRay(new rapier.Ray(from, { x: dx / distance, y: (chest - from.y) / distance, z: dz / distance }), distance, true, flags | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, playerRig.body ?? undefined) === null
      const provoked = alarmed || (gun.drawn && gun.aiming && inFront(px, pz, gun.yaw, v.x, v.z, 24, 0.12))
      const { cruise, fire } = stepGang(g, { distance, bearing, seen, provoked, playerDown: P.downT >= 0 || P.fall !== null }, dt)
      v.cruise = cruise
      if (distance < 14 && !g.fleeing && !drive.driving && Math.random() < dt * 0.8) shout('rob', v, voiceOf(String(v.id)), { female: false, rough: true, reach: 34 })
      const k = 1 - Math.exp(-7 * dt)
      g.aimYaw += ((g.shots > 0 ? Math.max(-1.9, Math.min(1.9, bearing)) : 0) - g.aimYaw) * k
      g.aimPitch += ((g.shots > 0 ? Math.atan2(from.y - chest, distance) : 0) - g.aimPitch) * k
      if (!fire) continue
      const speed = drive.driving ? Math.abs(drive.car.speed) : Math.hypot(px - lastPlayer.current.x, pz - lastPlayer.current.z) / dt
      const hit = Math.random() < GANG_GUN.aim * thugAim(distance, speed) * (drive.driving ? 0.6 : 1)
      const wide = hit ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random())
      const on = hit ? 1 : 1.7
      v.riders[1]?.muzzle(barrel)
      spawnShot(barrel.x, barrel.y, barrel.z, from.x + dx * on + (dz / distance) * wide, chest + (hit ? 0 : 0.2), from.z + dz * on - (dx / distance) * wide)
      sfx.gunshot(falloff(distance) * 0.9 + 0.08, v)
      if (!hit) continue
      hurtPlayer(GANG_GUN.damage[0] + Math.random() * (GANG_GUN.damage[1] - GANG_GUN.damage[0]))
      sfx.hurt()
      const floor = floorAt(px, pz)
      spawnBlood(px, floor + 1.3, pz, dx / distance, dz / distance, 9, 2.6, floor)
    }
    // Holding the sights on a thug is a provocation too.
    if (gun.drawn && gun.aiming) {
      const facing = targets().find((p) => (p.kind === 'walker' ? p.ped.thug : p.actor.armed && p.actor.mode === 'walkoff') && inFront(px, pz, gun.yaw, p.x, p.z, 16, 0.09))
      menace.current = facing ? menace.current + dt : 0
      if (facing && menace.current > 0.8) {
        menace.current = 0
        const thug = asActor(facing)
        if (thug) Object.assign(thug, { mode: 'fight', target: 'player', t: 0 })
      }
    } else menace.current = 0

    // ---- Health ----
    P.hurtT += dt
    if (P.downT < 0 && P.hurtT > 5 && P.health < 100) P.health = Math.min(100, P.health + 4 * dt)
    if (P.downT >= 0) for (const a of slots.current) if (a && a.target === 'player') calm(a)

    // ---- Run-overs ----
    const car = drive.car
    if (drive.driving && Math.abs(car.speed) > 1.2) {
      for (const t of targets()) {
        if (carContact(car, t.x, t.z, car.halfWidth, car.halfLength) === null) continue
        if (t.kind === 'actor' && now - t.actor.lastCarHit < 800) continue
        if (Math.abs(car.speed) > 3.5) {
          const a = strike(t, Math.abs(car.speed) * 4.6, car.x, car.z, 'player', impactVelocity(car.yaw, car.speed, (Math.random() - 0.5) * 2.5))
          if (a) {
            a.lastCarHit = now
            drive.bump *= 0.84
            sfx.runOver(car.speed, a)
            if (Math.random() < 0.7) sfx.scream(a, a.female)
          }
        } else {
          const a = strike(t, 6, car.x, car.z, 'player')
          if (a) a.lastCarHit = now
        }
      }
    }

    // ---- Rival fans (and now and then two hotheads) start fights near the player ----
    brawlClock.current += dt
    if (brawlClock.current > BRAWL_EVERY) {
      brawlClock.current = 0
      if (slots.current.filter((s) => !s).length >= 3) {
        const free = combat.nearby.filter((p) => !combat.removed.has(p.id))
        const pair = pickBrawl(free, px, pz, BRAWL_RADIUS, Math.random())
        if (pair) {
          const A = acquire(pair[0])
          const B = A ? acquire(pair[1]) : null
          if (A && B) {
            Object.assign(A, { mode: 'fight', target: B, t: 0 })
            Object.assign(B, { mode: 'fight', target: A, t: 0 })
          } else if (A) calm(A)
        }
      }
    }

    // ---- People the player ran into ----
    for (const b of combat.bumped.splice(0)) {
      const ped = combat.nearby.find((p) => p.id === b.id)
      if (!ped || combat.removed.has(b.id)) continue
      const a = acquire(ped)
      if (!a) break
      const [nx, nz] = [b.vx / b.speed, b.vz / b.speed]
      a.attacker = 'player'
      sfx.punch(0.25, 0.7)
      if (b.speed > TOPPLE) {
        knockDown(a, { x: b.vx * 0.55, y: 0.9, z: b.vz * 0.55 })
        combat.shake = Math.max(combat.shake, 0.08)
      } else {
        // They lose their footing for a step or two, facing whoever did it.
        Object.assign(a, { mode: 'hurt', t: 0, reel: 0.6, hitClip: 'Hit_Chest', slideX: nx, slideZ: nz })
        a.human.animate('Hit_Chest', 0, 1, true)
      }
      says('hey', a, 0.8)
    }

    // ---- The lads of a corner who saw the wrong shirt ----
    for (const id of combat.riled.splice(0)) {
      const ped = combat.nearby.find((p) => p.id === id)
      if (!ped || combat.removed.has(id) || fightersOnPlayer() >= (combat.trespass ? comeAtOnce(combat.trespass.guard) : 3)) continue
      const a = acquire(ped)
      if (!a) break
      Object.assign(a, { mode: 'fight', target: 'player', t: 0 })
    }

    // ---- Somebody is painting the wrong colours on their walls ----
    const T = combat.trespass
    const W = turf.current
    W.call -= dt
    W.idle = T ? 0 : W.idle + dt
    if (W.idle > 4) W.seen = 0
    if (T && P.downT < 0) {
      const before = W.seen
      W.seen += dt
      const voice = (who: { x: number; z: number; id: string }): boolean => shout(Math.random() < 0.5 ? 'paint' : T.club === 'fiebre' ? 'redBad' : 'blueBad', who, voiceOf(who.id), { female: false, rough: true, reach: 45 })
      const room = comeAtOnce(T.guard) - fightersOnPlayer()
      // Those who had walked off come back as well.
      const back = slots.current.filter((a): a is Actor => !!a && a.mode === 'walkoff' && a.health > 12)
      const around = [...back, ...combat.nearby.filter((p) => !combat.removed.has(p.id))]
      if (before < SHOUT_AFTER && W.seen >= SHOUT_AFTER) {
        const first = defenders(around, T, px, pz, 1)[0]
        if (first) voice(first)
        combat.note = { text: T.guard > 0 ? 'Estás pintando al lado de su cancha: no te van a dejar' : `Zona ${T.club === 'fiebre' ? 'leprosa' : 'canalla'}: si te ven pintando, se pudre`, until: now + 3200 }
      }
      if (W.seen > patience(T.guard)) {
        let sent = 0
        for (const who of defenders(around, T, px, pz, room)) {
          const a = 'human' in who ? who : acquire(who)
          if (!a) break
          Object.assign(a, { mode: 'fight', target: 'player', t: 0 })
          if (sent++ === 0) voice(a)
        }
        if (!sent && room > 1 && calls(T.guard) && W.call <= 0) {
          W.call = CALL_EVERY
          comeOver(T.club, 'fight')
        }
      }
    }
    combat.trespass = null

    // ---- The player's own lads step in when somebody goes for the player ----
    const mine = coloursOf(useCast.getState().id, false)!
    const foes = P.downT >= 0 ? [] : slots.current.filter((a): a is Actor => !!a && !a.ally && a.mode !== 'down' && a.mode !== 'held' && a.mode !== 'rise' && a.mode !== 'flee' && (a.target === 'player' || a.grudge) && threatens(a, mine) && Math.hypot(a.x - px, a.z - pz) < 32)
    const R = rally.current
    R.call -= dt
    R.t = foes.length ? R.t + dt : 0
    // Nobody left to fight: they stay around as whoever they were.
    if (!foes.length) for (const a of slots.current) if (a?.ally && a.mode === 'walkoff') a.ally = false
    if (foes.length) {
      const busy = (f: Actor): number => slots.current.filter((o) => o?.ally && o.target === f).length
      const send = (a: Actor): void => {
        a.ally = true
        if (a.mode === 'walkoff') Object.assign(a, { mode: 'fight', target: pickFoe(foes, a, busy), t: 0 })
      }
      for (const a of slots.current) {
        if (!a?.ally) continue
        // Whoever runs away is let go: the player comes first.
        if (a.mode === 'fight' && a.target instanceof Object && a.target.mode === 'flee') calm(a)
        if (a.mode === 'walkoff' && a.health > 12) send(a)
      }
      const room = standBy(mine, px, pz) - slots.current.filter((a) => a?.ally && a.mode !== 'down').length
      if (R.t > RALLY_AFTER && room > 0) {
        const around = [...slots.current.filter((a): a is Actor => !!a && !a.ally && a.mode === 'walkoff' && a.health > 12), ...combat.nearby.filter((p) => !combat.removed.has(p.id))]
        let sent = 0
        for (const who of helpers(around, mine, px, pz, room)) {
          const a = 'human' in who ? who : acquire(who)
          if (!a) break
          a.drawn = false
          send(a)
          combat.allies++
          if (sent++ === 0) says(foes[0]!.cop ? 'allyCop' : mine === 'fiebre' ? 'allyRed' : 'allyBlue', a)
        }
        if (sent) combat.note = { text: mine === 'fiebre' ? 'Los leprosos te bancan' : 'Los canallas te bancan', until: now + 3000 }
        else if (R.call <= 0 && comeRunning(mine, px, pz)) {
          R.call = RALLY_EVERY
          comeOver(mine, 'ally')
        }
      }
    }

    // ---- People put on the street by cars and patrols ----
    while (combat.spawns.length) {
      const s = combat.spawns.shift()!
      const a = acquire({ id: 'spawn-' + ++spawnSerial, x: s.x, z: s.z, heading: s.yaw, phase: 0, scale: s.from ? 0.91 : 0.95 + Math.random() * 0.1, shirt: s.shirt, look: s.from?.look() ?? undefined, club: s.club ?? null, barra: s.club !== undefined }, s.cop, s.chorro)
      if (!a) continue
      if (s.from) a.human.mimic(s.from)
      if (s.start === 'thrown') {
        a.health -= s.harm ?? 0
        if (s.byPlayer) a.attacker = 'player'
        knockDown(a, { x: s.vx, y: s.vy ?? 1, z: s.vz }, s.from !== undefined)
      } else if (s.start === 'held') Object.assign(a, { mode: 'held', attacker: 'player' })
      else if (s.start === 'ally') {
        const foe = slots.current.find((o) => o && !o.ally && o.mode === 'fight' && o.target === 'player' && threatens(o, s.club!))
        combat.allies++
        Object.assign(a, foe ? { ally: true, mode: 'fight', target: foe } : { ally: true })
        says(foe?.cop ? 'allyCop' : s.club === 'fiebre' ? 'allyRed' : 'allyBlue', a)
      } else Object.assign(a, { mode: 'fight', target: 'player' })
      if (s.start === 'fight' && !s.club) says(s.cop ? 'police' : 'fight', a)
    }

    // ---- Actors ----
    for (const a of slots.current) {
      if (!a) continue
      const h = a.human
      const toPlayer = Math.hypot(a.x - px, a.z - pz)
      a.t += dt
      if (a.mode === 'held') {
        // In the player's hands, out of the car and onto the street (boardingLogic.ts).
        const V = boarding.victim
        applyHolds(h, V.holds)
        h.model.position.set(V.x, V.y, V.z)
        h.model.rotation.set(0, V.yaw, 0)
        h.animate(V.clip, dt, V.rate)
        a.x = V.x
        a.z = V.z
        a.yaw = V.yaw
        if (V.throw) {
          a.health -= 8
          knockDown(a, V.throw, true)
          V.active = false
          V.throw = null
        }
        continue
      }
      if (a.mode === 'rise') {
        h.model.position.set(a.x, GROUND_Y, a.z)
        h.model.rotation.set(0, a.yaw, 0)
        h.rising(dt)
        if (a.t > RISE_TIME) {
          says(a.id.startsWith('spawn-') ? 'robbed' : 'hey', a, a.attacker === 'player' ? 0.6 : 0)
          const back = (a.attacker === 'player' || (a.cop && toPlayer < 25)) && !drive.driving && !aloft() && P.downT < 0 && (a.cop || a.armed || Math.random() < 0.25)
          Object.assign(a, back ? { mode: 'fight', target: 'player', t: 0, shootIn: 0.6 } : { mode: 'flee', t: 0, threatX: px, threatZ: pz })
        }
        continue
      }
      if (a.mode === 'down') {
        if (a.ragdoll) {
          a.ragdoll.update(dt)
          const hip = a.ragdoll.hips()
          a.x = hip.x
          a.z = hip.z
        } else h.animate('Death01', dt)
        if (a.t > a.wake && (a.ragdoll?.settled() !== false || a.t > a.wake + 2)) {
          Object.assign(a, h.lying())
          h.rise()
          a.ragdoll?.dispose()
          a.ragdoll = null
          a.mode = 'rise'
          a.t = 0
          h.model.scale.setScalar(a.scale)
          h.model.position.set(a.x, GROUND_Y, a.z)
          h.model.rotation.set(0, a.yaw, 0)
          h.rising(0)
          continue
        }
        if (a.wake === Infinity && !a.pooled && a.t > 1.2 && (a.t > 4 || a.ragdoll?.settled() !== false)) {
          a.pooled = true
          spawnStain(a.x, floorAt(a.x, a.z), a.z, 1.0 + Math.random() * 0.6, 3.5)
        }
        if (a.t > 40 || toPlayer > 120) release(a, RESPAWN_AFTER)
        continue
      }

      if (a.mode === 'hurt') {
        const push = Math.max(0, 1 - a.t / 0.4) * 2.2
        step(a, a.slideX, a.slideZ, push)
        h.animate(a.hitClip, dt, 1.1)
        if (a.t > a.reel) {
          const attacker = a.attacker
          // Beaten up, only the hard ones stay.
          const enough = a.health < 13 && !a.cop && Math.random() > a.brawl.nerve
          if (a.target && !enough) a.mode = 'fight'
          else if (enough) Object.assign(a, { mode: 'flee', target: null, threatX: a.x - a.slideX, threatZ: a.z - a.slideZ })
          else if (attacker && (attacker === 'player' ? !drive.driving && !aloft() : attacker.mode !== 'down') && (a.cop || a.armed || reactsByFighting(a.club, Math.random()))) {
            Object.assign(a, { mode: 'fight', target: attacker })
          } else {
            const from = attacker === 'player' || !attacker ? { x: px, z: pz } : { x: attacker.x, z: attacker.z }
            Object.assign(a, { mode: 'flee', threatX: from.x, threatZ: from.z })
          }
          a.t = 0
        }
      } else if (a.mode === 'fight') {
        const target = a.target
        let tx = px
        let tz = pz
        if (target === 'player') {
          // With two stars or more the officers keep firing at the car while it is near.
          const shootsCar = a.cop && a.armed && drive.driving && starsFor(wanted.heat) >= 2 && Math.hypot(px - a.x, pz - a.z) < 32
          if (P.downT >= 0 || aloft() || (drive.driving && !shootsCar)) calm(a)
        } else if (!target || target.mode === 'down' || !slots.current.includes(target)) calm(a)
        else [tx, tz] = [target.x, target.z]
        if (a.mode === 'fight') {
          const dx = tx - a.x
          const dz = tz - a.z
          const dist = Math.hypot(dx, dz)
          turnTowards(a, Math.atan2(dx, dz), dt)
          h.aim(0, 0)
          // Hand to hand with somebody else: the gun goes away.
          if (a.armed && target !== 'player') h.wield(false)
          if (a.cop && a.armed && target === 'player' && policeDraw(starsFor(wanted.heat), gun.drawn || tools.held === 'knife')) a.drawn = true
          if (a.weapon && a.drawn && target === 'player') {
            const { range, every, aim, damage } = a.weapon
            // Gun out: close in until the player is in range and in sight, then stand and shoot.
            h.wield(true)
            a.recoil += dt
            a.shootIn -= dt
            const chest = playerRig.position.y + 1.2
            if (a.shootIn <= 0) {
              const reach = Math.hypot(dx, chest - 1.45, dz)
              const wall = world.castRay(new rapier.Ray({ x: a.x, y: 1.45 + base(a.x, a.z), z: a.z }, { x: dx / reach, y: (chest - 1.45 - base(a.x, a.z)) / reach, z: dz / reach }), reach, true, flags, undefined, undefined, playerRig.body ?? undefined)
              // The car the player sits in is what they shoot at, not cover.
              const open = wall === null || (drive.driving && fleet.handles.get(wall.collider.handle) === playerCar())
              a.sight = open && dist < range * 1.6
              a.shootIn = 0.25
              if (a.sight && a.t > 0.7) {
                a.shootIn = every * (0.8 + Math.random() * 0.7)
                a.recoil = 0
                const hit = Math.random() < aim * thugAim(dist, Math.hypot(px - lastPlayer.current.x, pz - lastPlayer.current.z) / dt)
                const wide = hit ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.8)
                h.muzzle(barrel)
                // A miss flies past; the trail simply carries on behind the player.
                const on = hit ? 1 : 1.8
                spawnShot(barrel.x, barrel.y, barrel.z, a.x + dx * on + (dz / dist) * wide, chest + (hit ? 0 : 0.2), a.z + dz * on - (dx / dist) * wide)
                sfx.gunshot(falloff(dist) * 0.9 + 0.08, a, a.cop)
                const car = drive.driving ? playerCar() : null
                if (car) {
                  // The bodywork takes most of it.
                  const wild = Math.random()
                  shootCar(car, wild < 0.12 ? { tyre: Math.floor(Math.random() * 4) } : 'body', false)
                  if (hit && wild > 0.72) hurtPlayer(damage[0] * 0.8)
                } else if (hit) {
                  hurtPlayer(damage[0] + Math.random() * (damage[1] - damage[0]))
                  sfx.hurt()
                  const floor = floorAt(px, pz)
                  spawnBlood(px, floor + 1.3, pz, dx / dist, dz / dist, 9, 2.6, floor)
                }
              }
            }
            const closing = dist > range || !a.sight
            const moved = closing && step(a, dx, dz, 2.6)
            h.aim(0, Math.atan2(1.45 - chest, dist))
            h.animate(moved ? 'Jog_Fwd_Loop' : FIGHT_IDLE, dt, moved ? gaitRate('Jog_Fwd_Loop', 2.6, a.scale) : 1, false, a.recoil < 0.35 ? { name: 'Pistol_Shoot', rate: 1.6, restart: a.recoil === 0 } : { name: 'Pistol_Aim_Neutral' })
            if (a.recoil === 0) a.recoil = 1e-3
            if (dist > 55) calm(a)
          } else {
            // Fists: brawler.ts decides, this carries it out.
            const b = a.brawl
            const rush = slots.current.filter((o) => o && o !== a && o.mode === 'fight' && o.target === target && (target !== 'player' || !o.drawn) && (o.brawl.plan === 'close' || o.brawl.plan === 'strike')).length
            const threatened =
              target === 'player'
                ? P.punchT >= 0 && P.punchT < MOVES[P.move ?? 'jab'].impact && inFront(px, pz, P.facing, a.x, a.z, 2.3, 0.8)
                : !!target && target.target === a && target.brawl.t >= 0 && target.brawl.t < MOVES[target.brawl.move].impact
            const before = b.t
            const thrown = stepBrawler(b, { dist, threatened, turn: rush < AT_ONCE }, Math.random, dt) === 'throw'
            const { ahead: walk, aside } = footwork(b, dist)
            // Whoever comes to help comes running.
            const ahead = a.ally && dist > 6 ? FLEE_SPEED : walk
            const [ux, uz] = [dx / (dist || 1), dz / (dist || 1)]
            const pace = Math.hypot(ahead, aside)
            const moved = pace > 0.15 && step(a, ux * ahead + uz * aside, uz * ahead - ux * aside, pace)
            if (b.t >= 0) {
              const move = MOVES[b.move]
              // A shade slower than the player's, so they can be read.
              const t = b.t / 1.12
              if (thrown && toPlayer < 14) sfx.swing()
              if (thrown) says(a.cop ? 'police' : 'fight', a, 0.25)
              if (move.heavy) {
                kickPose(h, h.model, t, move)
                h.animate(FIGHT_IDLE, dt)
              } else h.animate(b.move === 'cross' ? 'Punch_Cross' : 'Punch_Jab', dt, (b.move === 'cross' ? 1 : 0.83) / (move.time * 1.12), thrown)
              const landing = move.impact * 1.12
              if (before < landing && before >= 0 && b.t >= landing && inFront(a.x, a.z, a.yaw, tx, tz, move.range, 0.9)) {
                const scale = move.heavy ? 0.65 : a.cop ? 0.75 : 0.5
                const damage = blowDamage(b.move, Math.random()) * scale
                if (target === 'player') hitPlayer(a, b.move, damage)
                else if (target) strike({ kind: 'actor', actor: target, x: target.x, z: target.z }, damage * 1.3, a.x, a.z, a, undefined, false, move.heavy)
              }
            } else {
              const run = moved && ahead > 2.4
              guardPose(h, h.model, run ? 0 : b.plan === 'guard' ? 1 : dist < 5 ? 0.5 : 0)
              const gait = run ? (ahead > 5 ? 'Sprint_Loop' : 'Jog_Fwd_Loop') : moved ? 'Walk_Loop' : FIGHT_IDLE
              h.animate(gait, dt, gaitRate(gait, pace, a.scale) * (ahead < -.2 ? -1 : 1))
            }
            if (dist > 40) calm(a)
          }
        }
      } else if (a.mode === 'flee') {
        const dx = a.x - a.threatX
        const dz = a.z - a.threatZ
        turnTowards(a, Math.atan2(dx, dz), dt, 8)
        const moved = step(a, Math.sin(a.yaw), Math.cos(a.yaw), FLEE_SPEED)
        if (!moved) a.yaw += Math.PI / 2
        h.animate(moved ? 'Sprint_Loop' : 'Idle_Loop', dt, moved ? gaitRate('Sprint_Loop', FLEE_SPEED, a.scale) : 1)
        if (a.t > 7) calm(a)
      } else {
        const moved = step(a, Math.sin(a.yaw), Math.cos(a.yaw), WALK_SPEED)
        if (!moved) a.yaw += Math.PI / 2
        h.aim(0, 0)
        if (a.armed && a.t > 1.5) {
          h.wield(false)
          if (a.cop) a.drawn = false
        }
        h.animate(moved ? 'Walk_Loop' : 'Idle_Loop', dt, moved ? gaitRate('Walk_Loop', WALK_SPEED, a.scale) : 1)
        if (toPlayer > 40 || a.t > 25) {
          release(a, 20)
          continue
        }
      }
      h.model.position.set(a.x, GROUND_Y, a.z)
      h.model.rotation.set(0, a.yaw, 0)
    }

    combat.copsNear = slots.current.filter((a) => a && a.cop && a.mode !== 'down' && Math.hypot(a.x - px, a.z - pz) < 40).length
    let foe: typeof combat.foe = null
    for (const a of slots.current) {
      if (!a || a.target !== 'player' || a.drawn || (a.mode !== 'fight' && a.mode !== 'hurt')) continue
      const dist = Math.hypot(a.x - px, a.z - pz)
      if (!foe || dist < foe.dist) foe = { x: a.x, z: a.z, dist }
    }
    combat.foe = foe
    combat.actors = slots.current.filter((a): a is Actor => !!a && a.mode !== 'down' && a.mode !== 'held')
    combat.downed = slots.current.filter((a): a is Actor => !!a && a.mode === 'down').map((a) => ({ x: a.x, z: a.z }))

    // ---- HUD (only on change) ----
    const health = Math.round(P.health)
    const banner = now < combat.banner.until ? combat.banner.text : ''
    const note = now < combat.note.until ? combat.note.text : ''
    if (health !== hud.current.health || banner !== hud.current.banner || note !== hud.current.note) {
      hud.current = { health, banner, note }
      useCombatHud.setState(hud.current)
    }
    combat.shake = Math.max(0, combat.shake - dt)
    combat.freeze = Math.max(0, combat.freeze - Math.min(delta, 0.05))
    lastPlayer.current.x = px
    lastPlayer.current.z = pz
  })

  return (
    <>
      {[...humans, ...thugs, ...officers, ...chorros].map((h) => (
        <primitive key={h.model.uuid} object={h.model} />
      ))}
    </>
  )
}
