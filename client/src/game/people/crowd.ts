import { useGLTF } from '@react-three/drei'
import { useMemo } from 'react'
import { AnimationMixer, Color, DataTexture, DynamicDrawUsage, FloatType, InstancedBufferGeometry, InstancedInterleavedBuffer, InterleavedBufferAttribute, Matrix4, Mesh, NearestFilter, RGBAFormat, SkinnedMesh, type AnimationClip, type MeshStandardMaterial, type Object3D } from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { useDisposeOnUnmount } from '../useDisposeOnUnmount'
import { gpu } from '../gpu/registry'
import { BONE_TEXELS, citizenMaterial, crowdDepth } from './citizenMaterial'
import { CITIZENS, type Look } from './looks'
import { straightenUp } from './posture'

const url = (id: string): string => `${import.meta.env.BASE_URL}people/${id}.glb`
export const CITIZEN_URLS = CITIZENS.map((c) => url(c.id))
useGLTF.preload(CITIZEN_URLS, false, true)

/** One neighbour as it comes from its file. */
export interface CitizenModel {
  readonly scene: Object3D
  readonly near: SkinnedMesh
  readonly far: SkinnedMesh
  readonly tiny: SkinnedMesh
  readonly material: MeshStandardMaterial
}

export function useCitizenModels(): readonly CitizenModel[] {
  const files = useGLTF(CITIZEN_URLS as unknown as string[], false, true)
  return useMemo(
    () =>
      files.map(({ scene }) => {
        const part = (name: string): SkinnedMesh => scene.getObjectByName(name) as SkinnedMesh
        const near = part('Near')
        return { scene, near, far: part('Far'), tiny: part('Tiny'), material: near.material as MeshStandardMaterial }
      }),
    [files],
  )
}

/** Clips the crowd can play, one after another in the pose texture, and frames of each. */
export const POSE_FRAMES = 48
const POSE_CLIPS = ['Walk_Loop', 'Idle_Loop'] as const

/** Every bone of the shared skeleton in every frame, as the shader wants it: skinning costs the crowd no script time. */
export function bakePoses(model: CitizenModel, clips: readonly AnimationClip[]): DataTexture {
  const root = clone(model.scene)
  const { skeleton } = root.getObjectByName('Near') as SkinnedMesh
  const mixer = new AnimationMixer(root)
  const width = skeleton.bones.length * BONE_TEXELS
  const data = new Float32Array(width * POSE_FRAMES * POSE_CLIPS.length * 4)
  const m = new Matrix4()
  POSE_CLIPS.forEach((name, c) => {
    const clip = clips.find((k) => k.name === name)!
    mixer.stopAllAction()
    const action = mixer.clipAction(clip).play()
    for (let f = 0; f < POSE_FRAMES; f++) {
      action.time = (f / POSE_FRAMES) * clip.duration
      mixer.update(0)
      const undo = straightenUp(root, name)
      root.updateMatrixWorld(true)
      skeleton.bones.forEach((bone, b) => {
        const e = m.multiplyMatrices(bone.matrixWorld, skeleton.boneInverses[b]!).elements
        for (let r = 0; r < BONE_TEXELS; r++) data.set([e[r]!, e[4 + r]!, e[8 + r]!, e[12 + r]!], (((c * POSE_FRAMES + f) * width + b * BONE_TEXELS + r) * 4))
      })
      undo()
    }
  })
  const texture = new DataTexture(data, width, POSE_FRAMES * POSE_CLIPS.length, RGBAFormat, FloatType)
  texture.magFilter = texture.minFilter = NearestFilter
  texture.needsUpdate = true
  skeleton.dispose()
  return texture
}

const tint = new Color()
/** What every person brings, side by side in one buffer: WebGPU allows eight for a mesh and the body takes six. */
const LAYOUT = { iPlace: 4, iForm: 4, iTop: 4, iLegs: 3, iHair: 3 } as const
const STRIDE = Object.values(LAYOUT).reduce((a, b) => a + b, 0)

/** Everybody who is one neighbour at one level of detail: a single draw call. */
class Batch {
  readonly mesh: Mesh
  private readonly geometry = new InstancedBufferGeometry()
  private readonly people: InstancedInterleavedBuffer

  constructor(source: SkinnedMesh, material: MeshStandardMaterial, depth: Mesh['customDepthMaterial'] | null, capacity: number) {
    for (const [name, attribute] of Object.entries(source.geometry.attributes)) this.geometry.setAttribute(name, attribute)
    this.geometry.setIndex(source.geometry.index)
    this.people = new InstancedInterleavedBuffer(new Float32Array(capacity * STRIDE), STRIDE)
    this.people.setUsage(DynamicDrawUsage)
    let offset = 0
    for (const [name, size] of Object.entries(LAYOUT)) {
      this.geometry.setAttribute(name, new InterleavedBufferAttribute(this.people, size, offset))
      offset += size
    }
    this.geometry.instanceCount = 0
    this.mesh = new Mesh(this.geometry, material)
    this.mesh.frustumCulled = false
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    if (depth) this.mesh.customDepthMaterial = depth
  }

  clear(): void {
    this.geometry.instanceCount = 0
  }

  add(look: Look, x: number, y: number, z: number, yaw: number, wide: number, tall: number, phase: number, still: number, breath: number): void {
    const i = this.geometry.instanceCount
    if (i >= this.people.count) return
    this.geometry.instanceCount = i + 1
    const to = this.people.array
    let at = i * STRIDE
    to[at++] = x
    to[at++] = y
    to[at++] = z
    to[at++] = yaw
    to[at++] = wide
    to[at++] = tall
    to[at++] = Math.floor(phase * POSE_FRAMES) % POSE_FRAMES
    to[at++] = POSE_FRAMES + (Math.floor(breath * POSE_FRAMES) % POSE_FRAMES)
    tint.set(look.top).toArray(to, at)
    to[at + 3] = still
    tint.set(look.legs).toArray(to, at + 4)
    tint.set(look.hair).toArray(to, at + 7)
  }

  upload(): void {
    const n = this.geometry.instanceCount
    this.mesh.visible = n > 0
    if (!n) return
    this.people.clearUpdateRanges()
    this.people.addUpdateRange(0, n * STRIDE)
    this.people.needsUpdate = true
  }

  dispose(): void {
    this.geometry.dispose()
  }
}

/** Beyond this distance people are drawn with a few hundred triangles. */
const TINY_FROM = 85

export function useCitizenCrowd(capacity: number, clips: readonly AnimationClip[]) {
  const models = useCitizenModels()
  const crowd = useMemo(() => {
    const poses = bakePoses(models[0]!, clips)
    const materials = models.map((m) => citizenMaterial(m.material, { poses }))
    const depths = models.map((m) => (gpu.kit ? null : crowdDepth(m.material, poses)))
    const each = Math.max(8, Math.ceil(capacity / 4))
    const far = models.map((m, i) => new Batch(m.far, materials[i]!, depths[i]!, each))
    const tiny = models.map((m, i) => new Batch(m.tiny, materials[i]!, depths[i]!, each))
    const all = [...far, ...tiny]
    return {
      meshes: all.map((b) => b.mesh),
      begin: () => all.forEach((b) => b.clear()),
      /** `phase` of the step and `breath` of the idle clip run 0..1; `still` blends from walking to standing. */
      add: (look: Look, distance: number, x: number, y: number, z: number, yaw: number, wide: number, tall: number, phase: number, still: number, breath: number) =>
        (distance > TINY_FROM ? tiny : far)[look.who]!.add(look, x, y, z, yaw, wide, tall, phase, still, breath),
      end: () => all.forEach((b) => b.upload()),
      dispose: () => {
        all.forEach((b) => b.dispose())
        materials.forEach((m) => m.dispose())
        depths.forEach((d) => d?.dispose())
        poses.dispose()
      },
    }
  }, [models, clips, capacity])
  useDisposeOnUnmount(crowd, (c) => c.dispose())
  return crowd
}
export type CitizenCrowd = ReturnType<typeof useCitizenCrowd>
