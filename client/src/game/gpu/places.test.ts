import { Group, Object3D, Scene, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { settle } from './places'

const where = (o: Object3D): number => new Vector3().setFromMatrixPosition(o.matrixWorld).x

describe('settle', () => {
  it('leaves out what is hidden and catches up when it shows', () => {
    const [scene, group, inside] = [new Scene(), new Group(), new Object3D()]
    scene.add(group)
    group.add(inside)
    inside.matrixAutoUpdate = false
    settle(scene)
    inside.visible = false
    group.position.x = 3
    settle(scene)
    expect([where(group), where(inside)]).toEqual([3, 0])
    settle(scene)
    inside.visible = true
    settle(scene)
    expect(where(inside)).toBe(3)
  })

  it('does not change what others ask for', () => {
    const [scene, hidden] = [new Scene(), new Object3D()]
    hidden.visible = false
    hidden.position.x = 2
    scene.add(hidden)
    settle(scene)
    hidden.updateMatrixWorld()
    expect(where(hidden)).toBe(2)
  })
})
