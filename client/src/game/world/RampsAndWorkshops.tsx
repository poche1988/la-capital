import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useEffect, useMemo, useRef } from 'react'
import { BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, type Group, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sfx } from '../audio/sfx'
import { combat } from '../combat/combat'
import { playerRig } from '../player/rig'
import { clearWanted, wanted } from '../police/wanted'
import { floorHandles } from '../realWorld/bridgeData'
import { newCondition } from '../vehicle/condition'
import { fleet, playerCar, useFleet } from '../vehicle/fleet'
import { newFlood } from '../vehicle/floating'
import { drive } from '../vehicle/vehicleStore'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { RAMP, RAMPS, SHED, WORKSHOPS, type Workshop } from './spots'

const SHOWN = 260
/** How close to the middle of the shed, and seconds stopped there. */
const REACH = 2.6
const WORK = 1.5

/** The wedge: its lip at z = 0, the foot behind it. */
function wedge(): { geometry: BufferGeometry; hull: Float32Array } {
  const [w, h, l] = [RAMP.width / 2, RAMP.height, RAMP.length]
  const [a, b, c, d, e, f] = [[-w, 0, -l], [w, 0, -l], [-w, h, 0], [w, h, 0], [-w, 0, 0], [w, 0, 0]] as const
  const tri = [a, c, d, a, d, b, a, e, c, b, d, f, e, f, d, e, d, c].flat()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(tri, 3))
  geometry.computeVertexNormals()
  return { geometry, hull: new Float32Array([a, b, c, d, e, f].flat()) }
}

/** Hand-painted board over the door. */
function sign(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 72
  const g = c.getContext('2d')!
  g.fillStyle = '#e8dcc0'
  g.fillRect(0, 0, 512, 72)
  g.strokeStyle = '#a8321f'
  g.lineWidth = 6
  g.strokeRect(5, 5, 502, 62)
  g.font = '900 40px Impact, "Arial Narrow", sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#23314d'
  g.fillText('TALLER · CHAPA Y PINTURA', 256, 38, 480)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

type Block = readonly [x: number, y: number, z: number, w: number, h: number, d: number, color: string]
const [H, D, T] = [SHED.half, SHED.depth, SHED.height]
/** Walls of the shed: these also stop the car. Door at z = 0, the car drives in towards +z. */
const WALLS: readonly Block[] = [
  [-H, T / 2, D / 2, 0.2, T, D, '#a86a4c'],
  [H, T / 2, D / 2, 0.2, T, D, '#a86a4c'],
  [0, T / 2, D, H * 2 + 0.2, T, 0.2, '#b0775a'],
  [-H + 0.35, T / 2, 0, 0.7, T, 0.25, '#c9bfa9'],
  [H - 0.35, T / 2, 0, 0.7, T, 0.25, '#c9bfa9'],
]
const FITTINGS: readonly Block[] = [
  [0, T - 0.3, 0, H * 2, 0.6, 0.25, '#c9bfa9'],
  [0, T - 0.75, 0.2, H * 2 - 1.4, 0.4, 0.12, '#6f7a80'],
  [0, T + 0.05, D / 2 - 0.1, H * 2 + 0.7, 0.08, D + 0.8, '#9a7059'],
  [0, 0.03, D / 2, H * 2 - 0.2, 0.05, D - 0.2, '#6d6a65'],
  // Bench with a vice, tool board, compressor, stacks of tyres, drums.
  [0, 0.88, D - 0.5, 3.4, 0.08, 0.65, '#7a5a38'],
  [-1.5, 0.44, D - 0.5, 0.1, 0.85, 0.5, '#5a4128'],
  [1.5, 0.44, D - 0.5, 0.1, 0.85, 0.5, '#5a4128'],
  [0.9, 1.02, D - 0.5, 0.22, 0.2, 0.34, '#34506e'],
  [0, 1.85, D - 0.13, 3, 0.95, 0.05, '#8a3a2c'],
  ...[-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2].map((x, i): Block => [x, 1.8 + (i % 2) * 0.12, D - 0.17, 0.07, 0.42 - (i % 3) * 0.09, 0.03, '#c3c6c8']),
  ...[0, 1, 2, 3].map((i): Block => [H - 0.55, 0.14 + i * 0.24, 1.7, 0.66, 0.21, 0.66, '#1c1d1f']),
  ...[0, 1].map((i): Block => [H - 0.55, 0.14 + i * 0.24, 2.5, 0.66, 0.21, 0.66, '#232427']),
  [-H + 0.5, 0.45, 5.6, 0.55, 0.9, 0.55, '#a3231d'],
  [-H + 0.5, 0.45, 4.9, 0.55, 0.9, 0.55, '#2d5c8a'],
]
function shed(): BufferGeometry {
  const tint = new Color()
  return mergeGeometries([...WALLS, ...FITTINGS].map(([x, y, z, w, h, d, color]) => {
    const g = new BoxGeometry(w, h, d).translate(x, y, z)
    const { r, g: green, b } = tint.set(color)
    g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [r, green, b]).flat(), 3))
    return g
  }))
}

/** Stunt ramps to jump from, and the workshops where a car is repaired and repainted and the police lose track of it. */
export function RampsAndWorkshops() {
  const { world, rapier } = useRapier()
  const root = useRef<Group>(null)
  const t = useRef({ in: 0, done: false })
  const kit = useMemo(() => {
    const { geometry, hull } = wedge()
    return {
      geometry,
      hull,
      plank: new BoxGeometry(RAMP.width, 0.02, 0.34),
      steel: new MeshStandardMaterial({ color: '#8d8f90', roughness: 0.55, metalness: 0.55, side: DoubleSide }),
      stripe: new MeshStandardMaterial({ color: '#e8a92a', roughness: 0.6, emissive: '#7a4c06', emissiveIntensity: 0.35 }),
      shed: shed(),
      brick: new MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }),
      board: new PlaneGeometry(4.6, 0.64),
      sign: new MeshStandardMaterial({ map: sign(), roughness: 0.8 }),
      tube: new BoxGeometry(0.08, 0.06, 1.6),
      light: new MeshBasicMaterial({ color: '#fff3d0' }),
    }
  }, [])
  useDisposeOnUnmount(kit, (k) => {
    for (const o of [k.geometry, k.plank, k.steel, k.stripe, k.shed, k.brick, k.board, k.sign.map!, k.sign, k.tube, k.light]) o.dispose()
  })

  useEffect(() => {
    const made = RAMPS.map((r) => {
      const desc = rapier.ColliderDesc.convexHull(kit.hull)!
      const c = world.createCollider(desc.setTranslation(r.x, 0, r.z).setRotation({ x: 0, y: Math.sin(r.yaw / 2), z: 0, w: Math.cos(r.yaw / 2) }))
      floorHandles.add(c.handle)
      return c
    })
    const spin = (w: Workshop) => ({ x: 0, y: Math.sin(w.yaw / 2), z: 0, w: Math.cos(w.yaw / 2) })
    for (const w of WORKSHOPS)
      for (const [x, y, z, a, h, d] of WALLS) {
        const [s, c] = [Math.sin(w.yaw), Math.cos(w.yaw)]
        made.push(world.createCollider(rapier.ColliderDesc.cuboid(a / 2, h / 2, d / 2).setTranslation(w.x + x * c + z * s, y, w.z - x * s + z * c).setRotation(spin(w))))
      }
    return () => {
      for (const c of made) {
        floorHandles.delete(c.handle)
        world.removeCollider(c, false)
      }
    }
  }, [world, rapier, kit])

  useFrame((_, delta) => {
    const { x, z } = playerRig.position
    root.current?.children.forEach((o) => (o.visible = Math.hypot(o.position.x - x, o.position.z - z) < SHOWN))
    const s = t.current
    const car = drive.driving ? playerCar() : null
    const here = car && WORKSHOPS.some((w) => Math.hypot(w.x + Math.sin(w.yaw) * SHED.depth * 0.5 - x, w.z + Math.cos(w.yaw) * SHED.depth * 0.5 - z) < REACH)
    if (!here) {
      s.in = 0
      s.done = false
      return
    }
    if (s.done || Math.abs(car.car.speed) > 1.5 || car.condition.burnt) return
    if (s.in === 0) sfx.workshop()
    s.in += Math.min(delta, 0.05)
    if (s.in < WORK) return
    s.done = true
    Object.assign(car.condition, newCondition(!!car.spec.bike))
    Object.assign(car.flood, newFlood())
    car.damage.dents.length = 0
    car.damage.severity = 0
    const paints = car.spec.paints.filter((p) => p !== (useFleet.getState().paints[car.id] ?? ''))
    useFleet.getState().respray(car.id, paints[Math.floor(Math.random() * paints.length)] ?? car.spec.paints[0]!)
    // A patrol that is looking knows the car whatever its colour.
    let seen = combat.copsNear > 0
    for (const v of fleet.live.values()) if (v.role === 'police' && v.occupant === 'cop' && Math.hypot(v.x - x, v.z - z) < 28) seen = true
    const chased = wanted.heat > 0
    if (chased && !seen) clearWanted()
    combat.note = { text: chased && seen ? 'Auto reparado, pero la policía te vio entrar' : chased ? 'Auto reparado y pintado: la policía te perdió el rastro' : 'Auto reparado y pintado', until: performance.now() + 3600 }
  })

  return (
    <group ref={root}>
      {RAMPS.map((r) => (
        <group key={`${r.x}`} position={[r.x, 0, r.z]} rotation-y={r.yaw}>
          <mesh geometry={kit.geometry} material={kit.steel} castShadow receiveShadow />
          {[0.06, 0.5, 0.94].map((k) => (
            <mesh key={k} geometry={kit.plank} material={kit.stripe} position={[0, RAMP.height * k + 0.015, RAMP.length * (k - 1)]} rotation-x={-Math.atan(RAMP.height / RAMP.length)} />
          ))}
        </group>
      ))}
      {WORKSHOPS.map((w) => (
        <group key={w.name} position={[w.x, 0, w.z]} rotation-y={w.yaw}>
          <mesh geometry={kit.shed} material={kit.brick} castShadow receiveShadow />
          <mesh geometry={kit.board} material={kit.sign} position={[0, SHED.height - 0.3, -0.14]} rotation-y={Math.PI} />
          <mesh geometry={kit.tube} material={kit.light} position={[-1.2, SHED.height - 0.15, 3.6]} />
          <mesh geometry={kit.tube} material={kit.light} position={[1.2, SHED.height - 0.15, 3.6]} />
        </group>
      ))}
    </group>
  )
}
