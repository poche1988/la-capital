import { useCastHumans, useCitizens, useClips } from '../player/humans'
import { useCitizenCrowd } from '../people/crowd'
import { CITIZENS, dice, lookOf, type Look } from '../people/looks'
import { newSidestep, stepAside, STUMBLE, type Sidestep } from '../people/sidestep'
import { aloft } from '../fly/fly'
import { drive } from '../vehicle/vehicleStore'
import { streetPeople } from '../vehicle/yield'
import { playerRig } from '../player/rig'
import { reliefAt } from '../../world/relief'
import { useQualitySettings } from '../quality/quality'
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { Frustum, Matrix4, Sphere } from 'three'
import { KIT } from '../player/clubKit'
import { combat, type Club, type NearbyPed } from '../combat/combat'
import { createRng, range, deriveSeed } from '../world/rng'
import { clubZone, thugShare, dangerAt } from './barrios'
import { sidewalkPose, stroll, walkingPhase } from '../player/gait'
import { localSidewalk, stablePopulation } from './crowdTiles'
import { footprintIndex } from './streetFurniture'
import { streetIndex, walks } from './pedestrianRoutes'
import { STADIUM_CLUB } from './stadiums'
import type { ChunkData, StadiumInfo } from './types'

const MAX_NPCS = 1200
/** Assumption (see docs/GAME_DESIGN.md): fans cluster near their ground, colour the zone of their
 * club and are seen here and there in the rest of the city. */
const FAN_SHARE_NEAR_STADIUM = 0.6
const FAN_SHARE_ELSEWHERE = 0.12
const FAN_SHARE_ZONE = 0.3
/** Supporters in a hooded top instead of the shirt. */
const HOODS = 0.3
const NEAR_STADIUM = 220
const AWAY_FAN_SHARE = 0.12

/** Size of the figures: that of the player's (Avatar.tsx), give or take. */
const SIZE = { man: 0.93, woman: 0.88 } as const
/** Nobody but the nearest few is worth a skeleton of their own; the rest are drawn in the same poses by the crowd. */
const FIGURES_WITHIN = 34

interface Walker {
  readonly id: string
  readonly points: readonly number[]
  readonly speed: number
  readonly offset: number
  readonly look: Look
  readonly wide: number
  readonly tall: number
  /** Metres between stops, and seconds each one lasts. */
  readonly leg: number
  readonly rest: number
  readonly aside: Sidestep
  /** Metres they keep to the right of the middle of the pavement. */
  readonly lane: number
  readonly club: Club | null
  readonly thug: boolean
}

function walkersForChunk(chunk: ChunkData, stadiums: readonly StadiumInfo[], seed: number, clear: (x:number,z:number)=>boolean): Walker[] {
  const roads = walks(chunk.roads,localSidewalk(chunk,clear))
  if (roads.length === 0) return []
  const rng = createRng(deriveSeed(seed, chunk.cx * 7919 + chunk.cz * 104729 + 17))
  const centre = { x: (chunk.cx + 0.5) * 250, z: (chunk.cz + 0.5) * 250 }
  let nearest: StadiumInfo | undefined
  let nearestDist = Infinity
  for (const s of stadiums) {
    const d = Math.hypot(s.x - centre.x, s.z - centre.z)
    if (STADIUM_CLUB[s.id] && d < nearestDist) [nearest, nearestDist] = [s, d]
  }
  const fanShare = nearestDist < NEAR_STADIUM ? FAN_SHARE_NEAR_STADIUM : 0
  // Separate dice, so the rest of the crowd stays as it was.
  const trouble = createRng(deriveSeed(seed, chunk.cx * 6151 + chunk.cz * 3079 + 5))
  const count = Math.min(46, 14 + Math.floor(chunk.buildings.length / 2), roads.length * 3)
  const out: Walker[] = []
  /** Who already walks each street, the last ones first. */
  const met = new Map<readonly number[], number[]>()
  for (let i = 0; i < count; i++) {
    const j = i % roads.length
    if (!j) {
      for (let k=roads.length-1;k>0;k--) {
        const ix=Math.floor(rng()*(k+1))
        const tmp=roads[k]!
        roads[k]=roads[ix]!
        roads[ix]=tmp
      }
    }
    const road = roads[j]
    if (!road) continue
    let dress: { top?: string; legs?: string } = {}
    let club: Club | null = null
    const turf = clubZone(road[0]!, road[1]!)
    if (rng() < (fanShare || FAN_SHARE_ELSEWHERE + FAN_SHARE_ZONE * turf.strength)) {
      const home = (fanShare && nearest && STADIUM_CLUB[nearest.id]) || turf.club
      const visitors = fanShare ? AWAY_FAN_SHARE : 0.5 - 0.46 * turf.strength
      club = rng() < visitors ? (home === 'fiebre' ? 'guerreros' : 'fiebre') : home
      dress = { top: trouble() < HOODS ? KIT[club].hood : KIT[club].shirt, legs: '#1c1d21' }
    }
    const female = rng() < .5
    const thug = !female && !club && trouble() < thugShare(dangerAt(road[0]!, road[1]!))
    if (thug) dress = { top: '#1b1b1f', legs: '#2c3a52' }
    const id = `${chunk.id}#${i}`
    const company = met.get(road) ?? []
    const look = lookOf(id, { female, ...dress, not: company.slice(0, 4) })
    met.set(road, [look.who, ...company])
    const [slow, fast] = CITIZENS[look.who]!.pace
    const tall = (female ? SIZE.woman : SIZE.man) * range(rng, 0.95, 1.06)
    out.push({
      id,
      points: road,
      speed: range(rng, slow, fast),
      offset: range(rng, 0, 600),
      look,
      thug,
      tall,
      wide: tall * range(rng, 0.95, 1.08),
      leg: range(rng, 35, 160),
      rest: dice(id, 9) < 0.35 ? range(rng, 5, 14) : range(rng, 1.2, 3),
      aside: newSidestep(),
      lane: 0.12 + 0.38 * dice(id, 11),
      club,
    })
  }
  return out
}

interface Close {
  w: Walker
  x: number
  z: number
  yaw: number
  distance: number
  phase: number
  still: number
  breath: number
}
const nearest = (a: Close, b: Close): number => a.distance - b.distance
const GROUND = 0.07
/** People who overtake or walk abreast lean out to the side each of them already keeps to, so that nobody walks through anybody. */
const ABREAST = 1.3
function makeRoom(close: readonly Close[]): void {
  for (let i = 0; i < close.length; i++) {
    const a = close[i]!
    for (let j = i + 1; j < close.length; j++) {
      const b = close[j]!
      const d = Math.hypot(a.x - b.x, a.z - b.z)
      if (d >= ABREAST) continue
      const k = 0.34 * (1 - d / ABREAST)
      const right = a.w.lane >= b.w.lane ? 1 : -1
      // Coming the other way, both already pass on their own right.
      const against = Math.cos(a.yaw - b.yaw) < 0
      a.x -= Math.cos(a.yaw) * k * right
      a.z += Math.sin(a.yaw) * k * right
      b.x += Math.cos(b.yaw) * k * (against ? -right : right)
      b.z -= Math.sin(b.yaw) * k * (against ? -right : right)
    }
  }
}

/** Walkers within this distance of the player can be punched, run over or start a brawl. */
const NEARBY = 50
const nearbyPool: NearbyPed[] = []

/** Writes walker `i` of this frame into the shared nearby list, reusing records to avoid per-frame garbage. */
function publish(i: number, w: Walker, x: number, z: number, heading: number, phase: number): void {
  const rec = (nearbyPool[i] ??= { id: '', x: 0, z: 0, heading: 0, phase: 0, scale: 1, shirt: '', club: null })
  rec.id = w.id
  rec.x = x
  rec.z = z
  rec.heading = heading
  rec.phase = phase
  rec.female = CITIZENS[w.look.who]!.female
  rec.build = w.wide / w.tall
  rec.scale = w.tall
  rec.shirt = w.look.top
  rec.look = w.look
  rec.club = w.club
  rec.thug = w.thug
  combat.nearby[i] = rec
}
const view = new Frustum()
const clip = new Matrix4()
const bounds = new Sphere()
bounds.radius = 2.5

/** Pedestrians pacing the roads of the loaded chunks; colours cluster around the two stadiums. */
export function RealCrowd({
  chunks,
  stadiums,
  seed,
}: {
  chunks: readonly ChunkData[]
  stadiums: readonly StadiumInfo[]
  seed: number
}) {
  const { fogFar } = useQualitySettings()
  const size = fogFar <= 160 ? 4 : fogFar <= 200 ? 8 : 12
  const figures = useCitizens(size)
  const thugs = useCastHumans('thug', 2)
  const crowd = useCitizenCrowd(MAX_NPCS, useClips())
  /** Whose body each figure is, the people near enough to deserve one, and where the player was. */
  const cast = useRef<{ mine: (string | null)[]; close: Close[]; x: number; z: number }>({ mine: [], close: [], x: 0, z: 0 })
  const population = useMemo(() => {
    const keep = stablePopulation<Walker>()
    return (c: ChunkData, clear: (x:number,z:number)=>boolean) =>
      keep(c, () => walkersForChunk(c, stadiums, seed, clear))
  }, [stadiums, seed])
  const walkers = useMemo(
    () => {
      const streets = new Map(chunks.flatMap(c=>c.roads).map(r=>[r.id,r]))
      const offRoad = streetIndex([...streets.values()])
      const occupied = footprintIndex(chunks.flatMap(c=>c.buildings))
      const clear = (x:number,z:number)=>offRoad(x,z) && !occupied(x,z)
      return chunks.flatMap(c=>population(c, clear)).slice(0, MAX_NPCS)
    },
    [chunks, population],
  )
  useFrame(({ clock, camera }, delta) => {
    const dt = Math.min(delta, 0.05)
    view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
    const { mine, close } = cast.current
    const at = playerRig.position
    const onFoot = !drive.driving && !aloft()
    // Driving or flying, the player is nobody to bump into.
    const [vx, vz] = delta > 0 && onFoot ? [(at.x - cast.current.x) / delta, (at.z - cast.current.z) / delta] : [0, 0]
    const jumped = Math.hypot(vx, vz) > 14
    const me = { x: onFoot ? at.x : 1e9, z: at.z, vx: jumped ? 0 : vx, vz: jumped ? 0 : vz }
    cast.current.x = at.x
    cast.current.z = at.z
    let usedT = 0, trafficCount = 0, near = 0, found = 0
    const now = performance.now()
    crowd.begin()
    for (const w of walkers) {
      // Walkers taken over by the fight system (or knocked out) are drawn there until they may return.
      const away = combat.removed.get(w.id)
      if (away !== undefined && away > now) continue
      const { metres, still } = stroll(w.offset + clock.elapsedTime, w.speed, w.leg, w.rest)
      const p = sidewalkPose(w.points, metres)
      const distance = Math.hypot(at.x - p.x, at.z - p.z)
      if (away !== undefined) {
        bounds.center.set(p.x, 1 + reliefAt(p.x, p.z), p.z)
        if (distance < 50 || (distance < 180 && view.intersectsSphere(bounds))) continue
        combat.removed.delete(w.id)
      }
      if (distance > (fogFar <= 160 ? 235 : 475)) continue
      let x = p.x - Math.cos(p.heading) * w.lane
      let z = p.z + Math.sin(p.heading) * w.lane
      if (distance < 9) {
        const hit = stepAside(w.aside, x, z, p.heading, me, dt)
        if (hit > STUMBLE) combat.bumped.push({ id: w.id, vx: me.vx, vz: me.vz, speed: hit })
        x += w.aside.x
        z += w.aside.z
      } else if (w.aside.x || w.aside.z) Object.assign(w.aside, newSidestep())
      const record = (streetPeople[trafficCount++] ??= { x:0,z:0 })
      record.x=x
      record.z=z
      const phase = walkingPhase(p.travel, w.tall)
      if (distance < NEARBY) publish(near++, w, x, z, p.heading, phase)
      // Keep nearby offscreen shadow casters, skip distant walkers outside the view.
      bounds.center.set(x, 1 + reliefAt(x, z), z)
      if (distance > 32 && !view.intersectsSphere(bounds)) continue
      const breath = (clock.elapsedTime * 0.22 + w.offset) % 1
      const thug = w.thug && distance < 45 ? thugs[usedT] : undefined
      if (thug) {
        usedT++
        thug.walk(x, GROUND, z, p.heading, w.tall, w.tall, phase, still, breath, dt)
        continue
      }
      const one = (close[found] ??= { w, x: 0, z: 0, yaw: 0, distance: 0, phase: 0, still: 0, breath: 0 })
      Object.assign(one, { w, x, z, yaw: p.heading, distance, phase, still, breath })
      if (distance < FIGURES_WITHIN) found++
      else crowd.add(w.look, distance, x, GROUND, z, p.heading, w.wide, w.tall, phase, still, breath)
    }
    close.length = found
    close.sort(nearest)
    makeRoom(close)
    // A figure keeps its person for as long as they are among the nearest.
    for (let i = 0; i < size; i++) {
      const id = mine[i] ?? null
      let k = 0
      while (k < Math.min(size, found) && close[k]!.w.id !== id) k++
      if (id === null || k >= Math.min(size, found)) mine[i] = null
    }
    for (let k = 0; k < found; k++) {
      const c = close[k]!
      const { w } = c
      let i = k < size ? mine.indexOf(w.id) : -1
      if (k < size && i < 0) {
        i = mine.indexOf(null)
        mine[i] = w.id
        figures[i]!.be(w.look)
      }
      const figure = figures[i]
      if (!figure) {
        crowd.add(w.look, c.distance, c.x, GROUND, c.z, c.yaw, w.wide, w.tall, c.phase, c.still, c.breath)
        continue
      }
      // Whoever comes close gets a look, and standing about people look around.
      const [dx, dz] = [at.x - c.x, at.z - c.z]
      const towards = Math.atan2(dx, dz) - c.yaw
      const yaw = Math.atan2(Math.sin(towards), Math.cos(towards))
      if (onFoot && c.distance < 5 && Math.abs(yaw) < 1.7) figure.glance(yaw)
      else if (c.still > 0.5) figure.glance(0.8 * Math.sin(clock.elapsedTime * 0.7 + w.offset))
      figure.seenFrom(Math.hypot(camera.position.x - c.x, camera.position.z - c.z))
      figure.walk(c.x, GROUND, c.z, c.yaw, w.wide, w.tall, c.phase, c.still, c.breath, dt)
    }
    combat.nearby.length = near
    streetPeople.length = trafficCount
    for (let i = 0; i < size; i++) if (!mine[i]) figures[i]!.hide()
    for (let i = usedT; i < thugs.length; i++) thugs[i]!.hide()
    crowd.end()
  })

  return (
    <>
      {[...figures, ...thugs].map((p) => (
        <primitive key={p.model.uuid} object={p.model} />
      ))}
      {crowd.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  )
}
