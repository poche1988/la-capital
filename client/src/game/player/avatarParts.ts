import { useRef, type RefObject } from 'react'
import type { Group } from 'three'
import type { Pose } from './locomotion'

type Ref = RefObject<Group | null>

export interface AvatarParts {
  readonly root: Ref
  /** Pivot at the hips: lean, bob and sway. */
  readonly body: Ref
  readonly torso: Ref
  readonly head: Ref
  readonly leftLeg: Ref
  readonly rightLeg: Ref
  readonly leftShin: Ref
  readonly rightShin: Ref
  readonly leftArm: Ref
  readonly rightArm: Ref
  readonly leftForearm: Ref
  readonly rightForearm: Ref
}

export function useAvatarParts(): AvatarParts {
  return {
    root: useRef<Group>(null),
    body: useRef<Group>(null),
    torso: useRef<Group>(null),
    head: useRef<Group>(null),
    leftLeg: useRef<Group>(null),
    rightLeg: useRef<Group>(null),
    leftShin: useRef<Group>(null),
    rightShin: useRef<Group>(null),
    leftArm: useRef<Group>(null),
    rightArm: useRef<Group>(null),
    leftForearm: useRef<Group>(null),
    rightForearm: useRef<Group>(null),
  }
}

/** Hip pivot height in the avatar's own units. */
export const HIP_HEIGHT = 0.9

/** Writes a pose (see `locomotion.ts`) onto the avatar's joints. */
export function applyPose(parts: AvatarParts, pose: Pose, facing: number): void {
  const { root, body, torso, head } = parts
  if (root.current) root.current.rotation.y = facing
  if (body.current) {
    body.current.position.set(pose.hipX, HIP_HEIGHT + pose.hipY, 0)
    body.current.rotation.x = pose.lean
  }
  if (torso.current) {
    torso.current.rotation.y = pose.twist
    torso.current.scale.set(1 + pose.breath, 1 + pose.breath * 0.5, 1 + pose.breath)
  }
  if (head.current) {
    head.current.rotation.y = -pose.twist * 1.2
    head.current.rotation.x = -pose.lean * 0.8
  }
  const set = (ref: Ref, x: number): void => {
    if (ref.current) ref.current.rotation.x = x
  }
  set(parts.leftLeg, pose.leftThigh)
  set(parts.rightLeg, pose.rightThigh)
  set(parts.leftShin, pose.leftKnee)
  set(parts.rightShin, pose.rightKnee)
  set(parts.leftArm, pose.leftShoulder)
  set(parts.rightArm, pose.rightShoulder)
  set(parts.leftForearm, pose.leftElbow)
  set(parts.rightForearm, pose.rightElbow)
}
