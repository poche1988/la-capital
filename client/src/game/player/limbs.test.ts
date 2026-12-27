import { Object3D, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { reach } from './limbs'

function arm() {
  const root = new Object3D()
  const upper = new Object3D()
  const lower = new Object3D()
  const end = new Object3D()
  root.position.set(3, 1, -2)
  root.rotation.set(0.2, 1.1, 0)
  root.scale.setScalar(0.91)
  upper.position.set(0.2, 1.4, 0)
  lower.position.set(0, -0.3, 0.02)
  end.position.set(0, -0.26, 0)
  root.add(upper)
  upper.add(lower)
  lower.add(end)
  root.updateMatrixWorld(true)
  return { root, limb: { upper, lower, end } }
}
const at = (o: Object3D) => o.getWorldPosition(new Vector3())

describe('two-bone reach', () => {
  it('puts the hand on the target and bends towards the pole', () => {
    const { limb } = arm()
    const shoulder = at(limb.upper)
    const target = shoulder.clone().add(new Vector3(0.1, -0.1, 0.35))
    reach(limb, target, new Vector3(0, -1, 0))
    expect(at(limb.end).distanceTo(target)).toBeLessThan(1e-3)
    const mid = shoulder.clone().add(target).multiplyScalar(0.5)
    expect(at(limb.lower).y).toBeLessThan(mid.y)
  })
  it('stretches towards what it cannot reach without growing', () => {
    const { limb } = arm()
    const shoulder = at(limb.upper)
    const length = shoulder.distanceTo(at(limb.lower)) + at(limb.lower).distanceTo(at(limb.end))
    reach(limb, shoulder.clone().add(new Vector3(5, 0, 0)), new Vector3(0, -1, 0))
    expect(at(limb.end).distanceTo(shoulder)).toBeCloseTo(length, 2)
    expect(at(limb.end).x).toBeGreaterThan(shoulder.x + length * 0.98)
  })
  it('leaves the animation alone at weight 0 and goes part of the way in between', () => {
    const { limb } = arm()
    const before = at(limb.end)
    const target = at(limb.upper).add(new Vector3(0, 0, 0.4))
    reach(limb, target, new Vector3(0, -1, 0), 0)
    expect(at(limb.end).distanceTo(before)).toBeLessThan(1e-9)
    reach(limb, target, new Vector3(0, -1, 0), 0.5)
    expect(at(limb.end).distanceTo(before.clone().lerp(target, 0.5))).toBeLessThan(0.02)
  })
})
