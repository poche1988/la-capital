import bank from './bank.json'
import { makeRoom, mixing, openDesk, room, through } from './mix'

/**
 * Recorded sounds (docs/AUDIO.md): two sprites, one of single sounds and one of loops, and a file per voice. They are
 * fetched after the first gesture and until they arrive sfx.ts makes do with synthesis. Everything has a place: louder
 * and to the right side the closer it is, duller far away.
 */
export type FxName = keyof typeof bank.fx
export type LoopName = keyof typeof bank.loops
type Clip = readonly [start: number, seconds: number]
export const FX = bank.fx as unknown as Readonly<Record<FxName, readonly Clip[]>>
export const LOOPS = bank.loops as unknown as Readonly<Record<LoopName, readonly [start: number, seconds: number, rate?: number]>>
export const VOICES = bank.voices as Readonly<Record<string, readonly number[]>>
/** Conversations, a file each: who takes part, and the turns, [who, start in the file, seconds, silence before it]. */
export interface Chat {
  readonly v: string
  readonly t: readonly (readonly [who: number, start: number, seconds: number, gap: number])[]
}
export const CHATS = bank.chats as unknown as readonly Chat[]

export interface Spot {
  readonly x: number
  readonly z: number
}

/** Who listens: where they stand, where the camera looks, and how they move. Soundscape.tsx keeps it up to date. */
export const ears = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 }

/** Volume and stereo place of something. `reach`: metres at which it is down to about a quarter. */
export function placed(at: Spot | null, reach = 24, e = ears): { gain: number; pan: number; far: number } {
  if (!at) return { gain: 1, pan: 0, far: 0 }
  const [dx, dz] = [at.x - e.x, at.z - e.z]
  const d = Math.hypot(dx, dz)
  // The camera looks along (−sin, −cos) of its yaw; its right hand is (cos, −sin).
  const side = d < 0.5 ? 0 : (dx * Math.cos(e.yaw) - dz * Math.sin(e.yaw)) / d
  return { gain: 1 / (1 + Math.max(0, d - 2) / (reach / 3)) ** 1.3, pan: side * Math.min(0.8, d / 12), far: Math.min(1, d / (reach * 4)) }
}

/** How much higher something sounds that comes closer at `v` m/s along the line to the listener. */
export const doppler = (at: Spot, vx: number, vz: number, e = ears): number => {
  const [dx, dz] = [e.x - at.x, e.z - at.z]
  const d = Math.hypot(dx, dz) || 1
  return 343 / Math.max(200, 343 - ((vx - e.vx) * dx + (vz - e.vz) * dz) / d)
}

let context: AudioContext | null = null
let fx: AudioBuffer | null = null
let loops: AudioBuffer | null = null
const base = import.meta.env?.BASE_URL ?? '/'

async function fetchSound(path: string): Promise<AudioBuffer | null> {
  try {
    const reply = await fetch(`${base}audio/${path}`)
    if (!reply.ok || !context) return null
    return await context.decodeAudioData(await reply.arrayBuffer())
  } catch {
    return null
  }
}

/** Once the page may make sound. */
export function loadBank(ctx: AudioContext, to: AudioNode): void {
  if (context) return
  context = ctx
  openDesk(ctx, to)
  void fetchSound('fx.mp3').then((b) => (fx = b))
  void fetchSound('loops.mp3').then((b) => (loops = b))
}
export const bankReady = (): boolean => fx !== null && loops !== null

export interface Play {
  readonly at?: Spot | null
  readonly v?: number
  readonly rate?: number
  readonly reach?: number
  /** Seconds from now. */
  readonly delay?: number
  /** Which of the takes; any by default. */
  readonly take?: number
}

/** Sounds at the same time: past this nobody hears the difference, and a phone does. */
const MOST = 26
let sounding = 0
const last = new Map<string, number>()
const lastTake = new Map<string, number>()

/** Another take than the last time. */
export function pickTake(name: string, count: number, roll = Math.random()): number {
  if (count < 2) return 0
  const before = lastTake.get(name) ?? -1
  let n = Math.floor(roll * (before < 0 ? count : count - 1))
  if (before >= 0 && n >= before) n++
  lastTake.set(name, n)
  return n
}

interface Heard {
  readonly at: Spot
  readonly v: number
  readonly reach: number
  readonly src: AudioBufferSourceNode
  readonly dry: GainNode
  readonly air: BiquadFilterNode
  readonly pan: StereoPannerNode | null
  readonly street: GainNode
  readonly open: GainNode
  clear: boolean
}
/** The voices sounding now: they move with whoever says them. */
const heard: Heard[] = []
let glance = 0
/** Once per frame. `at` is the very person, so their place is always up to date. */
export function followVoices(dt: number): void {
  if (!context || !heard.length) return
  glance += dt
  const look = glance > 0.2
  if (look) glance = 0
  for (const h of heard) {
    if (look) h.clear = room.clear(h.at.x, h.at.z)
    tuneVoice(h, 0.06)
  }
}
function tuneVoice(h: Heard, glide: number): number {
  const p = placed(h.at, h.reach)
  const w = through(h.v * p.gain, p.far, h.clear)
  const t = context!.currentTime
  const go = (a: AudioParam, value: number): void => void (glide ? a.setTargetAtTime(value, t, glide) : (a.value = value))
  go(h.dry.gain, w.dry)
  go(h.air.frequency, w.cutoff)
  if (h.pan) go(h.pan.pan, p.pan)
  go(h.street.gain, w.street)
  go(h.open.gain, w.open)
  return w.dry
}

/** Somebody at `at` says a piece of a recording. Returns how to cut them short, or null if it cannot be heard. */
export function voiceFrom(buffer: AudioBuffer, start: number, seconds: number, at: Spot, { v = 1, rate = 1, reach = 20, delay = 0 }: Play = {}): (() => void) | null {
  const desk = mixing()
  if (!context || !desk || sounding >= MOST) return null
  const src = context.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = rate
  const air = context.createBiquadFilter()
  air.type = 'lowpass'
  air.Q.value = 0.4
  const [dry, street, open] = [context.createGain(), context.createGain(), context.createGain()]
  const pan = context.createStereoPanner ? context.createStereoPanner() : null
  src.connect(air)
  air.connect(dry)
  if (pan) dry.connect(pan).connect(desk.voice)
  else dry.connect(desk.voice)
  air.connect(street).connect(desk.street)
  air.connect(open).connect(desk.open)
  const h: Heard = { at, v, reach, src, dry, air, pan, street, open, clear: room.clear(at.x, at.z) }
  const loud = tuneVoice(h, 0)
  heard.push(h)
  sounding++
  const begin = context.currentTime + delay
  makeRoom(loud, begin, seconds / rate)
  src.onended = () => {
    sounding--
    heard.splice(heard.indexOf(h), 1)
    for (const n of [dry, street, open, pan]) n?.disconnect()
  }
  src.start(begin, start, seconds)
  return () => {
    const t = context!.currentTime
    // Swallowing the word, not switched off.
    heard.splice(heard.indexOf(h) >>> 0, 1)
    for (const g of [dry, street, open]) g.gain.setTargetAtTime(0, t, 0.03)
    src.stop(Math.max(t, begin) + 0.2)
  }
}

/** A conversation's recording, fetched when somebody is about to have it. */
export const fetchChat = (n: number): Promise<AudioBuffer | null> => fetchSound(`voz/chat${n}.mp3`)
export const audioClock = (): number => context?.currentTime ?? 0

function emit(buffer: AudioBuffer, start: number, seconds: number, { at = null, v = 1, rate = 1, reach = 24, delay = 0 }: Play, bus: 'voice' | 'fx' = 'fx'): boolean {
  const out = mixing()?.[bus]
  if (!context || !out) return false
  const p = placed(at, reach)
  const gain = v * p.gain
  if (gain < 0.012 || sounding >= MOST) return true
  const src = context.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = rate
  const g = context.createGain()
  g.gain.value = gain
  let node: AudioNode = src
  if (p.far > 0.12) {
    const air = context.createBiquadFilter()
    air.type = 'lowpass'
    air.frequency.value = 14000 * (1 - p.far) ** 2 + 900
    node = node.connect(air)
  }
  node = node.connect(g)
  if (p.pan !== 0 && context.createStereoPanner) {
    const pan = context.createStereoPanner()
    pan.pan.value = p.pan
    node = node.connect(pan)
  }
  const end = node
  end.connect(out)
  // Shots, barks and horns ring in the same street as the voices.
  let ring: GainNode | null = null
  if (at && room.walls > 0.1) {
    ring = context.createGain()
    ring.gain.value = 0.22 * room.walls * Math.min(1, 0.5 + p.far * 2)
    end.connect(ring).connect(mixing()!.street)
  }
  sounding++
  src.onended = () => {
    sounding--
    end.disconnect()
    ring?.disconnect()
  }
  src.start(context.currentTime + delay, start, seconds)
  return true
}

/** Plays a sound. False when the recordings are not here (yet). */
export function play(name: FxName, options: Play = {}): boolean {
  if (!context || !fx) return false
  const now = context.currentTime + (options.delay ?? 0)
  // The same sound twice at once is only louder.
  if (Math.abs(now - (last.get(name) ?? -1)) < 0.035) return true
  last.set(name, now)
  const takes = FX[name]
  const [start, seconds] = takes[options.take ?? pickTake(name, takes.length)] ?? takes[0]!
  return emit(fx, start, seconds, { ...options, rate: (options.rate ?? 1) * (0.94 + Math.random() * 0.12) })
}

export interface Loop {
  /** Volume 0…1, speed, brightness (Hz) and stereo place, all gliding. */
  set(gain: number, rate?: number, cutoff?: number, pan?: number): void
}

/** An endless sound, silent until told otherwise; null until the recordings are here. */
export function loop(name: LoopName, glide = 0.06, bus: 'bed' | 'fx' = 'fx'): Loop | null {
  const out = mixing()?.[bus]
  if (!context || !out || !loops) return null
  const ctx = context
  const [start, seconds] = LOOPS[name]
  const src = ctx.createBufferSource()
  src.buffer = loops
  src.loop = true
  src.loopStart = start
  src.loopEnd = start + seconds
  const air = ctx.createBiquadFilter()
  air.type = 'lowpass'
  air.frequency.value = 16000
  const g = ctx.createGain()
  g.gain.value = 0
  const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null
  const end = src.connect(air).connect(g)
  if (pan) end.connect(pan).connect(out)
  else end.connect(out)
  src.start(0, start + Math.random() * seconds)
  return {
    set(gain, rate = 1, cutoff = 16000, side = 0) {
      const t = ctx.currentTime
      g.gain.setTargetAtTime(gain < 0.002 ? 0 : gain, t, glide)
      if (gain < 0.002) return
      src.playbackRate.setTargetAtTime(rate, t, 0.03)
      air.frequency.setTargetAtTime(cutoff, t, 0.05)
      pan?.pan.setTargetAtTime(side, t, 0.08)
    },
  }
}

// ---- Voices: a file each, the last ones kept ----
const KEPT = 28
const voices = new Map<string, AudioBuffer | Promise<AudioBuffer | null>>()

/** Says one line of a group (`crashF`, `talkM` …); returns its length in seconds, 0 if it cannot. */
export function speak(group: string, options: Play = {}): number {
  const lines = VOICES[group]
  if (!context || !lines?.length) return 0
  if (options.at && placed(options.at, options.reach ?? 20).gain * (options.v ?? 1) < 0.02) return 0
  const n = options.take ?? pickTake(group, lines.length)
  const key = `${group}${n}`
  const say = (b: AudioBuffer): void => {
    if (options.at) {
      voiceFrom(b, 0, b.duration, options.at, options)
      return
    }
    // The player, close by: a touch of the street around them.
    if (emit(b, 0, b.duration, options, 'voice')) makeRoom((options.v ?? 1) * 0.8, audioClock(), b.duration)
  }
  const known = voices.get(key)
  if (known instanceof Promise) return 0
  if (known) {
    // Used again: to the end of the queue.
    voices.delete(key)
    voices.set(key, known)
    say(known)
  } else {
    const asked = context.currentTime
    const coming = fetchSound(`voz/${key}.mp3`)
    voices.set(key, coming)
    void coming.then((b) => {
      voices.delete(key)
      if (!b) return
      voices.set(key, b)
      while (voices.size > KEPT) voices.delete(voices.keys().next().value!)
      // On a slow connection the moment has passed.
      if (context && context.currentTime - asked < 1.5) say(b)
    })
  }
  return lines[n]!
}
