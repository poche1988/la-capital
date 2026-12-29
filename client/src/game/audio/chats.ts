import { audioClock, CHATS, ears, fetchChat, voiceFrom, type Chat } from './bank'

/**
 * Conversations between people who are standing together, and phone calls of whoever walks alone (docs/AUDIO.md). Each
 * is one recording with its turns; the pauses are played here, so that everybody speaks from where they are and an
 * answer comes when an answer comes: about a fifth of a second later, or on top of the last word.
 */
export interface Neighbour {
  readonly id: string
  readonly x: number
  readonly z: number
  readonly female?: boolean
  /** Who they are standing with, if anybody. */
  readonly company?: string
}
const WOMEN = 'FGC'
/** Whether it is the lads talking. */
export const ofTheStreet = (c: Chat): boolean => /[QP]/.test(c.v) || c.v === 'C'

/** Who of `people` could say each part of a conversation, or null. */
export function castFor(c: Chat, people: readonly Neighbour[], rough: boolean): Neighbour[] | null {
  if (ofTheStreet(c) !== rough || people.length < c.v.length) return null
  const left = [...people]
  const out: Neighbour[] = []
  for (const letter of c.v) {
    const i = left.findIndex((p) => !!p.female === WOMEN.includes(letter))
    if (i < 0) return null
    out.push(...left.splice(i, 1))
  }
  return out
}

/** Metres at which a chat is worth starting, and at which it is let go; a phone call is only for whoever goes past. */
const START = 13
const LEAVE = 24
const PASSING = 8
/** Seconds between two conversations: at least, and at most on top. */
const REST = [6, 10] as const
/** Seconds before the same conversation is heard again. */
const AGAIN = 180

interface Talk {
  readonly n: number
  readonly chat: Chat
  readonly cast: readonly { id: string; spot: { x: number; z: number } }[]
  buffer: AudioBuffer | null
  turn: number
  /** When the turn before ends, on the audio clock. */
  end: number
  hush: (() => void) | null
}
let talk: Talk | null = null
let rest = 3
/** When each was last heard (audio clock), so that the street does not repeat itself. */
const told = new Map<number, number>()
const fresh = (): number[] => [...told].filter(([, t]) => audioClock() - t < AGAIN).map(([n]) => n)
/** Who has the word (id), until when (audio clock). */
const word = { id: '', from: 0, until: 0 }
export const talking = (id: string): boolean => word.id === id && audioClock() < word.until && audioClock() >= word.from
/** Whether they are in a conversation, talking or not. */
export const inTalk = (id: string): boolean => talk !== null && talk.buffer !== null && talk.cast.some((c) => c.id === id)

/** Whether a conversation can be heard: the rest of the street lets it be. */
export const chatting = (): boolean => talk !== null && talk.buffer !== null

export function stopTalk(): void {
  talk?.hush?.()
  talk = null
  word.until = 0
  rest = REST[0] + Math.random() * REST[1]
}

/** Something that has not been heard lately for some of these people. */
export function pickChat(groups: readonly (readonly Neighbour[])[], rough: (p: Neighbour) => boolean, before: readonly number[] = fresh(), roll = Math.random()): { n: number; cast: Neighbour[] } | null {
  const found: { n: number; cast: Neighbour[] }[] = []
  for (const people of groups) {
    const street = people.some(rough)
    CHATS.forEach((c, n) => {
      if (c.v.length !== Math.min(2, people.length) || before.includes(n)) return
      const cast = castFor(c, people, street)
      if (cast) found.push({ n, cast })
    })
    if (found.length) break
  }
  return found[Math.floor(roll * found.length)] ?? null
}

/** Once per frame; `calm`: nothing going on that would shut anybody up. */
export function stepChats(dt: number, people: readonly (Neighbour & { club?: unknown })[], rough: (p: Neighbour) => boolean, calm: boolean): void {
  if (!CHATS?.length) return
  if (!talk) {
    rest -= dt
    if (rest > 0 || !calm) return
    rest = 0.8
    const groups = new Map<string, Neighbour[]>()
    const alone: Neighbour[][] = []
    const near = people.map((p) => ({ p, d: Math.hypot(p.x - ears.x, p.z - ears.z) })).filter((q) => q.d < START).sort((a, b) => a.d - b.d)
    for (const { p, d } of near) {
      if (p.company) groups.set(p.company, [...(groups.get(p.company) ?? []), p])
      else if (d < PASSING && !p.club) alone.push([p])
    }
    const got = pickChat([...[...groups.values()].filter((g) => g.length > 1), ...alone], rough)
    if (!got) return
    told.set(got.n, audioClock())
    const mine: Talk = { n: got.n, chat: CHATS[got.n]!, cast: got.cast.map((p) => ({ id: p.id, spot: { x: p.x, z: p.z } })), buffer: null, turn: 0, end: 0, hush: null }
    talk = mine
    void fetchChat(got.n).then((b) => {
      if (talk !== mine) return
      if (!b) return stopTalk()
      mine.buffer = b
      mine.end = audioClock() + 0.1
    })
    return
  }
  for (const c of talk.cast) {
    const p = people.find((q) => q.id === c.id)
    if (!p || !calm || Math.hypot(p.x - ears.x, p.z - ears.z) > LEAVE) return stopTalk()
    c.spot.x = p.x
    c.spot.z = p.z
  }
  if (!talk.buffer) return
  const now = audioClock()
  const next = talk.chat.t[talk.turn]
  if (!next) {
    if (now > talk.end) stopTalk()
    return
  }
  const [who, start, seconds, gap] = next
  // Nobody is a metronome.
  const at = talk.end + gap * (0.85 + 0.3 * Math.abs(Math.sin(talk.n * 7.3 + talk.turn * 3.1)))
  if (now < at - 0.1) return
  // After a hiccup of the game the answer is late, not early.
  const begin = Math.max(now, at)
  const c = talk.cast[who]!
  talk.hush = voiceFrom(talk.buffer, start, seconds, c.spot, { v: 0.95, reach: 15, delay: begin - now })
  Object.assign(word, { id: c.id, from: begin, until: begin + seconds })
  talk.end = begin + seconds
  talk.turn++
}
