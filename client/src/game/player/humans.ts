import { useGLTF } from '@react-three/drei'
import { useLayoutEffect, useMemo } from 'react'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { AnimationClip, AnimationMixer, Color, LoopOnce, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3, type AnimationAction, type Object3D, SkinnedMesh } from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { gpu } from '../gpu/registry'
import { useCast, type HeroId } from './cast'

const second = import.meta.env.BASE_URL + 'park/walker_female.glb'
useGLTF.preload(second, false, true)
const url = import.meta.env.BASE_URL + 'park/walker.glb'
useGLTF.preload(url, false, true)
/** Punches, hit reactions and the knockdown fall (CC0 Quaternius UAL), bound to the same bones by name. */
const fightUrl = import.meta.env.BASE_URL + 'park/fight.glb'
useGLTF.preload(fightUrl, false, true)

// Both LODs use the same atlas and palette. The UV bands are authored in park_people.py.
export function walkerMaterial(base: MeshStandardMaterial, shirt?: Color) {
  if (gpu.kit) return gpu.kit.walker(base, shirt)
  const material = base.clone()
  material.customProgramCacheKey = () => (shirt ? 'walker-rig' : 'walker-instances')
  material.onBeforeCompile = (shader) => {
    if (shirt) {
      shader.uniforms.walkerShirt = { value: shirt }
      shader.fragmentShader = 'uniform vec3 walkerShirt;\n' + shader.fragmentShader
    } else {
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '')
    }
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      if (vMapUv.x < 0.167 || (vMapUv.x > 0.333 && vMapUv.x < 0.5 && vMapUv.y > 0.20))
        diffuseColor.rgb = ${shirt ? 'walkerShirt' : 'vColor.rgb'} * (0.77 + diffuseColor.r * 0.4);`,
    )
  }
  return material
}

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
const steel = new MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.32 })
/** End of the barrel in the frame of both guns (tools/assets/revolver.py, pistol.py). */
const MUZZLE = new Vector3(0, 0.062, 0.21)

const turn = new Quaternion()
const above = new Quaternion()
const tilt = new Quaternion()
const RIGHT = new Vector3(1, 0, 0)
const UP = new Vector3(0, 1, 0)

function makeHuman(scene: Object3D, animations: readonly AnimationClip[], crowd: boolean, gun?: Object3D) {
  const model = clone(scene)
  const mixer = new AnimationMixer(model)
  const shirt = new Color()
  const materials: MeshStandardMaterial[] = []
  /** Meshes by material name: Skin, Torso, Shirt, Legs, Hair… */
  const parts = new Map<string, Mesh>()
  model.traverse((part) => {
    if (!(part instanceof Mesh)) return
    part.castShadow = true
    part.frustumCulled = false
    parts.set((part.material as MeshStandardMaterial).name, part)
    if (crowd) {
      // Ultra shares one rig material and reads the outfit from here; WebGL gets a material per person.
      part.userData.walkerShirt = shirt
      const material = walkerMaterial(part.material, shirt)
      part.material = material
      if (!gpu.kit) materials.push(material)
    }
  })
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
  const fadeTo = (from: AnimationAction | undefined, key: string | null, restart: boolean): AnimationAction | undefined => {
    const next = key === null ? undefined : action(key)
    if (key !== null && !next) return from
    if (next === from && !restart) return from
    from?.fadeOut(0.17)
    next?.reset().fadeIn(0.17).play()
    return next
  }

  // Aiming bends the back over two vertebrae. The mixer only writes bones whose value changed, so the bend is undone first.
  const bend = ['DEF-spine002', 'DEF-spine003'].map((n) => model.getObjectByName(n)).filter((b) => b !== undefined)
  const straight = bend.map(() => new Quaternion())
  const aim = { yaw: 0, pitch: 0, bent: false }
  const unbend = (): void => {
    if (aim.bent) bend.forEach((b, i) => b.quaternion.copy(straight[i]!))
    aim.bent = false
  }
  const applyAim = (): void => {
    if (!aim.yaw && !aim.pitch) return
    turn.setFromAxisAngle(UP, aim.yaw / bend.length).multiply(tilt.setFromAxisAngle(RIGHT, aim.pitch / bend.length))
    bend.forEach((b, i) => {
      straight[i]!.copy(b.quaternion)
      above.identity()
      for (let p = b.parent; p && p !== model; p = p.parent) above.premultiply(p.quaternion)
      // The turn is given in the frame of the model: bring it into the frame of the bone's parent.
      b.quaternion.premultiply(above).premultiply(turn).premultiply(above.invert())
    })
    aim.bent = true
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
    walk(x: number, z: number, yaw: number, scale: number, color: string, phase: number) {
      model.visible = true
      model.position.set(x, 0.07, z)
      model.rotation.y = yaw
      model.scale.setScalar(scale)
      shirt.set(color)
      const walk = action('Walk_Loop')!
      if (!walk.isRunning()) walk.play()
      walk.time = phase * walk.getClip().duration
      mixer.update(0)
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
      unbend()
      mixer.update(Math.min(dt, 0.1))
      applyAim()
    },
    /** Turns the chest by `yaw` against the hips and tips it by `pitch` (+ down) from the next `animate` on. */
    aim(yaw: number, pitch: number) {
      aim.yaw = yaw
      aim.pitch = pitch
    },
    dress(color: string) {
      shirt.set(color)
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
      if (gun) gun.visible = on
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
      mixer.stopAllAction()
      arms = undefined
      aim.yaw = aim.pitch = 0
      unbend()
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
      // Every rig owns a bone texture on the GPU.
      model.traverse((o) => {
        if (o instanceof SkinnedMesh) o.skeleton.dispose()
      })
    },
  }
}

export type Human = ReturnType<typeof makeHuman>

function useClips(): AnimationClip[] {
  const { animations: base } = useGLTF(url, false, true)
  const { animations: fight } = useGLTF(fightUrl, false, true)
  return useMemo(() => [...base, ...fight], [base, fight])
}

export function useHumans(count: number, crowd = false, female = false): Human[] {
  const { scene } = useGLTF(female ? second : url, false, true)
  const animations = useClips()
  const people = useMemo(() => Array.from({ length: count }, () => makeHuman(scene, animations, crowd)), [scene, animations, count, crowd])
  useDisposeOnUnmount(people, (list) => list.forEach((p) => p.dispose()))
  return people
}

/** Heroes and the people the street fights bring in: armed thugs and police officers. */
type CastName = HeroId | 'thug' | 'cop'

const castUrl = (name: CastName): string => `${import.meta.env.BASE_URL}people/${name}.glb`
/** Starts downloading a character before it is needed (the selector does it for the highlighted card). */
export const preloadCast = (name: CastName): void => useGLTF.preload(castUrl(name), false, true)
preloadCast('thug')
preloadCast('cop')

/** Named characters (tools/assets/people), each able to hold a gun: a pistol for the police, the revolver for the rest. */
export function useCastHumans(name: CastName, count: number): Human[] {
  const { scene } = useGLTF(castUrl(name), false, true)
  const { scene: revolver } = useGLTF(name === 'cop' ? pistolUrl : gunUrl, false, true)
  const animations = useClips()
  const people = useMemo(() => {
    scene.traverse((part) => {
      if (!(part instanceof Mesh)) return
      const m = part.material as MeshStandardMaterial
      if (m.name !== 'Hair' && m.name !== 'Brows') return
      // Cut-out instead of blending: strands sort correctly, cast shadows and stay out of the transparent pass.
      m.transparent = false
      m.depthWrite = true
      m.alphaTest = m.name === 'Hair' ? 0.42 : 0.3
    })
    return Array.from({ length: count }, () => {
      const gun = revolver.clone()
      gun.traverse((part) => {
        if (part instanceof Mesh) part.material = steel
      })
      // The wrapper keeps the node transform that undoes the quantisation of the file.
      return makeHuman(scene, animations, false, gun)
    })
  }, [scene, revolver, animations, count])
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
