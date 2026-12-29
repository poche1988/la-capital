import { useFrame } from '@react-three/fiber'
import { gaitRate } from '../player/gait'
import { useRapier } from '@react-three/rapier'
import { useEffect, useMemo, useRef } from 'react'
import { BoxGeometry, CanvasTexture, Color, CylinderGeometry, Float32BufferAttribute, Group, InstancedMesh, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, SRGBColorSpace, SphereGeometry, Vector3, type BufferGeometry, Mesh } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { falloff, sfx } from '../audio/sfx'
import { inTalk, talking } from '../audio/chats'
import { shout } from '../audio/voices'
import { speak } from '../audio/bank'
import { combat, inFront } from '../combat/combat'
import { gun } from '../combat/gun'
import { tools } from '../combat/tools'
import { voiceOf } from '../audio/streetVoices'
import { coloursOf, useCast } from '../player/cast'
import { DYE, KIT } from '../player/clubKit'
import { guardOf } from '../realWorld/barrios'
import { MOOD_EVERY, moodOf, noticeAt, TRUCE, WARNING } from './barra'
import { newDog } from '../dogs/dogs'
import { dogs } from '../dogs/dogs'
import { BREEDS } from '../dogs/breeds'
import { useCitizens, type Human } from '../player/humans'
import { lookOf } from '../people/looks'
import { playerRig } from '../player/rig'
import { useQualitySettings } from '../quality/quality'
import { cleared } from '../realWorld/landmarkRules'
import { footprintIndex } from '../realWorld/streetFurniture'
import { nearRoad } from '../realWorld/trees'
import { glowTexture } from '../realWorld/water'
import { waterAt } from '../realWorld/waterField'
import type { ChunkData } from '../realWorld/types'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { aloft } from '../fly/fly'
import { drive } from '../vehicle/vehicleStore'
import { FIELD, kickBall, newMatch, stepMatch, type Match } from './football'
import { findBarras, findGatherings, planted, trunkTest, type Gathering } from './gatherings'

/** Metres at which a gathering comes to life. */
const SHOWN = 62
/** Metres from which a group starts singing, seconds between two songs (at least, and at most on top), and of a beat (tools/assets/audio/voices.py). */
const SONG_FROM = 55
const SONG_EVERY = [18, 32] as const
const BEAT = 0.42
const SIZE = 0.92
const GROUND = 0.07
/** Height of a deck chair, against the chair the clip was made for, and how far back the hips are. */
const SEAT_DROP = 0.06
const SHIRTS = ['#e8e2d0', '#6f8fa3', '#c9b26a', '#7ea17a', '#b87a8a', '#d9d9d9', '#c8884a', '#7fb4cf'] as const
/** Sides of the kick-abouts: striped sky blue, the club colours of the city without crests, bibs. */
const SIDES = [['#b3161b', '#f1c21b'], ['#7fb8dd', '#f3f1ea'], ['#1b3f9c', '#c62f2f'], ['#2f8f4e', '#e08a2a']] as const
const FABRIC = ['#2f6fa8', '#c23b32', '#2f8f63', '#e0a93a'] as const

interface Person {
  readonly id: string
  readonly female: boolean
  readonly shirt: string
  readonly build: number
  human: Human | null
  x: number
  z: number
  yaw: number
}
interface Scene {
  readonly g: Gathering
  readonly people: Person[]
  readonly match: Match | null
  readonly props: Group
  /** Whose turn it is with the mate, and since when. */
  turn: number
  since: number
  time: number
  started: boolean
  /** Lads of a club: seconds until they make up their minds again. */
  mood: number
  warned: boolean
  /** Seconds left of the song they are singing. */
  singing: number
}

const PEOPLE = { picado: 6, mate: 4, asado: 4, charla: 3, barra: 4 } as const

type Block = readonly [x: number, y: number, z: number, w: number, h: number, d: number, color: string, tilt?: number]
function blocks(list: readonly Block[]): BufferGeometry {
  const c = new Color()
  return mergeGeometries(list.map(([x, y, z, w, h, d, color, tilt = 0]) => {
    const g = new BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z)
    const { r, g: green, b } = c.set(color)
    g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [r, green, b]).flat(), 3))
    return g
  }))
}
/** Folding deck chair facing +z, its seat about the origin. */
const chair = (fabric: string): Block[] => [
  [0, 0.4, 0, 0.5, 0.025, 0.46, fabric, 0.06],
  [0, 0.72, -0.31, 0.5, 0.66, 0.025, fabric, -0.28],
  ...[-0.27, 0.27].flatMap((x): Block[] => [
    [x, 0.21, 0.02, 0.025, 0.025, 0.72, '#c9ccce', 0.62],
    [x, 0.21, 0.02, 0.025, 0.025, 0.72, '#c9ccce', -0.62],
    [x, 0.62, -0.02, 0.04, 0.025, 0.46, '#c9ccce'],
  ]),
]
const grill: Block[] = [
  [0, 0.42, 0, 1.15, 0.05, 0.62, '#2a2a2b'],
  [0, 0.52, -0.3, 1.15, 0.2, 0.03, '#2a2a2b'],
  [0, 0.47, 0, 1, 0.05, 0.5, '#d2541c'],
  ...[-0.5, 0.5].flatMap((x): Block[] => [-0.25, 0.25].map((z): Block => [x, 0.2, z, 0.05, 0.42, 0.05, '#2a2a2b'])),
  ...Array.from({ length: 11 }, (_, i): Block => [-0.5 + i * 0.1, 0.66, 0, 0.012, 0.012, 0.6, '#8d8f90']),
  ...[-0.36, -0.2, -0.05].flatMap((x): Block[] => [-0.12, 0.1].map((z): Block => [x, 0.69, z, 0.07, 0.05, 0.17, '#7a2f1c'])),
  [0.28, 0.69, 0, 0.32, 0.06, 0.4, '#5c2a18'],
  // Folding table with bread, a bottle and a salad.
  [1.35, 0.7, 0.1, 0.9, 0.03, 0.6, '#e7e2d6'],
  ...[-0.4, 0.4].flatMap((x): Block[] => [-0.22, 0.22].map((z): Block => [1.35 + x, 0.35, 0.1 + z, 0.03, 0.7, 0.03, '#9aa0a4'])),
  [1.15, 0.76, 0.05, 0.3, 0.09, 0.14, '#d9a55b'],
  [1.6, 0.86, 0.2, 0.08, 0.3, 0.08, '#2c1a12'],
]
const cooler: Block[] = [[0, 0.17, 0, 0.52, 0.34, 0.32, '#2f6fa8'], [0, 0.37, 0, 0.55, 0.06, 0.35, '#f0f0ec']]

/** The flag of a corner, planted against the wall, and the bass drum. */
const flag = (a: string, b: string): Block[] => [
  [-0.32, 1.5, -1.75, 0.035, 3, 0.035, '#d8d2c2'],
  [-0.32, 2.7, -1.03, 0.012, 0.42, 1.42, a],
  [-0.32, 2.28, -1.03, 0.012, 0.42, 1.42, b],
]
function drum(a: string, b: string): BufferGeometry {
  const c = new Color()
  const paint = (g: BufferGeometry, hex: string): BufferGeometry => {
    const { r, g: green, b: blue } = c.set(hex)
    return g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [r, green, blue]).flat(), 3))
  }
  return mergeGeometries([paint(new CylinderGeometry(0.33, 0.33, 0.3, 22).translate(0, 0.16, 0), a), paint(new CylinderGeometry(0.335, 0.335, 0.1, 22).translate(0, 0.16, 0), b), paint(new CylinderGeometry(0.315, 0.315, 0.325, 22).translate(0, 0.16, 0), DYE.white)])
}

function ballTexture(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = '#f4f4f0'
  g.fillRect(0, 0, 128, 64)
  g.fillStyle = '#17181a'
  for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
    g.beginPath()
    g.ellipse(((i + (j % 2) / 2) * 128) / 6 + 6, 11 + j * 21, 6.5, 6, 0, 0, 7)
    g.fill()
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

const hand = new Vector3()
const reachTo = new Vector3()
const foot = new Vector3()
const puff = new Object3D()
const hidden = new Matrix4().makeScale(0, 0, 0)

/** People enjoying the parks. They count as passers-by: they can be greeted with a punch or run over like anyone else. */
export function SocialLife({ chunks }: { chunks: readonly ChunkData[] }) {
  const { world, rapier } = useRapier()
  const { fogFar } = useQualitySettings()
  const light = fogFar <= 160
  // Kept apart so that a round of mate always finds the women it was planned with.
  const men = useCitizens(light ? 6 : 10)
  const women = useCitizens(light ? 2 : 5)
  const kit = useMemo(() => {
    const root = new Group()
    const cloth = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
    const map = ballTexture()
    const ball = new Mesh(new SphereGeometry(0.11, 18, 14), new MeshStandardMaterial({ map, roughness: 0.55 }))
    ball.castShadow = true
    const gourd = new Mesh(blocks([[0, 0, 0, 0.001, 0.001, 0.001, '#000']]), cloth)
    gourd.geometry.dispose()
    gourd.geometry = mergeGeometries([new SphereGeometry(0.043, 10, 8).scale(1, 1.1, 1), new CylinderGeometry(0.005, 0.005, 0.13, 6).rotateZ(-0.3).translate(0.03, 0.075, 0)].map((g, i) => {
      g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => (i ? [0.75, 0.75, 0.78] : [0.25, 0.1, 0.04])).flat(), 3))
      return g.toNonIndexed()
    }))
    const flask = new Mesh(mergeGeometries([new CylinderGeometry(0.055, 0.055, 0.27, 14).translate(0, 0.135, 0), new CylinderGeometry(0.035, 0.045, 0.06, 12).translate(0, 0.3, 0)].map((g, i) => {
      g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => (i ? [0.03, 0.03, 0.03] : [0.05, 0.2, 0.11])).flat(), 3))
      return g
    })), cloth)
    const chairs = FABRIC.map((f) => blocks(chair(f)))
    const fire = blocks(grill)
    const box = blocks(cooler)
    // Two heaps of clothes for a goal.
    const heaps = blocks([-1, 1].flatMap((end): Block[] => [-1, 1].flatMap((s): Block[] => [
      [end * FIELD.long, 0.07, s * FIELD.goal, 0.42, 0.13, 0.34, s > 0 ? '#2b4a7a' : '#7a2b30'],
      [end * FIELD.long + 0.05, 0.17, s * FIELD.goal + 0.04, 0.28, 0.09, 0.24, end > 0 ? '#d8d3c4' : '#3a3d42'],
    ])))
    const colours = { fiebre: [DYE.red, DYE.black], guerreros: [DYE.blue, DYE.yellow] } as const
    const flags = { fiebre: blocks(flag(...colours.fiebre)), guerreros: blocks(flag(...colours.guerreros)) }
    const drums = { fiebre: drum(...colours.fiebre), guerreros: drum(...colours.guerreros) }
    const smoke = new InstancedMesh(new PlaneGeometry(0.55, 0.55), new MeshBasicMaterial({ map: glowTexture(), color: '#c9c8c4', transparent: true, opacity: 0.3, depthWrite: false }), 14)
    smoke.frustumCulled = false
    ball.visible = gourd.visible = flask.visible = smoke.visible = false
    root.add(ball, gourd, flask, smoke)
    return { root, cloth, map, ball, gourd, flask, chairs, fire, box, heaps, smoke, flags, drums }
  }, [])
  useDisposeOnUnmount(kit, (k) => {
    for (const g of [k.ball.geometry, k.gourd.geometry, k.flask.geometry, ...k.chairs, k.fire, k.box, k.heaps, k.smoke.geometry, ...Object.values(k.flags), ...Object.values(k.drums)]) g.dispose()
    k.cloth.dispose()
    k.map.dispose()
    ;(k.ball.material as MeshStandardMaterial).dispose()
    ;(k.smoke.material as MeshBasicMaterial).dispose()
    k.smoke.dispose()
  })
  const state = useRef<{ places: Gathering[]; scenes: Map<string, Scene>; look: number; clock: number; trees: number; truce: number; song: number }>({ places: [], scenes: new Map(), look: 0, clock: 0, trees: -1, truce: TRUCE, song: 6 })
  if (import.meta.env.DEV) Object.assign((globalThis as unknown as { __lc?: object }).__lc ?? {}, { social: state })

  const drop = (s: Scene): void => {
    for (const p of s.people) p.human?.hide()
    for (const p of s.people) p.human = null
    kit.root.remove(s.props)
  }
  // Trunks and walls get their colliders a moment after the sectors arrive.
  useEffect(() => {
    const st = state.current
    const find = (): void => {
      st.trees = planted.version
      const byCell = new Map(chunks.map((c) => [`${c.cx}_${c.cz}`, c]))
      const occupied = footprintIndex(chunks.flatMap((c) => c.buildings))
      const clear = trunkTest([...planted.posts, ...planted.park])
      const flags = rapier.QueryFilterFlags.EXCLUDE_KINEMATIC | rapier.QueryFilterFlags.EXCLUDE_DYNAMIC
      const around = {
        occupied,
        onRoad: (x: number, z: number) => {
          const c = byCell.get(`${Math.floor(x / 250)}_${Math.floor(z / 250)}`)
          return !c || nearRoad(c, x, z, 0.8)
        },
        wet: (x: number, z: number) => waterAt(x, z) !== null,
        taken: cleared,
        free: (x: number, z: number, yaw: number, long: number, wide: number) => clear(x, z, yaw, long, wide) && world.intersectionWithShape({ x, y: 1.1, z }, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, new rapier.Cuboid(wide, 0.7, long), flags) === null,
      }
      const parks = findGatherings(chunks, around)
      st.places = [...parks, ...findBarras(chunks, around, parks)]
      const known = new Set(st.places.map((p) => p.id))
      for (const [key, s] of st.scenes) {
        if (known.has(key)) continue
        drop(s)
        st.scenes.delete(key)
      }
    }
    const first = window.setTimeout(find, 1500)
    // The big park brings its trees when its own files have arrived.
    const again = window.setInterval(() => {
      if (st.trees >= 0 && st.trees !== planted.version) find()
    }, 1000)
    return () => {
      window.clearTimeout(first)
      window.clearInterval(again)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chunks, world, rapier])
  useEffect(() => {
    const st = state.current
    men.forEach((h) => h.hide())
    women.forEach((h) => h.hide())
    return () => {
      st.scenes.forEach(drop)
      st.scenes.clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [men, women])

  const open = (g: Gathering): Scene => {
    const roll = (k: number): number => Math.abs(Math.sin(g.seed * 991 + k * 17.3) * 43758.5453) % 1
    const count = g.kind === 'picado' ? (light ? 4 : PEOPLE.picado) : PEOPLE[g.kind]
    const match = g.kind === 'picado' ? newMatch(count / 2) : null
    const sides = SIDES[Math.floor(roll(1) * SIDES.length)]!
    const props = new Group()
    props.position.set(g.x, GROUND, g.z)
    props.rotation.y = g.yaw
    const put = (geometry: BufferGeometry, x = 0, z = 0, yaw = 0): void => {
      const m = new Mesh(geometry, kit.cloth)
      m.position.set(x, 0, z)
      m.rotation.y = yaw
      m.castShadow = m.receiveShadow = true
      props.add(m)
    }
    const people: Person[] = []
    for (let i = 0; i < count; i++) {
      const female = g.kind === 'picado' || g.club ? false : roll(i + 5) < 0.5
      const p: Person = { id: `${g.id}#${i}`, female, shirt: g.club ? KIT[g.club][roll(i + 11) < 0.55 ? 'shirt' : 'hood'] : match ? sides[match.players[i]!.side]! : SHIRTS[Math.floor(roll(i + 11) * SHIRTS.length)]!, build: 0.9 + roll(i + 23) * 0.25, human: null, x: g.x, z: g.z, yaw: 0 }
      if (g.kind === 'barra') {
        // Leaning about in a row, their backs to the wall, looking at the street and at each other.
        const [lx, lz] = [i % 2 ? 0.12 : -0.1, (i - 1.5) * 0.95]
        const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)]
        p.x = g.x + lx * c + lz * s
        p.z = g.z - lx * s + lz * c
        p.yaw = g.yaw + Math.PI / 2 + (i - 1.5) * 0.45
      } else if (!match) {
        // In a ring, looking at each other.
        const a = (i / count) * Math.PI * 2 + 0.3
        const r = g.kind === 'charla' ? 0.85 : 1.35
        const cook = g.kind === 'asado' && i === 0
        const [lx, lz] = cook ? [0, -1.35] : [Math.sin(a) * r, Math.cos(a) * r + (g.kind === 'asado' ? 0.9 : 0)]
        const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)]
        p.x = g.x + lx * c + lz * s
        p.z = g.z - lx * s + lz * c
        p.yaw = cook ? g.yaw : g.yaw + a + Math.PI
        if (g.kind === 'mate') put(kit.chairs[Math.floor(roll(i + 31) * kit.chairs.length)]!, lx, lz, a + Math.PI)
      }
      people.push(p)
    }
    if (g.club) {
      put(kit.flags[g.club])
      if (roll(60) < 0.6) put(kit.drums[g.club], 0.1, 1.95)
    }
    if (g.kind === 'picado') put(kit.heaps, 0, 0, -Math.PI / 2)
    if (g.kind === 'mate') put(kit.box, 0.2, 0.1, 0.6)
    if (g.kind === 'asado') {
      put(kit.fire, 0, -0.6)
      put(kit.box, -1.5, -0.4, 0.4)
    }
    kit.root.add(props)
    const own = BREEDS[(['bulldog', 'salchicha', 'callejero'] as const)[Math.floor(roll(41) * 3)]!]
    if (g.kind !== 'picado' && !g.club && roll(40) < 0.55 && dogs.length < 11) {
      const breed = (Object.keys(BREEDS) as (keyof typeof BREEDS)[]).find((k) => BREEDS[k] === own)!
      const d = newDog(breed, own.coats[Math.floor(roll(42) * own.coats.length)]!, 'pet', g.x + Math.cos(g.yaw) * 2.1, g.z - Math.sin(g.yaw) * 2.1)
      Object.assign(d, { mode: 'rest', left: 1e9, lie: 1 })
      dogs.push(d)
    }
    return { g, people, match, props, turn: 0, since: 0, time: roll(50) * 20, started: false, mood: 0.6, warned: false, singing: 0 }
  }

  /** The lads of a corner size up whoever goes past; returns whether they are staring. */
  const watch = (s: Scene, club: 'fiebre' | 'guerreros', dt: number, away: (p: Person) => boolean): boolean => {
    const me = playerRig.position
    const { id, bare } = useCast.getState()
    const colours = coloursOf(id, bare && !tools.painting)
    const guard = guardOf(club, s.g.x, s.g.z)
    const notice = noticeAt(guard)
    const distance = aloft() || me.y > 6 || combat.player.downT >= 0 ? Infinity : Math.hypot(s.g.x - me.x, s.g.z - me.z)
    s.mood -= dt
    if (distance > notice * 1.6) s.warned = false
    if (s.mood <= 0 && distance < notice) {
      const here = s.people.filter((p) => p.human && !away(p))
      const mood = moodOf(club, colours, distance, { driving: drive.driving, armed: gun.drawn, painting: tools.painting, warned: s.warned, truce: state.current.truce > 0, guard }, Math.random())
      const who = here[Math.floor(Math.random() * here.length)]
      s.mood = MOOD_EVERY * (0.8 + Math.random() * 0.6)
      if (who && mood) {
        const rival = mood !== 'cheer'
        if (rival && !s.warned) {
          s.warned = true
          s.mood = WARNING * (1 - 0.5 * guard)
        }
        shout(club === 'fiebre' ? (rival ? 'redBad' : 'red') : rival ? 'blueBad' : 'blue', who, voiceOf(who.id), { female: false, rough: true, reach: 40 })
        if (mood === 'attack') combat.riled.push(...here.slice(0, (Math.random() < 0.5 ? 1 : 2) + Math.round(guard)).map((p) => p.id))
      }
    }
    return colours !== null && colours !== club && distance < notice
  }

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05)
    const st = state.current
    const me = playerRig.position
    const now = performance.now()
    st.clock += dt
    st.song -= dt
    st.truce = combat.player.downT >= 0 ? TRUCE : Math.max(0, st.truce - dt)
    st.look += dt
    if (st.look > 0.5) {
      st.look = 0
      // The nearest ones that the figures reach for.
      let [freeM, freeF] = [men.length, women.length]
      const near = st.places.map((g) => ({ g, d: Math.hypot(g.x - me.x, g.z - me.z) })).filter((q) => q.d < SHOWN).sort((p, q) => p.d - q.d)
      const keep = new Set<string>()
      let games = 0
      for (const { g } of near) {
        const s = st.scenes.get(g.id) ?? open(g)
        const f = s.people.filter((p) => p.female).length
        // One ball and one round of mate at a time are plenty to look at.
        if (s.people.length - f > freeM || f > freeF || (s.match && games) || (!s.match && [...keep].filter((k) => st.scenes.get(k)?.g.kind === g.kind).length > (g.kind === 'barra' ? 1 : 0))) {
          if (!st.scenes.has(g.id)) kit.root.remove(s.props)
          continue
        }
        if (s.match) games++
        freeM -= s.people.length - f
        freeF -= f
        keep.add(g.id)
        st.scenes.set(g.id, s)
      }
      for (const [key, s] of st.scenes)
        if (!keep.has(key)) {
          drop(s)
          st.scenes.delete(key)
        }
      const busy = new Set([...st.scenes.values()].flatMap((s) => s.people.map((p) => p.human)))
      for (const s of st.scenes.values())
        for (const p of s.people) {
          if (p.human) continue
          const h = (p.female ? women : men).find((q) => !busy.has(q))
          if (!h) continue
          busy.add(h)
          p.human = h
          h.be(lookOf(p.id, { female: p.female, top: p.shirt }))
          h.pose('Idle_Loop', Math.random())
        }
    }

    kit.ball.visible = kit.gourd.visible = kit.flask.visible = kit.smoke.visible = false
    for (const s of st.scenes.values()) {
      const { g, match } = s
      s.time += dt
      s.since += dt
      const [sin, cos] = [Math.sin(g.yaw), Math.cos(g.yaw)]
      const away = (p: Person): boolean => {
        const until = combat.removed.get(p.id)
        if (until === undefined) return false
        if (until > now) return true
        combat.removed.delete(p.id)
        return false
      }
      // The game goes on without those who had to leave.
      if (match) {
        s.people.forEach((p, i) => (match.players[i]!.out = away(p)))
        const { ball: b } = match
        // Field frame: x along the length, which is the scene's +z.
        const [dx, dz] = [me.x - g.x, me.z - g.z]
        const [fx, fz] = [dx * sin + dz * cos, dx * cos - dz * sin]
        const P = combat.player
        const [wx, wz] = [g.x + b.x * sin + b.z * cos, g.z + b.x * cos - b.z * sin]
        const facing = P.facing - g.yaw
        const swing = P.punchT > 0.1 && P.punchT < 0.2 && inFront(me.x, me.z, P.facing, wx, wz, 1.5, 1.2)
        if (!drive.driving && !aloft() && b.y < 0.9 && (swing || Math.hypot(b.x - fx, b.z - fz) < 0.55)) {
          kickBall(match, Math.cos(facing), Math.sin(facing), swing ? 15 : 5.5, swing ? 4 : 0.6)
        }
        stepMatch(match, dt)
        if (match.thud > 0.2) {
          sfx.kick(match.thud * falloff(Math.hypot(me.x - wx, me.z - wz)))
          // A goal has its own shout; the rest is asking for the ball.
          const goal = match.joy > 0
          if (goal || Math.random() < 0.3) shout('football', { x: wx, z: wz }, Math.floor(b.x * 7) + 40, { female: false, rough: true, reach: 28, take: goal ? 2 : [0, 1, 3][Math.floor(Math.random() * 3)]! })
        }
        kit.ball.visible = true
        kit.ball.position.set(wx, GROUND + b.y, wz)
        const v = Math.hypot(b.vx, b.vz)
        if (v > 0.05) kit.ball.rotateOnWorldAxis(reachTo.set((b.vx * cos - b.vz * sin) / v, 0, -(b.vx * sin + b.vz * cos) / v), (v * dt) / 0.11)
      }
      const eyed = g.club ? watch(s, g.club, dt, away) : false
      if (g.club) {
        // Around their ground they break into song now and then, one group at a time.
        s.singing -= dt
        if (st.song <= 0 && !eyed && guardOf(g.club, g.x, g.z) > 0 && Math.hypot(me.x - g.x, me.z - g.z) < SONG_FROM && s.people.filter((p) => p.human && !away(p)).length > 2) {
          const seconds = speak(g.club === 'fiebre' ? 'chantRed' : 'chantBlue', { at: g, reach: 42, v: 0.9 })
          s.singing = seconds
          st.song = seconds ? seconds + SONG_EVERY[0] + Math.random() * SONG_EVERY[1] : 2
        }
      }
      s.people.forEach((p, i) => {
        const h = p.human
        if (!h) return
        if (away(p)) {
          h.hide()
          return
        }
        let clip = 'Idle_Talking_Loop'
        let rate = 0.9 + ((i * 7) % 5) * 0.05
        let y = GROUND
        // Whoever is heard is who moves; with nobody heard they take turns.
        const listening = s.people.some((q) => inTalk(q.id)) ? !talking(p.id) : Math.floor(s.time / 5) % s.people.length !== i
        if (match) {
          const q = match.players[i]!
          p.x = g.x + q.x * sin + q.z * cos
          p.z = g.z + q.x * cos - q.z * sin
          // yaw 0 of the field frame looks along +z of it, which is the scene's +x.
          p.yaw = g.yaw + Math.PI / 2 - q.yaw
          const joy = match.joy > 0 && q.side === match.winner
          clip = joy && q.speed < 1 ? 'Dance_Loop' : q.speed < 0.25 ? 'Idle_Loop' : q.speed < 2 ? 'Walk_Loop' : q.speed < 4.6 ? 'Jog_Fwd_Loop' : 'Sprint_Loop'
          rate = clip === 'Dance_Loop' ? 1.2 : gaitRate(clip, q.speed, SIZE * p.build)
          if (q.kick < 0.32) {
            // The leg goes through the ball.
            const k = q.kick / 0.32
            const out = -0.25 + 1.05 * k
            const [ys, yc] = [Math.sin(p.yaw), Math.cos(p.yaw)]
            h.hold('legR', foot.set(p.x + ys * out - yc * 0.08, GROUND + 0.12 + 0.5 * k * k, p.z + yc * out + ys * 0.08), Math.sin(k * Math.PI))
          }
        } else if (g.kind === 'mate') {
          clip = listening ? 'Sitting_Idle_Loop' : 'Sitting_Talking_Loop'
          y -= SEAT_DROP
        } else if (eyed) p.yaw += Math.atan2(Math.sin(Math.atan2(me.x - p.x, me.z - p.z) - p.yaw), Math.cos(Math.atan2(me.x - p.x, me.z - p.z) - p.yaw)) * (1 - Math.exp(-6 * dt))
        else if (listening) clip = 'Idle_Loop'
        if (s.singing > 0) {
          // Jumping to the beat, an arm in the air.
          const beat = (s.singing / BEAT) * Math.PI + i * 0.25
          clip = 'Idle_Loop'
          y += Math.abs(Math.sin(beat)) * (0.1 + ((i * 5) % 3) * 0.04)
          const [ys, yc] = [Math.sin(p.yaw), Math.cos(p.yaw)]
          h.hold(i % 2 ? 'armL' : 'armR', reachTo.set(p.x + ys * (0.3 + 0.18 * Math.sin(beat * 2)) + (i % 2 ? 1 : -1) * yc * 0.24, y + 1.82, p.z + yc * (0.3 + 0.18 * Math.sin(beat * 2)) - (i % 2 ? 1 : -1) * ys * 0.24), 1)
        }
        const m = h.model
        m.visible = true
        m.position.set(p.x, y, p.z)
        m.rotation.set(0, p.yaw, 0)
        m.scale.set(p.build, 1, p.build).multiplyScalar(SIZE)
        if (g.kind === 'mate') {
          // The mate goes round: poured by the first, drunk by each in turn, back to the first.
          const holder = s.turn % 2 ? 1 + ((s.turn >> 1) % (s.people.length - 1)) : 0
          if (i === holder) {
            if (s.since > (holder ? 6.5 : 3)) {
              s.turn++
              s.since = 0
            }
            const k = Math.min(1, s.since * 1.6)
            const [ys, yc] = [Math.sin(p.yaw), Math.cos(p.yaw)]
            const sip = holder ? 0.5 + 0.5 * Math.sin(Math.min(1, Math.max(0, s.since - 1.2)) * Math.PI - Math.PI / 2) * (s.since < 5 ? 1 : 0) : 0
            // Before the mouth when drinking, over the knees when pouring.
            reachTo.set(p.x + ys * (0.42 - 0.14 * sip) - yc * 0.12, y + 0.86 + 0.3 * sip, p.z + yc * (0.42 - 0.14 * sip) + ys * 0.12)
            h.hold('armR', reachTo, k)
            if (!holder) h.hold('armL', foot.set(p.x + ys * 0.42 + yc * 0.08, y + 1.02, p.z + yc * 0.42 - ys * 0.08), k)
            h.animate(clip, dt, rate)
            h.bone('DEF-f_middle01R', hand)
            kit.gourd.visible = true
            kit.gourd.position.copy(hand)
            kit.gourd.rotation.y = p.yaw + Math.PI
            kit.flask.visible = true
            if (!holder) {
              h.bone('DEF-f_middle01L', hand)
              kit.flask.position.copy(hand).setY(hand.y - 0.13)
              kit.flask.rotation.set(0, 0, 0)
            } else kit.flask.position.set(s.people[0]!.x + Math.cos(s.people[0]!.yaw) * 0.45, GROUND, s.people[0]!.z - Math.sin(s.people[0]!.yaw) * 0.45)
            return
          }
        }
        if (g.kind === 'asado' && i === 0) {
          const [ys, yc] = [Math.sin(p.yaw), Math.cos(p.yaw)]
          const t = s.time * 0.8
          h.hold('armR', reachTo.set(p.x + ys * 0.62 - yc * (0.2 + 0.18 * Math.sin(t)), 0.95 + 0.06 * Math.sin(t * 2.3), p.z + yc * 0.62 + ys * (0.2 + 0.18 * Math.sin(t))), 1)
        }
        h.animate(clip, dt, rate)
      })
      if (g.kind === 'asado') {
        kit.smoke.visible = true
        for (let i = 0; i < kit.smoke.count; i++) {
          const k = (s.time * 0.28 + i / kit.smoke.count) % 1
          const [lx, lz] = [Math.sin(i * 2.4) * 0.3 + k * 0.5, -0.6 + Math.cos(i * 1.7) * 0.15]
          if (k > 0.97) {
            kit.smoke.setMatrixAt(i, hidden)
            continue
          }
          puff.position.set(g.x + lx * cos + lz * sin, 0.75 + k * 2.4, g.z - lx * sin + lz * cos)
          puff.quaternion.copy(camera.quaternion)
          puff.scale.setScalar((0.5 + k * 2.2) * Math.min(1, (0.97 - k) * 4))
          puff.updateMatrix()
          kit.smoke.setMatrixAt(i, puff.matrix)
        }
        kit.smoke.instanceMatrix.needsUpdate = true
      }
      // They are passers-by for everybody else: punches, cars and bullets find them.
      for (const p of s.people) {
        if (!p.human || away(p)) continue
        if (Math.hypot(p.x - me.x, p.z - me.z) > 50) continue
        combat.nearby.push({ id: p.id, x: p.x, z: p.z, heading: p.yaw, phase: 0, scale: SIZE, shirt: p.shirt, club: g.club ?? null, barra: g.club !== undefined, female: p.female, build: p.build, company: match || s.singing > 0 ? undefined : g.id })
      }
    }
  })

  return (
    <>
      <primitive object={kit.root} />
      {[...men, ...women].map((h) => (
        <primitive key={h.model.uuid} object={h.model} />
      ))}
    </>
  )
}
