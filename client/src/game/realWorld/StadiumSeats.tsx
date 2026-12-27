import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { BoxGeometry, BufferGeometry, Color, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { playerRig } from '../player/rig'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import type { SeatSpot } from './stadiumKit'

/** Modelled seats replace the painted ones this close; beyond it the difference is less than a pixel or two. */
const SEAT_RANGE = 26
const SEAT_LIMIT = 4500

const pivot = new Object3D()
pivot.rotation.order = 'YXZ'
const tint = new Color()
let plastic: MeshStandardMaterial | null = null
const material = () => (plastic ??= new MeshStandardMaterial({ roughness: 0.5 }))

/** Folding stadium seat, facing +z, its floor at y = 0. */
function seatGeometry(): BufferGeometry {
  const pan = new BoxGeometry(0.42, 0.05, 0.36).rotateX(-0.08).translate(0, 0.42, 0.06)
  const back = new BoxGeometry(0.42, 0.4, 0.045).rotateX(-0.2).translate(0, 0.64, -0.16)
  const foot = new BoxGeometry(0.07, 0.42, 0.22).translate(0, 0.21, 0)
  const all = mergeGeometries([pan, back, foot])!
  for (const g of [pan, back, foot]) g.dispose()
  return all
}

/** Modelled seats around the player, refilled as they walk. */
export function Seats({ spots }: { spots: readonly SeatSpot[] }) {
  const mesh = useMemo(() => {
    const m = new InstancedMesh(seatGeometry(), material(), SEAT_LIMIT)
    m.setColorAt(0, tint.set('#ffffff'))
    m.count = 0
    m.visible = false
    m.frustumCulled = false
    m.receiveShadow = true
    return m
  }, [])
  useDisposeOnUnmount(mesh, (m) => {
    m.geometry.dispose()
    m.dispose()
  })
  const last = useRef({ x: Infinity, y: 0, z: 0 })
  useFrame(() => {
    const p = playerRig.position
    const l = last.current
    if (Math.hypot(p.x - l.x, p.z - l.z, p.y - l.y) < 3) return
    Object.assign(l, { x: p.x, y: p.y, z: p.z })
    let n = 0
    for (const s of spots) {
      const [dx, dy, dz] = [s.x - p.x, s.y - p.y, s.z - p.z]
      if (dx * dx + dy * dy + dz * dz > SEAT_RANGE ** 2) continue
      pivot.position.set(s.x, s.y, s.z)
      pivot.rotation.set(0, s.yaw, 0)
      pivot.scale.setScalar(1)
      pivot.updateMatrix()
      mesh.setMatrixAt(n, pivot.matrix)
      mesh.setColorAt(n, tint.set(s.color))
      if (++n === SEAT_LIMIT) break
    }
    mesh.count = n
    mesh.visible = n > 0
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  })
  return <primitive object={mesh} />
}
