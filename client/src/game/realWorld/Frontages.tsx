import { useLayoutEffect, useRef } from 'react'
import { Object3D, type InstancedMesh } from 'three'
import { StreetGeometry } from '../StreetKit'
import { playerRig } from '../player/rig'

const RANGE = 85

/** Keep the atlas at distance and reuse one matrix buffer per module on nearby walls. */
function Bays({ rows, name }: { rows: Float32Array; name: 'Galeria' | 'Toldo' }) {
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const batch = ref.current
    if (!batch) return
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
        if (dx * dx + dz * dz > RANGE * RANGE) continue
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
  }, [rows])
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, rows.length / 6]} castShadow receiveShadow>
      <StreetGeometry name={name} />
      <meshStandardMaterial vertexColors roughness={0.69} />
    </instancedMesh>
  )
}

export function Frontages({ balconies, shops }: { balconies: Float32Array; shops: Float32Array }) {
  return (
    <>
      {balconies.length > 0 && <Bays rows={balconies} name="Galeria" />}
      {shops.length > 0 && <Bays rows={shops} name="Toldo" />}
    </>
  )
}
