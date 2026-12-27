import { BoxGeometry, BufferAttribute, BufferGeometry, Color, InstancedMesh, Object3D, type Material } from 'three'
import type { MeshBuffers, Part } from './stadiumKit'
import { makeTriplanarMaterial } from './triplanar'

/** One over the mean colour (linear) of the plaster texture, so that paint and concrete keep their own colour under its grain. */
const PLASTER = [2.94, 3.81, 5.32] as const

export function geometry(b: MeshBuffers, textured: boolean): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(b.position, 3))
  g.setAttribute('normal', new BufferAttribute(b.normal, 3))
  if (textured) g.setAttribute('uv', new BufferAttribute(b.uv, 2))
  else g.setAttribute('color', new BufferAttribute(b.color.map((c, i) => c * PLASTER[i % 3]!), 3))
  return g
}

const pivot = new Object3D()
pivot.rotation.order = 'YXZ'
const tint = new Color()

export function instances(parts: readonly Part[], box: BoxGeometry, material: Material): InstancedMesh {
  const mesh = new InstancedMesh(box, material, parts.length)
  parts.forEach((p, i) => {
    pivot.position.set(...p.position)
    pivot.rotation.set(0, p.yaw, 0)
    pivot.scale.set(...p.scale)
    pivot.updateMatrix()
    mesh.setMatrixAt(i, pivot.matrix)
    mesh.setColorAt(i, tint.set(p.color))
  })
  mesh.computeBoundingSphere()
  return mesh
}

let plaster: ReturnType<typeof makeTriplanarMaterial> | null = null
/** Painted plaster and concrete of the modelled stadiums; vertex colours come from `geometry`. */
export const plasterMaterial = () => (plaster ??= makeTriplanarMaterial({ name: 'beige_wall_001', tileSize: 4, brightness: 1, normalStrength: 0.25, vertexColors: true }))
