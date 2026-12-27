import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { RigidBody, TrimeshCollider } from '@react-three/rapier'
import { useMemo } from 'react'
import { Group, Mesh, type BufferGeometry } from 'three'
import { playerRig } from '../player/rig'
import { useQualitySettings } from '../quality/quality'
import { landmarkMaterial } from './landmarkMaterials'
import { drapeGeometry } from './drape'
import type { LandmarkInfo } from './landmarkRules'

/** Mouldings, balusters and glazing bars are drawn up to this distance from the landmark's edge (m). */
const DETAIL = 95
/** Nothing here is worth a shadow map draw: thin, flat or see-through. */
const NO_SHADOW = new Set(['water', 'grass', 'glass', 'lit', 'flame', 'foam', 'lampglass', 'paving'])

/** One of the surveyed landmarks (docs/LANDMARKS.md): `A_<material>` always drawn, `D_<material>` only near, `hit` for collisions. */
export function Landmark({ info }: { info: LandmarkInfo }) {
  const { shadows } = useQualitySettings()
  const { scene } = useGLTF(`${import.meta.env.BASE_URL}landmarks/${info.id}.glb`, false, true)
  const built = useMemo(() => {
    const [all, near] = [new Group(), new Group()]
    let hit: { vertices: Float32Array; indices: Uint32Array } | null = null
    scene.updateMatrixWorld(true)
    scene.traverse((o) => {
      if (!(o instanceof Mesh)) return
      const named = [o.name, o.parent?.name ?? ''].find((n) => /^([AD]_|hit)/.test(n)) ?? ''
      const p = o.geometry.getAttribute('position')
      if (named.startsWith('hit')) {
        const vertices = new Float32Array(p.count * 3)
        for (let i = 0; i < p.count; i++) vertices.set([p.getX(i), p.getY(i), p.getZ(i)], i * 3)
        hit = { vertices, indices: new Uint32Array(o.geometry.index!.array) }
        return
      }
      const [, lod, material] = /^([AD])_([a-z]+)/.exec(named) ?? []
      if (!lod || !material) return
      const mesh = new Mesh(drapeGeometry(o.geometry as BufferGeometry, info.x, info.z), landmarkMaterial(material))
      mesh.castShadow = shadows && lod === 'A' && !NO_SHADOW.has(material)
      mesh.receiveShadow = true
      ;(lod === 'A' ? all : near).add(mesh)
    })
    return { all, near, hit: hit as { vertices: Float32Array; indices: Uint32Array } | null }
  }, [scene, shadows, info])
  useFrame(() => {
    const p = playerRig.position
    built.near.visible = Math.hypot(p.x - info.x, p.z - info.z) < info.radius + DETAIL
  })
  return (
    <group position={[info.x, 0, info.z]}>
      <primitive object={built.all} />
      <primitive object={built.near} />
      {built.hit && (
        <RigidBody type="fixed" colliders={false}>
          <TrimeshCollider args={[built.hit.vertices, built.hit.indices]} />
        </RigidBody>
      )}
    </group>
  )
}
