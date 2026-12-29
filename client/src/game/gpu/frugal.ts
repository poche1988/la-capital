import { InstancedMesh, SkinnedMesh, type BufferGeometry, type InterleavedBufferAttribute, type Material, type MeshStandardMaterial, type Object3D } from 'three'
import type { WebGPURenderer } from 'three/webgpu'

/**
 * While motion vectors are drawn, three prepares every object again for every pass of every frame, even a house that has
 * been standing there since the start, and on a laptop that took longer than the picture itself. This leaves out what
 * did not change since the last time. It relies on two internals of three (checked in `keepStill`): without them the
 * renderer goes on as it comes.
 */

/** What three's `needsRefresh` answers, besides 2: everything. */
const NONE = 0
const SHARED = 1

/** Even what looks unchanged is prepared once in this many frames: slow values such as the light of the sky live there. */
const EVERY = 16

interface Drawn {
  readonly object: Object3D
  readonly material: Material
  readonly geometry: BufferGeometry | null
  getNodeBuilderState(): object
}
interface Internals {
  needsRefresh(drawn: Drawn): number
  nodeFrame?: { renderId: number; frameId: number }
}

interface Known {
  readonly place: Float64Array
  versions: number
  epoch: number
  looks: number
  /** Turn (0…EVERY-1) at which it is prepared anyway, so that not all of them come together. */
  readonly turn: number
  /** Frames it still has to be prepared: the motion vectors of a frame need the place of the one before. */
  fresh: number
}
const known = new WeakMap<Drawn, Known>()
const shared = new WeakMap<object, number>()
let turns = 0
let epoch = 0

/** Has everything prepared again the next time it is drawn: a texture that many things use was replaced. */
export const startOver = (): void => void epoch++

function versionsOf(object: Object3D, geometry: BufferGeometry | null, material: Material): number {
  let sum = material.version
  if (geometry) {
    sum += geometry.id * 4096 + (geometry.index?.version ?? 0)
    for (const name in geometry.attributes) {
      const attribute = geometry.attributes[name]!
      sum += (attribute as InterleavedBufferAttribute).data?.version ?? (attribute as { version: number }).version
    }
  }
  if (object instanceof InstancedMesh) sum += object.instanceMatrix.version + (object.instanceColor?.version ?? 0)
  return sum
}

function looksOf(material: Material): number {
  const { color, emissive, emissiveIntensity = 0 } = material as Partial<MeshStandardMaterial>
  let sum = material.opacity + emissiveIntensity * 7
  if (color) sum += color.r * 11 + color.g * 13 + color.b * 17
  if (emissive) sum += emissive.r * 19 + emissive.g * 23 + emissive.b * 29
  return sum
}

/** Whether `drawn` is as it was the last time it was asked about. */
export function unchanged(drawn: Drawn): boolean {
  const { object, material, geometry } = drawn
  // The full-screen passes of the effects reuse one mesh with other pictures.
  if (!object.parent || object instanceof SkinnedMesh || object.userData.dyes || (object as { morphTargetInfluences?: unknown }).morphTargetInfluences) return false
  const now = object.matrixWorld.elements
  let was = known.get(drawn)
  if (!was) {
    was = { place: new Float64Array(16), versions: NaN, epoch, looks: NaN, turn: turns++ % EVERY, fresh: 0 }
    known.set(drawn, was)
  }
  let same = true
  for (let i = 0; i < 16; i++)
    if (was.place[i] !== now[i]) {
      was.place.set(now)
      same = false
      break
    }
  const [versions, looks] = [versionsOf(object, geometry, material), looksOf(material)]
  if (versions !== was.versions || epoch !== was.epoch || looks !== was.looks) {
    was.versions = versions
    was.epoch = epoch
    was.looks = looks
    same = false
  }
  if (!same) was.fresh = 2
  else if (was.fresh > 0) was.fresh--
  return same && was.fresh === 0
}

export const isTurnOf = (drawn: Drawn, frame: number): boolean => frame % EVERY === (known.get(drawn)?.turn ?? 0)

export function keepStill(renderer: WebGPURenderer): void {
  const nodes = (renderer as unknown as { _nodes?: Internals })._nodes
  if (typeof nodes?.needsRefresh !== 'function' || typeof nodes.nodeFrame?.renderId !== 'number') return
  const ask = nodes.needsRefresh.bind(nodes)
  nodes.needsRefresh = (drawn) => {
    if (!unchanged(drawn)) return ask(drawn)
    const { frameId, renderId } = nodes.nodeFrame!
    if (isTurnOf(drawn, frameId)) return ask(drawn)
    // The camera, the sun and the clock are shared by all that are drawn the same way: the first of them brings them.
    const kind = drawn.getNodeBuilderState()
    if (shared.get(kind) === renderId) return NONE
    shared.set(kind, renderId)
    return SHARED
  }
}
