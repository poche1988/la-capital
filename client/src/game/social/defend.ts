import type { Club } from '../player/clubKit'
import { clubZone, guardOf } from '../realWorld/barrios'

/** Painting on somebody else's walls: whose they are, and how closely watched (0 any street of theirs … 1 beside their ground). */
export interface Trespass { readonly club: Club; readonly guard: number }

/** Streets that lean less than this towards a club are anybody's to paint. */
const THEIRS = 0.35
export function trespassAt(x: number, z: number, painter: Club): Trespass | null {
  const club: Club = painter === 'fiebre' ? 'guerreros' : 'fiebre'
  const guard = guardOf(club, x, z)
  const zone = clubZone(x, z)
  return guard > 0 || (zone.club === club && zone.strength > THEIRS) ? { club, guard } : null
}

/** Metres from which they see the can, how many come at once, and seconds of paint before the first shout and before they run over. */
export const seenFrom = (guard: number): number => 24 + 26 * guard
export const comeAtOnce = (guard: number): number => (guard > 0.5 ? 4 : guard > 0 ? 3 : 2)
export const SHOUT_AFTER = 0.4
export const patience = (guard: number): number => 2.4 - 1.4 * guard
/** Beside the ground somebody always turns up, even if the street looked empty: seconds between two calls. */
export const CALL_EVERY = 9
export const calls = (guard: number): boolean => guard > 0.3

interface Local { readonly x: number; readonly z: number; readonly club: Club | null; readonly female?: boolean; readonly barra?: boolean }
/** Whoever goes for the painter: the lads of the corner first, then supporters passing by, the nearest first. */
export function defenders<T extends Local>(people: readonly T[], { club, guard }: Trespass, x: number, z: number, room: number): T[] {
  const reach = seenFrom(guard)
  const far = (p: Local): number => Math.hypot(p.x - x, p.z - z) - (p.barra ? 12 : 0)
  return people
    .filter((p) => p.club === club && !p.female && Math.hypot(p.x - x, p.z - z) < reach)
    .sort((a, b) => far(a) - far(b))
    .slice(0, Math.max(0, room))
}
