import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useEffect, useRef } from 'react'
import { Vector3 } from 'three'
import { useCastHumans, useHumans, type Human } from '../player/humans'
import { playerRig } from '../player/rig'
import { drive } from '../vehicle/vehicleStore'
import { spawnBlood, spawnStain } from './bloodPool'
import {
  carContact,
  combat,
  COP_MAX_HEALTH,
  hurtPlayer,
  impactVelocity,
  inFront,
  PUNCH_CONE,
  PUNCH_IMPACT,
  PUNCH_RANGE,
  PUNCH_TIME,
  punchDamage,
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

/** Skinned rigs for pedestrians that left the crowd: fighters, runners and bodies on the ground. */
const ACTORS = 8
const FIGHT_SPEED = 3.6
const FLEE_SPEED = 5.6
const WALK_SPEED = 1.3
const REACH = 1.05
const NPC_PUNCH_IMPACT = 0.22
const NPC_PUNCH_TIME = 0.62
const GROUND_Y = 0.07
const SURFACE_Y = 0.085
/** Seconds between checks for a new fight, and how close to the player it must start (so it can be seen). */
const BRAWL_EVERY = 4
const BRAWL_RADIUS = 45

/** Modelled thugs and officers on the street at once (three patrols of two). */
const THUGS = 3
const COPS = 6
const barrel = new Vector3()
type Mode = 'hurt' | 'fight' | 'flee' | 'walkoff' | 'down'

interface Actor {
  readonly id: string
  readonly human: Human
  readonly scale: number
  readonly club: Club | null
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
  cooldown: number
  punchT: number
  punchSide: number
  hitClip: string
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
}

type Target = { kind: 'walker'; ped: NearbyPed; x: number; z: number } | { kind: 'actor'; actor: Actor; x: number; z: number }

let spawnSerial = 0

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
  const humans = useHumans(ACTORS, true)
  const women = useHumans(ACTORS, true, true)
  const thugs = useCastHumans('thug', THUGS)
  const officers = useCastHumans('cop', COPS)
  const menace = useRef(0)
  const lastPlayer = useRef({ x: 0, z: 0 })
  const slots = useRef<(Actor | null)[]>(Array.from({ length: ACTORS }, () => null))
  const brawlClock = useRef(0)
  const hud = useRef({ health: 100, banner: '' })

  useEffect(() => {
    women.forEach(h => h.hide())
    humans.forEach((h) => h.hide())
    thugs.forEach((h) => h.hide())
    officers.forEach((h) => h.hide())
    const current = slots.current
    return () => {
      current.forEach((a) => a?.ragdoll?.dispose())
      current.fill(null)
      combat.removed.clear()
    }
  }, [humans, women, thugs, officers])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    const now = performance.now()
    const P = combat.player
    const px = playerRig.position.x
    const pz = playerRig.position.z
    const flags = rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_SENSORS

    const floorAt = (x: number, z: number): number => {
      const hit = world.castRay(new rapier.Ray({ x, y: 3, z }, { x: 0, y: -1, z: 0 }), 6, true, flags | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC)
      // Roads, footways and paint are drawn up to ~8 cm above the ground collider.
      return Math.max(hit ? 3 - hit.timeOfImpact : 0, SURFACE_Y)
    }
    const blocked = (x: number, z: number, dx: number, dz: number, dist: number): boolean => {
      const len = Math.hypot(dx, dz)
      if (len < 1e-4) return false
      const hit = world.castRay(new rapier.Ray({ x, y: 0.9, z }, { x: dx / len, y: 0, z: dz / len }), dist + 0.3, true, flags)
      return hit !== null
    }
    const step = (a: Actor, dx: number, dz: number, speed: number): boolean => {
      const len = Math.hypot(dx, dz)
      if (len < 1e-4) return true
      const d = speed * dt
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
      // Anyone fighting this actor loses interest.
      for (const o of slots.current) if (o && o.target === a) calm(o)
    }
    const calm = (a: Actor): void => {
      if (a.mode === 'down') return
      a.mode = 'walkoff'
      a.t = 0
      a.target = null
      a.punchT = -1
    }

    const acquire = (ped: NearbyPed, cop = false): Actor | null => {
      let free = slots.current.indexOf(null)
      if (free < 0) {
        // Recycle the oldest body on the ground, then the oldest pedestrian walking away.
        const old = [...slots.current]
          .filter((a): a is Actor => !!a && (a.mode === 'down' ? a.t > 3 : a.mode === 'walkoff'))
          .sort((a, b) => a.acquired - b.acquired)[0]
        if (!old) return null
        release(old, old.mode === 'down' ? RESPAWN_AFTER : 20)
        free = slots.current.indexOf(null)
      }
      const idle = (h: Human): boolean => !slots.current.some((a) => a?.human === h)
      // Out of modelled figures, an officer is a pedestrian in a navy shirt, and unarmed like one.
      const figure = cop ? officers.find(idle) : ped.thug ? thugs.find(idle) : undefined
      const human = figure ?? (ped.female ? women : humans)[free]!
      figure?.wield(false)
      human.dress(ped.shirt)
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
        x: ped.x,
        z: ped.z,
        yaw: ped.heading,
        health: cop ? COP_MAX_HEALTH : figure ? THUG_MAX_HEALTH : PED_MAX_HEALTH,
        mode: 'walkoff',
        t: 0,
        target: null,
        attacker: null,
        threatX: px,
        threatZ: pz,
        cooldown: 0.4,
        punchT: -1,
        punchSide: 0,
        hitClip: 'Hit_Chest',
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
      }
      slots.current[free] = a
      combat.removed.set(ped.id, Infinity)
      return a
    }

    const targets = (): Target[] => {
      const out: Target[] = []
      for (const a of slots.current) if (a && a.mode !== 'down') out.push({ kind: 'actor', actor: a, x: a.x, z: a.z })
      for (const ped of combat.nearby) if (!combat.removed.has(ped.id)) out.push({ kind: 'walker', ped, x: ped.x, z: ped.z })
      return out
    }
    const asActor = (t: Target): Actor | null => (t.kind === 'actor' ? t.actor : acquire(t.ped))

    const knockDown = (a: Actor, v: { x: number; y: number; z: number }): void => {
      a.human.model.position.set(a.x, GROUND_Y, a.z)
      a.human.model.rotation.set(0, a.yaw, 0)
      const spin = { x: (Math.random() - 0.5) * 9, y: (Math.random() - 0.5) * 4, z: (Math.random() - 0.5) * 9 }
      a.ragdoll = createRagdoll(world, rapier, a.human.model, v, spin)
      if (!a.ragdoll) a.human.animate('Death01', 0, 1, true)
      a.mode = 'down'
      a.t = 0
      a.health = 0
      a.punchT = -1
      for (const o of slots.current) if (o && o.target === a) calm(o)
    }

    const strike = (t: Target, damage: number, fromX: number, fromZ: number, attacker: 'player' | Actor, launch?: { x: number; y: number; z: number }, bullet = false): Actor | null => {
      const a = asActor(t)
      if (!a || a.mode === 'down') return null
      const dx = a.x - fromX
      const dz = a.z - fromZ
      const d = Math.hypot(dx, dz) || 1
      const nx = dx / d
      const nz = dz / d
      const floor = floorAt(a.x, a.z)
      a.health -= damage
      const loud = falloff(Math.hypot(a.x - px, a.z - pz))
      if (!launch) sfx.punch(Math.min(1, damage / 16), loud)
      if (!launch && a.health <= 0) sfx.fall(loud)
      spawnBlood(a.x, floor + (launch ? 1.0 : 1.45) * a.scale, a.z, nx, nz, launch ? 28 : bullet ? 14 : 7, launch ? 4.8 : 2.2, floor)
      a.attacker = attacker
      if (attacker === 'player') commitCrime(bullet ? (a.cop ? 'copShooting' : 'shooting') : a.cop ? 'copHit' : launch ? 'runover' : a.health <= 0 ? 'knockout' : 'punch')
      if (launch || a.health <= 0) {
        knockDown(a, launch ?? { x: nx * 3.4, y: 1.8, z: nz * 3.4 })
        combat.shake = Math.max(combat.shake, launch ? 0.3 : 0.15)
        return a
      }
      if (a.mode !== 'fight') a.target = null
      a.mode = 'hurt'
      a.t = 0
      a.punchT = -1
      a.hitClip = Math.random() < 0.5 ? 'Hit_Head' : 'Hit_Chest'
      a.slideX = nx
      a.slideZ = nz
      a.yaw = Math.atan2(-nx, -nz)
      a.human.animate(a.hitClip, 0, 1, true)
      return a
    }

    const fightersOnPlayer = (): number => slots.current.filter((a) => a && a.mode !== 'down' && a.target === 'player').length

    // ---- The player's punch ----
    if (P.punchT >= 0) {
      const before = P.punchT
      P.punchT += dt
      if (before < PUNCH_IMPACT && P.punchT >= PUNCH_IMPACT) {
        let best: Target | null = null
        let bestD = Infinity
        for (const t of targets()) {
          if (!inFront(px, pz, P.facing, t.x, t.z, PUNCH_RANGE, PUNCH_CONE)) continue
          const d = Math.hypot(t.x - px, t.z - pz)
          if (d < bestD) [best, bestD] = [t, d]
        }
        const victim = best ? strike(best, punchDamage(P.punchSide, Math.random()), px, pz, 'player') : null
        if (victim) {
          combat.shake = Math.max(combat.shake, 0.08)
          // The victim's mates join in; some bystanders run.
          let fled = 0
          for (const t of targets()) {
            const d = Math.hypot(t.x - victim.x, t.z - victim.z)
            const other = t.kind === 'actor' ? t.actor : null
            if (other === victim || (other && other.mode !== 'walkoff')) continue
            const club = t.kind === 'actor' ? t.actor.club : t.ped.club
            if (victim.club && club === victim.club && d < 10 && fightersOnPlayer() < 3) {
              const mate = asActor(t)
              if (mate) Object.assign(mate, { mode: 'fight', target: 'player', t: 0, cooldown: 0.6 + Math.random() })
            } else if (!club && d < 9 && fled < 2 && Math.random() < 0.35 && slots.current.filter((s) => !s).length > 2) {
              const runner = asActor(t)
              if (runner) Object.assign(runner, { mode: 'flee', t: 0, threatX: px, threatZ: pz })
              fled++
            }
          }
        }
      }
      if (P.punchT > PUNCH_TIME) P.punchT = -1
    }

    // ---- Shots ----
    /** First thing a bullet meets: a wall or car, or a person. */
    const trace = (s: Shot): { t: number; person: Target | null; head: boolean } => {
      const solid = world.castRayAndGetNormal(new rapier.Ray(s, { x: s.dx, y: s.dy, z: s.dz }), GUN_RANGE, true, flags, undefined, undefined, playerRig.body ?? undefined)
      let t = solid?.timeOfImpact ?? GUN_RANGE
      let person: Target | null = null
      let head = false
      for (const p of targets()) {
        const hit = hitPerson(s, p.x, p.z, GROUND_Y, p.kind === 'actor' ? p.actor.scale : p.ped.scale)
        if (hit && hit.t < t) [t, person, head] = [hit.t, p, hit.head]
      }
      if (solid && !person) {
        const metal = solid.collider.parent()?.isKinematic() ?? false
        const at = { x: s.x + s.dx * t, y: s.y + s.dy * t, z: s.z + s.dz * t }
        spawnImpact(at.x, at.y, at.z, solid.normal.x, solid.normal.y, solid.normal.z, metal)
        sfx.ricochet(falloff(Math.hypot(at.x - px, at.z - pz)), metal)
      }
      return { t, person, head }
    }
    for (const s of gun.shots) {
      const { t, person, head } = trace(s)
      spawnShot(gun.muzzle.x, gun.muzzle.y, gun.muzzle.z, s.x + s.dx * t, s.y + s.dy * t, s.z + s.dz * t)
      if (combat.nearby.length || combat.actors.length) commitCrime('gunfire')
      if (person) {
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
        } else if ((!other || (other.mode === 'walkoff' && !other.cop)) && fled < 4 && slots.current.filter((a) => !a).length > 2) {
          const runner = asActor(p)
          if (runner) Object.assign(runner, { mode: 'flee', t: 0, threatX: px, threatZ: pz })
          fled++
        }
      }
    }
    gun.shots.length = 0
    // Holding the sights on a thug is a provocation too.
    if (gun.aiming) {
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
          const a = strike(t, 999, car.x, car.z, 'player', impactVelocity(car.yaw, car.speed, (Math.random() - 0.5) * 2.5))
          if (a) {
            a.lastCarHit = now
            drive.bump *= 0.84
            sfx.carHit(car.speed)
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
            Object.assign(A, { mode: 'fight', target: B, t: 0, cooldown: 0.3 })
            Object.assign(B, { mode: 'fight', target: A, t: 0, cooldown: 0.9 })
          } else if (A) calm(A)
        }
      }
    }

    // ---- People put on the street by cars and patrols ----
    while (combat.spawns.length) {
      const s = combat.spawns.shift()!
      const a = acquire({ id: 'spawn-' + ++spawnSerial, x: s.x, z: s.z, heading: s.yaw, phase: 0, scale: 0.95 + Math.random() * 0.1, shirt: s.shirt, club: null }, s.cop)
      if (!a) continue
      if (s.start === 'thrown') knockDown(a, { x: s.vx, y: 2.2, z: s.vz })
      else if (s.start === 'fight') Object.assign(a, { mode: 'fight', target: 'player', cooldown: 0.5 + Math.random() * 0.6 })
      else {
        const len = Math.hypot(s.vx, s.vz) || 1
        Object.assign(a, { mode: 'hurt', t: 0, attacker: 'player', hitClip: 'Hit_Chest', slideX: s.vx / len, slideZ: s.vz / len })
        a.human.animate('Hit_Chest', 0, 1, true)
      }
    }

    // ---- Actors ----
    for (const a of slots.current) {
      if (!a) continue
      const h = a.human
      const toPlayer = Math.hypot(a.x - px, a.z - pz)
      a.t += dt
      if (a.mode === 'down') {
        if (a.ragdoll) {
          a.ragdoll.update()
          const hip = a.ragdoll.hips()
          a.x = hip.x
          a.z = hip.z
        } else h.animate('Death01', dt)
        if (!a.pooled && a.t > 1.2 && (a.t > 4 || a.ragdoll?.settled() !== false)) {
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
        if (a.t > 0.45) {
          const attacker = a.attacker
          if (a.target) a.mode = 'fight'
          else if (attacker && (attacker === 'player' ? !drive.driving : attacker.mode !== 'down') && (a.cop || a.armed || reactsByFighting(a.club, Math.random()))) {
            Object.assign(a, { mode: 'fight', target: attacker, cooldown: 0.3 + Math.random() * 0.5 })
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
          if (P.downT >= 0 || drive.driving) calm(a)
        } else if (!target || target.mode === 'down' || !slots.current.includes(target)) calm(a)
        else [tx, tz] = [target.x, target.z]
        if (a.mode === 'fight') {
          const dx = tx - a.x
          const dz = tz - a.z
          const dist = Math.hypot(dx, dz)
          turnTowards(a, Math.atan2(dx, dz), dt)
          if (a.cop && a.armed && target === 'player' && policeDraw(starsFor(wanted.heat), gun.drawn)) a.drawn = true
          if (a.weapon && a.drawn && target === 'player') {
            const { range, every, aim, damage } = a.weapon
            // Gun out: close in until the player is in range and in sight, then stand and shoot.
            h.wield(true)
            a.recoil += dt
            a.shootIn -= dt
            const chest = playerRig.position.y + 1.2
            if (a.shootIn <= 0) {
              const reach = Math.hypot(dx, chest - 1.45, dz)
              const wall = world.castRay(new rapier.Ray({ x: a.x, y: 1.45, z: a.z }, { x: dx / reach, y: (chest - 1.45) / reach, z: dz / reach }), reach, true, flags, undefined, undefined, playerRig.body ?? undefined)
              a.sight = wall === null && dist < range * 1.6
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
                sfx.gunshot(falloff(dist) * 0.9 + 0.08)
                if (hit) {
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
            h.animate(moved ? 'Walk_Loop' : 'Idle_Loop', dt, moved ? 1.7 : 1, false, a.recoil < 0.35 ? { name: 'Pistol_Shoot', rate: 1.6, restart: a.recoil === 0 } : { name: 'Pistol_Aim_Neutral' })
            if (a.recoil === 0) a.recoil = 1e-3
            if (dist > 55) calm(a)
          } else if (a.punchT >= 0) {
            const before = a.punchT
            a.punchT += dt
            h.animate(a.punchSide ? 'Punch_Cross' : 'Punch_Jab', dt, 1.5)
            if (before < NPC_PUNCH_IMPACT && a.punchT >= NPC_PUNCH_IMPACT && inFront(a.x, a.z, a.yaw, tx, tz, REACH + 0.4, 0.9)) {
              if (target === 'player') {
                hurtPlayer(a.cop ? 8 + Math.random() * 5 : 5 + Math.random() * 4)
                sfx.punch(0.5)
                const floor = floorAt(px, pz)
                spawnBlood(px, floor + 1.45, pz, dx / (dist || 1), dz / (dist || 1), 5, 2, floor)
              } else if (target) strike({ kind: 'actor', actor: target, x: target.x, z: target.z }, 8 + Math.random() * 6, a.x, a.z, a)
            }
            if (a.punchT > NPC_PUNCH_TIME) a.punchT = -1
          } else if (dist > REACH + 0.1) {
            step(a, dx, dz, Math.min(FIGHT_SPEED, (dist - REACH) / dt))
            h.animate('Jog_Fwd_Loop', dt)
            if (dist > 40) calm(a)
          } else {
            h.animate('Idle_Loop', dt)
            a.cooldown -= dt
            if (a.cooldown <= 0) {
              a.punchT = 0
              a.punchSide = 1 - a.punchSide
              a.cooldown = 0.8 + Math.random() * 0.9
              h.animate(a.punchSide ? 'Punch_Cross' : 'Punch_Jab', 0, 1.5, true)
            }
          }
        }
      } else if (a.mode === 'flee') {
        const dx = a.x - a.threatX
        const dz = a.z - a.threatZ
        turnTowards(a, Math.atan2(dx, dz), dt, 8)
        if (!step(a, Math.sin(a.yaw), Math.cos(a.yaw), FLEE_SPEED)) a.yaw += Math.PI / 2
        h.animate('Sprint_Loop', dt)
        if (a.t > 7) calm(a)
      } else {
        if (!step(a, Math.sin(a.yaw), Math.cos(a.yaw), WALK_SPEED)) a.yaw += Math.PI / 2
        h.aim(0, 0)
        if (a.armed && a.t > 1.5) {
          h.wield(false)
          if (a.cop) a.drawn = false
        }
        h.animate('Walk_Loop', dt)
        if (toPlayer > 40 || a.t > 25) {
          release(a, 20)
          continue
        }
      }
      h.model.position.set(a.x, GROUND_Y, a.z)
      h.model.rotation.set(0, a.yaw, 0)
    }

    combat.copsNear = slots.current.filter((a) => a && a.cop && a.mode !== 'down' && Math.hypot(a.x - px, a.z - pz) < 40).length
    combat.actors = slots.current.filter((a): a is Actor => !!a && a.mode !== 'down')
    combat.downed = slots.current.filter((a): a is Actor => !!a && a.mode === 'down').map((a) => ({ x: a.x, z: a.z }))

    // ---- HUD (only on change) ----
    const health = Math.round(P.health)
    const banner = now < combat.banner.until ? combat.banner.text : ''
    if (health !== hud.current.health || banner !== hud.current.banner) {
      hud.current = { health, banner }
      useCombatHud.setState(hud.current)
    }
    combat.shake = Math.max(0, combat.shake - dt)
    lastPlayer.current.x = px
    lastPlayer.current.z = pz
  })

  return (
    <>
      {[...humans, ...women, ...thugs, ...officers].map((h) => (
        <primitive key={h.model.uuid} object={h.model} />
      ))}
    </>
  )
}
