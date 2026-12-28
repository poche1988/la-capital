import { AnimationMixer, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack, type AnimationClip, type KeyframeTrack, type Object3D } from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { reach } from '../player/limbs'

/** The idle clip as the library has it: legs apart, knees bent, fists closed. Only fighters stand like that. */
export const FIGHT_IDLE = 'Fight_Idle_Loop'

/** Metres the hips come up when the knees are no longer bent. */
const TALLER = 0.032
/** Where ankles and wrists go (m, x is outwards), and how far the toes point outwards. */
const ANKLE = { L: new Vector3(0.115, 0.104, 0.02), R: new Vector3(0.115, 0.104, -0.07) } as const
const WRIST = new Vector3(0.275, 0.875, 0.015)
const TOES_OUT = 0.16
const KNEE = new Vector3(0, 0.1, 1)
const ELBOW = new Vector3(0.25, -0.2, -1)

const MOVED = ['hips', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'upper_armL', 'forearmL', 'upper_armR', 'forearmR'].map((n) => 'DEF-' + n)

/**
 * An idle clip for people at ease: feet under the hips, legs nearly straight, arms hanging (unless they talk with them).
 * `clip` and `scene` stay as they are.
 */
export function atEase(clip: AnimationClip, scene: Object3D, talks = false): AnimationClip {
  const root = clone(scene)
  const bone = (name: string): Object3D => root.getObjectByName('DEF-' + name)!
  const hips = bone('hips')
  const mixer = new AnimationMixer(root)
  const action = mixer.clipAction(clip).play()
  const times = clip.tracks.reduce<KeyframeTrack['times']>((most, t) => (t.times.length > most.length ? t.times : most), new Float32Array(1))
  const moved = MOVED.filter((n) => !talks || !n.includes('arm'))
  const turns = new Map(moved.map((n) => [n, new Float32Array(times.length * 4)]))
  const places = new Float32Array(times.length * 3)
  const at = new Vector3()
  const toe = new Vector3()
  const pole = new Vector3()
  const [flat, above, q] = [new Quaternion(), new Quaternion(), new Quaternion()]
  times.forEach((time, i) => {
    action.time = time
    mixer.update(0)
    root.updateMatrixWorld(true)
    hips.position.copy(hips.parent!.worldToLocal(hips.getWorldPosition(at).add(toe.set(0, TALLER, 0))))
    root.updateMatrixWorld(true)
    for (const [side, out] of [['L', 1], ['R', -1]] as const) {
      const foot = bone('foot' + side)
      foot.getWorldQuaternion(flat)
      const points = bone('toe' + side).getWorldPosition(toe).sub(foot.getWorldPosition(at))
      const yaw = out * TOES_OUT - Math.atan2(points.x, points.z)
      const mirrored = (v: Vector3): Vector3 => at.set(v.x * out, v.y, v.z)
      pole.copy(KNEE).setX(out * 0.12)
      reach({ upper: bone('thigh' + side), lower: bone('shin' + side), end: foot }, mirrored(ANKLE[side]), pole)
      foot.parent!.getWorldQuaternion(above).invert()
      foot.quaternion.copy(above).multiply(q.setFromAxisAngle(root.up, yaw)).multiply(flat)
      if (talks) continue
      pole.set(ELBOW.x * out, ELBOW.y, ELBOW.z)
      reach({ upper: bone('upper_arm' + side), lower: bone('forearm' + side), end: bone('hand' + side) }, mirrored(WRIST), pole, 0.85)
    }
    hips.position.toArray(places, i * 3)
    turns.forEach((values, name) => root.getObjectByName(name)!.quaternion.toArray(values, i * 4))
  })
  mixer.stopAllAction()
  const easy = clip.clone()
  const ours = new Set([hips.name + '.position', ...moved.map((n) => n + '.quaternion')])
  easy.tracks = [
    ...easy.tracks.filter((t) => !ours.has(t.name)),
    new VectorKeyframeTrack(hips.name + '.position', [...times], [...places]),
    ...[...turns].map(([name, values]) => new QuaternionKeyframeTrack(name + '.quaternion', [...times], [...values])),
  ]
  return easy
}
