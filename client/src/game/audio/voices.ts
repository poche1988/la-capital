import { ears, pickTake, speak, VOICES, type Play, type Spot } from './bank'

/**
 * What people shout and say, and when nobody else is talking. There are two ways of speaking: well-dressed people mind
 * their manners (…M and …F), and the lads and the kids of the neighbourhoods talk like the street in Rosario (…Q and …P,
 * two men, and …C, a woman). `who` is any number that stays the same for a person, so that they keep their voice.
 */
export const WORDS = ['crash', 'near', 'hey', 'flee', 'fight', 'rob', 'police', 'jam', 'robbed', 'hello', 'football', 'seller', 'red', 'redBad', 'blue', 'blueBad', 'paint', 'allyCop', 'allyRed', 'allyBlue', 'talk'] as const
export type Words = (typeof WORDS)[number]

/** The group of recordings for somebody: their own way of speaking if there is one for these words, or the nearest. */
export function linesFor(words: Words, who: number, female: boolean, rough: boolean): string | null {
  // Small talk on the street is not what the readers of the corpus say.
  const w = words === 'talk' && rough ? 'chat' : words
  // Three men, the third only in what has been acted (tools/assets/audio/acted.py).
  const man = Math.abs(who) % 2 ? 'Q' : 'P'
  const men = Math.abs(who) % 3 === 0 ? ['R', man] : [man]
  const street = female ? ['C', ...men] : men
  const polite = female ? ['F', 'M'] : ['M']
  return (rough ? [...street, ...polite] : [...polite, ...street]).map((v) => w + v).find((g) => VOICES[g]) ?? null
}

/** Voices at the same time, and seconds before the same person or the same kind of line is heard again. */
const AT_ONCE = 3
const PERSON = 5
const GROUP: Partial<Record<Words, number>> = { talk: 3.5, hello: 9, seller: 9, football: 3, red: 2.2, blue: 2.2, redBad: 2.2, blueBad: 2.2, paint: 3, allyCop: 4, allyRed: 4, allyBlue: 4, flee: 0.8, police: 2.5 }

const until: number[] = []
const people = new Map<number, number>()
const groups = new Map<string, number>()
const clock = (): number => performance.now() / 1000

/** `female` and `rough` are a guess out of `who` when not given. */
export function shout(words: Words, at: Spot | null, who: number, options: Play & { female?: boolean; rough?: boolean; now?: number } = {}): boolean {
  const t = options.now ?? clock()
  while (until.length && until[0]! < t) until.shift()
  if (until.length >= AT_ONCE || (people.get(who) ?? -1) > t || (groups.get(words) ?? -1) > t) return false
  if (at && Math.hypot(at.x - ears.x, at.z - ears.z) > (options.reach ?? 20) * 2.2) return false
  const female = options.female ?? who % 5 < 1
  const group = linesFor(words, who, female, options.rough ?? who % 3 === 0)
  const lines = group ? VOICES[group] : undefined
  if (!group || !lines) return false
  // A pitch of their own, always the same.
  const own = 0.96 + 0.08 * ((Math.abs(who) * 0.618) % 1)
  const seconds = speak(group, { ...options, at: at && { x: at.x, z: at.z }, rate: own, take: options.take ?? pickTake(group, lines.length) })
  if (!seconds) return false
  until.push(t + seconds)
  until.sort((a, b) => a - b)
  people.set(who, t + seconds + PERSON)
  groups.set(words, t + (GROUP[words] ?? 1.2))
  if (people.size > 200) for (const [id, end] of people) if (end < t) people.delete(id)
  return true
}
