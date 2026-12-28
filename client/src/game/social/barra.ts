import type { Club } from '../player/clubKit'

/** Metres at which a group notices whose shirt somebody is wearing, and the distance they do not forgive. */
export const NOTICE = 20
export const TOO_CLOSE = 6
/** Seconds between two decisions of a group, and between their warning and going for somebody who stayed. */
export const MOOD_EVERY = 5
export const WARNING = 3.5
/** Seconds of peace when the game starts and after waking up from a beating. */
export const TRUCE = 40

export type Mood = 'cheer' | 'insult' | 'attack' | null
/**
 * What the lads of a corner make of somebody going past. `colours`: the club on their chest, null without a shirt.
 * In a vehicle they only get shouted at; with a gun in sight nobody comes near.
 */
export function moodOf(club: Club, colours: Club | null, distance: number, how: { driving: boolean; armed: boolean; painting?: boolean; warned?: boolean; truce?: boolean }, roll: number): Mood {
  if (!colours || distance > NOTICE) return null
  if (colours === club) return roll < 0.5 ? 'cheer' : null
  if (how.driving || how.armed || how.truce) return 'insult'
  // First they shout; whoever does not leave has been told.
  if (!how.warned && !how.painting) return 'insult'
  // Painting the other colours on their walls is not forgiven.
  return roll < (how.painting ? 1 : distance < TOO_CLOSE ? 0.75 : 0.35) ? 'attack' : 'insult'
}
