import { useGLTF } from '@react-three/drei'
import type { Mesh } from 'three'
import type { BuiltChunk } from './chunkBuild'
import { useLayoutEffect, useRef } from 'react'
import { Object3D, type InstancedMesh } from 'three'
import { StreetGeometry } from '../StreetKit'
import { playerRig } from '../player/rig'

const RANGE = 85
type Module = keyof BuiltChunk['details']
const url = import.meta.env.BASE_URL + 'park/architecture.glb'
useGLTF.preload(url, false, true)
function ModuleGeometry({ name }: { name: Module }) {
  const { nodes } = useGLTF(url, false, true)
  return <primitive object={(nodes[name] as Mesh).geometry} attach="geometry" />
}

/** Keep the atlas at distance and reuse one matrix buffer per module on nearby walls. */
function Bays({ rows, name }: { rows: Float32Array; name: 'Galeria' | 'Toldo' | Module }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const batch = ref.current
    if (!batch) return
    const range = name === 'Reveal' ? 44 : name === 'Condenser' || name === 'Garage' ? 37 : RANGE
    const pivot = new Object3D()
    let x = Infinity
    let z = Infinity
    const refresh = () => {
      const pos = playerRig.position
      if (Math.hypot(pos.x - x, pos.z - z) < 8) return
      x = pos.x
      z = pos.z
      let count = 0
      for (let i = 0; i < rows.length; i += 6) {
        pivot.position.fromArray(rows, i)
        const dx = x - pivot.position.x
        const dz = z - pivot.position.z
        if (dx * dx + dz * dz > range * range) continue
        pivot.rotation.y = rows[i + 3] ?? 0
        pivot.scale.set(rows[i + 4] ?? 1, rows[i + 5] ?? 1, 1)
        pivot.updateMatrix()
        batch.setMatrixAt(count++, pivot.matrix)
      }
      batch.count = count
      batch.visible = count > 0
      if (count) {
        batch.instanceMatrix.needsUpdate = true
        batch.computeBoundingSphere()
      }
    }
    refresh()
    const timer = window.setInterval(refresh, 400)
    return () => window.clearInterval(timer)
  }, [rows, name])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, rows.length / 6]} castShadow={name !== 'Reveal' && name !== 'Condenser'} receiveShadow>
      {name === 'Galeria' || name === 'Toldo' ? <StreetGeometry name={name} /> : <ModuleGeometry name={name} />}
      <meshStandardMaterial vertexColors roughness={name === 'Condenser' ? .42 : .69} metalness={name === 'Garage' ? .35 : 0} />
    </instancedMesh>
  )
}

export function Frontages({ balconies, shops, details }: Pick<BuiltChunk, 'details' | 'shops' | 'balconies'>) {
  return (
    <>
      {balconies.length > 0 && <Bays rows={balconies} name="Galeria" />}
      {(Object.keys(details) as Module[]).map(name => details[name].length > 0 && <Bays key={name} rows={details[name]} name={name} />)}
      {shops.length > 0 && <Bays rows={shops} name="Toldo" />}
    </>
  )
}
