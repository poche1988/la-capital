import { BoxGeometry, InstancedMesh, Mesh, MeshStandardMaterial, Scene, type Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { isTurnOf, startOver, unchanged } from './frugal'

const drawn = (object: Mesh) => {
  object.updateMatrixWorld()
  return { object: object as Object3D, material: object.material as MeshStandardMaterial, geometry: object.geometry, getNodeBuilderState: () => ({}) }
}
const settled = (d: ReturnType<typeof drawn>) => {
  for (let i = 0; i < 4; i++) unchanged(d)
}

describe('unchanged', () => {
  it('skips what stands still and prepares what moved, for as long as its motion vector needs', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    new Scene().add(mesh)
    const d = drawn(mesh)
    expect(unchanged(d)).toBe(false)
    settled(d)
    expect(unchanged(d)).toBe(true)
    mesh.position.x = 1
    mesh.updateMatrixWorld()
    expect([unchanged(d), unchanged(d), unchanged(d), unchanged(d)]).toEqual([false, false, true, true])
  })

  it('notices new colours, light, geometry and instances', () => {
    const mesh = new InstancedMesh(new BoxGeometry(), new MeshStandardMaterial(), 2)
    new Scene().add(mesh)
    const d = drawn(mesh)
    const changes = [
      () => d.material.color.set('#123456'),
      () => (d.material.emissiveIntensity = 3),
      startOver,
      () => (mesh.instanceMatrix.needsUpdate = true),
      () => (mesh.geometry.attributes.position!.needsUpdate = true),
    ]
    for (const change of changes) {
      settled(d)
      expect(unchanged(d)).toBe(true)
      change()
      expect(unchanged(d)).toBe(false)
    }
  })

  it('never skips a full-screen pass, which has no parent', () => {
    const d = drawn(new Mesh(new BoxGeometry(), new MeshStandardMaterial()))
    settled(d)
    expect(unchanged(d)).toBe(false)
  })

  it('gives everything a full turn in every sixteen frames', () => {
    const mesh = new Mesh(new BoxGeometry(), new MeshStandardMaterial())
    new Scene().add(mesh)
    const d = drawn(mesh)
    settled(d)
    expect(Array.from({ length: 16 }, (_, frame) => isTurnOf(d, frame)).filter(Boolean)).toHaveLength(1)
  })
})
