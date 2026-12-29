import { dent } from './damage'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody, useRapier, type RapierCollider, type RapierRigidBody } from '@react-three/rapier'
import { memo, useEffect, useMemo, useRef } from 'react'
import { driveAxes, input, STICK_RUN } from '../input/input'
import { createPlayerController } from '../player/characterController'
import { playerRig } from '../player/rig'
import { weather } from '../weather/weather'
import { combat } from '../combat/combat'
import { sfx } from '../audio/sfx'
import { shout } from '../audio/voices'
import { redAhead, signalClock } from '../world/signals'
import { remark } from '../audio/playerVoice'
import { applyCar, useCarParts } from './carParts'
import { bodyOf, follow, paceFor, pedal, progress, steerAlong, turnAhead } from './driver'
import { forward, stepCar, travelYaw } from './dynamics'
import { boarding, createLive, fleet, KERB, useFleet, type FleetEntry, type LiveVehicle } from './fleet'
import { floorAt, floorHandles } from '../realWorld/bridgeData'
import { cityGround } from '../realWorld/cityGround'
import { HOLE, tooDeep, waterAt } from '../realWorld/waterField'
import { reliefAt } from '../../world/relief'
import { splash, wake } from '../realWorld/splashes'
import { blastAt, detonate, felt, newestBlast } from '../combat/blasts'
import { commitCrime } from '../police/wanted'
import { driverGrip, holdOn, practise, run, score, skill } from '../player/skills'
import { bailOut, blowUp } from './bail'
import { burn, crashCost, harm, tyres } from './condition'
import { AFLOAT, draftOf, floatStep, traction, trim, wade, type Hull } from './floating'
import { GRAVITY, landingCost, ride } from './flight'
import { exchange, push, shoved, slide } from './shove'
import { judgeJump, newOneWheel, wheelStep, type Jump } from './stunts'
import { heightAt, passOffset } from './pathFollow'
import { extendTrip, forget, laneOf } from './roadGraph'
import { crossingOf, gapTo, lookAhead, yields } from './traffic'
import { drive } from './vehicleStore'
import { blockedStep, pedestrianGap, streetPeople } from './yield'
import { EASY_PEDAL, HARD_PEDAL } from './kinds'
import { CRASH_SPEED, KNOCK_SPEED, spill, startWreck, type Wreck } from './moto'
import { VehicleModel } from './VehicleModel'

/** Things this far above or below are on another level of a junction (m). */
const STOREY = 2.5
const AXLE = 1.3
const offFloor = (c: RapierCollider): boolean => !floorHandles.has(c.handle)
/** Rear wheel contact points in the car frame, for skid marks and smoke. */
const REAR_X = 0.74
/** Lean of a motorbike on its side stand (to the left). */
const STAND_LEAN = -0.15

/** Distance ahead of the car's centre to (x, z) if it is in the car's lane, else Infinity. */
function aheadInLane(v: LiveVehicle, yaw: number, x: number, z: number, halfWidth: number): number {
  const dx = x - v.x
  const dz = z - v.z
  const along = dx * Math.sin(yaw) + dz * Math.cos(yaw)
  const side = dx * Math.cos(yaw) - dz * Math.sin(yaw)
  return along > 0 && Math.abs(side) < halfWidth ? along : Infinity
}

/** Seconds a traffic car waits behind a stopped car before overtaking it on the other side of the street. */
const PASS_AFTER = 3
const PASS_TIME = 6
/** Metres of street a traffic car knows ahead of it. */
const HORIZON = 60
/** Seconds a car gives way before it goes anyway, and for how long it then insists. */
const PATIENCE = 5
const INSIST = 3
const vehicles = fleet.handles
/** Pull of a slope along the street (m/s² per metre of rise per metre), softer than the real one. */
const DOWNHILL = 7.5
/** Seconds a driver needs to get hold of the car again after a serious hit. */
const STUN = 1.3
const stunt = (text: string, seconds = 3.2): void => void (combat.note = { text, until: performance.now() + seconds * 1000 })

/**
 * One vehicle. The role decides who drives it this frame: the player (keys, through the shared dynamics), a traffic
 * driver (follows its street, brakes for people and cars ahead), a patrol (chases the player, police/patrol.ts),
 * or nobody (it rolls to a stop). All roles move a kinematic body; the player's car and patrols
 * collide through Rapier's character controller.
 */
/** One coming or going must not go over all the others again. */
export const Vehicle = memo(function Vehicle({ entry, patrol }: { entry: FleetEntry; patrol: (v: LiveVehicle, dt: number) => { throttle: number; steer: number; handbrake?: boolean } }) {
  const bodyRef = useRef<RapierRigidBody>(null)
  const colliderRef = useRef<RapierCollider>(null)
  const parts = useCarParts()
  const { world, rapier } = useRapier()
  const live = useMemo(() => createLive(entry), [entry])
  const controller = useRef<ReturnType<typeof createPlayerController<ReturnType<typeof world.createCharacterController>>> | null>(null)
  const vy = useRef(0)
  const onFloor = useRef(false)
  const wreck = useRef<{ body: Wreck; roll: number; y: number; standing: boolean } | null>(null)
  const spec = live.spec
  const paint = useFleet((f) => f.paints[entry.id]) ?? entry.paint
  const hull = useMemo<Hull>(() => {
    const height = spec.collider.halfExtents[1] * 2
    return spec.moto
      ? { height, submerged: 1.6, fills: 0.6, intake: 0.5 }
      : { height, submerged: 0.62, fills: spec.open ? 5 : 8, intake: spec.wheelRadius + 0.5 }
  }, [spec])
  const blast = useRef(newestBlast())
  const jump = useRef<Jump | null>(null)
  const oneWheel = useRef(newOneWheel())
  const door = useRef(0)
  const shutting = useRef(false)

  useEffect(() => {
    fleet.live.set(live.id, live)
    const handle = colliderRef.current?.handle
    if(handle !== undefined) vehicles.set(handle,live)
    const c = createPlayerController(world)
    controller.current = c
    return () => {
      if(handle !== undefined) vehicles.delete(handle)
      fleet.live.delete(live.id)
      world.removeCharacterController(c)
      controller.current = null
    }
  }, [world, live])

  useFrame((_, delta) => {
    const body = bodyRef.current
    const collider = colliderRef.current
    const cc = controller.current
    if (!body || !collider || !cc) return
    const dt = Math.min(delta, 0.05)
    const s = live.car
    if (live.doorTarget !== door.current) {
      if (live.doorTarget > door.current) sfx.door(true, live)
      else shutting.current = true
      door.current = live.doorTarget
    }
    if (shutting.current && live.door < 0.18) {
      shutting.current = false
      sfx.door(false, live)
    }
    live.door += (live.doorTarget - live.door) * (1 - Math.exp(-7.5 * dt))
    const { condition, flood, flight, shove } = live

    // ---- Explosions nearby, and its own ----
    blast.current = felt(blast.current, (b) => {
      const k = b.source === live.id ? 0 : blastAt(b, live.x, live.y, live.z)
      if (k <= 0) return
      const [dx, dz] = [live.x - b.x, live.z - b.z]
      const d = Math.hypot(dx, dz) || 1
      const kick = Math.min(14, (k * 9 * 1300) / spec.mass)
      harm(condition, k * 950, b.byPlayer)
      if (spec.moto) spill(live, { x: (dx / d) * 6 * k, z: (dz / d) * 6 * k, harm: k * 90, byPlayer: b.byPlayer }, { x: (dx / d) * kick * 0.5, z: (dz / d) * kick * 0.5 }, 3)
      else {
        push(shove, kick, dx / d, dz / d, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2, spec.collider.halfExtents[2])
        dent(live, live.x - dx / d, live.z - dz / d, dx / d, dz / d, 6 + 12 * k)
        live.stun = STUN * 2
      }
    })
    const burning = condition.fuse !== Infinity
    if (burn(condition, flood.draft > 0.8, dt)) {
      detonate({ x: live.x, y: live.y + 0.8, z: live.z, byPlayer: condition.byPlayer, source: live.id })
      if (condition.byPlayer) commitCrime('explosion')
      blowUp(live)
      flight.vy = 5.5
      flight.air = true
    } else if (burning && !live.down && (live.occupant === 'npc' || live.occupant === 'cop')) bailOut(live)

    // ---- A motorbike on the ground: a free body until somebody stands it up ----
    if (live.fall && !live.down) {
      wreck.current = { body: startWreck(world, rapier, body, collider, live), roll: 0, y: 0, standing: false }
      live.down = true
      live.fall = null
      live.lift = 0
      s.speed = s.steer = s.pitch = s.roll = s.slip = s.skid = s.yawRate = s.revs = 0
      applyCar(parts, s)
    }
    const w = wreck.current
    if (w && live.down) {
      const p = body.translation()
      if (live.lift > 0) {
        if (!w.standing) {
          const pose = w.body.pose()
          w.standing = true
          w.roll = pose.roll
          w.y = p.y
          s.yaw = pose.yaw
          w.body.end()
        }
        // Upright again, little by little.
        const h = s.yaw / 2
        const y = w.y + (floorAt(p.x, p.z, w.y) + 0.05 - w.y) * live.lift
        body.setNextKinematicTranslation({ x: p.x, y, z: p.z })
        body.setNextKinematicRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) })
        s.roll = w.roll * (1 - live.lift)
        live.y = floorAt(p.x, p.z, w.y) + 0.05
        if (live.lift >= 1) {
          live.down = false
          vy.current = 0
          wreck.current = null
        }
      } else {
        live.y = floorAt(p.x, p.z, p.y) + 0.05
        s.yaw = w.body.pose().yaw
      }
      live.x = p.x
      live.z = p.z
      applyCar(parts, s)
      return
    }

    live.damage.cooldown = Math.max(0,live.damage.cooldown-dt)
    /** Hit another vehicle this step: momentum decides, not the wall rule. */
    let bumped = false
    const resolveImpact = (vx:number,vz:number) => {
      for(let i=0;i<cc.numComputedCollisions();i++){
        const hit=cc.computedCollision(i)
        if(!hit || Math.abs(hit.normal1.y)>.55)continue
        const other=hit.collider ? vehicles.get(hit.collider.handle) : undefined
        const {x:nx,z:nz}=hit.normal1
        const ox=other ? Math.sin(other.car.yaw)*other.car.speed+other.shove.x : 0
        const oz=other ? Math.cos(other.car.yaw)*other.car.speed+other.shove.z : 0
        const closing=(ox-vx)*nx+(oz-vz)*nz
        if(closing<=0)continue
        const {x,z}=hit.witness1
        if(live.role==='player' && !other && !spec.moto && closing<4){
          // Along a wall.
          const slide=Math.hypot(vx,vz)-closing
          if(slide>2)drive.fx.scrape=Math.max(drive.fx.scrape,Math.min(1,slide/12))
        }
        const force=closing*(other && other.occupant !== 'none' ? .78 : 1)
        if(closing>3){
          harm(condition,crashCost(closing)*(other ? Math.min(1.5,2*other.spec.mass/(other.spec.mass+spec.mass)) : 1),other?.role==='player')
          if(other)harm(other.condition,crashCost(closing)*Math.min(1.5,2*spec.mass/(other.spec.mass+spec.mass)),live.role==='player')
        }
        // Two wheels do not take a hit: whoever is on them goes flying, forwards if they ran into it.
        if(other?.spec.moto && force>KNOCK_SPEED){
          const push={x:ox*.35+vx*.85,z:oz*.35+vz*.85}
          spill(other,{...push,byPlayer:live.role==='player'},push,(Math.random()-.5)*5)
          sfx.carHit(Math.min(16,force*.7),{x,z})
          if(live.role==='player')combat.shake=Math.max(combat.shake,Math.min(.4,force*.02))
          if(!spec.moto){s.speed*=.93;continue}
        }
        if(spec.moto){
          if(closing>CRASH_SPEED*(live.role==='player' ? holdOn() : 1)){
            spill(live,{x:vx*.72+nx*closing*.2,z:vz*.72+nz*closing*.2,byPlayer:other?.role==='player'},{x:vx*.3+nx*closing*.45,z:vz*.3+nz*closing*.45},(Math.random()-.5)*6)
            sfx.carHit(Math.min(16,closing*.8),{x,z})
            return
          }
          if(other)dent(other,hit.witness1.x,hit.witness1.z,-nx,-nz,force*.4)
          continue
        }
        if(other && !other.down){
          const {gained,lost}=exchange(spec.mass,other.spec.mass,closing)
          push(other.shove,gained,-nx,-nz,x-other.x,z-other.z,other.spec.collider.halfExtents[2])
          if(gained>2.5)other.stun=Math.max(other.stun,STUN)
          if(lost>2.5 && live.role==='traffic')live.stun=Math.max(live.stun,STUN)
          // What is left of the speed along the way the car points.
          const along=nx*Math.sin(s.yaw)+nz*Math.cos(s.yaw)
          s.speed+=along*lost*(live.role==='traffic' ? 0 : 1)
          bumped=true
        }
        const damaged=dent(live,x,z,nx,nz,force)
        const damagedOther=other && dent(other,x,z,-nx,-nz,force)
        if(damaged || damagedOther){
          sfx.carHit(Math.min(16,force*.7),{x,z})
          if(live.role==='player' && force>4)remark('meCrash')
          // Whoever was hit has something to say about it.
          if(other && live.role==='player' && other.occupant==='npc' && closing>2)shout('crash',other,other.id,{reach:26})
          if(other && other.role==='player' && live.occupant==='npc')shout('crash',live,live.id,{reach:26})
          if(live.role==='player')combat.shake=Math.max(combat.shake,Math.min(.4,force*.019))
        }
      }
    }
    let raised = 0
    // People are down on the street; a car up on a bridge does not wait for them.
    const groups = live.y > 2 ? [] : [streetPeople, combat.actors, combat.downed]
    const [width,,length] = spec.collider.halfExtents
    // ---- Traffic: follow the street, unless something is in the way or somebody is getting in ----
    live.stun = Math.max(0, live.stun - dt)
    const lost = live.stun > 0 || shoved(shove) || flood.draft > 0.2 || flight.air
    if (live.role === 'traffic' && live.path && live.occupant === 'npc' && !lost) {
      const p = live.path
      if (fleet.streets && !p.ended && p.length - live.travelled < HORIZON) {
        extendTrip(fleet.streets, p, live.travelled + HORIZON + 30, Math.random, live.gang && !live.gang.fleeing ? playerRig.position : undefined)
        forget(p, live.travelled)
        live.lane = laneOf(p.at.street.width) + (spec.bike ? KERB : 0)
      }
      const remaining = p.ended ? p.length - live.travelled : Infinity
      const d = live.driver
      const before = s.speed
      const v = Math.max(0, s.speed)
      const myHalf = spec.collider.halfExtents[2]
      const ahead = lookAhead(live.ahead, p, live.travelled)
      const rank = p.at.street.rank
      const speedLimit = live.cruise * (live.gang || spec.bike ? 1 : d.pace * (rank === 3 ? 1.3 : rank === 2 ? 1.12 : 1)) * (1 - live.damage.severity * 0.84) * tyres(condition.flat).speed * (1 - 0.15 * weather.wet)
      const limit = paceFor(ahead, live.travelled, speedLimit, d)
      let ask = follow(d, v, limit, Infinity, 0)
      const mind = (gap: number, theirs: number): void => void (ask = Math.min(ask, follow(d, v, limit, gap, theirs)))
      // Red lights are for everybody but whoever is running from something, and never for a bridge above them.
      const red = live.y > 2 || (live.gang && live.gang.fleeing) ? Infinity : redAhead(ahead, live.travelled, v, signalClock()) - myHalf
      live.atRed = red > -1 && red < 30
      if (live.atRed) mind(red + 1.2, 0)
      // The player first: on foot, or at the wheel (bumper to bumper, like any other car).
      const playerHere = Math.abs(playerRig.position.y - live.y) < STOREY
      const me = playerHere ? gapTo(ahead, live.travelled, playerRig.position, 1.6) - myHalf - 0.5 : Infinity
      const mySpeed = drive.driving ? Math.max(0, drive.car.speed * Math.cos(drive.car.yaw - s.yaw)) : 0
      let gap = Infinity
      let stoppedAhead = false
      let givesWay = false
      for (const o of fleet.live.values()) {
        if (o === live || Math.abs(o.y - live.y) > STOREY || Math.hypot(o.x - live.x, o.z - live.z) > 50) continue
        const g = gapTo(ahead, live.travelled, o, 1.9) - myHalf - o.spec.collider.halfExtents[2]
        if (g < 40) {
          const still = (Math.abs(o.car.speed) < 0.5 && o.role !== 'traffic') || (!!o.spec.bike && !spec.bike)
          if (g < gap) [gap, stoppedAhead] = [g, still]
          // Overtaking it, what matters is what comes after.
          if (!(still && live.reversing > 0)) mind(g, Math.max(0, o.car.speed * Math.cos(o.car.yaw - s.yaw)))
        }
        // Paths that cross at a corner: one of the two waits before it.
        if (live.atRed || o.atRed || live.waited < 0 || o.role !== 'traffic' || !o.path || o.occupant !== 'npc') continue
        const c = crossingOf(ahead, lookAhead(o.ahead, o.path, o.travelled))
        if (c && (o.waited < 0 || yields(c, live.id, o.id)) && c.mine > myHalf) {
          givesWay = true
          mind(c.mine - myHalf - 1, 0)
        }
      }
      if (live.waited < 0) live.waited = Math.min(0, live.waited + dt)
      else live.waited = givesWay && v < 0.4 ? live.waited + dt : 0
      if (live.waited > PATIENCE) live.waited = -INSIST
      // Overtake a car that is parked or abandoned in the lane, once nobody comes the other way.
      live.stuck = gap < 6 && stoppedAhead ? live.stuck + dt : 0
      if (live.stuck > PASS_AFTER && remaining > 15 && live.lane>1.25 && live.reversing<=0 &&
          !Array.from(fleet.live.values()).some(o=>o!==live && o.role==='traffic' &&
            Math.cos(o.car.yaw-s.yaw)<0 && aheadInLane(live,s.yaw,o.x,o.z,5)<42)) {
        live.reversing = PASS_TIME
        live.stuck = 0
      }
      const passing = live.reversing > 0
      if (passing) live.reversing -= dt
      const people = pedestrianGap(live, s.yaw, width, length, groups)
      mind(Math.min(me, people), me < people ? mySpeed : 0)
      if (p.ended) mind(remaining + 1, 0)
      if (live.hold) ask = Math.min(ask, -5)
      pedal(s, d, ask, dt)

      // Indicators before a corner and while overtaking.
      // It stays on until the wheel is straight again.
      d.signal = spec.bike ? 0 : passing ? (live.reversing > PASS_TIME / 2 ? 1 : -1) : turnAhead(ahead) || (Math.abs(s.steer) > 0.1 ? d.signal : 0)
      // Whoever stands in the way hears about it.
      d.hush -= dt
      const blocker = Math.min(me, stoppedAhead ? gap : Infinity)
      d.held = v < 0.6 && blocker < 5 && !live.hold ? d.held + dt : Math.max(0, d.held - 3 * dt)
      const fright = d.acc < -6.5 && v > 4 && Math.min(me, people) < 9
      if (d.hush <= 0 && !spec.bike && (d.held > 1.2 || fright)) {
        d.hush = fright ? 4 : 2.2 + Math.random() * 4
        sfx.horn(live, spec.mass > 1700, fright || d.held > 6)
        if (me < 9 && Math.random() < (fright ? 0.6 : 0.45)) shout(fright ? 'near' : 'jam', live, live.id)
      }

      // Overtaking: swing out across the centre line.
      const aside = passing ? passOffset(live.lane,PASS_TIME-live.reversing) - live.lane : 0
      const pos = steerAlong(live, s, d, spec, p, live.travelled, aside, dt)
      if (blockedStep(live,pos,pos.yaw,width,length,groups)) {
        s.speed = d.acc = 0
        pos.x = live.x
        pos.z = live.z
      } else {
        const mx=pos.x-live.x,mz=pos.z-live.z
        const step=Math.hypot(mx,mz)
        cc.computeColliderMovement(collider,{x:mx,y:0,z:mz},rapier.QueryFilterFlags.EXCLUDE_DYNAMIC,undefined,offFloor)
        const moved=cc.computedMovement()
        if(step>.0001)resolveImpact(mx/dt,mz/dt)
        pos.x=live.x+moved.x
        pos.z=live.z+moved.z
        const free=step>.0001 ? Math.min(1,Math.hypot(moved.x,moved.z)/step) : 1
        if(free<.85) {
          s.speed*=free
          // Against something it does not see: back out and try again.
          if (free < 0.3 && d.backing <= 0 && (d.jam += dt) > 1.2) [d.jam, d.backing] = [0, 1.4]
        } else d.jam = 0
        live.travelled += progress(p, live.travelled, pos.x, pos.z, s.speed, dt)
        s.yaw = pos.yaw
      }
      bodyOf(s, d, spec, before, dt)
      s.wheelSpin += (s.speed * dt) / spec.wheelRadius
      live.x = pos.x
      live.z = pos.z
      live.y = 0.05 + heightAt(p, live.travelled)
      live.slope = (heightAt(p, live.travelled + AXLE) - heightAt(p, live.travelled - AXLE)) / (2 * AXLE)
      body.setNextKinematicTranslation({ x: pos.x, y: live.y, z: pos.z })
    } else {
      // ---- Driven (player or patrol), out of control, or nobody: dynamics + collisions ----
      const driving = live.role === 'player' && boarding.phase === 'driving' && boarding.carId === live.id
      const rubber = tyres(condition.flat)
      const grip = (1 - 0.4 * weather.wet) * rubber.grip * (driving ? driverGrip(!!spec.moto) : 1) * (flood.draft > 0.1 ? 0.7 : 1)
      let controls: { throttle: number; steer: number; handbrake?: boolean; grip: number } = { throttle: 0, steer: 0, grip }
      if (driving) {
        const axes = driveAxes(input.keys)
        controls = { throttle: axes.z, steer: -axes.x, handbrake: input.keys.has('Space'), grip }
        if (spec.bike) {
          // The legs are the engine: an easy pace, or all they have while there is breath left.
          const push = axes.z > 0 && (input.keys.has('ShiftLeft') || input.keys.has('ShiftRight') || input.stick.z >= STICK_RUN)
          const hard = run(push, dt, 0.6)
          live.pedalling = axes.z > 0 && s.speed < (hard ? HARD_PEDAL : EASY_PEDAL)
          if (axes.z > 0) controls = { ...controls, throttle: live.pedalling ? axes.z * (hard ? 1 : 0.75) : 0 }
        }
      } else if (live.role === 'police' && live.occupant === 'cop' && !live.hold) {
        controls = { ...patrol(live, dt), grip }
        // They do not follow anybody into the river.
        const look = 5 + Math.max(0, s.speed) * 0.9
        if (controls.throttle > 0 && tooDeep(live.x + Math.sin(s.yaw) * look, live.z + Math.cos(s.yaw) * look)) controls = { throttle: s.speed > 0.5 ? -1 : 0, steer: 0, grip }
      }
      const pulled = traction(flood) * (condition.burnt ? 0 : 1)
      const throttle = controls.throttle
      controls = { ...controls, throttle: throttle * pulled, steer: Math.max(-1, Math.min(1, controls.steer + rubber.pull * Math.min(1, Math.abs(s.speed) / 8))) }
      if (driving && Math.abs(s.speed) > 5) practise(spec.moto ? 'bike' : 'driving', dt * (s.skid > 0.4 ? 2 : 1))
      if (!driving && controls.throttle === 0) {
        // Nobody at the wheel (or holding still): brake to a stop.
        const k = live.hold ? 6 : Math.abs(s.speed) < 3 ? 4 : 0.8
        s.speed *= Math.exp(-k * dt)
      }
      if (flight.air) {
        // Nothing to push against: it goes on as it was, and the driver's weight turns it only a little.
        s.yaw += (s.yawRate + controls.steer * 0.5) * dt
        s.yawRate *= Math.exp(-0.25 * dt)
        s.skid = 0
        s.wheelSpin += ((s.speed + throttle * 6) * dt) / spec.wheelRadius
        s.pitch += (Math.max(-0.12, Math.min(0.26, -flight.vy * 0.018)) - s.pitch) * (1 - Math.exp(-2.5 * dt))
        s.roll *= Math.exp(-2 * dt)
        // The wheels hang and the engine races.
        s.pitchRate = s.rollRate = 0
        s.heave += (0.05 - s.heave) * (1 - Math.exp(-9 * dt))
        s.heaveRate = 0
        s.revs += ((throttle > 0 ? 1 : 0.2) - s.revs) * (1 - Math.exp(-5 * dt))
        s.load = Math.max(0, throttle)
      } else stepCar(s, controls, spec.config, dt)
      const limit=spec.config.maxSpeed*(1-.86*live.damage.severity)*rubber.speed
      s.speed=Math.min(limit,Math.max(-limit,s.speed))
      if (driving) {
        s.speed *= drive.bump
        drive.bump = 1
      }
      const p = body.translation()
      const ground = reliefAt(p.x, p.z)
      const wet = waterAt(p.x, p.z)
      const draft = draftOf(wet, p.y)
      const inWater = draft > 0.02
      // A pond is level with its shore: its sheet does not hold anything up.
      const hole = wet !== null && draft > -HOLE
      if (!flight.air && !inWater && (Math.abs(s.speed) > 0.5 || throttle !== 0) && !live.hold) {
        // Uphill it struggles, downhill it runs away.
        const [ax, az] = [Math.sin(s.yaw) * AXLE, Math.cos(s.yaw) * AXLE]
        const rise = (reliefAt(p.x + ax, p.z + az) - reliefAt(p.x - ax, p.z - az)) / (2 * AXLE) + live.slope
        s.speed -= DOWNHILL * Math.max(-0.35, Math.min(0.35, rise)) * dt
      }
      if (inWater) {
        const entering = flood.draft <= 0.02
        const hit = Math.hypot(s.speed, flight.vy)
        if (entering && hit > 3) {
          splash(p.x, p.z, wet!.surface, Math.min(1, hit / 16), spec.moto ? 0.6 : 1.5)
          sfx.splash(Math.min(1, hit / 14), Math.hypot(p.x - playerRig.position.x, p.z - playerRig.position.z))
          if (live.role === 'player') combat.shake = Math.max(combat.shake, Math.min(0.3, hit * 0.015))
        }
        s.speed *= wade(draft, hull.height, dt)
        wake(live.id, p.x, p.z, wet!.surface, s.speed, dt)
        flight.vy = floatStep(flood, hull, draft, flight.vy, dt)
        flight.air = false
      } else {
        floatStep(flood, hull, 0, 0, dt)
        flood.aground = true
      }
      const [fx, fz] = forward(travelYaw(s))
      const desired = { x: (fx * s.speed + shove.x) * dt, y: vy.current * dt, z: (fz * s.speed + shove.z) * dt }
      const pushed = shoved(shove)
      if (pushed) {
        s.yaw += shove.spin * dt
        slide(shove, dt, grip * (inWater ? 0.6 : 1))
      }
      const climbs = (reliefAt(p.x + desired.x, p.z + desired.z) - ground) / Math.max(dt, 1e-4)
      if (inWater) desired.y = (flight.vy - climbs) * dt
      else if (flight.air) {
        flight.vy -= GRAVITY * dt
        desired.y = (flight.vy - climbs) * dt
        vy.current = Math.min(0, flight.vy - climbs)
      }
      if (!driving && !pushed && !flight.air && blockedStep(p, {x:p.x+desired.x,z:p.z+desired.z}, s.yaw, width, length, groups)) {
        desired.x = desired.z = s.speed = 0
      }
      vy.current -= GRAVITY * dt
      // The city stands on one flat plane; where there is water it has a hole.
      cc.computeColliderMovement(collider, desired, rapier.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, hole ? (c) => offFloor(c) && c.handle !== cityGround.handle : offFloor)
      if(dt>0)resolveImpact(desired.x/dt,desired.z/dt)
      const move = cc.computedMovement()
      const planned = Math.hypot(desired.x, desired.z)
      if (planned > 1e-4) {
        const ratio = Math.min(1, Math.hypot(move.x, move.z) / planned)
        if (ratio < 0.85 && !bumped) {
          s.speed *= 0.35 + 0.65 * ratio // hit something: lose speed
          s.slip *= 0.5
        }
      }
      let contact = cc.computedGrounded() && desired.y <= 0
      if (contact && vy.current < 0) vy.current = 0
      live.x = p.x + move.x
      live.y = p.y + move.y
      live.z = p.z + move.z
      // Banks, ramps and decks: the wheels follow the surface; past an edge the car falls.
      const floor = floorAt(live.x, live.z, p.y)
      const rest = floor > 0.01 ? floor + 0.05 : 0
      if (rest && rest > p.y + 0.6) {
        live.x = p.x
        live.y = p.y
        live.z = p.z
        s.speed *= 0.3
        vy.current = 0
      } else if (rest && (live.y < rest || (onFloor.current && !flight.air && live.y - rest < 0.45))) {
        live.y = rest
        vy.current = 0
        onFloor.current = contact = true
      } else onFloor.current = false
      const climb = (live.y + reliefAt(live.x, live.z) - p.y - ground) / Math.max(dt, 1e-4)
      if (inWater) {
        // Down to the bottom, or up the shore. Leaving the water the ground is at 0 again.
        const bed = waterAt(live.x, live.z)?.bed ?? 0
        flood.aground = live.y <= bed + 0.02 || contact
        if (live.y < bed) live.y = bed
        if (flood.aground && flight.vy < 0) flight.vy = 0
        vy.current = 0
        jump.current = null
      } else if (dt > 0) {
        if (live.y < 0) live.y = 0
        const blow = ride(flight, contact, climb, dt)
        if (blow > 0) {
          harm(condition, landingCost(blow), driving)
          if (blow > 5) {
            sfx.land(Math.min(1, blow / 20), Math.hypot(live.x - playerRig.position.x, live.z - playerRig.position.z))
            if (spec.moto) s.pitch = Math.min(0.12, blow * 0.007)
            else {
              s.heaveRate -= Math.min(1.3, blow * 0.12)
              s.pitchRate += Math.min(0.9, blow * 0.06)
            }
            if (driving) combat.shake = Math.max(combat.shake, Math.min(0.35, blow * 0.016))
          }
          const over = spec.moto && driving && blow > 15 * holdOn()
          const j = jump.current
          if (j && driving && !over) {
            const bonus = judgeJump(j, live.x, live.z, live.y + reliefAt(live.x, live.z))
            if (bonus) {
              stunt(bonus.text)
              score(bonus.points, bonus.distance)
              practise(spec.moto ? 'bike' : 'driving', 12)
            }
          }
          jump.current = null
          if (over) {
            const u = { x: fx * s.speed, z: fz * s.speed }
            spill(live, u, { x: u.x * 0.6, z: u.z * 0.6 }, 2)
          }
        } else if (flight.air) {
          const top = live.y + reliefAt(live.x, live.z)
          jump.current ??= { x: p.x, z: p.z, top, turned: 0 }
          jump.current.top = Math.max(jump.current.top, top)
          jump.current.turned += (s.yawRate + controls.steer * 0.5) * dt
        } else jump.current = null
      }
      // On one wheel.
      let rear = 0
      if (spec.moto && !spec.bike && driving && !flight.air && !inWater) {
        const lean = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight')
        const out = wheelStep(oneWheel.current, lean, throttle, s.speed, skill('bike'), dt)
        if (out === 'fall') {
          const u = { x: fx * s.speed, z: fz * s.speed }
          spill(live, u, { x: u.x * 0.7, z: u.z * 0.7 }, 1)
        } else if (out) {
          stunt(out.text)
          score(out.points, 0, out.points)
        }
        rear = oneWheel.current.angle
        if (rear !== 0) practise('bike', dt * 2)
      } else if (oneWheel.current.angle !== 0) oneWheel.current = newOneWheel()
      let slope = 0
      if (onFloor.current) {
        const [ax, az] = [Math.sin(s.yaw) * AXLE, Math.cos(s.yaw) * AXLE]
        slope = Math.max(-0.6, Math.min(0.6, (floorAt(live.x + ax, live.z + az, live.y) - floorAt(live.x - ax, live.z - az, live.y)) / (2 * AXLE)))
      } else if (inWater) slope = trim(flood)
      else if (flight.air) slope = live.slope
      // Every change of slope goes through the springs, and so does the street, which is never quite flat.
      const pace = Math.min(30, Math.abs(s.speed))
      if (!flight.air && !inWater) s.heaveRate += Math.max(-0.5, Math.min(0.5, (slope - live.slope) * pace * 0.16)) + (Math.random() - 0.5) * pace * 0.0045
      live.slope += (slope - live.slope) * (1 - Math.exp(-14 * dt))
      body.setNextKinematicTranslation({ x: live.x, y: live.y, z: live.z })
      raised = rear
    }
    const h = s.yaw / 2
    const tilt = -Math.atan(live.slope) / 2
    body.setNextKinematicRotation({ x: Math.sin(tilt) * Math.cos(h), y: Math.cos(tilt) * Math.sin(h), z: -Math.sin(tilt) * Math.sin(h), w: Math.cos(tilt) * Math.cos(h) })
    // Parked, a motorbike rests on its stand.
    if (spec.moto && live.occupant === 'none' && Math.abs(s.speed) < 0.4) s.roll += (STAND_LEAN - s.roll) * (1 - Math.exp(-6 * dt))
    if (spec.bike) {
      if (live.role === 'traffic') live.pedalling = s.speed > 0.4
      if (live.pedalling && live.occupant !== 'none') live.crank = (live.crank + Math.min(s.speed * 1.8, 2.6 + s.speed * 0.62) * dt) % (Math.PI * 2)
    }
    applyCar(parts, s)
    if (spec.moto && parts.body.current) {
      // Turning about the wheel that stays down, not about the middle of the bike.
      const pivot = raised >= 0 ? spec.axleRear : spec.axleFront
      parts.body.current.rotation.x -= raised
      parts.body.current.position.set(0, -Math.sin(raised) * pivot, pivot * (1 - Math.cos(raised)))
    }
    // Riders cannot stay on in deep water: they swim.
    if (spec.moto && flood.draft > AFLOAT && live.occupant !== 'none' && !live.down) bailOut(live)

    if (fleet.playerCarId === live.id) {
      const c = drive.car
      c.x = live.x
      c.y = live.y
      c.z = live.z
      c.yaw = s.yaw
      c.speed = s.speed
      c.slip = s.slip
      c.halfWidth = spec.collider.halfExtents[0] + 0.15
      c.halfLength = spec.collider.halfExtents[2] + 0.25
      const inside = !boarding.onFoot && boarding.carId === live.id
      drive.fx.skid = !inside ? 0 : !spec.bike ? s.skid : s.skid > 0.45 ? s.skid * 0.4 : 0
      drive.fx.speed = s.speed
      const sy = Math.sin(s.yaw)
      const cy = Math.cos(s.yaw)
      const groundY = live.y + spec.collider.centreY - spec.collider.halfExtents[1] + 0.03
      for (let i = 0; i < 2; i++) {
        const lx = spec.moto ? 0 : i === 0 ? REAR_X : -REAR_X
        drive.fx.rear[i * 3] = live.x + lx * cy + spec.axleRear * sy
        drive.fx.rear[i * 3 + 1] = groundY
        drive.fx.rear[i * 3 + 2] = live.z - lx * sy + spec.axleRear * cy
      }
      if (inside) {
        playerRig.position.set(live.x, live.y + (spec.moto ? 0.1 : 0.4), live.z)
      }
    }
  })

  const [hx, hy, hz] = spec.collider.halfExtents
  return (
    <RigidBody ref={bodyRef} type="kinematicPosition" position={[entry.x, (entry.y ?? 0) + (entry.role === 'parked' ? 0.6 : 0.12), entry.z]} rotation={[0, entry.yaw, 0]} colliders={false}>
      <CuboidCollider ref={colliderRef} args={[hx, hy, hz]} position={[0, spec.collider.centreY, 0]} />
      <VehicleModel spec={spec} paint={paint} parts={parts} live={live} />
    </RigidBody>
  )
})
