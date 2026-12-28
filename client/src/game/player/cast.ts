import { create } from 'zustand'

/**
 * Playable characters. To add one: describe it in tools/assets/people/cast.py, build it (docs/CHARACTER_SYSTEM.md)
 * and list it here; the selector, the avatar and the driver at the wheel pick it up from this table.
 */
export const HEROES = [
  { id: 'logo', club: 'fiebre', name: 'Logo', line: 'Rubio, brazo tatuado y la rojinegra puesta' },
  { id: 'chori', club: 'guerreros', name: 'Chori', line: 'Medio pecho tatuado y la azul y amarilla a rayas' },
] as const
export type HeroId = (typeof HEROES)[number]['id']

export const portrait = (id: HeroId, bare: boolean): string => `${import.meta.env.BASE_URL}people/${id}${bare ? '-bare' : ''}.webp`

/** The club on the chest of the player, for the others to see: none with the shirt off. */
export const coloursOf = (id: HeroId, bare: boolean): 'fiebre' | 'guerreros' | null => (bare ? null : HEROES.find((h) => h.id === id)!.club)

const isHero = (id: unknown): id is HeroId => HEROES.some((h) => h.id === id)

/** Who to start with, and whether the selector can be skipped (link with ?jugador=, or a reload in the same tab). */
export function startingHero(query: string | null, tab: string | null, last: string | null): { id: HeroId; chosen: boolean } {
  if (isHero(query)) return { id: query, chosen: true }
  if (isHero(tab)) return { id: tab, chosen: true }
  return { id: isHero(last) ? last : HEROES[0].id, chosen: false }
}

const KEY = 'la-capital.jugador'
const BARE = 'la-capital.en-cuero'
const store = (name: 'localStorage' | 'sessionStorage'): Storage | undefined => {
  try {
    return globalThis[name]
  } catch {
    return undefined // blocked storage: the choice just isn't remembered
  }
}
const read = (name: 'localStorage' | 'sessionStorage', key: string): string | null => store(name)?.getItem?.(key) ?? null
const write = (name: 'localStorage' | 'sessionStorage', key: string, value: string): void => {
  try {
    store(name)?.setItem(key, value)
  } catch {
    // Full or read-only storage.
  }
}

interface CastStore {
  readonly id: HeroId
  /** False until the player has picked somebody: the selector covers the game. */
  readonly chosen: boolean
  /** The selector was opened again from the HUD. */
  readonly open: boolean
  /** Shirt off. */
  readonly bare: boolean
  /** Highlight somebody in the selector; `pick` starts playing as them. */
  select(id: HeroId): void
  pick(id: HeroId): void
  setOpen(open: boolean): void
  toggleShirt(): void
}

export const useCast = create<CastStore>((set, get) => ({
  ...startingHero(globalThis.location ? new URLSearchParams(globalThis.location.search).get('jugador') : null, read('sessionStorage', KEY), read('localStorage', KEY)),
  open: false,
  bare: read('localStorage', BARE) === '1',
  select: (id) => set({ id }),
  pick(id) {
    write('localStorage', KEY, id)
    write('sessionStorage', KEY, id)
    set({ id, chosen: true, open: false })
  },
  setOpen: (open) => set({ open }),
  toggleShirt() {
    const bare = !get().bare
    write('localStorage', BARE, bare ? '1' : '0')
    set({ bare })
  },
}))
