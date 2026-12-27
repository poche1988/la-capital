import { create } from 'zustand'
import type { Place, Street } from '../world/streets'
import { worldJson } from './realWorld/worldSource'

const KEY = 'la-capital.lugar'

/** A remembered place, if what was stored still makes sense. */
export function readPlace(text: string | null): Place | null {
  try {
    const p = JSON.parse(text ?? 'null') as Partial<Place> | null
    return p && typeof p.label === 'string' && Number.isFinite(p.x) && Number.isFinite(p.z) ? { label: p.label, x: p.x!, z: p.z! } : null
  } catch {
    return null
  }
}

function stored(): Place | null {
  try {
    return readPlace(globalThis.localStorage?.getItem?.(KEY) ?? null)
  } catch {
    return null // blocked storage
  }
}

interface PlaceStore {
  /** Where to start; null = the usual spot beside the park. */
  readonly place: Place | null
  choose(place: Place | null): void
}

export const usePlace = create<PlaceStore>((set) => ({
  place: stored(),
  choose(place) {
    try {
      if (place) localStorage.setItem(KEY, JSON.stringify(place))
      else localStorage.removeItem(KEY)
    } catch {
      // The choice just isn't remembered.
    }
    set({ place })
  },
}))

let directory: Promise<readonly Street[]> | null = null
/** The street directory (about 400 kB), fetched the first time somebody looks for an address. */
export function fetchStreets(): Promise<readonly Street[]> {
  directory ??= worldJson<Street[]>('streets.json').catch((e: unknown) => {
    directory = null
    throw e
  })
  return directory
}
