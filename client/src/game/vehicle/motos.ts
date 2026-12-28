import { useGLTF } from '@react-three/drei'
import { Mesh, type BufferGeometry, type MeshStandardMaterial, type Object3D } from 'three'
import { bikeGeometry } from './bikes'
import { bikeSpecs, type BikeId } from './bikeSpecs'
import { plain } from './cars'
import type { MotoId } from './kinds'

/** The motorbikes of tools/assets/moto.py: one file, meshes named by material as `<bike>.<part>`, in the bike frame. */
const url = import.meta.env.BASE_URL + 'models/motos.glb'
useGLTF.preload(url, false, true)

/** ForkPaint, ForkTrim, Front (the headlamp) and the front wheel turn with the handlebars. */
export const MOTO_PARTS = ['Paint', 'Trim', 'Rear', 'ForkPaint', 'ForkTrim', 'Front', 'Wheel'] as const
export type MotoGeometry = Readonly<Record<(typeof MOTO_PARTS)[number], BufferGeometry>>
const known = new WeakMap<Object3D, Map<MotoId, MotoGeometry>>()

export function useMoto(id: MotoId | BikeId): MotoGeometry & { readonly Crank?: BufferGeometry } {
  const { scene } = useGLTF(url, false, true)
  if (id in bikeSpecs) return bikeGeometry(id as BikeId)
  return motorbike(scene, id as MotoId)
}

function motorbike(scene: Object3D, id: MotoId): MotoGeometry {
  let bikes = known.get(scene)
  if (!bikes) known.set(scene, (bikes = new Map()))
  let bike = bikes.get(id)
  if (!bike) {
    const found: Partial<Record<string, BufferGeometry>> = {}
    scene.traverse((o) => {
      if (!(o instanceof Mesh)) return
      const [name, part] = (o.material as MeshStandardMaterial).name.split('.')
      if (name === id && part) found[part] = plain(o)
    })
    for (const part of MOTO_PARTS) if (!found[part]) throw new Error(`Missing part ${part} of the motorbike ${id}`)
    bikes.set(id, (bike = found as MotoGeometry))
  }
  return bike
}
