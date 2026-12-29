import { BoxGeometry, Group, InstancedMesh, Mesh, MeshBasicMaterial, PointLight, Scene } from 'three'
import { beforeEach, describe, expect, it } from 'vitest'
import { forget, revealNew } from './warm'

const box = (options = {}) => new Mesh(new BoxGeometry(), new MeshBasicMaterial(options))

describe('revealNew', () => {
  beforeEach(forget)

  it('brings out one hidden thing of each kind, once, and puts it back', () => {
    const scene = new Scene()
    const group = new Group()
    const [first, second, glass] = [box(), box(), box({ transparent: true })]
    group.visible = first.visible = second.visible = false
    group.add(first, second, glass)
    scene.add(group)
    const reveal = revealNew(scene)
    reveal?.show()
    expect([group, first, second].map((o) => o.visible)).toEqual([true, true, false])
    expect([first, second, glass].map((o) => o.frustumCulled)).toEqual([false, true, false])
    reveal?.hide()
    expect([group, first, second, glass].map((o) => o.visible)).toEqual([false, false, false, true])
    expect(first.frustumCulled).toBe(true)
    expect(revealNew(scene)).toBeNull()
  })

  it('puts one in an empty batch while it is drawn', () => {
    const scene = new Scene()
    const batch = new InstancedMesh(new BoxGeometry(), new MeshBasicMaterial(), 4)
    batch.count = 0
    scene.add(batch)
    const reveal = revealNew(scene)
    reveal?.show()
    expect(batch.count).toBe(1)
    reveal?.hide()
    expect(batch.count).toBe(0)
  })

  it('leaves hidden lights alone, with all that hangs from them', () => {
    const scene = new Scene()
    const lamp = new Group()
    lamp.visible = false
    lamp.add(new PointLight(), box())
    scene.add(lamp)
    expect(revealNew(scene)).toBeNull()
    expect(lamp.visible).toBe(false)
  })
})
