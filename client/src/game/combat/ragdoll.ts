import type RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3, type Bone, type Object3D } from 'three'

type Rapier = typeof RAPIER
type World = RAPIER.World
type Body = RAPIER.RigidBody

/**
 * Bone-driven ragdoll for the Quaternius UAL rig. Each segment is one dynamic capsule placed exactly where its bone is,
 * joined to its parent segment by a ball joint at the bone's head. Every frame the bones copy the bodies' rotations,
 * so the skinned mesh falls, tumbles and lands with Rapier collisions. Bones in between (spine, neck, shoulders, hands,
 * feet) stay rigid relative to their parents.
 */
interface Segment {
  readonly bone: string
  readonly tip: string | null
  /** Length used when there is no tip bone (the head). */
  readonly length?: number
  readonly radius: number
  readonly parent: number
}

/** Parents come before children. Radii and lengths are for an unscaled rig, in metres. */
const SEGMENTS: readonly Segment[] = [
  { bone: 'DEF-hips', tip: 'DEF-spine001', radius: 0.14, parent: -1 },
  { bone: 'DEF-spine001', tip: 'DEF-neck', radius: 0.15, parent: 0 },
  { bone: 'DEF-head', tip: null, length: 0.24, radius: 0.11, parent: 1 },
  { bone: 'DEF-upper_armL', tip: 'DEF-forearmL', radius: 0.055, parent: 1 },
  { bone: 'DEF-forearmL', tip: 'DEF-handL', radius: 0.05, parent: 3 },
  { bone: 'DEF-upper_armR', tip: 'DEF-forearmR', radius: 0.055, parent: 1 },
  { bone: 'DEF-forearmR', tip: 'DEF-handR', radius: 0.05, parent: 5 },
  { bone: 'DEF-thighL', tip: 'DEF-shinL', radius: 0.075, parent: 0 },
  { bone: 'DEF-shinL', tip: 'DEF-footL', radius: 0.06, parent: 7 },
  { bone: 'DEF-thighR', tip: 'DEF-shinR', radius: 0.075, parent: 0 },
  { bone: 'DEF-shinR', tip: 'DEF-footR', radius: 0.06, parent: 9 },
]

/** Ragdolls collide with the city, the player and cars, but not with themselves or each other. */
const RAGDOLL_GROUP = 0x0002
const COLLISION_GROUPS = (RAGDOLL_GROUP << 16) | (0xffff & ~RAGDOLL_GROUP)
/** The physics world has no gravity (characters and cars integrate their own), so ragdolls get a constant force. */
const GRAVITY = 9.81
const DENSITY = 985

const UP = new Vector3(0, 1, 0)
const tmpS = new Vector3()
const tmpP = new Vector3()
const tmpQ = new Quaternion()
const parentQ = new Quaternion()

function findBone(model: Object3D, name: string): Bone | null {
  // GLTFLoader drops dots from node names ('DEF-upper_arm.L' → 'DEF-upper_armL'); accept both spellings.
  return (model.getObjectByName(name) ?? model.getObjectByName(name.replace(/([LR])$/, '.$1').replace(/(\d{3})$/, '.$1'))) as Bone | null
}

export interface Ragdoll {
  /** Copies the bodies onto the bones. */
  update(): void
  /** Hips position, for blood pools and distance checks. */
  hips(): { x: number; y: number; z: number }
  /** True once every body has nearly stopped. */
  settled(): boolean
  dispose(): void
}

export function createRagdoll(
  world: World,
  rapier: Rapier,
  model: Object3D,
  velocity: { x: number; y: number; z: number },
  spin: { x: number; y: number; z: number },
): Ragdoll | null {
  model.updateMatrixWorld(true)
  const bones: Bone[] = []
  for (const s of SEGMENTS) {
    const bone = findBone(model, s.bone)
    if (!bone) return null
    bones.push(bone)
  }
  const scale = model.getWorldScale(tmpS).x
  const bodies: Body[] = []
  const placed: { p: Vector3; q: Quaternion }[] = []

  SEGMENTS.forEach((s, i) => {
    const bone = bones[i]!
    const p = new Vector3()
    const q = new Quaternion()
    bone.matrixWorld.decompose(p, q, tmpS)
    placed.push({ p, q })
    const tipBone = s.tip ? findBone(model, s.tip) : null
    const tipWorld = tipBone
      ? tipBone.getWorldPosition(new Vector3())
      : p.clone().add(UP.clone().applyQuaternion(q).multiplyScalar((s.length ?? 0.2) * scale))
    const local = tipWorld.sub(p).applyQuaternion(q.clone().invert())
    const length = Math.max(0.04, local.length())
    const radius = s.radius * scale
    const half = Math.max(0.01, length / 2 - radius * 0.6)
    const axis = new Quaternion().setFromUnitVectors(UP, local.clone().normalize())
    const centre = local.multiplyScalar(0.5)

    // Start the whole body rotating about the pelvis. Each segment's centre
    // inherits the tangential velocity instead of fighting its joint on frame one.
    const offset = centre.clone().applyQuaternion(q).add(p).sub(placed[0]!.p)
    const tangent = new Vector3(spin.x, spin.y, spin.z).cross(offset)
    const desc = rapier.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y, p.z)
      .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
      .setLinvel(velocity.x + tangent.x, velocity.y + tangent.y, velocity.z + tangent.z)
      .setAngvel(spin)
      .setLinearDamping(0.12)
      .setAngularDamping(1.6)
      .setCcdEnabled(true)
    const body = world.createRigidBody(desc)
    world.createCollider(
      rapier.ColliderDesc.capsule(half, radius)
        .setTranslation(centre.x, centre.y, centre.z)
        .setRotation({ x: axis.x, y: axis.y, z: axis.z, w: axis.w })
        .setDensity(DENSITY)
        .setFriction(0.9)
        .setRestitution(0.05)
        .setCollisionGroups(COLLISION_GROUPS),
      body,
    )
    body.addForce({ x: 0, y: -GRAVITY * body.mass(), z: 0 }, true)
    bodies.push(body)

    if (s.parent >= 0) {
      const parent = placed[s.parent]!
      const anchor = p.clone().sub(parent.p).applyQuaternion(parent.q.clone().invert())
      world.createImpulseJoint(rapier.JointData.spherical(anchor, { x: 0, y: 0, z: 0 }), bodies[s.parent]!, body, true)
    }
  })

  let disposed = false
  return {
    update() {
      if (disposed) return
      bones.forEach((bone, i) => {
        const body = bodies[i]!
        const r = body.rotation()
        tmpQ.set(r.x, r.y, r.z, r.w)
        const parent = bone.parent
        if (!parent) return
        parent.updateWorldMatrix(true, false)
        parent.matrixWorld.decompose(tmpP, parentQ, tmpS)
        bone.quaternion.copy(parentQ.invert().multiply(tmpQ))
        if (i === 0) {
          const t = body.translation()
          bone.position.copy(parent.worldToLocal(tmpP.set(t.x, t.y, t.z)))
        }
        bone.updateMatrixWorld(true)
      })
    },
    hips() {
      const t = bodies[0]!.translation()
      return { x: t.x, y: t.y, z: t.z }
    },
    settled() {
      return bodies.every((b) => {
        const v = b.linvel()
        const w = b.angvel()
        return v.x * v.x + v.y * v.y + v.z * v.z < 0.04 && w.x*w.x+w.y*w.y+w.z*w.z < .36
      })
    },
    dispose() {
      if (disposed) return
      disposed = true
      for (const b of bodies) world.removeRigidBody(b)
    },
  }
}
