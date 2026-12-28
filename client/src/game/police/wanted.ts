import { create } from 'zustand'

/**
 * Wanted level. Crimes add heat; heat maps to 0–5 stars; the stars decide how many patrol cars come. Heat cools once
 * the player has stayed out of trouble for a while and no police are close. Single-player for now: when
 * multiplayer lands the server must keep the wanted level (it changes what other players see and earn).
 */
export type Crime = 'punch' | 'knockout' | 'runover' | 'carjack' | 'copHit' | 'copCarjack' | 'gunfire' | 'shooting' | 'copShooting' | 'explosion' | 'stabbing' | 'paint'

const HEAT: Readonly<Record<Crime, number>> = {
  punch: 4,
  knockout: 12,
  runover: 25,
  carjack: 20,
  copHit: 25,
  copCarjack: 60,
  gunfire: 6,
  shooting: 38,
  copShooting: 80,
  explosion: 70,
  stabbing: 30,
  paint: 4,
}

/** Heat needed for 1…5 stars. */
export const STAR_HEAT = [10, 45, 100, 180, 300] as const
const MAX_HEAT = 400
/** Seconds without a new crime before heat starts to cool. */
export const COOL_DELAY = 20

export const wanted = {
  heat: 0,
  /** Seconds since the last crime. */
  quiet: 999,
}

export function starsFor(heat: number): number {
  let s = 0
  for (const need of STAR_HEAT) if (heat >= need) s++
  return s
}

/** Patrol cars sent for a number of stars (capped for the frame budget). */
export function unitsFor(stars: number): number {
  return stars === 0 ? 0 : stars === 1 ? 1 : stars <= 3 ? 2 : 3
}

/** Low-frequency copy for the HUD. */
export const useWantedHud = create<{ stars: number }>(() => ({ stars: 0 }))

function publish(): void {
  const stars = starsFor(wanted.heat)
  if (useWantedHud.getState().stars !== stars) useWantedHud.setState({ stars })
}

export function commitCrime(crime: Crime): void {
  wanted.heat = Math.min(MAX_HEAT, wanted.heat + HEAT[crime])
  // Anything worse than a shove earns at least one star straight away.
  if (crime !== 'punch') wanted.heat = Math.max(wanted.heat, STAR_HEAT[0])
  wanted.quiet = 0
  publish()
}

/** Advances cooling. `copNear`: a patrol car or officer within sight range of the player. */
export function coolDown(dt: number, copNear: boolean): void {
  wanted.quiet += dt
  if (wanted.heat <= 0 || wanted.quiet < COOL_DELAY) return
  // Police in sight keep the heat on; out of sight one star fades in ~25 s, five in ~1.5 min.
  if (copNear) return
  const rate = 0.6 + wanted.heat * 0.012
  wanted.heat = Math.max(0, wanted.heat - rate * dt)
  publish()
}

export function clearWanted(): void {
  wanted.heat = 0
  wanted.quiet = 999
  publish()
}
