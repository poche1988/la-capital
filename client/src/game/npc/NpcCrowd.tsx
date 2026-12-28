import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { useCitizenCrowd } from '../people/crowd'
import { CITIZENS, lookOf, type Look } from '../people/looks'
import { KIT } from '../player/clubKit'
import { useClips } from '../player/humans'
import { walkingPhase } from '../player/gait'
import type { NeighborhoodData } from '../world/neighborhoodData'
import { createRng, range } from '../world/rng'
import { planPopulation } from './population'
import { loopPosition } from './walkers'

const SIDEWALK_INSET = 1.6
interface Walker {
  readonly block: number
  readonly speed: number
  readonly dir: 1 | -1
  readonly offset: number
  readonly look: Look
  readonly size: number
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
    return spawns.map<Walker>((spawn, n) => {
      let best = 0
      let bestDist = Infinity
      centres.forEach((c, i) => {
        if (blocks[i]?.kind !== 'built') return
        const dist = Math.hypot(c.x - spawn.x, c.z - spawn.z)
        if (dist < bestDist) [best, bestDist] = [i, dist]
      })
      const look = lookOf('demo' + n, spawn.faction === 'neutral' ? {} : { top: KIT[spawn.faction].shirt })
      const [slow, fast] = CITIZENS[look.who]!.pace
      return { block: best, speed: range(rng, slow, fast), dir: rng() < 0.5 ? 1 : -1, offset: range(rng, 0, 400), look, size: 0.9 * range(rng, 0.95, 1.06) }
    })
  }, [data, total, seed])

  const crowd = useCitizenCrowd(total, useClips())
  useFrame(({ clock, camera }) => {
    crowd.begin()
    for (const w of walkers) {
      const block = data.layout.blocks[w.block]
      if (!block) continue
      const s = w.offset + clock.elapsedTime * w.speed
      const p = loopPosition(block.rect, SIDEWALK_INSET, s * w.dir)
      const distance = Math.hypot(p.x - camera.position.x, p.z - camera.position.z)
      if (distance < 475) crowd.add(w.look, distance, p.x, 0.15, p.z, p.heading + (w.dir === 1 ? 0 : Math.PI), w.size, w.size, walkingPhase(s, w.size), 0, 0)
    }
    crowd.end()
  })
  return (
    <>
      {crowd.meshes.map((mesh) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
    </>
  )
}
