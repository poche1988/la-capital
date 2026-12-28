import { useFrame } from '@react-three/fiber'
import { CuboidCollider, RigidBody } from '@react-three/rapier'
import { useEffect, useMemo, useRef, useState } from 'react'
import { BoxGeometry, type BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, type InstancedMesh, Matrix4, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { playerRig } from '../player/rig'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { fleet, useFleet } from '../vehicle/fleet'
import { pickPaint, VEHICLES } from '../vehicle/kinds'
import { SLOT, slotAt, SLOTS, STATIONS, TAKEN, type Station } from './stations'

/** Docks are drawn, and filled with bicycles to take, within these distances; forgotten a little further away. */
const SHOWN = 240
const STOCKED = 110
const LEFT = 190
const MOST = 12
const HALF = (SLOTS * SLOT) / 2

/** Other bicycles left around: at the café by the lake of the Parque Independencia. */
const LOOSE = [
  { x: -2612.5, z: 868.5, yaw: 1.2, kind: 'playera' },
  { x: -2611.7, z: 867.4, yaw: 1.3, kind: 'bici' },
] as const

type Block = readonly [x: number, y: number, z: number, w: number, h: number, d: number, color: string]
function blocks(list: readonly Block[]): BufferGeometry {
  return mergeGeometries(
    list.map(([x, y, z, w, h, d, color]) => {
      const g = new BoxGeometry(w, h, d).translate(x, y, z)
      const c = new Color(color)
      g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
      return g
    }),
  )
}

/** Base plate, one post with its lock per place, and the totem at the end. */
const dock = (): BufferGeometry =>
  blocks([
    [0, 0.06, -0.42, HALF * 2 + 0.3, 0.07, 0.34, '#5d6166'],
    ...Array.from({ length: SLOTS }, (_, i): Block[] => {
      const x = (i - (SLOTS - 1) / 2) * SLOT
      return [
        [x + 0.13, 0.42, -0.42, 0.1, 0.7, 0.16, '#ff9433'],
        [x + 0.13, 0.79, -0.4, 0.12, 0.06, 0.2, '#2c2f33'],
      ]
    }).flat(),
    [HALF + 0.55, 1.1, -0.42, 0.5, 2.1, 0.14, '#33373c'],
    [HALF + 0.55, 2.2, -0.42, 0.56, 0.12, 0.2, '#ff9433'],
  ])

function board(): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 128
  c.height = 512
  const g = c.getContext('2d')!
  g.fillStyle = '#ff9433'
  g.fillRect(0, 0, 128, 512)
  g.fillStyle = '#fff'
  g.textAlign = 'center'
  g.font = '900 34px Arial, sans-serif'
  g.fillText('BICI', 64, 60)
  g.font = '700 21px Arial, sans-serif'
  g.fillText('PÚBLICA', 64, 90)
  g.lineWidth = 7
  g.strokeStyle = '#fff'
  for (const x of [38, 90]) {
    g.beginPath()
    g.arc(x, 170, 20, 0, 7)
    g.stroke()
  }
  g.lineWidth = 5
  g.beginPath()
  g.moveTo(38, 170); g.lineTo(54, 138); g.lineTo(82, 138); g.lineTo(62, 170); g.closePath()
  g.moveTo(90, 170); g.lineTo(78, 126); g.lineTo(90, 122)
  g.stroke()
  // The map of the network.
  g.fillStyle = '#f3efe4'
  g.fillRect(14, 220, 100, 190)
  g.strokeStyle = '#b9c7b0'
  g.lineWidth = 2
  for (let i = 0; i < 9; i++) {
    g.beginPath()
    g.moveTo(14, 232 + i * 21); g.lineTo(114, 224 + i * 21)
    g.moveTo(20 + i * 12, 220); g.lineTo(14 + i * 12, 410)
    g.stroke()
  }
  g.fillStyle = '#7fb3d6'
  g.beginPath()
  g.moveTo(92, 220); g.lineTo(114, 220); g.lineTo(114, 350); g.closePath()
  g.fill()
  g.fillStyle = '#d2521a'
  for (let i = 0; i < 16; i++) g.fillRect(20 + ((i * 37) % 80), 232 + ((i * 53) % 165), 6, 6)
  g.fillStyle = '#fff'
  g.font = '700 17px Arial, sans-serif'
  g.fillText('Rosario', 64, 450)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.anisotropy = 4
  return t
}

const place = new Matrix4()

/** The docks near the player, and the bicycles in them: they belong to the fleet from the start, so E takes one. */
export function BikeStations() {
  const kit = useMemo(() => {
    const map = board()
    const face = new PlaneGeometry(0.42, 1.68)
    return {
      dock: dock(),
      metal: new MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }),
      face: mergeGeometries([face.clone().translate(HALF + 0.55, 1.2, -0.345), face.clone().rotateY(Math.PI).translate(HALF + 0.55, 1.2, -0.495)]),
      map,
      print: new MeshStandardMaterial({ map, roughness: 0.6 }),
    }
  }, [])
  useDisposeOnUnmount(kit, (k) => {
    k.dock.dispose(); k.metal.dispose(); k.face.dispose(); k.map.dispose(); k.print.dispose()
  })
  const bars = useRef<InstancedMesh>(null)
  const faces = useRef<InstancedMesh>(null)
  const [near, setNear] = useState<readonly Station[]>([])
  const state = useRef({ t: 9, key: '', stocked: new Map<number | string, number[]>() })

  useEffect(() => {
    near.forEach((s, i) => {
      place.makeRotationY(s.yaw).setPosition(s.x, 0, s.z)
      bars.current?.setMatrixAt(i, place)
      faces.current?.setMatrixAt(i, place)
    })
    for (const m of [bars.current, faces.current]) {
      if (!m) continue
      m.count = near.length
      m.instanceMatrix.needsUpdate = true
    }
  }, [near])

  useFrame((_, dt) => {
    const s = state.current
    s.t += dt
    if (s.t < 0.7) return
    s.t = 0
    const { x, z } = playerRig.position
    const far = (p: { x: number; z: number }): number => Math.hypot(p.x - x, p.z - z)
    const list = STATIONS.filter((p) => far(p) < SHOWN).slice(0, MOST)
    const key = list.map((p) => p.id).join()
    if (key !== s.key) {
      s.key = key
      setNear(list)
    }
    const { add, remove } = useFleet.getState()
    const stock = (id: number | string, at: { x: number; z: number }, fill: () => number[]): void => {
      const d = far(at)
      const mine = s.stocked.get(id)
      if (!mine && d < STOCKED) s.stocked.set(id, fill())
      else if (mine && d > LEFT) {
        // The ones nobody took go with the place; one the player rides or left elsewhere stays in the fleet.
        for (const b of mine) {
          const v = fleet.live.get(b)
          if (v && v.occupant === 'none' && Math.hypot(v.x - at.x, v.z - at.z) < 8 && fleet.playerCarId !== b) remove(b)
        }
        s.stocked.delete(id)
      }
    }
    for (const p of STATIONS) stock(p.id, p, () => TAKEN.map((i) => add({ kind: 'publica', paint: VEHICLES.publica.paints[0]!, ...slotAt(p, i), role: 'parked' })))
    stock('laguito', LOOSE[0], () => LOOSE.map(({ kind, ...at }) => add({ kind, paint: pickPaint(VEHICLES[kind], 0.05), ...at, role: 'parked' })))
  })

  return (
    <>
      <instancedMesh ref={bars} args={[kit.dock, kit.metal, MOST]} frustumCulled={false} castShadow receiveShadow />
      <instancedMesh ref={faces} args={[kit.face, kit.print, MOST]} frustumCulled={false} />
      {near.map((p) => (
        <RigidBody key={p.id} type="fixed" colliders={false} position={[p.x, 0, p.z]} rotation={[0, p.yaw, 0]}>
          <CuboidCollider args={[0.26, 1.1, 0.1]} position={[HALF + 0.55, 1.1, -0.42]} />
        </RigidBody>
      ))}
    </>
  )
}
