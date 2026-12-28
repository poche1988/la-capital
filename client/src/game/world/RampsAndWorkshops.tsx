import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, Float32BufferAttribute, type Group, MeshBasicMaterial, MeshStandardMaterial, SpriteMaterial } from 'three'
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
import { RAMP, RAMPS, WORKSHOPS } from './spots'

const SHOWN = 260
/** Radius of the marker, and seconds stopped in it. */
const REACH = 3.2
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

function sign(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 96
  const g = c.getContext('2d')!
  g.font = '900 58px system-ui, sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.shadowColor = '#ff8a1f'
  g.shadowBlur = 16
  g.fillStyle = '#ffe9c4'
  g.fillText('TALLER', 128, 50)
  return new CanvasTexture(c)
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
      ring: new CylinderGeometry(REACH, REACH, 1.5, 40, 1, true),
      glow: new MeshBasicMaterial({ color: '#ff8a1f', transparent: true, opacity: 0.3, side: DoubleSide, depthWrite: false, blending: AdditiveBlending }),
      sign: new SpriteMaterial({ map: sign(), transparent: true, depthWrite: false }),
    }
  }, [])
  useDisposeOnUnmount(kit, (k) => {
    for (const o of [k.geometry, k.plank, k.steel, k.stripe, k.ring, k.glow, k.sign.map!, k.sign]) o.dispose()
  })

  useEffect(() => {
    const made = RAMPS.map((r) => {
      const desc = rapier.ColliderDesc.convexHull(kit.hull)!
      const c = world.createCollider(desc.setTranslation(r.x, 0, r.z).setRotation({ x: 0, y: Math.sin(r.yaw / 2), z: 0, w: Math.cos(r.yaw / 2) }))
      floorHandles.add(c.handle)
      return c
    })
    return () => {
      for (const c of made) {
        floorHandles.delete(c.handle)
        world.removeCollider(c, false)
      }
    }
  }, [world, rapier, kit])

  useFrame(({ clock }, delta) => {
    const { x, z } = playerRig.position
    root.current?.children.forEach((o) => (o.visible = Math.hypot(o.position.x - x, o.position.z - z) < SHOWN))
    kit.glow.opacity = 0.24 + 0.1 * Math.sin(clock.elapsedTime * 3)
    const s = t.current
    const car = drive.driving ? playerCar() : null
    const here = car && WORKSHOPS.some((w) => Math.hypot(w.x - x, w.z - z) < REACH)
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
    Object.assign(car.condition, newCondition())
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
        <group key={w.name} position={[w.x, 0, w.z]}>
          <mesh geometry={kit.ring} material={kit.glow} position-y={0.75} />
          <sprite material={kit.sign} position={[0, 3.1, 0]} scale={[3.2, 1.2, 1]} />
        </group>
      ))}
    </group>
  )
}
