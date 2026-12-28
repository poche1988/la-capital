import type { Club } from '../player/clubKit'

/** Metres at which a group notices whose shirt somebody is wearing, and the distance they do not forgive. */
export const NOTICE = 20
export const TOO_CLOSE = 6
/** Seconds between two decisions of a group, and between their warning and going for somebody who stayed. */
export const MOOD_EVERY = 5
export const WARNING = 3.5
/** Seconds of peace when the game starts and after waking up from a beating. */
export const TRUCE = 40

/** Around their own ground (`guard`, barrios.ts) they notice from further away. */
export const noticeAt = (guard: number): number => NOTICE * (1 + 0.6 * guard)

export type Mood = 'cheer' | 'insult' | 'attack' | null
/**
 * What the lads of a corner make of somebody going past. `colours`: the club on their chest, null without a shirt, unless the paint gives them away.
 * In a vehicle they only get shouted at; with a gun in sight nobody comes near.
 */
export function moodOf(club: Club, colours: Club | null, distance: number, how: { driving: boolean; armed: boolean; painting?: boolean; warned?: boolean; truce?: boolean; guard?: number }, roll: number): Mood {
  const guard = how.guard ?? 0
  if (!colours || distance > noticeAt(guard)) return null
  if (colours === club) return roll < 0.5 ? 'cheer' : null
  // Painting the other colours on their walls is not forgiven, whatever else is going on.
  if (how.painting) return 'attack'
  if (how.driving || how.armed || how.truce) return 'insult'
  // First they shout; whoever does not leave has been told.
  if (!how.warned) return 'insult'
  return roll < Math.max(distance < TOO_CLOSE ? 0.75 : 0.35, 0.95 * guard) ? 'attack' : 'insult'
}
