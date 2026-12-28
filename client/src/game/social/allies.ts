import type { Club } from '../player/clubKit'
import { clubZone, guardOf } from '../realWorld/barrios'

/** The lads of the player's own club step in when somebody goes for the player: the police, the other club or a gunman. */
export const RALLY = 38
/** Seconds between two calls for more of them on their own streets, and before the first one. */
export const RALLY_EVERY = 14
export const RALLY_AFTER = 1.2

interface Foe { readonly cop: boolean; readonly armed: boolean; readonly club: Club | null }
export const threatens = (foe: Foe, mine: Club): boolean => foe.cop || foe.armed || (foe.club !== null && foe.club !== mine)

/** How many stand by the player at once: more on their own streets, most beside their ground. */
export function standBy(mine: Club, x: number, z: number): number {
  if (guardOf(mine, x, z) > 0) return 4
  const zone = clubZone(x, z)
  return zone.club === mine && zone.strength > 0.35 ? 3 : 2
}
/** On their own streets somebody comes running even if nobody was in sight. */
export const comeRunning = (mine: Club, x: number, z: number): boolean => standBy(mine, x, z) > 2

interface Local { readonly x: number; readonly z: number; readonly club: Club | null; readonly female?: boolean; readonly barra?: boolean; readonly thug?: boolean }
/** Who steps in: the lads of the corner first, then their gunmen on their own streets and supporters passing by, the nearest first. */
export function helpers<T extends Local>(people: readonly T[], mine: Club, x: number, z: number, room: number): T[] {
  const home = comeRunning(mine, x, z)
  const far = (p: Local): number => Math.hypot(p.x - x, p.z - z) - (p.barra ? 15 : 0)
  return people
    .filter((p) => !p.female && (p.club === mine || (p.thug && home)) && Math.hypot(p.x - x, p.z - z) < RALLY)
    .sort((a, b) => far(a) - far(b))
    .slice(0, Math.max(0, room))
}

/** Shares them out: the foe with fewest of them on top, and among those the nearest. */
export function pickFoe<F extends { readonly x: number; readonly z: number }>(foes: readonly F[], at: { readonly x: number; readonly z: number }, busy: (f: F) => number): F | null {
  let best: F | null = null
  let least = Infinity
  for (const f of foes) {
    const cost = Math.hypot(f.x - at.x, f.z - at.z) + busy(f) * 9
    if (cost < least) [best, least] = [f, cost]
  }
  return best
}
