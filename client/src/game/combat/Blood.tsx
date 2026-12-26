import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { CircleGeometry, IcosahedronGeometry, InstancedMesh, MeshStandardMaterial, Object3D } from 'three'
import { DROPS, drops, GRAVITY, spawnStain, STAINS, stains } from './bloodPool'

const dummy = new Object3D()

/** Instanced blood droplets and ground stains. Everything is pooled: no allocation per hit beyond the small records. */
export function Blood() {
  const { dropMesh, stainMesh } = useMemo(() => {
    const dropMesh = new InstancedMesh(
      new IcosahedronGeometry(0.019, 1),
      new MeshStandardMaterial({ color: '#7a0608', roughness: 0.25, metalness: 0.1 }),
      DROPS,
    )
    dropMesh.frustumCulled = false
    dropMesh.count = 0
    const stainMesh = new InstancedMesh(
      new CircleGeometry(0.5, 14).rotateX(-Math.PI / 2),
      new MeshStandardMaterial({
        color: '#4a0306',
        roughness: 0.18,
        metalness: 0.15,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      STAINS,
    )
    stainMesh.frustumCulled = false
    stainMesh.receiveShadow = true
    stainMesh.count = 0
    return { dropMesh, stainMesh }
  }, [])
  useDisposeOnUnmount(dropMesh, () => {
    for (const m of [dropMesh, stainMesh]) {
      m.geometry.dispose()
      ;(m.material as MeshStandardMaterial).dispose()
      m.dispose()
    }
    drops.length = 0
    stains.length = 0
  })

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05)
    let n = 0
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]!
      d.life -= dt
      d.vy -= GRAVITY * dt
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.z += d.vz * dt
      if (d.y <= d.floor || d.life <= 0) {
        // Most droplets leave a small splat where they land.
        if (d.y <= d.floor && Math.random() < 0.45) spawnStain(d.x, d.floor, d.z, 0.05 + d.size * 0.07, 0.05)
        drops.splice(i, 1)
        continue
      }
      dummy.position.set(d.x, d.y, d.z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.set(d.size, d.size * (1 + Math.min(2, Math.abs(d.vy) * 0.15)), d.size)
      dummy.updateMatrix()
      dropMesh.setMatrixAt(n++, dummy.matrix)
    }
    dropMesh.count = n
    dropMesh.instanceMatrix.needsUpdate = true

    let m = 0
    for (const s of stains) {
      if (!s) continue
      s.age += dt
      const size = s.size * Math.min(1, Math.sqrt(s.age / s.grow))
      dummy.position.set(s.x, s.y, s.z)
      dummy.rotation.set(0, s.turn, 0)
      dummy.scale.set(size, 1, size * 0.8)
      dummy.updateMatrix()
      stainMesh.setMatrixAt(m++, dummy.matrix)
    }
    stainMesh.count = m
    stainMesh.instanceMatrix.needsUpdate = true
  })

  return (
    <>
      <primitive object={dropMesh} />
      <primitive object={stainMesh} />
    </>
  )
}
