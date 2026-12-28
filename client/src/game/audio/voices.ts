import { ears, pickTake, speak, VOICES, type Play, type Spot } from './bank'

/**
 * What people shout and say, and when nobody else is talking. Every group of lines comes in two voices (…F and …M);
 * `who` is any number that stays the same for a person, so that they keep their voice.
 */
export type Words = 'crash' | 'near' | 'hey' | 'flee' | 'fight' | 'rob' | 'police' | 'jam' | 'robbed' | 'hello' | 'football' | 'seller' | 'red' | 'blue' | 'talk'

/** Voices at the same time, and seconds before the same person or the same kind of line is heard again. */
const AT_ONCE = 3
const PERSON = 5
const GROUP: Partial<Record<Words, number>> = { talk: 3.5, hello: 9, seller: 9, football: 3, red: 2.2, blue: 2.2, flee: 0.8, police: 2.5 }

const until: number[] = []
const people = new Map<number, number>()
const groups = new Map<string, number>()
const clock = (): number => performance.now() / 1000

/** `female` is a guess out of `who` when not given. */
export function shout(words: Words, at: Spot | null, who: number, options: Play & { female?: boolean; now?: number } = {}): boolean {
  const t = options.now ?? clock()
  while (until.length && until[0]! < t) until.shift()
  if (until.length >= AT_ONCE || (people.get(who) ?? -1) > t || (groups.get(words) ?? -1) > t) return false
  if (at && Math.hypot(at.x - ears.x, at.z - ears.z) > (options.reach ?? 20) * 2.2) return false
  const female = options.female ?? who % 5 < 1
  const group = `${words}${female ? 'F' : 'M'}`
  const lines = VOICES[group]
  if (!lines) return false
  // A pitch of their own, always the same.
  const own = 0.93 + 0.14 * ((Math.abs(who) * 0.618) % 1)
  const seconds = speak(group, { ...options, at, rate: own, take: options.take ?? pickTake(group, lines.length) })
  if (!seconds) return false
  until.push(t + seconds)
  until.sort((a, b) => a - b)
  people.set(who, t + seconds + PERSON)
  groups.set(words, t + (GROUP[words] ?? 1.2))
  if (people.size > 200) for (const [id, end] of people) if (end < t) people.delete(id)
  return true
}
