import { KIT, type Club } from '../player/clubKit'

/**
 * The neighbours of tools/assets/people/citizens.py. `dyed`: their top is a plain one, so it can also be a club shirt.
 * `pace`: how fast they like to walk (m/s).
 */
export const CITIZENS = [
  { id: 'nico', female: false, dyed: true, pace: [1.25, 1.65], hair: ['#241b15', '#3f2a1b', '#15110f', '#5b3d25'] },
  { id: 'dario', female: false, dyed: true, pace: [1.15, 1.5], hair: ['#15110f', '#2a1d15', '#3f2a1b'] },
  { id: 'hugo', female: false, dyed: false, pace: [1.05, 1.35], hair: ['#2e2018', '#4a4039', '#6d655e'] },
  { id: 'ruben', female: false, dyed: false, pace: [0.8, 1.05], hair: ['#b9b4ae', '#8c8781', '#d6d2cc'] },
  { id: 'martin', female: false, dyed: false, pace: [1.3, 1.7], hair: ['#3f2a1b', '#241b15', '#57504a'] },
  { id: 'beto', female: false, dyed: false, pace: [1.1, 1.4], hair: ['#15110f', '#2a1d15'] },
  { id: 'sofi', female: true, dyed: true, pace: [1.2, 1.55], hair: ['#4a2e1c', '#241812', '#7a5230', '#a87a45'] },
  { id: 'cami', female: true, dyed: true, pace: [1.15, 1.5], hair: ['#1a1310', '#3a2418', '#6b3a22'] },
  { id: 'paula', female: true, dyed: false, pace: [1.2, 1.6], hair: ['#33211a', '#5a3322', '#1a1310'] },
  { id: 'juli', female: true, dyed: true, pace: [1.4, 1.75], hair: ['#3a2418', '#1a1310', '#8a6238'] },
  { id: 'marta', female: true, dyed: true, pace: [0.95, 1.25], hair: ['#b08a55', '#7a4a30', '#8c8781', '#5a3322'] },
  { id: 'elsa', female: true, dyed: false, pace: [0.75, 1], hair: ['#cfcac4', '#a8a29b', '#b59a78'] },
] as const satisfies readonly { id: string; female: boolean; dyed: boolean; pace: readonly [number, number]; hair: readonly string[] }[]

/** Who somebody is and what they wear today. */
export interface Look {
  /** Position in CITIZENS. */
  readonly who: number
  readonly top: string
  readonly legs: string
  readonly hair: string
}

/** What people here wear: many dark and plain tops, a few cheerful ones; mostly denim below. */
const TOPS = ['#e9e7e1', '#1d1e22', '#23304a', '#7d8288', '#6c2029', '#3d5230', '#40618c', '#a88f62', '#c9cdd2', '#8f3f2c', '#2f5a5c', '#b98a94', '#d8b04c', '#4b3a5e'] as const
const TROUSERS = ['#3a4c6b', '#2a3650', '#566d8f', '#2b2c31', '#4a4d52', '#7b6b52', '#35302b'] as const

/** A number between 0 and 1 that is always the same for the same words. */
export function dice(id: string, salt = 0): number {
  let h = 2166136261 ^ salt
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

const from = <T>(list: readonly T[], at: number): T => list[Math.min(list.length - 1, Math.floor(at * list.length))]!

/** The same id is always the same person in the same clothes, on the pavement, at the wheel or in a fight. */
export function lookOf(id: string, want: { female?: boolean; club?: Club | null; top?: string; legs?: string; plain?: boolean; not?: readonly number[] } = {}): Look {
  // Club shirts and uniforms need a plain top.
  const isClub = !!want.club || want.plain || Object.values(KIT).some((k) => k.shirt === want.top || k.hood === want.top)
  const female = want.female ?? dice(id, 1) < 0.5
  const able = CITIZENS.flatMap((c, i) => (c.female === female && (c.dyed || !isClub) ? [i] : []))
  // Two of the same never walk together (`not`), as long as there is somebody else.
  const others = able.filter((i) => !want.not?.includes(i))
  const who = from(others.length ? others : able, dice(id, 2))
  return {
    who,
    top: want.top ?? from(TOPS, dice(id, 3)),
    legs: want.legs ?? from(TROUSERS, dice(id, 4)),
    hair: from<string>(CITIZENS[who]!.hair, dice(id, 5)),
  }
}
