import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, CircleGeometry, Color, CylinderGeometry, DoubleSide, IcosahedronGeometry, InstancedMesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, Vector3 } from 'three'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { flashes, grit, GRIT, HOLES, holes, trails, TRAILS } from './gunfirePool'

const TRAIL_TIME = 0.09
const FLASH_TIME = 0.055
const dummy = new Object3D()
const aim = new Vector3()
const spark = new Color('#ffc45a').multiplyScalar(4)
const dust = new Color('#8d857a')

/** Muzzle flashes, bullet trails, dust, sparks and bullet holes. Instanced and pooled. */
export function Gunfire() {
  const [trailMesh, flashMesh, gritMesh, holeMesh] = useMemo(() => {
    const glow = (color: string, opacity: number, k: number): MeshBasicMaterial =>
      new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false })
    const make = (mesh: InstancedMesh): InstancedMesh => {
      mesh.frustumCulled = false
      mesh.count = 0
      return mesh
    }
    const gritMesh = make(new InstancedMesh(new IcosahedronGeometry(0.018, 0), new MeshBasicMaterial({ color: '#ffffff' }), GRIT))
    gritMesh.setColorAt(0, dust)
    return [
      make(new InstancedMesh(new CylinderGeometry(0.008, 0.008, 1, 5, 1, true).rotateX(Math.PI / 2), glow('#ffd9a0', 0.55, 2), TRAILS)),
      make(new InstancedMesh(new PlaneGeometry(0.5, 0.13), glow('#ffb54a', 0.95, 5), 18)),
      gritMesh,
      make(new InstancedMesh(new CircleGeometry(0.035, 9), new MeshStandardMaterial({ color: '#15130f', roughness: 1, polygonOffset: true, polygonOffsetFactor: -3 }), HOLES)),
    ] as const
  }, [])
  useDisposeOnUnmount(trailMesh, () => {
    for (const m of [trailMesh, flashMesh, gritMesh, holeMesh]) {
      m.geometry.dispose()
      ;(m.material as MeshBasicMaterial).dispose()
      m.dispose()
    }
    trails.length = flashes.length = grit.length = holes.length = 0
  })

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05)
    const flush = (mesh: InstancedMesh, n: number): void => {
      if (n || mesh.count) mesh.instanceMatrix.needsUpdate = true
      mesh.count = n
      mesh.visible = n > 0
    }
    let n = 0
    for (let i = trails.length - 1; i >= 0; i--) {
      const t = trails[i]!
      if (t.age > TRAIL_TIME) {
        trails.splice(i, 1)
        continue
      }
      // A short streak runs from the barrel to the hit.
      const k = Math.min(1, t.age / TRAIL_TIME + 0.35)
      const from = Math.max(0, k - 0.5)
      dummy.position.set(t.ax + ((t.bx - t.ax) * (from + k)) / 2, t.ay + ((t.by - t.ay) * (from + k)) / 2, t.az + ((t.bz - t.az) * (from + k)) / 2)
      dummy.lookAt(aim.set(t.bx, t.by, t.bz))
      dummy.scale.set(1, 1, Math.hypot(t.bx - t.ax, t.by - t.ay, t.bz - t.az) * (k - from))
      dummy.updateMatrix()
      trailMesh.setMatrixAt(n++, dummy.matrix)
      t.age += dt
    }
    flush(trailMesh, n)

    n = 0
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]!
      if (f.age > FLASH_TIME) {
        flashes.splice(i, 1)
        continue
      }
      for (let k = 0; k < 3; k++) {
        dummy.position.set(f.x, f.y, f.z)
        dummy.quaternion.copy(camera.quaternion)
        dummy.rotateZ(f.turn + (k * Math.PI) / 3)
        dummy.scale.setScalar(k ? 0.6 : 1)
        dummy.updateMatrix()
        flashMesh.setMatrixAt(n++, dummy.matrix)
      }
      f.age += dt
    }
    flush(flashMesh, n)

    n = 0
    dummy.rotation.set(0, 0, 0)
    for (let i = grit.length - 1; i >= 0; i--) {
      const g = grit[i]!
      g.life -= dt
      if (g.life <= 0) {
        grit.splice(i, 1)
        continue
      }
      g.vy -= 9 * dt
      g.x += g.vx * dt
      g.y += g.vy * dt
      g.z += g.vz * dt
      dummy.position.set(g.x, g.y, g.z)
      dummy.scale.setScalar(g.size * Math.min(1, g.life * 4))
      dummy.updateMatrix()
      gritMesh.setMatrixAt(n, dummy.matrix)
      gritMesh.setColorAt(n++, g.spark ? spark : dust)
    }
    if (n && gritMesh.instanceColor) gritMesh.instanceColor.needsUpdate = true
    flush(gritMesh, n)

    if (holes.length !== holeMesh.count || n) {
      holes.forEach((h, i) => {
        dummy.position.set(h.x, h.y, h.z)
        dummy.lookAt(aim.set(h.x + h.nx, h.y + h.ny, h.z + h.nz))
        dummy.scale.setScalar(1)
        dummy.updateMatrix()
        holeMesh.setMatrixAt(i, dummy.matrix)
      })
      flush(holeMesh, holes.length)
    }
  })

  return (
    <>
      {[trailMesh, flashMesh, gritMesh, holeMesh].map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
    </>
  )
}
