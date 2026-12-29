/**
 * The sounds of the game by name. They are recordings (bank.ts, docs/AUDIO.md); until those have arrived, and for the few
 * that have none, they are synthesised here. The audio context starts on the first user gesture (browsers require it).
 * Everything goes through one master gain that the HUD can mute.
 */

import { ears, loadBank, play, type Spot } from './bank'
import { becomePlayer } from './unlock'

let ctx: AudioContext | null = null
let master: GainNode | null = null
let noise: AudioBuffer | null = null
let hiss: GainNode | null = null
let muted = (() => {
  try {
    return globalThis.localStorage?.getItem('la-capital.muted') === '1'
  } catch {
    return false
  }
})()

const MASTER = 0.7
/** The game stands still behind a menu, and so do its noises. */
let hushed = false
const level = (): number => (muted || hushed ? 0 : MASTER)

export function audio(): { ctx: AudioContext; out: GainNode; noise: AudioBuffer } | null {
  return ctx && master && noise ? { ctx, out: master, noise } : null
}

/** Creates the context on the first gesture, and wakes it up on any later one. Safe to call repeatedly. */
export function unlockAudio(): void {
  becomePlayer()
  if (ctx) {
    // Safari also has 'interrupted', after a call or a locked screen.
    if (ctx.state !== 'running') void ctx.resume().catch(() => undefined)
    return
  }
  const Ctor = globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return
  ctx = new Ctor()
  master = ctx.createGain()
  master.gain.value = level()
  // A shot next to an engine and a siren adds up: hold the peaks instead of clipping.
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.knee.value = 8
  limiter.ratio.value = 8
  limiter.attack.value = 0.002
  limiter.release.value = 0.18
  master.connect(limiter).connect(ctx.destination)
  // Two seconds of white noise, reused by every noisy sound.
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  // Older versions of iOS only start the clock when something is played in the gesture itself.
  const first = ctx.createBufferSource()
  first.buffer = ctx.createBuffer(1, 1, 22050)
  first.connect(ctx.destination)
  first.start(0)
  if (ctx.state !== 'running') void ctx.resume().catch(() => undefined)
  loadBank(ctx, master)
}

export function isMuted(): boolean {
  return muted
}

export function setMuted(value: boolean): void {
  muted = value
  try {
    globalThis.localStorage?.setItem('la-capital.muted', value ? '1' : '0')
  } catch {
    // Private mode: the choice just isn't remembered.
  }
  if (ctx && master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05)
}

export function setHushed(value: boolean): void {
  hushed = value
  if (ctx && master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05)
}

/** A short burst of filtered noise (whoosh, crunch, splat). */
function noiseBurst(type: BiquadFilterType, freq: number, q: number, gain: number, attack: number, decay: number, freqEnd = freq): void {
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime
  const src = a.ctx.createBufferSource()
  src.buffer = a.noise
  src.playbackRate.value = 0.8 + Math.random() * 0.4
  const filter = a.ctx.createBiquadFilter()
  filter.type = type
  filter.Q.value = q
  filter.frequency.setValueAtTime(freq, t)
  filter.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + attack + decay)
  const env = a.ctx.createGain()
  env.gain.setValueAtTime(0.0001, t)
  env.gain.exponentialRampToValueAtTime(gain, t + attack)
  env.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  src.connect(filter).connect(env).connect(a.out)
  src.start(t, Math.random() * 1.5)
  src.stop(t + attack + decay + 0.05)
}

/** A pitched thump: a sine sweeping down (body hits, kicks of the bass drum kind). */
function thump(from: number, to: number, gain: number, decay: number): void {
  const a = audio()
  if (!a) return
  const t = a.ctx.currentTime
  const osc = a.ctx.createOscillator()
  osc.type = 'sine'
  osc.frequency.setValueAtTime(from, t)
  osc.frequency.exponentialRampToValueAtTime(to, t + decay)
  const env = a.ctx.createGain()
  env.gain.setValueAtTime(gain, t)
  env.gain.exponentialRampToValueAtTime(0.0001, t + decay)
  osc.connect(env).connect(a.out)
  osc.start(t)
  osc.stop(t + decay + 0.05)
}

/** Volume for a sound at a distance (m) from the listener: full up close, about a quarter at 25 m. */
export function falloff(distance: number): number {
  return 1 / (1 + Math.max(0, distance - 2) / 8)
}

export const sfx = {
  /** The arm swinging through the air. */
  swing(): void {
    if (play('swing', { v: 0.5 })) return
    noiseBurst('bandpass', 900, 0.9, 0.22, 0.04, 0.16, 2600)
  },
  /** A fist landing; `strength` 0..1. */
  punch(strength = 0.6, v = 1): void {
    if (v < 0.03) return
    if (play('punch', { v: (0.55 + strength * 0.45) * v })) {
      if (strength > 0.7) play('heavy', { v: 0.7 * v })
      return
    }
    thump(150, 55, (0.55 + strength * 0.35) * v, 0.16)
    noiseBurst('lowpass', 2400, 0.7, (0.35 + strength * 0.25) * v, 0.003, 0.08, 600)
  },
  /** A blow stopped by the forearms; turned aside, it slaps. */
  block(clean: boolean): void {
    if (play('block', { v: clean ? 0.8 : 0.55, rate: clean ? 1.12 : 0.95 })) return
    thump(clean ? 260 : 190, 90, 0.35, 0.07)
    noiseBurst('bandpass', clean ? 2300 : 1100, 1.1, clean ? 0.5 : 0.3, 0.002, 0.07, 500)
  },
  /** Someone hitting the ground. */
  fall(v = 1): void {
    if (v < 0.03) return
    if (play('fall', { v: 0.9 * v })) return
    thump(90, 38, 0.6 * v, 0.25)
    noiseBurst('lowpass', 700, 0.5, 0.3 * v, 0.005, 0.22, 200)
  },
  /** Metal against something at `speed` m/s: a knock, a crash, and glass when it is a bad one. */
  carHit(speed: number, at: Spot | null = null): void {
    const s = Math.min(1, Math.abs(speed) / 14)
    if (play(s < 0.4 ? 'bump' : 'crash', { at, v: 0.4 + s * 0.75, rate: 1.12 - s * 0.2, reach: 45 })) {
      if (s > 0.62) play('glass', { at, v: 0.55 * s, delay: 0.05, reach: 35 })
      return
    }
    thump(120, 40, 0.7 + s * 0.3, 0.3)
    noiseBurst('bandpass', 1400, 0.6, 0.45 + s * 0.4, 0.004, 0.3, 300)
    noiseBurst('highpass', 3500, 0.5, 0.15 + s * 0.2, 0.01, 0.4, 2000)
  },
  /** A car running into a person. */
  runOver(speed: number, at: Spot | null = null): void {
    const s = Math.min(1, Math.abs(speed) / 16)
    if (!play('heavy', { at, v: 0.6 + s * 0.5, rate: 0.85 })) return void sfx.carHit(speed)
    play('bump', { at, v: 0.35 + 0.4 * s })
  },
  /** Somebody screaming in pain or fear. */
  scream(at: Spot | null, female: boolean, v = 0.8): void {
    play(female ? 'screamF' : 'screamM', { at, v, reach: 34 })
  },
  /** The player getting hit. */
  hurt(): void {
    if (play('grunt', { v: 0.7 })) return void play('heavy', { v: 0.45 })
    thump(110, 45, 0.6, 0.2)
  },
  /** A revolver shot: a sharp crack, the boom of the charge and the street answering; `v` 0..1 by distance. */
  gunshot(v = 1, at: Spot | null = null, police = false): void {
    if (v < 0.03) return
    if (at && play(v < 0.22 ? 'shotFar' : police ? 'pistol' : 'shot', { at, v: 1.1, reach: 110 })) return
    if (!at && play('shot', { v: 1.05 * v })) {
      play('casing', { v: 0.18, delay: 0.42 })
      return
    }
    noiseBurst('highpass', 1800, 0.4, 0.9 * v, 0.001, 0.07, 900)
    noiseBurst('lowpass', 3200, 0.5, 1.1 * v, 0.002, 0.2, 180)
    thump(170, 36, 1.0 * v, 0.22)
    noiseBurst('bandpass', 700, 0.4, 0.2 * v, 0.07, 0.75, 220)
  },
  /** Taking the gun out or putting it away. */
  draw(): void {
    if (play('cock', { v: 0.4, rate: 1.1 })) return
    noiseBurst('bandpass', 2600, 1.5, 0.12, 0.02, 0.09, 1400)
  },
  /** A knife: pulled out, or cutting. */
  blade(cut: boolean): void {
    noiseBurst('bandpass', cut ? 3000 : 5200, cut ? 0.9 : 7, cut ? 0.35 : 0.16, 0.004, cut ? 0.1 : 0.22, cut ? 900 : 7600)
    if (cut) noiseBurst('lowpass', 900, 0.7, 0.3, 0.004, 0.12, 260)
  },
  /** Shaking a can: the ball knocks inside. */
  rattle(): void {
    for (let i = 0; i < 6; i++) globalThis.setTimeout(() => noiseBurst('bandpass', 2700 + (i % 2) * 700, 9, 0.24, 0.001, 0.045), i * 85)
  },
  /** The can spraying, for as long as it is on. */
  spray(on: boolean): void {
    const a = audio()
    if (!a) return
    if (!hiss) {
      if (!on) return
      const src = a.ctx.createBufferSource()
      src.buffer = a.noise
      src.loop = true
      const filter = a.ctx.createBiquadFilter()
      filter.type = 'highpass'
      filter.frequency.value = 4300
      hiss = a.ctx.createGain()
      hiss.gain.value = 0
      src.connect(filter).connect(hiss).connect(a.out)
      src.start()
    }
    hiss.gain.setTargetAtTime(on ? 0.13 : 0, a.ctx.currentTime, on ? 0.015 : 0.03)
  },
  /** Cylinder open, cartridges in. */
  reload(): void {
    if (play('reload', { v: 0.7 })) return void play('casing', { v: 0.25, delay: 0.25 })
    noiseBurst('bandpass', 3400, 4, 0.22, 0.002, 0.05)
    for (const [ms, hz] of [[350, 2800], [620, 3000], [880, 2900]] as const) globalThis.setTimeout(() => noiseBurst('bandpass', hz, 5, 0.12, 0.002, 0.04), ms)
  },
  /** The cylinder snapping shut. */
  cock(): void {
    if (play('spin', { v: 0.5 })) return void play('cock', { v: 0.6, delay: 0.16 })
    noiseBurst('bandpass', 2300, 5, 0.3, 0.001, 0.05)
    thump(420, 180, 0.12, 0.05)
  },
  /** A bullet hitting a wall or a car. */
  ricochet(v: number, metal: boolean): void {
    if (v < 0.05) return
    if (metal && play('hitMetal', { v: 0.7 * v })) return
    noiseBurst('bandpass', metal ? 4200 : 1500, metal ? 9 : 1, 0.3 * v, 0.001, metal ? 0.22 : 0.09, metal ? 2600 : 500)
  },
  /** Something going into the water; `force` 0..1. */
  splash(force: number, distance = 0): void {
    const v = falloff(distance) * (0.25 + 0.75 * force)
    if (v < 0.03) return
    noiseBurst('lowpass', 1500 + 1200 * force, 0.4, 0.75 * v, 0.02, 0.35 + 0.5 * force, 260)
    noiseBurst('highpass', 2600, 0.4, 0.25 * v, 0.06, 0.5 + 0.4 * force, 4200)
    if (force > 0.35) thump(95, 40, 0.5 * v, 0.28)
  },
  /** One stroke of a swimmer. */
  stroke(): void {
    noiseBurst('bandpass', 700, 0.6, 0.13, 0.12, 0.3, 1500)
  },
  /** A bark or a yelp: a rough falling voice through the shape of a muzzle. `hz` is the size of the dog. */
  bark(hz: number, distance = 0, growl = false, at: Spot | null = null, flat = false): void {
    const small = hz > 370
    const name = growl ? 'growl' : flat ? 'barkFlat' : small ? 'barkSmall' : hz < 215 ? 'barkBig' : 'bark'
    if (at && play(name, { at, v: growl ? 0.5 : 0.8, rate: Math.max(0.8, Math.min(1.3, hz / (small ? 420 : hz < 215 ? 190 : flat ? 330 : 255))), reach: 38 })) return
    const a = audio()
    const v = falloff(distance * 1.4) * 0.5
    if (!a || v < 0.02) return
    const t = a.ctx.currentTime
    const long = growl ? 0.5 : 0.13 + Math.random() * 0.05
    const osc = a.ctx.createOscillator()
    osc.type = 'sawtooth'
    const tone = hz * (0.94 + Math.random() * 0.12) * (growl ? 0.4 : 1)
    osc.frequency.setValueAtTime(tone * 0.8, t)
    osc.frequency.exponentialRampToValueAtTime(tone * 1.7, t + long * 0.25)
    osc.frequency.exponentialRampToValueAtTime(tone * 0.7, t + long)
    const env = a.ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(v * (growl ? 0.4 : 1), t + 0.012)
    env.gain.exponentialRampToValueAtTime(0.0001, t + long)
    for (const [k, q, g] of [[2.6, 3, 1], [5.4, 4, 0.55]] as const) {
      const f = a.ctx.createBiquadFilter()
      f.type = 'bandpass'
      f.frequency.value = hz * k
      f.Q.value = q
      const amount = a.ctx.createGain()
      amount.gain.value = g
      osc.connect(f).connect(amount).connect(env)
    }
    env.connect(a.out)
    osc.start(t)
    osc.stop(t + long + 0.03)
    if (!growl) noiseBurst('bandpass', hz * 4, 1.2, 0.3 * v, 0.006, long * 0.8, hz * 2)
  },
  /** A dog that got hurt. */
  yelp(at: Spot): void {
    play('yelp', { at, v: 0.8, reach: 34 })
  },
  /** A ball being kicked. */
  kick(v = 1): void {
    if (v < 0.03) return
    if (play('ball', { v: 0.8 * v })) return
    thump(210, 90, 0.4 * v, 0.09)
    noiseBurst('lowpass', 1500, 0.8, 0.18 * v, 0.002, 0.05, 500)
  },
  /** Coming up for air. */
  gasp(): void {
    noiseBurst('bandpass', 1500, 1.2, 0.3, 0.12, 0.28, 2500)
  },
  /** A car coming down on its wheels. */
  land(force: number, distance = 0): void {
    const v = falloff(distance) * force
    if (v < 0.03) return
    if (play('bump', { v: 0.9 * v, rate: 0.8 })) return
    thump(85, 34, 0.9 * v, 0.24)
    noiseBurst('bandpass', 1900, 1.4, 0.4 * v, 0.004, 0.18, 700)
  },
  /** A car blowing up. */
  explosion(distance: number): void {
    const v = 1 / (1 + distance / 45)
    if (v < 0.05) return
    if (play(distance > 90 ? 'boomFar' : 'boom', { v: 1.3 * v })) {
      if (distance < 60) play('glass', { v: 0.5 * v, delay: 0.12 })
      return
    }
    thump(110, 24, 1.3 * v, 0.9)
    noiseBurst('lowpass', 2600, 0.4, 1.5 * v, 0.004, 1.1, 90)
    noiseBurst('lowpass', 420, 0.5, 0.9 * v, 0.1, 2.4, 60)
    noiseBurst('bandpass', 3000, 0.8, 0.35 * v, 0.08, 0.9, 900)
  },
  /** A tyre bursting. */
  puncture(v = 1): void {
    noiseBurst('bandpass', 1300, 0.7, 0.7 * v, 0.001, 0.12, 400)
    noiseBurst('highpass', 3800, 0.6, 0.18 * v, 0.02, 0.7, 2600)
  },
  /** The workshop: a compressor, a spray gun and a couple of knocks. */
  workshop(): void {
    noiseBurst('highpass', 3200, 0.5, 0.2, 0.15, 1.3, 4200)
    for (const ms of [250, 620, 1000]) globalThis.setTimeout(() => thump(520, 260, 0.2, 0.08), ms)
  },
  /** The door of a car. */
  door(open: boolean, at: Spot | null = null): void {
    play(open ? 'doorOpen' : 'doorClose', { at, v: 0.6 })
  },
  /** The handbrake being pulled. */
  handbrake(): void {
    play('handbrake', { v: 0.45 })
  },
  /** A step; `pace` m/s. */
  step(grass: boolean, pace: number, at: Spot | null = null): void {
    play(grass ? 'stepGrass' : 'step', { at, v: Math.min(0.5, 0.09 + pace * 0.045), reach: 12 })
  },
  /** A horn: `big` for lorries and motorbikes, which have theirs; angry drivers lean on it. */
  horn(at: Spot, big = false, angry = false): void {
    if (play(big ? 'hornBig' : 'horn', { at, v: angry ? 0.75 : 0.55, reach: 45 })) {
      if (angry) play(big ? 'hornBig' : 'horn', { at, v: 0.7, reach: 45, delay: 0.45 })
      return
    }
    const a = audio()
    if (!a) return
    const v = falloff(Math.hypot(at.x - ears.x, at.z - ears.z)) * 0.18
    if (v < 0.02) return
    const t = a.ctx.currentTime
    const env = a.ctx.createGain()
    env.gain.setValueAtTime(0.0001, t)
    env.gain.exponentialRampToValueAtTime(v, t + 0.02)
    env.gain.setValueAtTime(v, t + 0.32)
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.42)
    const filter = a.ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1800
    filter.connect(env).connect(a.out)
    for (const hz of [415, 523]) {
      const osc = a.ctx.createOscillator()
      osc.type = 'square'
      osc.frequency.value = hz
      osc.connect(filter)
      osc.start(t)
      osc.stop(t + 0.45)
    }
  },
  /** Thunder after a lightning flash: a crack, then a long low rumble. `delay` seconds = distance / 343 m/s. */
  thunder(delay: number): void {
    const a = audio()
    if (!a) return
    const t = a.ctx.currentTime + delay
    const near = Math.max(0, 1 - delay / 6)
    const layer = (freq: number, gain: number, attack: number, decay: number, type: BiquadFilterType): void => {
      const src = a.ctx.createBufferSource()
      src.buffer = a.noise
      src.loop = true
      src.playbackRate.value = 0.5 + Math.random() * 0.2
      const filter = a.ctx.createBiquadFilter()
      filter.type = type
      filter.frequency.value = freq
      const env = a.ctx.createGain()
      env.gain.setValueAtTime(0.0001, t)
      env.gain.exponentialRampToValueAtTime(gain, t + attack)
      // A rumble rolls: a couple of swells on the way down.
      env.gain.setTargetAtTime(gain * 0.45, t + attack, decay * 0.18)
      env.gain.setTargetAtTime(gain * 0.7, t + attack + decay * 0.3, 0.25)
      env.gain.setTargetAtTime(0.0001, t + attack + decay * 0.4, decay * 0.25)
      src.connect(filter).connect(env).connect(a.out)
      src.start(t, Math.random() * 1.5)
      src.stop(t + attack + decay * 1.6)
    }
    layer(120, 0.55 + near * 0.3, 0.08 + (1 - near) * 0.5, 5, 'lowpass')
    if (near > 0.3) layer(1800, near * 0.35, 0.01, 0.6, 'bandpass')
  },
}
