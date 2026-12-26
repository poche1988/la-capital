import { useGLTF } from '@react-three/drei'
import { Mesh, type BufferGeometry, type MeshStandardMaterial, type Object3D } from 'three'

/** The 4x4 of tools/assets/offroad.py. Vertices are in the car frame, so dents (damage.ts) apply directly. */
const url = import.meta.env.BASE_URL + 'models/offroad.glb'
useGLTF.preload(url, false, true)

const PARTS = ['Paint', 'Trim', 'Glass', 'Front', 'Rear', 'Doors', 'DoorTrim', 'TopGlass', 'Wheel'] as const
type OffroadParts = Readonly<Record<(typeof PARTS)[number], BufferGeometry>>
const known = new WeakMap<Object3D, OffroadParts>()

export function useOffroad(): OffroadParts {
  const { scene } = useGLTF(url, false, true)
  let parts = known.get(scene)
  if (!parts) {
    const found: Partial<Record<string, BufferGeometry>> = {}
    scene.traverse((o) => {
      if (o instanceof Mesh) found[(o.material as MeshStandardMaterial).name] = o.geometry as BufferGeometry
    })
    for (const name of PARTS) if (!found[name]) throw new Error('Missing 4x4 part ' + name)
    parts = found as OffroadParts
    known.set(scene, parts)
  }
  return parts
}
