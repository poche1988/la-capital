import { useGLTF } from '@react-three/drei'
import { useLayoutEffect, useMemo } from 'react'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { AnimationClip, AnimationMixer, BoxGeometry, type BufferGeometry, Color, ConeGeometry, CylinderGeometry, Float32BufferAttribute, LoopOnce, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, type AnimationAction, type Object3D, SkinnedMesh } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { reach, type Limb } from './limbs'
import { useCast, type HeroId } from './cast'
import { gaitPhase } from './gait'
import { finishSkin } from './skin'
import { gpu } from '../gpu/registry'
import { useCitizenModels, type CitizenModel } from '../people/crowd'
import { citizenMaterial, newDyes } from '../people/citizenMaterial'
import { lookOf, type Look } from '../people/looks'
import { postureOf, turnInModel } from '../people/posture'
import { relaxHands, type Fists } from '../people/hands'
import { atEase, FIGHT_IDLE } from '../people/stance'

const url = import.meta.env.BASE_URL + 'park/walker.glb'
useGLTF.preload(url, false, true)
/** Punches, hit reactions and the knockdown fall (CC0 Quaternius UAL), bound to the same bones by name. */
const fightUrl = import.meta.env.BASE_URL + 'park/fight.glb'
useGLTF.preload(fightUrl, false, true)

/** Bones that hold the gun while the legs keep walking. */
const UPPER = /^DEF-(spine00[23]|neck|head|shoulder|upper_arm|forearm|hand|thumb|f_)/
const halves = new WeakMap<AnimationClip, Record<'lo' | 'up', AnimationClip>>()

/** The clip restricted to the legs and hips ('lo') or to the chest, arms and head ('up'). */
function half(clip: AnimationClip, part: 'lo' | 'up'): AnimationClip {
  let both = halves.get(clip)
  if (!both) {
    const cut = (up: boolean): AnimationClip => new AnimationClip(clip.name + (up ? '|up' : '|lo'), clip.duration, clip.tracks.filter((t) => UPPER.test(t.name) === up))
    both = { lo: cut(false), up: cut(true) }
    halves.set(clip, both)
  }
  return both[part]
}

/** What the arms do while `animate` moves the legs. */
export interface UpperBody {
  readonly name: string
  readonly rate?: number
  readonly restart?: boolean
}

const gunUrl = import.meta.env.BASE_URL + 'models/revolver.glb'
useGLTF.preload(gunUrl, false, true)
const pistolUrl = import.meta.env.BASE_URL + 'models/pistol.glb'
useGLTF.preload(pistolUrl, false, true)
const pocket = new MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.4 })
const steel = new MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.32 })
/** Nozzle of a spray can, in the same frame. */
const NOZZLE = new Vector3(0, 0.105, 0.05)
/** End of the barrel in the frame of both guns (tools/assets/revolver.py, pistol.py). */
const MUZZLE = new Vector3(0, 0.062, 0.21)

const turn = new Quaternion()
const above = new Quaternion()
const tilt = new Quaternion()
const bearing = new Quaternion()
const RIGHT = new Vector3(1, 0, 0)
const FORWARD = new Vector3(0, 0, 1)
const FINE_WITHIN = 17
/** Seconds of a cross-fade between clips. */
const FADE = 0.17
const pole = new Vector3()
const spot = new Vector3()
const placement = new Matrix4()
const inverse = new Matrix4()
/** Limbs that can hold on to something, and which way their elbows and knees point (frame of the model). */
const LIMBS = {
  armL: { bones: ['DEF-upper_armL', 'DEF-forearmL', 'DEF-handL'], pole: new Vector3(0.6, -1, -0.35) },
  armR: { bones: ['DEF-upper_armR', 'DEF-forearmR', 'DEF-handR'], pole: new Vector3(-0.6, -1, -0.35) },
  legL: { bones: ['DEF-thighL', 'DEF-shinL', 'DEF-footL'], pole: new Vector3(0.3, 0.35, 1) },
  legR: { bones: ['DEF-thighR', 'DEF-shinR', 'DEF-footR'], pole: new Vector3(-0.3, 0.35, 1) },
} as const
export type LimbName = keyof typeof LIMBS
/** Getting up: from the ground to a crouch, then upright (seconds). The hips crouch this far behind the feet. */
const RISE_BLEND = 0.85
const CROUCH = 0.28
/** Seconds it takes to get up from the ground. */
export const RISE_TIME = 1.35
const UP = new Vector3(0, 1, 0)

type Piece = readonly [geometry: BufferGeometry, colour: string]
function piece(list: readonly Piece[], material: MeshStandardMaterial): Mesh {
  const c = new Color()
  const mesh = new Mesh(mergeGeometries(list.map(([g, hex]) => {
    c.set(hex)
    return g.setAttribute('color', new Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => [c.r, c.g, c.b]).flat(), 3))
  })), material)
  mesh.castShadow = true
  mesh.visible = false
  return mesh
}
/** A kitchen knife: the handle in the fist, the blade forward. */
const makeKnife = (): Mesh => piece([
  [new BoxGeometry(0.024, 0.032, 0.115), '#1d1613'],
  [new BoxGeometry(0.028, 0.04, 0.01).translate(0, 0, 0.06), '#8d9094'],
  [new ConeGeometry(0.021, 0.19, 4).rotateX(Math.PI / 2).scale(0.16, 1.05, 1).translate(0, 0.004, 0.155), '#dfe5ea'],
], steel)
/** A can of paint, upright in the fist, its cap in the colour it paints. */
const makeCan = (): { can: Mesh; paint: Mesh } => {
  const can = piece([
    [new CylinderGeometry(0.031, 0.031, 0.15, 18), '#d9dcdf'],
    [new CylinderGeometry(0.016, 0.031, 0.018, 18).translate(0, 0.084, 0), '#9fa4a8'],
    [new CylinderGeometry(0.008, 0.008, 0.02, 10).translate(0, 0.102, 0), '#f4f4f0'],
  ], pocket)
  const paint = new Mesh(new CylinderGeometry(0.032, 0.032, 0.085, 18), new MeshStandardMaterial({ roughness: 0.4 }))
  can.add(paint)
  return { can, paint }
}

/** Everybody's fingers when they hold something (people/hands.ts). */
let fists: Fists = new Map()

function makeHuman(scene: Object3D, animations: readonly AnimationClip[], wardrobe: readonly CitizenModel[] | null, gun?: Object3D, pockets = false) {
  const knife = pockets ? makeKnife() : null
  const spray = pockets ? makeCan() : null
  const model = clone(scene)
  const mixer = new AnimationMixer(model)
  const dyes = newDyes()
  const materials: MeshStandardMaterial[] = []
  /** Meshes by material name: Skin, Torso, Shirt, Legs, Hair… */
  const parts = new Map<string, Mesh>()
  model.traverse((part) => {
    if (!(part instanceof Mesh)) return
    part.castShadow = true
    part.frustumCulled = false
    parts.set((part.material as MeshStandardMaterial).name, part)
  })
  /** Somebody of the crowd can be any neighbour: they all share the bones, so only the skin and its picture change. */
  let who = -1
  let worn: Look | null = null
  const figure = wardrobe ? (model.getObjectByName('Near') as SkinnedMesh) : null
  if (wardrobe && figure) {
    for (const other of ['Far', 'Tiny']) model.getObjectByName(other)?.removeFromParent()
    figure.receiveShadow = true
    figure.userData.dyes = dyes
  }
  const be = (look: Look): void => {
    if (worn === look) return
    worn = look
    dyes.top.set(look.top)
    dyes.legs.set(look.legs)
    dyes.hair.set(look.hair)
    if (!wardrobe || !figure || who === look.who) return
    who = look.who
    const one = wardrobe[who]!
    figure.geometry = one.near.geometry
    if (gpu.kit) figure.material = citizenMaterial(one.material, { dyes })
    else if (materials[0]) Object.assign(materials[0], { map: one.material.map, normalMap: one.material.normalMap })
    else materials.push((figure.material = citizenMaterial(one.material, { dyes })))
  }
  if (wardrobe) be(lookOf('nobody'))
  const clips = new Map(animations.map((clip) => [clip.name, clip]))
  const actions = new Map<string, AnimationAction>()
  const action = (key: string): AnimationAction | undefined => {
    let found = actions.get(key)
    if (found) return found
    const [name = '', part] = key.split('|')
    const clip = clips.get(name)
    if (!clip) return undefined
    found = mixer.clipAction(part ? half(clip, part as 'lo' | 'up') : clip)
    // One-shot clips (punches, hits, the fall) stop on their last frame instead of looping.
    if (!name.endsWith('_Loop')) {
      found.setLoop(LoopOnce, 1)
      found.clampWhenFinished = true
    }
    actions.set(key, found)
    return found
  }
  let active: AnimationAction | undefined
  let arms: AnimationAction | undefined
  let fade = FADE
  const fadeTo = (from: AnimationAction | undefined, key: string | null, restart: boolean): AnimationAction | undefined => {
    const next = key === null ? undefined : action(key)
    if (key !== null && !next) return from
    if (next === from && !restart) return from
    from?.fadeOut(fade)
    if (next) {
      next.reset().fadeIn(fade).play()
      if (from && !restart) {
        const previous = from.getClip(), clip = next.getClip()
        next.time = gaitPhase(previous.name, from.time / previous.duration, clip.name) * clip.duration
      }
    }
    return next
  }

  // Aiming bends the back over two vertebrae. The mixer only writes bones whose value changed, so the bend is undone first.
  const bend = ['DEF-spine002', 'DEF-spine003'].map((n) => model.getObjectByName(n)).filter((b) => b !== undefined)
  const aim = { yaw: 0, pitch: 0, roll: 0 }
  const neck = model.getObjectByName('DEF-neck')
  const skull = model.getObjectByName('DEF-head')
  /** Where the eyes go, against the chest (radians), and where they are heading. */
  const gaze = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 }
  /** Rotations as the mixer left them, for the bones moved on top of it this frame. */
  const animated = new Map<Object3D, Quaternion>()
  const touch = (b: Object3D): void => {
    if (!animated.has(b)) animated.set(b, b.quaternion.clone())
  }
  const undo = (): void => {
    animated.forEach((q, b) => b.quaternion.copy(q))
    animated.clear()
    if (hips && rest.t < RISE_BLEND) hips.position.copy(rest.local)
  }
  const posture = postureOf('Walk_Loop').flatMap(([title, pitch]) => {
    const bone = model.getObjectByName(title)
    return bone ? [{ bone, pitch }] : []
  })
  /** Brings the back up as far as the walk is playing (people/posture.ts), and turns the head to what it looks at. */
  const applyBearing = (walking: number, dt: number): void => {
    if (walking > 0.01)
      for (const { bone, pitch } of posture) {
        touch(bone)
        turnInModel(model, bone, bearing.setFromAxisAngle(RIGHT, pitch * walking))
      }
    const k = 1 - Math.exp(-6 * dt)
    gaze.yaw += (gaze.toYaw - gaze.yaw) * k
    gaze.pitch += (gaze.toPitch - gaze.pitch) * k
    gaze.toYaw = gaze.toPitch = 0
    if (Math.abs(gaze.yaw) + Math.abs(gaze.pitch) < 0.004) return
    for (const [b, share] of [[neck, 0.4], [skull, 0.6]] as const) {
      if (!b) continue
      touch(b)
      turnInModel(model, b, bearing.setFromAxisAngle(UP, gaze.yaw * share).multiply(tilt.setFromAxisAngle(RIGHT, gaze.pitch * share)))
    }
  }
  const applyAim = (): void => {
    if (!bend.length || (!aim.yaw && !aim.pitch && !aim.roll)) return
    turn.setFromAxisAngle(UP, aim.yaw / bend.length).multiply(tilt.setFromAxisAngle(RIGHT, aim.pitch / bend.length))
    if (aim.roll) turn.multiply(tilt.setFromAxisAngle(FORWARD, aim.roll / bend.length))
    bend.forEach((b) => {
      touch(b)
      above.identity()
      for (let p = b.parent; p && p !== model; p = p.parent) above.premultiply(p.quaternion)
      // The turn is given in the frame of the model: bring it into the frame of the bone's parent.
      b.quaternion.premultiply(above).premultiply(turn).premultiply(above.invert())
    })
  }

  // Hands and feet on something (a door handle, handlebars, somebody's arm): solved after the animation, every frame.
  const limbs = new Map<LimbName, Limb>()
  for (const name of Object.keys(LIMBS) as LimbName[]) {
    const [upper, lower, end] = LIMBS[name].bones.map((n) => model.getObjectByName(n))
    if (upper && lower && end) limbs.set(name, { upper, lower, end })
  }
  const holds = new Map<LimbName, { at: Vector3; weight: number }>()
  const fingers = { L: [] as Object3D[], R: [] as Object3D[] }
  model.traverse((o) => {
    if (fists.has(o.name)) fingers[o.name.endsWith('L') ? 'L' : 'R'].push(o)
  })
  const clench = (side: 'L' | 'R'): void => {
    for (const b of fingers[side]) {
      touch(b)
      b.quaternion.copy(fists.get(b.name)!)
    }
  }
  const applyHolds = (): void => {
    if (gun?.visible || knife?.visible || spray?.can.visible) clench('R')
    if (!holds.size) return
    if (holds.has('armL')) clench('L')
    if (holds.has('armR')) clench('R')
    model.updateWorldMatrix(true, true)
    model.getWorldQuaternion(above)
    holds.forEach(({ at, weight }, name) => {
      const limb = limbs.get(name)
      if (!limb) return
      touch(limb.upper)
      touch(limb.lower)
      reach(limb, at, pole.copy(LIMBS[name].pole).applyQuaternion(above), weight)
    })
    holds.clear()
  }

  // Getting up: the first moments blend from the way the body was lying.
  const hips = model.getObjectByName('DEF-hips')
  const bones: Object3D[] = []
  model.traverse((o) => {
    if (o.name.startsWith('DEF-')) bones.push(o)
  })
  // The packed clips leave out the bones that stay as modelled, so those would keep the twist of a ragdoll for ever.
  const modelled = bones.map((b) => ({ turn: b.quaternion.clone(), at: b.position.clone() }))
  const straighten = (): void => {
    mixer.stopAllAction()
    active = arms = undefined
    animated.clear()
    bones.forEach((b, i) => {
      b.quaternion.copy(modelled[i]!.turn)
      b.position.copy(modelled[i]!.at)
    })
  }
  const rest = { t: Infinity, turns: new Map<Object3D, Quaternion>(), hips: new Vector3(), turn: new Quaternion(), local: new Vector3() }
  const applyRest = (dt: number): void => {
    if (rest.t >= RISE_BLEND || !hips?.parent) return
    rest.t += dt
    rest.local.copy(hips.position)
    if (rest.t >= RISE_BLEND) return
    const k = rest.t / RISE_BLEND
    const w = 1 - k * k * (3 - 2 * k)
    rest.turns.forEach((q, b) => {
      touch(b)
      b.quaternion.slerp(q, w)
    })
    hips.parent.updateWorldMatrix(true, false)
    touch(hips)
    hips.quaternion.slerp(above.copy(hips.parent.getWorldQuaternion(tilt)).invert().multiply(rest.turn), w)
    hips.position.lerp(hips.parent.worldToLocal(spot.copy(rest.hips)), w)
  }

  if (gun) {
    // Close the hand on the grip: with the arms in the aiming pose the barrel must point straight ahead.
    const hand = model.getObjectByName('DEF-handR')
    const knuckle = model.getObjectByName('DEF-f_middle01R')
    const pose = action('Pistol_Aim_Neutral')
    if (hand && knuckle && pose) {
      pose.play()
      mixer.update(0)
      model.updateMatrixWorld(true)
      const toModel = new Matrix4().copy(model.matrixWorld).invert()
      const wrist = new Vector3().setFromMatrixPosition(hand.matrixWorld)
      const grip = new Vector3().setFromMatrixPosition(knuckle.matrixWorld).lerp(wrist, 0.32).applyMatrix4(toModel)
      new Matrix4().copy(toModel).multiply(hand.matrixWorld).invert().multiply(new Matrix4().makeTranslation(grip)).decompose(gun.position, gun.quaternion, gun.scale)
      hand.add(gun)
      for (const thing of [knife, spray?.can]) {
        if (!thing) continue
        thing.position.copy(gun.position)
        thing.quaternion.copy(gun.quaternion)
        thing.scale.copy(gun.scale)
        hand.add(thing)
      }
      gun.visible = false
      mixer.stopAllAction()
    }
  }

  // Hidden rigs cost nothing: three would otherwise update their ~60 bones every frame.
  const update = model.updateMatrixWorld
  model.updateMatrixWorld = function (force) {
    if (this.visible) update.call(this, force)
  }

  return {
    model,
    hide() {
      model.visible = false
    },
    /** Becomes one of the neighbours, dressed like that. */
    be,
    /** How far they are seen from (m): beyond FINE_WITHIN a fifth of the triangles draws the same person, and their shadow. */
    seenFrom(metres: number) {
      if (!wardrobe || !figure || who < 0) return
      const { near, far } = wardrobe[who]!
      const fine = metres < FINE_WITHIN + (figure.geometry === near.geometry ? 1.5 : 0)
      const wanted = fine ? near.geometry : far.geometry
      if (figure.geometry !== wanted) figure.geometry = wanted
    },
    /** Who they are now; null for the characters with a model of their own. */
    look: (): Look | null => worn,
    /** Looks towards `yaw` and `pitch` (against the body) from the next frame on; ask again every frame. */
    glance(yaw: number, pitch = 0) {
      gaze.toYaw = Math.max(-1.15, Math.min(1.15, yaw))
      gaze.toPitch = Math.max(-0.4, Math.min(0.4, pitch))
    },
    /** One frame of a passer-by: `phase` of the step, `still` from walking (0) to standing (1), `breath` of the idle clip. */
    walk(x: number, y: number, z: number, yaw: number, wide: number, tall: number, phase: number, still: number, breath: number, dt: number) {
      model.visible = true
      model.position.set(x, y, z)
      model.rotation.y = yaw
      model.scale.set(wide, tall, wide)
      const [walk, idle] = [action('Walk_Loop')!, action('Idle_Loop')!]
      if (active !== walk || !idle.isRunning()) {
        mixer.stopAllAction()
        active = walk.reset().play()
        idle.reset().play()
        arms = undefined
      }
      undo()
      walk.time = phase * walk.getClip().duration
      idle.time = breath * idle.getClip().duration
      walk.setEffectiveWeight(1 - still)
      idle.setEffectiveWeight(still)
      mixer.update(0)
      applyBearing(1 - still, dt)
    },
    /**
     * Cross-fades to `name`; `restart` replays it even if it is already the active clip (a second punch). With `upper`
     * the clip only moves the legs and another one takes the chest and arms.
     */
    animate(name: string, dt: number, rate = 1, restart = false, upper?: UpperBody) {
      active = fadeTo(active, upper ? name + '|lo' : name, restart)
      arms = fadeTo(arms, upper ? upper.name + '|up' : null, upper?.restart ?? false)
      if (active) active.timeScale = rate
      if (arms) arms.timeScale = upper?.rate ?? 1
      undo()
      mixer.update(Math.min(dt, 0.1))
      const chest = bend[bend.length - 1]
      if (chest && name === 'Idle_Loop' && !upper && !aim.yaw && !aim.pitch && !holds.size && rest.t >= RISE_BLEND) {
        touch(chest)
        chest.rotateX(.012 * Math.sin(mixer.time * 1.65 + chest.id))
      }
      applyBearing(active && name === 'Walk_Loop' ? active.getEffectiveWeight() : 0, dt)
      applyAim()
      applyHolds()
      applyRest(dt)
    },
    /** Puts a hand or foot on a point of the world in the next `animate` (ask again every frame). */
    hold(limb: LimbName, at: Vector3, weight = 1) {
      if (weight > 0) holds.set(limb, { at, weight })
    },
    /** Where a bone is (world). */
    bone(name: string, out: Vector3): Vector3 {
      const b = model.getObjectByName(name)
      if (!b) return out.setFromMatrixPosition(model.matrixWorld)
      b.updateWorldMatrix(true, false)
      return out.setFromMatrixPosition(b.matrixWorld)
    },
    /** Takes the place and the exact pose of another figure (somebody leaves a vehicle and this one carries on). */
    mimic(other: { model: Object3D }) {
      mixer.stopAllAction()
      active = arms = undefined
      animated.clear()
      rest.t = Infinity
      other.model.updateWorldMatrix(true, true)
      placement.copy(other.model.matrixWorld)
      if (model.parent) {
        model.parent.updateWorldMatrix(true, false)
        placement.premultiply(inverse.copy(model.parent.matrixWorld).invert())
      }
      placement.decompose(model.position, model.quaternion, model.scale)
      for (const b of bones) {
        const twin = other.model.getObjectByName(b.name)
        if (!twin) continue
        b.quaternion.copy(twin.quaternion)
        b.position.copy(twin.position)
      }
      model.updateMatrixWorld(true)
    },
    /** Where the feet will stand, and the heading, when the body gets up from however it lies now. */
    lying(): { x: number; z: number; yaw: number } {
      model.updateWorldMatrix(true, true)
      const head = model.getObjectByName('DEF-head')
      if (!hips || !head) return { x: model.position.x, z: model.position.z, yaw: 0 }
      const reachOut = CROUCH * model.getWorldScale(spot).x
      const { x, y, z } = spot.setFromMatrixPosition(hips.matrixWorld)
      const up = head.getWorldPosition(new Vector3()).sub(spot)
      const [left, right] = ['DEF-upper_armL', 'DEF-upper_armR'].map((n) => model.getObjectByName(n)?.getWorldPosition(new Vector3()) ?? new Vector3(0, y, 0)) as [Vector3, Vector3]
      // On their back people sit up and face away from the head; face down they push up and face towards it.
      const prone = left.sub(right).cross(up).y < 0
      const yaw = Math.atan2(prone ? up.x : -up.x, prone ? up.z : -up.z)
      return { x: x + Math.sin(yaw) * reachOut, z: z + Math.cos(yaw) * reachOut, yaw }
    },
    /** Starts getting up: move the figure to `lying`'s place right after this, and play it with `rising` for RISE_TIME. */
    rise() {
      model.updateWorldMatrix(true, true)
      if (hips) {
        rest.hips.setFromMatrixPosition(hips.matrixWorld)
        hips.getWorldQuaternion(rest.turn)
      }
      rest.turns.clear()
      for (const b of bones) if (b !== hips) rest.turns.set(b, b.quaternion.clone())
      straighten()
      rest.local.copy(hips?.position ?? spot.set(0, 0, 0))
      rest.t = 0
    },
    /** Back to the pose it was modelled in, after a ragdoll. */
    straighten,
    rising(dt: number) {
      fade = 0.4
      this.animate(rest.t < RISE_BLEND * 0.92 ? 'Crouch_Idle_Loop' : 'Idle_Loop', dt)
      fade = FADE
    },
    /** Turns the chest by `yaw` against the hips and tips it by `pitch` (+ down) from the next `animate` on. */
    aim(yaw: number, pitch: number, roll = 0) {
      aim.yaw = yaw
      aim.pitch = pitch
      aim.roll = roll
    },
    /** Shirt on or off, for characters with a modelled torso. */
    shirtless(bare: boolean) {
      const torso = parts.get('Torso')
      const top = parts.get('Shirt')
      if (!torso || !top) return
      torso.visible = bare
      top.visible = !bare
    },
    /** Shows or hides the gun in the right hand. */
    wield(on: boolean) {
      this.carry(on ? 'gun' : null)
    },
    /** What the right hand holds. */
    carry(thing: 'gun' | 'knife' | 'can' | null, colour?: string) {
      if (gun) gun.visible = thing === 'gun'
      if (knife) knife.visible = thing === 'knife'
      if (!spray) return
      spray.can.visible = thing === 'can'
      if (colour) (spray.paint.material as MeshStandardMaterial).color.set(colour)
    },
    /** World position of the nozzle of the can. */
    nozzle(out: Vector3): Vector3 {
      if (!spray?.can.parent) return this.muzzle(out)
      spray.can.updateWorldMatrix(true, false)
      return out.copy(NOZZLE).applyMatrix4(spray.can.matrixWorld)
    },
    /** World position of the end of the barrel (the chest if there is no gun). */
    muzzle(out: Vector3): Vector3 {
      if (!gun?.parent) return out.setFromMatrixPosition(model.matrixWorld).setY(model.position.y + 1.4)
      model.updateWorldMatrix(true, false)
      gun.updateWorldMatrix(true, false)
      return out.copy(MUZZLE).applyMatrix4(gun.matrixWorld)
    },
    /** Snaps to one frame of a clip with no blending (e.g. the walk phase a crowd walker was drawn in). */
    pose(name: string, fraction: number) {
      const next = action(name)
      if (!next) return
      straighten()
      aim.yaw = aim.pitch = aim.roll = 0
      rest.t = Infinity
      next.reset().play()
      next.time = fraction * next.getClip().duration
      active = next
      mixer.update(0)
    },
    /** Seconds into the active clip. */
    clipTime(): number {
      return active?.time ?? 0
    },
    dispose() {
      mixer.stopAllAction()
      active = arms = undefined
      materials.forEach((m) => m.dispose())
      knife?.geometry.dispose()
      spray?.can.geometry.dispose()
      spray?.paint.geometry.dispose()
      ;(spray?.paint.material as MeshStandardMaterial | undefined)?.dispose()
      // Every rig owns a bone texture on the GPU.
      model.traverse((o) => {
        if (o instanceof SkinnedMesh) o.skeleton.dispose()
      })
    },
  }
}

export type Human = ReturnType<typeof makeHuman>

/** Everybody's clips: those of the library, with people at ease standing and walking like people, not like boxers. */
export function useClips(): AnimationClip[] {
  const { animations: base, scene } = useGLTF(url, false, true)
  const { animations: fight } = useGLTF(fightUrl, false, true)
  return useMemo(() => {
    const idle = base.find((c) => c.name === 'Idle_Loop')!
    const wary = idle.clone()
    wary.name = FIGHT_IDLE
    const hands = relaxHands([...[...base, ...fight].map((c) => (c === idle || c.name === 'Idle_Talking_Loop' ? atEase(c, scene, c !== idle) : c)), wary], scene)
    fists = hands.fists
    return hands.clips
  }, [base, fight, scene])
}

/** Figures that can be any of the neighbours (`be`). */
export function useCitizens(count: number): Human[] {
  const models = useCitizenModels()
  const animations = useClips()
  const people = useMemo(() => Array.from({ length: count }, () => makeHuman(models[0]!.scene, animations, models)), [models, animations, count])
  useDisposeOnUnmount(people, (list) => list.forEach((p) => p.dispose()))
  return people
}

/** Heroes and the people the street fights bring in: armed thugs and police officers. */
type CastName = HeroId | 'thug' | 'cop' | 'chorro'

const castUrl = (name: CastName): string => `${import.meta.env.BASE_URL}people/${name}.glb`
/** Starts downloading a character before it is needed (the selector does it for the highlighted card). */
export const preloadCast = (name: CastName): void => useGLTF.preload(castUrl(name), false, true)
preloadCast('thug')
preloadCast('cop')
preloadCast('chorro')

/** The robbers ride in pairs: every second one wears another cap and another shirt. */
const OTHER: Readonly<Record<string, string>> = { Cap: '#1c2233', Shirt: '#8fb7dd', Legs: '#c9c4bc' }
const dyed = new WeakMap<MeshStandardMaterial, MeshStandardMaterial>()
function recolour(model: Object3D): void {
  model.traverse((part) => {
    if (!(part instanceof Mesh)) return
    const own = part.material as MeshStandardMaterial
    const tint = OTHER[own.name]
    if (!tint) return
    let other = dyed.get(own)
    if (!other) {
      other = own.clone()
      other.color.multiply(new Color(tint))
      dyed.set(own, other)
    }
    part.material = other
  })
}

/** Named characters (tools/assets/people), each able to hold a gun: a pistol for the police, the revolver for the rest. */
export function useCastHumans(name: CastName, count: number): Human[] {
  const { scene } = useGLTF(castUrl(name), false, true)
  const { scene: revolver } = useGLTF(name === 'cop' ? pistolUrl : gunUrl, false, true)
  const animations = useClips()
  const people = useMemo(() => {
    scene.traverse((part) => {
      if (!(part instanceof Mesh)) return
      const m = part.material as MeshStandardMaterial
      finishSkin(m)
      if (m.name !== 'Hair' && m.name !== 'Brows') return
      // Cut-out instead of blending: strands sort correctly, cast shadows and stay out of the transparent pass.
      m.transparent = false
      m.depthWrite = true
      m.alphaTest = m.name === 'Hair' ? 0.42 : 0.3
    })
    return Array.from({ length: count }, (_, i) => {
      const gun = revolver.clone()
      gun.traverse((part) => {
        if (part instanceof Mesh) part.material = steel
      })
      // The wrapper keeps the node transform that undoes the quantisation of the file.
      const human = makeHuman(scene, animations, null, gun, name === 'logo' || name === 'chori')
      if (name === 'chorro' && i % 2) recolour(human.model)
      return human
    })
  }, [name, scene, revolver, animations, count])
  useDisposeOnUnmount(people, (list) => list.forEach((p) => p.dispose()))
  return people
}

/** The player's own figure, dressed as chosen. */
export function useHero(): Human {
  const id = useCast((s) => s.id)
  const bare = useCast((s) => s.bare)
  const hero = useCastHumans(id, 1)[0]!
  useLayoutEffect(() => hero.shirtless(bare), [hero, bare])
  return hero
}
