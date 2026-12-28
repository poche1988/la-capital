import type RAPIER from '@dimforge/rapier3d-compat'
import { Matrix4, Quaternion, SkinnedMesh, Vector3, type Bone, type Object3D, type Skeleton } from 'three'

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
  /** Knees and elbows: a hinge about this axis of the figure as modelled (arms out), bending forwards from 0 to this angle. */
  readonly hinge?: readonly [x: number, y: number, z: number]
  /** The rest: how far the joint turns freely from the modelled pose, or from `lean` (radians), before it resists. */
  readonly reach?: number
}

/** Parents come before children. Radii and lengths are for an unscaled rig, in metres. */
const SEGMENTS: readonly Segment[] = [
  { bone: 'DEF-hips', tip: 'DEF-spine001', radius: 0.14, parent: -1 },
  { bone: 'DEF-spine001', tip: 'DEF-neck', radius: 0.15, parent: 0, reach: 0.5 },
  { bone: 'DEF-head', tip: null, length: 0.24, radius: 0.11, parent: 1, reach: 0.6 },
  { bone: 'DEF-upper_armL', tip: 'DEF-forearmL', radius: 0.055, parent: 1, reach: 1.75 },
  { bone: 'DEF-forearmL', tip: 'DEF-handL', radius: 0.05, parent: 3, hinge: [0, -1, 0] },
  { bone: 'DEF-upper_armR', tip: 'DEF-forearmR', radius: 0.055, parent: 1, reach: 1.75 },
  { bone: 'DEF-forearmR', tip: 'DEF-handR', radius: 0.05, parent: 5, hinge: [0, 1, 0] },
  { bone: 'DEF-thighL', tip: 'DEF-shinL', radius: 0.075, parent: 0, reach: 1.25 },
  { bone: 'DEF-shinL', tip: 'DEF-footL', radius: 0.06, parent: 7, hinge: [1, 0, 0] },
  { bone: 'DEF-thighR', tip: 'DEF-shinR', radius: 0.075, parent: 0, reach: 1.25 },
  { bone: 'DEF-shinR', tip: 'DEF-footR', radius: 0.06, parent: 9, hinge: [1, 0, 0] },
]

/** Ragdolls collide with the city, the player and cars, but not with themselves or each other. */
const RAGDOLL_GROUP = 0x0002
const COLLISION_GROUPS = (RAGDOLL_GROUP << 16) | (0xffff & ~RAGDOLL_GROUP)
/** The physics world has no gravity (characters and cars integrate their own), so ragdolls get a constant force. */
const GRAVITY = 9.81
const DENSITY = 985

/** How far a knee or an elbow bends, and how little it gives the wrong way (radians). */
const BEND = 2.45
const GIVE = 0.04
/** Somebody falling braces: the joints pull back to the pose they were in, less and less over this time (s). */
const BRACE = 0.9

const UP = new Vector3(0, 1, 0)
const swing = new Quaternion()
const childQ = new Quaternion()
const pull = new Vector3()
/** Rotation vector (axis times angle) of a unit quaternion, the short way round. */
function rotationVector(q: Quaternion, out: Vector3): Vector3 {
  const s = Math.hypot(q.x, q.y, q.z)
  if (s < 1e-6) return out.set(0, 0, 0)
  const angle = 2 * Math.atan2(q.w < 0 ? -s : s, Math.abs(q.w))
  return out.set(q.x, q.y, q.z).multiplyScalar(angle / s)
}
const tmpS = new Vector3()
const tmpP = new Vector3()
const tmpQ = new Quaternion()
const parentQ = new Quaternion()

function findBone(model: Object3D, name: string): Bone | null {
  // GLTFLoader drops dots from node names ('DEF-upper_arm.L' → 'DEF-upper_armL'); accept both spellings.
  return (model.getObjectByName(name) ?? model.getObjectByName(name.replace(/([LR])$/, '.$1').replace(/(\d{3})$/, '.$1'))) as Bone | null
}

export interface Ragdoll {
  /** Works the muscles and copies the bodies onto the bones. */
  update(dt?: number): void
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
  /** Bone = body · this: the lower half of a limb is born aligned with the upper one, so both see the hinge the same way. */
  const twist: Quaternion[] = []
  /** Joints without a hinge: which bodies, the relative turn as modelled and at the start, and how strong the muscles are. */
  const loose: { body: Body; parent: Body; modelled: Quaternion; start: Quaternion; reach: number; force: number }[] = []
  let skeleton: Skeleton | null = null
  model.traverse((o) => {
    if (o instanceof SkinnedMesh) skeleton ??= o.skeleton
  })
  /** Turn of a bone in the pose the figure was modelled in. */
  const bindTurn = (bone: Bone): Quaternion => {
    const i = (skeleton as Skeleton | null)?.bones.indexOf(bone) ?? -1
    if (i < 0) return new Quaternion()
    const q = new Quaternion()
    new Matrix4().copy(skeleton!.boneInverses[i]!).invert().decompose(new Vector3(), q, new Vector3())
    return q
  }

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
    // Without a skeleton to ask (a bare tree of bones) knees and elbows are ball joints like the rest.
    const hinged = s.hinge !== undefined && skeleton !== null
    const own = hinged ? placed[s.parent]!.q.clone() : q.clone()
    const offset2 = own.clone().invert().multiply(q)
    twist.push(offset2)
    const desc = rapier.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y, p.z)
      .setRotation({ x: own.x, y: own.y, z: own.z, w: own.w })
      .setLinvel(velocity.x + tangent.x, velocity.y + tangent.y, velocity.z + tangent.z)
      .setAngvel(spin)
      .setLinearDamping(0.12)
      .setAngularDamping(1.6)
      .setCcdEnabled(true)
    centre.applyQuaternion(offset2)
    axis.premultiply(offset2)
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
      const upper = bodies[s.parent]!
      // The bones of the parent may be turned against its body too.
      anchor.applyQuaternion(twist[s.parent]!)
      if (!hinged) {
        world.createImpulseJoint(rapier.JointData.spherical(anchor, { x: 0, y: 0, z: 0 }), upper, body, true)
        const pb = bindTurn(bones[s.parent]!)
        const modelled = skeleton ? pb.invert().multiply(bindTurn(bone)) : parent.q.clone().invert().multiply(q)
        // Arms hang at the sides, not out as modelled: their free cone opens downwards and forwards.
        const force = body.mass() * length * length
        loose.push({ body, parent: upper, modelled, start: parent.q.clone().invert().multiply(q), reach: s.reach ?? 1.2, force })
        return
      }
      // The axis as the upper bone sees it, and how far the joint is bent already.
      const bind = bindTurn(bones[s.parent]!)
      const hinge = new Vector3(...s.hinge!).applyQuaternion(bind.clone().invert())
      const straight = bind.invert().multiply(bindTurn(bone))
      const now = parent.q.clone().invert().multiply(q)
      const along = (turned: Quaternion): Vector3 => {
        const d = local.clone().normalize().applyQuaternion(turned)
        return d.addScaledVector(hinge, -d.dot(hinge)).normalize()
      }
      const [d0, d1] = [along(straight), along(now)]
      const bent = Math.atan2(d0.clone().cross(d1).dot(hinge), d0.dot(d1))
      const joint = world.createImpulseJoint(rapier.JointData.revolute(anchor, { x: 0, y: 0, z: 0 }, hinge.applyQuaternion(twist[s.parent]!)), upper, body, true) as RAPIER.RevoluteImpulseJoint
      joint.setLimits(Math.min(-GIVE - bent, 0), Math.max(BEND - bent, 0))
      // The muscles of the limb slow the hinge down.
      joint.configureMotorVelocity(0, body.mass() * length * length * 5)
    }
  })

  let disposed = false
  let age = 0
  /** Muscles and ligaments of the ball joints, as torques on both bodies. */
  const strain = (dt: number): void => {
    age += dt
    const brace = Math.max(0, 1 - age / BRACE)
    for (const j of loose) {
      const [a, b] = [j.parent.rotation(), j.body.rotation()]
      parentQ.set(a.x, a.y, a.z, a.w)
      childQ.set(b.x, b.y, b.z, b.w)
      // Beyond their reach they pull back hard; within it only as long as the person braces.
      swing.copy(parentQ).multiply(j.modelled).invert().premultiply(childQ)
      rotationVector(swing, pull)
      const angle = pull.length()
      pull.multiplyScalar(angle > j.reach ? (-60 * (angle - j.reach)) / angle : 0)
      if (brace > 0) {
        swing.copy(parentQ).multiply(j.start).invert().premultiply(childQ)
        pull.addScaledVector(rotationVector(swing, tmpP), -22 * brace)
      }
      const [wa, wb] = [j.parent.angvel(), j.body.angvel()]
      pull.x -= (wb.x - wa.x) * 2.2
      pull.y -= (wb.y - wa.y) * 2.2
      pull.z -= (wb.z - wa.z) * 2.2
      pull.multiplyScalar(j.force * dt)
      j.body.applyTorqueImpulse(pull, true)
      j.parent.applyTorqueImpulse(pull.negate(), true)
    }
  }
  const settledNow = (): boolean =>
    bodies.every((b) => {
      const v = b.linvel()
      const w = b.angvel()
      return v.x * v.x + v.y * v.y + v.z * v.z < 0.04 && w.x * w.x + w.y * w.y + w.z * w.z < 0.36
    })
  return {
    update(dt = 1 / 60) {
      if (disposed) return
      if (!settledNow()) strain(Math.min(dt, 1 / 30))
      bones.forEach((bone, i) => {
        const body = bodies[i]!
        const r = body.rotation()
        tmpQ.set(r.x, r.y, r.z, r.w).multiply(twist[i]!)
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
    settled: settledNow,
    dispose() {
      if (disposed) return
      disposed = true
      for (const b of bodies) world.removeRigidBody(b)
    },
  }
}
