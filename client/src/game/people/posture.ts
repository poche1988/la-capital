import { Quaternion, Vector3, type Object3D } from 'three'

/**
 * The library's walk leans forward with the chin down, like somebody looking for a fight. These turns (radians, + bends
 * forward) bring the back and the head up, for the player and for everybody else alike.
 */
const CORRECTIONS: Readonly<Record<string, readonly (readonly [bone: string, pitch: number])[]>> = {
  Walk_Loop: [['DEF-spine002', -0.06], ['DEF-spine003', -0.06], ['DEF-neck', -0.05], ['DEF-head', -0.14]],
}
const RIGHT = new Vector3(1, 0, 0)
const turn = new Quaternion()
const above = new Quaternion()

/** Turns `bone` by `q`, given in the frame of `root`. */
export function turnInModel(root: Object3D, bone: Object3D, q: Quaternion): void {
  above.identity()
  for (let p = bone.parent; p && p !== root; p = p.parent) above.premultiply(p.quaternion)
  bone.quaternion.premultiply(above).premultiply(q).premultiply(above.invert())
}

/** Corrects the clip `name` just applied to `root`; the function returned puts the bones back. */
export function straightenUp(root: Object3D, name: string, weight = 1): () => void {
  const saved: [Object3D, Quaternion][] = []
  for (const [title, pitch] of CORRECTIONS[name] ?? []) {
    const bone = root.getObjectByName(title)
    if (!bone) continue
    saved.push([bone, bone.quaternion.clone()])
    turnInModel(root, bone, turn.setFromAxisAngle(RIGHT, pitch * weight))
  }
  return () => saved.forEach(([bone, q]) => bone.quaternion.copy(q))
}
export const postureOf = (name: string): readonly (readonly [string, number])[] => CORRECTIONS[name] ?? []
