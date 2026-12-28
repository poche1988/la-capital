import RAPIER from '@dimforge/rapier3d-compat'
import { readFileSync } from 'node:fs'
import { Bone, BufferGeometry, Group, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three'
import { beforeAll, describe, expect, it } from 'vitest'
import { createRagdoll } from './ragdoll'

interface Node { name?: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }

/** The skeleton everybody in the game shares, straight from one of the neighbours. */
function figure(): Group {
  const data = readFileSync(new URL('../../../public/people/hugo.glb', import.meta.url))
  const gltf = JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12))) as { nodes: Node[]; scenes: { nodes: number[] }[] }
  const bones: Bone[] = []
  const make = (i: number): Bone => {
    const n = gltf.nodes[i]!
    const b = new Bone()
    b.name = (n.name ?? '').replace(/\./g, '')
    if (n.translation) b.position.fromArray(n.translation)
    if (n.rotation) b.quaternion.fromArray(n.rotation as [number, number, number, number])
    if (n.scale) b.scale.fromArray(n.scale)
    bones.push(b)
    for (const c of n.children ?? []) b.add(make(c))
    return b
  }
  const root = new Group()
  for (const n of gltf.scenes[0]!.nodes) root.add(make(n))
  root.updateMatrixWorld(true)
  const mesh = new SkinnedMesh(new BufferGeometry())
  root.add(mesh)
  mesh.bind(new Skeleton(bones))
  return root
}

/** Signed bend of a knee or elbow: + the way it should go. */
function bend(root: Group, upper: string, lower: string, end: string, forwards: (axis: Vector3) => Vector3): number {
  const [a, b, c] = [upper, lower, end].map((n) => root.getObjectByName(n)!.getWorldPosition(new Vector3())) as [Vector3, Vector3, Vector3]
  const [u, v] = [b.clone().sub(a).normalize(), c.clone().sub(b).normalize()]
  const angle = u.angleTo(v)
  const axis = forwards(new Vector3()).applyQuaternion(root.getObjectByName(upper)!.getWorldQuaternion(new Quaternion()))
  return u.cross(v).dot(axis) >= 0 ? angle : -angle
}

beforeAll(async () => {
  await RAPIER.init()
})

describe('somebody falling', () => {
  for (const [name, velocity, spin] of [
    ['from a punch', { x: 0, y: 1.8, z: -3.4 }, { x: -3, y: 1, z: 2 }],
    ['run over', { x: 7, y: 4.5, z: 2 }, { x: 4, y: 2, z: -4 }],
    ['backwards, spinning', { x: -1, y: 2.5, z: 5 }, { x: 4.5, y: -2, z: 4.5 }],
  ] as const) {
    it(`${name}: keeps their knees and elbows in one piece and comes to rest`, () => {
      const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
      world.createCollider(RAPIER.ColliderDesc.cuboid(60, 0.5, 60).setTranslation(0, -0.5, 0))
      const root = figure()
      const axisOf = (upper: string, axis: Vector3): Vector3 => axis.clone().applyQuaternion(root.getObjectByName(upper)!.getWorldQuaternion(new Quaternion()).invert())
      const hinges = [
        ['DEF-thighL', 'DEF-shinL', 'DEF-footL', new Vector3(1, 0, 0)],
        ['DEF-thighR', 'DEF-shinR', 'DEF-footR', new Vector3(1, 0, 0)],
        ['DEF-upper_armL', 'DEF-forearmL', 'DEF-handL', new Vector3(0, -1, 0)],
        ['DEF-upper_armR', 'DEF-forearmR', 'DEF-handR', new Vector3(0, 1, 0)],
      ] as const
      const local = hinges.map(([u, , , axis]) => axisOf(u, axis))
      const doll = createRagdoll(world, RAPIER, root, velocity, spin)!
      let [worst, fastest, rest] = [0, 0, Infinity]
      for (let i = 0; i < 60 * 7; i++) {
        doll.update(1 / 60)
        world.step()
        hinges.forEach(([u, l, e], k) => {
          const b = bend(root, u, l, e, (v) => v.copy(local[k]!))
          worst = Math.min(worst, b)
          expect(b).toBeLessThan(2.75)
        })
        world.forEachRigidBody((b) => {
          const v = b.linvel()
          fastest = Math.max(fastest, Math.hypot(v.x, v.y, v.z))
        })
        if (rest === Infinity && doll.settled()) rest = i / 60
      }
      expect(worst).toBeGreaterThan(-0.45)
      expect(fastest).toBeLessThan(22)
      expect(rest).toBeLessThan(6)
      const hip = doll.hips()
      expect(hip.y).toBeGreaterThan(0.03)
      expect(hip.y).toBeLessThan(0.5)
      doll.dispose()
      world.free()
    })
  }
})
