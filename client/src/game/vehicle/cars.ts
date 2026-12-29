import { useGLTF } from '@react-three/drei'
import { BufferAttribute, BufferGeometry, Mesh, type InterleavedBufferAttribute, type MeshStandardMaterial, type Object3D } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { VEHICLES, type CarId } from './kinds'

/**
 * The cars of tools/assets/cars.py: one file, meshes named by material as `<car>.<part>`. The file is quantised, so
 * the first use of a car turns its parts into plain floats in the car frame, which is what dents (damage.ts) need.
 */
const url = import.meta.env.BASE_URL + 'models/cars.glb'
useGLTF.preload(url, false, true)

export const CAR_PARTS = ['Paint', 'Trim', 'Glass', 'Front', 'Rear', 'DoorPaint', 'DoorTrim', 'DoorGlass', 'Wheel', 'Cabin'] as const
export type CarGeometry = Readonly<Record<(typeof CAR_PARTS)[number], BufferGeometry>>
const known = new WeakMap<Object3D, Map<CarId, CarGeometry>>()

function floats(from: BufferAttribute | InterleavedBufferAttribute): BufferAttribute {
  const out = new Float32Array(from.count * 3)
  for (let i = 0; i < from.count; i++) out.set([from.getX(i), from.getY(i), from.getZ(i)], i * 3)
  return new BufferAttribute(out, 3)
}

/** A packed mesh as plain floats in the frame of the vehicle. */
export function plain(mesh: Mesh): BufferGeometry {
  const g = new BufferGeometry()
  const source = mesh.geometry as BufferGeometry
  g.setAttribute('position', floats(source.getAttribute('position')))
  g.setAttribute('normal', floats(source.getAttribute('normal')))
  // The packer drops colours that are white all over.
  const { count } = source.getAttribute('position')
  g.setAttribute('color', source.hasAttribute('color') ? floats(source.getAttribute('color')) : new BufferAttribute(new Float32Array(count * 3).fill(1), 3))
  g.setIndex(source.getIndex())
  mesh.updateWorldMatrix(true, false)
  return g.applyMatrix4(mesh.matrixWorld)
}

export function useCar(id: CarId): CarGeometry {
  const { scene } = useGLTF(url, false, true)
  let cars = known.get(scene)
  if (!cars) known.set(scene, (cars = new Map()))
  let car = cars.get(id)
  if (!car) {
    const found: Partial<Record<string, BufferGeometry>> = {}
    scene.traverse((o) => {
      if (!(o instanceof Mesh)) return
      const [name, part] = (o.material as MeshStandardMaterial).name.split('.')
      if (name === id && part) found[part] = plain(o)
    })
    for (const part of CAR_PARTS) if (!found[part]) throw new Error(`Missing part ${part} of the car ${id}`)
    cars.set(id, (car = found as CarGeometry))
  }
  return car
}

export type DistantGeometry = Readonly<Record<'Paint' | 'Trim' | 'Glass', BufferGeometry>>
const joined = new WeakMap<CarGeometry, DistantGeometry>()

/** The car in one piece for each material, door shut and wheels on. */
export function distantCar(id: CarId, car: CarGeometry): DistantGeometry {
  let whole = joined.get(car)
  if (!whole) {
    const { track, wheelRadius, axleFront, axleRear } = VEHICLES[id]
    const wheels = [axleFront, axleRear].flatMap((z) => [
      car.Wheel.clone().translate(track, wheelRadius, z),
      car.Wheel.clone().rotateY(Math.PI).translate(-track, wheelRadius, z),
    ])
    const [Paint, Trim, Glass] = [
      mergeGeometries([car.Paint, car.DoorPaint]),
      mergeGeometries([car.Trim, car.DoorTrim, ...wheels]),
      mergeGeometries([car.Glass, car.DoorGlass]),
    ]
    for (const wheel of wheels) wheel.dispose()
    if (!Paint || !Trim || !Glass) throw new Error(`The parts of the car ${id} cannot be joined`)
    joined.set(car, (whole = { Paint, Trim, Glass }))
  }
  return whole
}
