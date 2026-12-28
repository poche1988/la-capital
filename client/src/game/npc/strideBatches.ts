import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import { Color, InstancedBufferAttribute, InstancedMesh, type BufferGeometry, type Mesh, type MeshStandardMaterial, Object3D } from 'three'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { walkerMaterial } from '../player/humans'

const second = import.meta.env.BASE_URL + 'park/stride_female.glb'
useGLTF.preload(second, false, true)
const strideUrl = import.meta.env.BASE_URL + 'park/stride.glb'
useGLTF.preload(strideUrl, false, true)
const dummy = new Object3D()
const tint = new Color()

export function useStrideBatches(capacity: number) {
  const male = useGLTF(strideUrl, false, true)
  const female = useGLTF(second, false, true)
  const batches = useMemo(() => [male, female].flatMap(({ nodes }) => {
    const material = walkerMaterial((nodes.Stride0 as Mesh<BufferGeometry, MeshStandardMaterial>).material)
    return Array.from({ length: 8 }, (_, i) => {
      const geometry: BufferGeometry = (nodes['Stride' + i] as Mesh).geometry.clone()
      for (const key of ['walkerSkin','walkerPants'])
        geometry.setAttribute(key,new InstancedBufferAttribute(new Float32Array(capacity*3),3))
      const batch = new InstancedMesh(geometry, material, capacity)
      batch.frustumCulled = false
      batch.castShadow = true
      batch.count = 0
      if (capacity) batch.setColorAt(0, tint)
      return batch
    })
  }), [male, female, capacity])
  useDisposeOnUnmount(batches, (list) => {
    list[0]?.material.dispose()
    list[8]?.material.dispose()
    list.forEach(batch => { batch.geometry.dispose(); batch.dispose() })
  })
  return batches
}

export function placeWalker(batch: InstancedMesh, x: number, y: number, z: number, yaw: number,
  scale: number, build: number, palette: {shirt:string;skin:string;legs:string}) {
  dummy.position.set(x,y,z)
  dummy.rotation.y = yaw
  dummy.scale.set(build,1,build).multiplyScalar(scale)
  dummy.updateMatrix()
  const i=batch.count++
  batch.setMatrixAt(i,dummy.matrix)
  batch.setColorAt(i,tint.set(palette.shirt))
  tint.set(palette.skin)
  batch.geometry.getAttribute('walkerSkin').setXYZ(i,tint.r,tint.g,tint.b)
  tint.set(palette.legs)
  batch.geometry.getAttribute('walkerPants').setXYZ(i,tint.r,tint.g,tint.b)
}

export function uploadWalkers(batches: InstancedMesh[]) {
  for (const batch of batches) {
    batch.visible = batch.count > 0
    if (!batch.visible) continue
    batch.instanceMatrix.needsUpdate = true
    if (batch.instanceColor) batch.instanceColor.needsUpdate = true
    batch.geometry.getAttribute('walkerSkin').needsUpdate = true
    batch.geometry.getAttribute('walkerPants').needsUpdate = true
  }
}
