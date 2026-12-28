import { AnimationClip, Bone, Quaternion, QuaternionKeyframeTrack, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { relaxHands } from './hands'

const curled = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.35)
const clip = (name: string): AnimationClip =>
  new AnimationClip(name, 1, ['DEF-f_index01R', 'DEF-thighL'].map((b) => new QuaternionKeyframeTrack(b + '.quaternion', [0], curled.toArray())))

it('opens the hands of whoever walks, keeps the fists of a fight and never touches the library', () => {
  const root = new Bone()
  const finger = new Bone()
  finger.name = 'DEF-f_index01R'
  root.add(finger)
  const library = [clip('Walk_Loop'), clip('Punch_Jab')]
  const { clips, fists } = relaxHands(library, root)
  const angle = (c: AnimationClip, i: number): number => new Quaternion().fromArray(c.tracks[i]!.values).angleTo(new Quaternion())
  expect(angle(clips[0]!, 0)).toBeCloseTo(1.35 * 0.3, 2)
  expect(angle(clips[0]!, 1)).toBeCloseTo(1.35, 2)
  expect(clips[1]).toBe(library[1])
  expect(angle(library[0]!, 0)).toBeCloseTo(1.35, 2)
  expect(fists.get('DEF-f_index01R')!.angleTo(curled)).toBeLessThan(1e-3)
})
