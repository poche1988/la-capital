import { Quaternion, type AnimationClip, type Object3D } from 'three'

/** How far each clip opens the fists of the library: 0 clenched, 1 as modelled (flat). */
const OPEN: Readonly<Record<string, number>> = { Walk_Loop: 0.7, Idle_Loop: 0.74, Jog_Fwd_Loop: 0.35 }
/** Bones of the fingers; the little finger side stays more curled than the index, as in a hand at rest. */
const FINGER = /^DEF-(thumb|f_(?:index|middle|ring|pinky))\d+([LR])$/
const CURL: Readonly<Record<string, number>> = { thumb: 0.6, f_index: 1, f_middle: 0.95, f_ring: 0.9, f_pinky: 0.85 }

/** The fingers of a clenched hand, for whoever holds something. */
export type Fists = ReadonlyMap<string, Quaternion>

/** The clips of the library walk and stand with clenched fists. Returns copies with the hands at rest; `clips` stay as they are. */
export function relaxHands(clips: readonly AnimationClip[], root: Object3D): { clips: AnimationClip[]; fists: Fists } {
  const fists = new Map<string, Quaternion>()
  const relaxed = clips.map((clip) => {
    const open = OPEN[clip.name]
    if (!open) return clip
    const copy = clip.clone()
    for (const track of copy.tracks) {
      const dot = track.name.lastIndexOf('.')
      const title = track.name.slice(0, dot)
      const finger = FINGER.exec(title)
      const flat = finger && track.name.endsWith('.quaternion') ? root.getObjectByName(title) : undefined
      if (!finger || !flat) continue
      const q = new Quaternion()
      for (let i = 0; i < track.values.length; i += 4) {
        q.fromArray(track.values, i)
        if (!fists.has(title)) fists.set(title, q.clone())
        q.slerp(flat.quaternion, open * CURL[finger[1]!]!).toArray(track.values, i)
      }
    }
    return copy
  })
  return { clips: relaxed, fists }
}
