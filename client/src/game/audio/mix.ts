/**
 * The mixing desk (docs/AUDIO.md). Sounds go in by one of three doors: voices, the bed (city, weather, crowds, engines)
 * and everything else. While somebody near is talking the bed makes room for them; voices ring in the street they are
 * in, more the farther they are; a wall or a car window in between takes their edge off; and people speak up over noise.
 */
export type Bus = 'voice' | 'bed' | 'fx'
interface Desk {
  readonly ctx: AudioContext
  readonly voice: GainNode
  readonly bed: GainNode
  readonly fx: GainNode
  /** What goes in here comes back from the walls (short) or from far down the street (long). */
  readonly street: GainNode
  readonly open: GainNode
}
let desk: Desk | null = null
export const mixing = (): Desk | null => desk

/** What surrounds the listener; Acoustics.tsx measures it, Soundscape.tsx says how loud and whether in a car. */
export const room = {
  /** 0 in the open, 1 between tall walls or under a roof. */
  walls: 0.4,
  /** 0…1: engines, rain and crowds at the listener's ears. */
  noise: 0,
  /** Behind the windows of a car. */
  inside: false,
  /** Whether nothing solid stands between the listener and (x, z). */
  clear: (() => true) as (x: number, z: number) => boolean,
}

/** Echo of a place, made of noise: the first bounces, then a tail that gets darker as it dies. */
export function echo(rate: number, seconds: number, bounces: readonly (readonly [at: number, gain: number])[], tail: number, roll: () => number = Math.random): Float32Array<ArrayBuffer> {
  const n = Math.floor(rate * seconds)
  const out = new Float32Array(n)
  let [low, power] = [0, 0]
  for (let i = 0; i < n; i++) {
    const k = i / n
    const soft = 0.5 * (1 - k) ** 2 + 0.06
    low += ((roll() * 2 - 1) - low) * soft
    out[i] = (low / Math.sqrt(soft)) * tail * Math.exp(-6.9 * k) * Math.min(1, k * 25)
  }
  for (const [at, gain] of bounces) {
    // A façade is not a mirror: each bounce is smeared over a couple of milliseconds.
    const start = Math.floor(at * rate)
    const wide = Math.floor(rate * 0.0022)
    for (let i = 0; i < wide && start + i < n; i++) out[start + i]! += (roll() * 2 - 1) * gain * (1 - i / wide)
  }
  for (const v of out) power += v * v
  const level = 1 / Math.sqrt(power || 1)
  for (let i = 0; i < n; i++) out[i]! *= level
  return out
}

export function openDesk(ctx: AudioContext, to: AudioNode): Desk {
  if (desk) return desk
  const gain = (v: number): GainNode => {
    const g = ctx.createGain()
    g.gain.value = v
    return g
  }
  const eq = (type: BiquadFilterType, hz: number, db = 0, q = 0.8): BiquadFilterNode => {
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = hz
    f.gain.value = db
    f.Q.value = q
    return f
  }
  const [voice, bed, fx] = [gain(1), gain(1), gain(1)]
  // Voices keep to the middle of the spectrum, where they are understood, and close together in level.
  const hold = ctx.createDynamicsCompressor()
  hold.threshold.value = -20
  hold.knee.value = 14
  hold.ratio.value = 2.4
  hold.attack.value = 0.006
  hold.release.value = 0.16
  voice.connect(eq('highpass', 95)).connect(eq('peaking', 2700, 2.2)).connect(hold).connect(to)
  bed.connect(to)
  fx.connect(to)
  const hall = (seconds: number, bounces: readonly (readonly [number, number])[], tail: number, dark: number): GainNode => {
    const send = gain(1)
    const wet = ctx.createConvolver()
    wet.normalize = false
    const b = ctx.createBuffer(2, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate)
    // A side each, a little different: that is what makes a place wide.
    for (const c of [0, 1]) b.copyToChannel(echo(ctx.sampleRate, seconds, bounces.map(([at, g]) => [at * (1 + 0.07 * c), g] as const), tail), c)
    wet.buffer = b
    send.connect(eq('highpass', 180)).connect(eq('lowpass', dark)).connect(wet).connect(to)
    return send
  }
  const street = hall(0.85, [[0.017, 0.8], [0.031, 0.65], [0.048, 0.5], [0.071, 0.35]], 0.11, 4800)
  const open = hall(0.5, [[0.055, 0.5], [0.12, 0.3]], 0.05, 2600)
  desk = { ctx, voice, bed, fx, street, open }
  return desk
}

/** How a voice reaches the listener. `gain` and `far` as `placed` gives them. */
export function through(gain: number, far: number, clear: boolean, at: { walls: number; noise: number; inside: boolean } = room): { dry: number; cutoff: number; street: number; open: number } {
  // Over noise people raise their voice (Lombard), about 5 dB at most.
  const effort = 1 + 0.75 * Math.min(1, at.noise)
  const window = at.inside ? 0.5 : 1
  const wall = clear ? 1 : 0.5
  const cutoff = Math.min(clear ? 20000 : 1100, at.inside ? 1900 : 20000, 15000 * (1 - far) ** 2 + 1100)
  // The echo fades slower than the voice itself: that is how one hears that somebody is far.
  const wet = Math.sqrt(gain * 0.5) * effort * window * (clear ? 1 : 1.15) * 0.42
  return { dry: gain * effort * window * wall, cutoff, street: wet * at.walls, open: wet * (1 - at.walls) * 0.5 }
}

/** How much the bed goes down for a voice this loud: up to about 7 dB, nothing for a murmur across the road. */
export const roomFor = (gain: number): number => 1 - 0.55 * Math.min(1, Math.max(0, gain - 0.06) / 0.4)
/** What the desk is making room for, eased; the radio, which has its own way out, follows it. */
export const ducked = { now: 1, want: 1, until: 0 }

/** Somebody starts talking at `at` (audio clock) for `seconds`. */
export function makeRoom(gain: number, at: number, seconds: number): void {
  if (!desk) return
  const want = roomFor(gain)
  if (at > ducked.until || want < ducked.want) ducked.want = want
  ducked.until = Math.max(ducked.until, at + seconds)
}
/** Once per frame: down fast, before the first syllable is over, and slowly back so that nobody notices. */
export function stepDesk(dt: number): void {
  if (!desk) return
  const t = desk.ctx.currentTime
  // The pause between two turns of a conversation is not a reason to come back.
  const goal = t < ducked.until + 0.5 ? ducked.want : 1
  if (Math.abs(goal - ducked.now) < 0.002) return
  ducked.now += (goal - ducked.now) * (1 - Math.exp(-dt / (goal < ducked.now ? 0.07 : 0.6)))
  desk.bed.gain.setTargetAtTime(ducked.now, t, 0.02)
}
