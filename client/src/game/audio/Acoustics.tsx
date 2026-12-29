import { useFrame } from '@react-three/fiber'
import { useRapier } from '@react-three/rapier'
import { useEffect, useRef } from 'react'
import { playerRig } from '../player/rig'
import { ears } from './bank'
import { room } from './mix'

/** Seconds between two feelers, and how far they reach: one at a time, so that it costs nothing. */
const EVERY = 0.06
const REACH = 32
const SIDES = 10

/** Feels the walls around the player, one direction at a time, and looks whether whoever talks is behind one. */
export function Acoustics() {
  const { world, rapier } = useRapier()
  const felt = useRef({ t: 0, side: 0, walls: new Float32Array(SIDES + 1).fill(0.4) })
  useEffect(() => {
    const flags = rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC
    room.clear = (x, z) => {
      const d = Math.hypot(x - ears.x, z - ears.z)
      if (d < 2) return true
      // Over benches and hedges, from head to head.
      const ray = new rapier.Ray({ x: ears.x, y: playerRig.position.y + 1.7, z: ears.z }, { x: (x - ears.x) / d, y: 0, z: (z - ears.z) / d })
      return world.castRay(ray, d - 0.6, true, flags, undefined, undefined, playerRig.body ?? undefined) === null
    }
    return () => void (room.clear = () => true)
  }, [world, rapier])
  useFrame((_, dt) => {
    const f = felt.current
    f.t += dt
    if (f.t < EVERY) return
    f.t = 0
    const flags = rapier.QueryFilterFlags.EXCLUDE_DYNAMIC | rapier.QueryFilterFlags.EXCLUDE_KINEMATIC
    const { x, y, z } = playerRig.position
    const a = (f.side / SIDES) * Math.PI * 2
    const up = f.side === SIDES
    const hit = world.castRay(new rapier.Ray({ x, y: y + 2, z }, up ? { x: 0, y: 1, z: 0 } : { x: Math.sin(a), y: 0.12, z: Math.cos(a) }), up ? 9 : REACH, true, flags, undefined, undefined, playerRig.body ?? undefined)
    f.walls[f.side] = hit ? 1 - (hit.timeOfImpact / (up ? 9 : REACH)) * 0.6 : 0
    f.side = (f.side + 1) % (SIDES + 1)
    let sum = 0
    for (let i = 0; i < SIDES; i++) sum += f.walls[i]!
    const want = Math.min(1, (sum / SIDES) * 1.3 + f.walls[SIDES]! * 0.5)
    room.walls += (want - room.walls) * 0.12
  })
  return null
}
