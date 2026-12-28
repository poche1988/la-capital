import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { placeWalker, uploadWalkers, useStrideBatches } from './strideBatches'
import { walkingPhase } from '../player/gait'
import type { NeighborhoodData } from '../world/neighborhoodData'
import { createRng, pick, range } from '../world/rng'
import { planPopulation, type Faction, type NpcSpawn } from './population'
import { loopPosition } from './walkers'

const SIDEWALK_INSET = 1.6
const SKIN = ['#f1c9a5', '#d9a47a', '#b9805a', '#8d5a3b', '#e8b890'] as const
const HAIR = ['#1d1612', '#3b2a1c', '#6b4a2a', '#b08a4a', '#8a8a8a'] as const
const CITIZEN_SHIRTS = ['#e8e2d0', '#6f8fa3', '#c9b26a', '#7ea17a', '#b87a8a', '#d9d9d9', '#5a6a7a', '#c8884a'] as const
const CITIZEN_LEGS = ['#3d4a5c', '#2f2f35', '#5a4a3a', '#6a6f78'] as const
const FACTION_LOOK: Record<Exclude<Faction, 'neutral'>, { shirt: string; legs: string }> = {
  fiebre: { shirt: '#c8222a', legs: '#161616' },
  guerreros: { shirt: '#2a4fa8', legs: '#e0b72a' },
}

interface Walker {
  readonly spawn: NpcSpawn
  readonly block: number
  readonly speed: number
  readonly dir: 1 | -1
  readonly offset: number
  readonly shirt: string
  readonly legs: string
  readonly skin: string
  readonly hair: string
  readonly height: number
}


/**
 * Pedestrians walking the sidewalk loop of their nearest block. 80% are ordinary citizens; the 20% fans wear their
 * club's colours. Stadium anchors are placeholders (two blocks) until the real stadiums exist (Phase 2).
 */
export function NpcCrowd({ data, total, seed }: { data: NeighborhoodData; total: number; seed: number }) {
  const walkers = useMemo(() => {
    const blocks = data.layout.blocks
    const centres = blocks.map((b) => ({ x: (b.rect.x0 + b.rect.x1) / 2, z: (b.rect.z0 + b.rect.z1) / 2 }))
    const spawns = planPopulation(seed, total, {
      stadiums: { fiebre: centres[0] ?? { x: 0, z: 0 }, guerreros: centres[centres.length - 1] ?? { x: 0, z: 0 } },
      neighbourhoods: centres,
      neighbourhoodRadius: 60,
    })
    const rng = createRng(seed + 1)
    return spawns.map<Walker>((spawn) => {
      let best = 0
      let bestDist = Infinity
      centres.forEach((c, i) => {
        if (blocks[i]?.kind !== 'built') return
        const dist = Math.hypot(c.x - spawn.x, c.z - spawn.z)
        if (dist < bestDist) [best, bestDist] = [i, dist]
      })
      const look = spawn.faction === 'neutral' ? { shirt: pick(rng, CITIZEN_SHIRTS), legs: pick(rng, CITIZEN_LEGS) } : FACTION_LOOK[spawn.faction]
      return {
        spawn,
        block: best,
        speed: range(rng, 1.1, 1.8),
        dir: rng() < 0.5 ? 1 : -1,
        offset: range(rng, 0, 400),
        ...look,
        skin: pick(rng, SKIN),
        hair: pick(rng, HAIR),
        height: range(rng, 0.92, 1.08),
      }
    })
  }, [data, total, seed])

  const batches = useStrideBatches(total)
  useFrame(({clock,camera}) => {
    for (const batch of batches) batch.count = 0
    walkers.forEach((w,i) => {
      const block = data.layout.blocks[w.block]
      if (!block) return
      const s = w.offset + clock.elapsedTime*w.speed
      const p = loopPosition(block.rect, SIDEWALK_INSET, s*w.dir)
      if ((p.x-camera.position.x)**2+(p.z-camera.position.z)**2>475**2) return
      const scale = .93*w.height
      const batch = batches[(i%2)*8+Math.round(walkingPhase(s,scale)*8)%8]!
      placeWalker(batch,p.x,.15,p.z,p.heading+(w.dir===1?0:Math.PI),scale,1,w)
    })
    uploadWalkers(batches)
  })
  return <>{batches.map(batch => <primitive key={batch.uuid} object={batch} />)}</>
}
