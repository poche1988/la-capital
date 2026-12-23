import { createRng, range } from '../world/rng'

/** Fictional factions inspired by Rosario's two football rivals (no real names, logos or crests). */
export type Faction = 'fiebre' | 'guerreros' | 'neutral'

export interface PopulationConfig {
  /** Share of the whole population that supports a club (wears its colours). Everyone else is an ordinary citizen. */
  readonly fanShare: number
  /** Of the fans, the share that are barras bravas (hooligans); the rest are ordinary fans in colours. */
  readonly hooliganShare: number
  /** Of each club's NPCs, the share that gather around their own stadium (the rest roam random neighbourhoods). */
  readonly stadiumShare: number
  /** How far from the stadium anchor stadium-NPCs spread, in metres. */
  readonly stadiumRadius: number
}

/**
 * Design brief: only 20% of the (thousands of) NPCs are club fans, split evenly between the two clubs; the other 80% are
 * ordinary citizens in everyday clothes. ASSUMPTIONS: all fans are barras bravas, and half of each club's fans gather
 * around their stadium while the rest are spread through random neighbourhoods.
 */
export const DEFAULT_POPULATION: PopulationConfig = { fanShare: 0.2, hooliganShare: 1, stadiumShare: 0.5, stadiumRadius: 60 }

export interface Anchor {
  readonly x: number
  readonly z: number
}

export interface PopulationAnchors {
  /** Where each club's stadium is. */
  readonly stadiums: Readonly<Record<'fiebre' | 'guerreros', Anchor>>
  /** Centres of neighbourhoods (or chunks) where roaming NPCs can appear. */
  readonly neighbourhoods: readonly Anchor[]
  /** Radius around a neighbourhood anchor. */
  readonly neighbourhoodRadius: number
}

export interface NpcSpawn {
  readonly id: string
  readonly faction: Faction
  /** Barras bravas are hooligan fans; ordinary citizens and ordinary fans are civilians. */
  readonly role: 'civilian' | 'barra'
  readonly home: 'stadium' | 'neighbourhood'
  readonly x: number
  readonly z: number
}

/** Counts per bucket; rounding remainders go to the citizens so the total is exact. */
export function populationCounts(total: number, config: PopulationConfig) {
  const perClub = Math.floor((total * config.fanShare) / 2)
  const stadium = Math.round(perClub * config.stadiumShare)
  return { neutral: total - perClub * 2, perClub, stadium, roaming: perClub - stadium }
}

function around(rng: () => number, anchor: Anchor, radius: number): Anchor {
  const angle = range(rng, 0, Math.PI * 2)
  const dist = radius * Math.sqrt(rng())
  return { x: anchor.x + Math.cos(angle) * dist, z: anchor.z + Math.sin(angle) * dist }
}

/** Deterministic spawn plan: the same seed, total and anchors always give the same NPCs. */
export function planPopulation(seed: number, total: number, anchors: PopulationAnchors, config: PopulationConfig = DEFAULT_POPULATION): NpcSpawn[] {
  if (anchors.neighbourhoods.length === 0) throw new Error('At least one neighbourhood anchor is required')
  const rng = createRng(seed)
  const counts = populationCounts(total, config)
  const npcs: NpcSpawn[] = []
  const add = (faction: Faction, home: NpcSpawn['home'], at: Anchor): void => {
    const role = faction !== 'neutral' && rng() < config.hooliganShare ? 'barra' : 'civilian'
    npcs.push({ id: `npc-${npcs.length}`, faction, role, home, x: at.x, z: at.z })
  }
  const inNeighbourhood = (): Anchor => {
    const centre = anchors.neighbourhoods[Math.floor(rng() * anchors.neighbourhoods.length)] ?? anchors.neighbourhoods[0]
    return around(rng, centre as Anchor, anchors.neighbourhoodRadius)
  }

  for (const club of ['fiebre', 'guerreros'] as const) {
    for (let i = 0; i < counts.stadium; i++) add(club, 'stadium', around(rng, anchors.stadiums[club], config.stadiumRadius))
    for (let i = 0; i < counts.roaming; i++) add(club, 'neighbourhood', inNeighbourhood())
  }
  for (let i = 0; i < counts.neutral; i++) add('neutral', 'neighbourhood', inNeighbourhood())
  return npcs
}
