import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Color, Object3D, type InstancedMesh } from 'three'
import type { Box } from './types'

interface Props {
  readonly items: readonly Box[]
  readonly castShadow?: boolean
  readonly receiveShadow?: boolean
  /** Geometry and material, shared by every instance. Geometry must be unit-sized (1 m). */
  readonly children: ReactNode
}

const scratchObject = new Object3D()
scratchObject.rotation.order = 'YXZ'
const scratchColor = new Color()

/** One draw call for many boxes/trunks/crowns, each with its own transform and colour. */
export function Instances({ items, castShadow = false, receiveShadow = false, children }: Props) {
  const ref = useRef<InstancedMesh>(null)

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    items.forEach((item, i) => {
      scratchObject.position.set(...item.position)
      scratchObject.scale.set(...item.scale)
      if (item.rot) scratchObject.rotation.set(...item.rot)
      else scratchObject.rotation.set(0, 0, 0)
      scratchObject.updateMatrix()
      mesh.setMatrixAt(i, scratchObject.matrix)
      mesh.setColorAt(i, scratchColor.set(item.color))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [items])

  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      args={[undefined, undefined, items.length]}
      castShadow={castShadow}
      receiveShadow={receiveShadow}
    >
      {children}
    </instancedMesh>
  )
}
