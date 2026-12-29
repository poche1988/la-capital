import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { cameraRig, input } from '../input/input'
import { drive } from '../vehicle/vehicleStore'
import { nightUniform } from '../timeOfDay'
import { weather } from '../weather/weather'
import { fleet, playerCar, type LiveVehicle } from '../vehicle/fleet'
import { playerRig } from '../player/rig'
import { audio, sfx, unlockAudio } from './sfx'
import { fly } from '../fly/fly'
import { bankReady, doppler, ears, followVoices, loop, placed, type Loop } from './bank'
import { blend, firing, LAYERS, tone, type EngineKind } from './engine'
import { ducked, mixing, room, stepDesk } from './mix'
import { radioFor, radioUnder, readyRadio } from './radio'
import { stepPlayerVoice } from './playerVoice'
import { stepStreetVoices, surroundings } from './streetVoices'
import { GESTURES } from './unlock'

/** Weather and the far city have no recording: filtered noise does them well. */
interface Air {
  cityGain: GainNode
  rainGain: GainNode
  windFilter: BiquadFilterNode
  windGain: GainNode
  roadFilter: BiquadFilterNode
  roadGain: GainNode
}

function startAir(): Air | null {
  const a = audio()
  if (!a) return null
  const { ctx, noise } = a
  const out = mixing()?.bed ?? a.out
  const band = (type: BiquadFilterType, hz: number, q = 0.7): BiquadFilterNode => {
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = hz
    f.Q.value = q
    return f
  }
  const layer = (...filters: BiquadFilterNode[]): GainNode => {
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    src.start(0, Math.random() * 1.9)
    const g = ctx.createGain()
    g.gain.value = 0
    let node: AudioNode = src
    for (const f of filters) node = node.connect(f)
    node.connect(g).connect(out)
    return g
  }
  const windFilter = band('bandpass', 400, 1.4)
  const roadFilter = band('bandpass', 300, 0.6)
  return {
    cityGain: layer(band('lowpass', 260)),
    rainGain: layer(band('highpass', 700), band('lowpass', 7000)),
    windFilter,
    windGain: layer(windFilter),
    roadFilter,
    roadGain: layer(roadFilter),
  }
}

/** All the recordings of a kind of engine, silent but the ones the revs ask for. */
class Engine {
  private readonly layers: Readonly<Record<EngineKind, readonly (Loop | null)[]>> = {
    car: LAYERS.car.map((n) => loop(n, 0.06, 'bed')),
    moto: LAYERS.moto.map((n) => loop(n, 0.06, 'bed')),
  }
  run(kind: EngineKind | null, volume = 0, revs = 0, load = 0, pan = 0, pitch = 1): void {
    const { gain, cutoff } = tone(revs, load)
    for (const k of ['car', 'moto'] as const) {
      const parts = k === kind && volume > 0.003 ? blend(k, firing(k, revs)) : null
      this.layers[k].forEach((l, i) => l?.set(parts ? parts[i]!.gain * gain * volume : 0, parts ? parts[i]!.rate * pitch : 1, cutoff, pan))
    }
  }
}

/** Other vehicles heard at the same time; beyond that the city hum covers them. */
const OTHERS = 4
const HEARD = 60

interface Recorded {
  mine: Engine
  others: { engine: Engine; of: number | null }[]
  squeal: Loop | null
  burnout: Loop | null
  gravel: Loop | null
  scrape: Loop | null
  siren: Loop | null
  market: Loop | null
  crowd: Loop | null
  party: Loop | null
  people: Loop | null
}
const startRecorded = (): Recorded => ({
  mine: new Engine(),
  others: Array.from({ length: OTHERS }, () => ({ engine: new Engine(), of: null })),
  squeal: loop('squeal'),
  burnout: loop('burnout'),
  gravel: loop('gravel'),
  scrape: loop('scrape', 0.04),
  siren: loop('siren', 0.12),
  market: loop('market', 0.8, 'bed'),
  crowd: loop('crowd', 0.8, 'bed'),
  party: loop('party', 0.8, 'bed'),
  people: loop('people', 0.8, 'bed'),
})

const near: { v: LiveVehicle; d: number }[] = []

/** Engines, tyres, sirens, the crowd and the weather. Volumes glide, so nothing clicks; no React state per frame. */
export function Soundscape() {
  const air = useRef<Air | null>(null)
  const recorded = useRef<Recorded | null>(null)
  const before = useRef({ hand: false })

  useEffect(() => {
    const unlock = (): void => {
      unlockAudio()
      readyRadio()
    }
    for (const e of GESTURES) window.addEventListener(e, unlock, { passive: true, capture: true })
    return () => {
      for (const e of GESTURES) window.removeEventListener(e, unlock, { capture: true })
      radioFor(false)
    }
  }, [])

  useFrame((_, dt) => {
    const mine = playerCar()
    radioFor(drive.driving && !mine?.spec.bike && !mine?.flood.drowned)
    const a = audio()
    if (!a) return
    const me = playerRig.position
    const k = dt > 0 ? Math.min(1, 6 * dt) : 0
    if (dt > 0 && Math.hypot(me.x - ears.x, me.z - ears.z) < 20) {
      ears.vx += ((me.x - ears.x) / dt - ears.vx) * k
      ears.vz += ((me.z - ears.z) / dt - ears.vz) * k
    } else ears.vx = ears.vz = 0
    ears.x = me.x
    ears.z = me.z
    ears.yaw = cameraRig.yaw

    const t = a.ctx.currentTime
    const speed = Math.abs(drive.car.speed)
    const motor = drive.driving && !!mine && !mine.spec.bike && !mine.flood.drowned && !mine.condition.burnt
    const l = (air.current ??= startAir())
    if (l) {
      l.roadFilter.frequency.setTargetAtTime(300 + speed * 22, t, 0.1)
      l.roadGain.gain.setTargetAtTime(fly.on ? Math.min(0.14, fly.glide.v * 0.009) : drive.driving && !mine?.flight.air ? Math.min(0.15, speed * 0.0055) : 0, t, 0.1)
      l.cityGain.gain.setTargetAtTime(0.11 - nightUniform.value * 0.05, t, 0.5)
      l.rainGain.gain.setTargetAtTime(weather.rain * 0.16, t, 0.8)
      const gust = Math.max(0, weather.wind - 4) / 10
      l.windFilter.frequency.setTargetAtTime(300 + Math.sin(t * 0.7) * 120 + Math.sin(t * 0.23) * 90 + gust * 300, t, 0.4)
      l.windGain.gain.setTargetAtTime(Math.min(0.12, gust * 0.1) * (0.7 + 0.3 * Math.sin(t * 0.5)), t, 0.6)
    }

    room.inside = drive.driving && !!mine && !mine.spec.moto && !mine.spec.bike
    stepDesk(dt)
    followVoices(dt)
    radioUnder(ducked.now)
    stepStreetVoices(dt)
    stepPlayerVoice(dt)
    if (!bankReady()) return
    const r = (recorded.current ??= startRecorded())

    // ---- My engine; the paramotor is a small two-stroke that never changes gear ----
    if (fly.on) r.mine.run('moto', 0.6, 0.12 + fly.glide.power * 0.8, fly.glide.power)
    else if (motor) r.mine.run(mine.spec.moto ? 'moto' : 'car', 0.55, mine.car.revs, mine.car.load)
    else r.mine.run(null)

    // ---- Tyres ----
    const skid = drive.driving ? drive.fx.skid : 0
    const grass = drive.driving && surroundings.grass
    const spinning = motor && mine.car.load > 0.6 && speed < 8 ? skid : 0
    const dry = (1 - weather.wet * 0.65) * (grass ? 0 : 1)
    r.squeal?.set((skid - spinning * 0.7) * 0.42 * dry * Math.min(1, speed / 6), 0.86 + Math.min(0.3, speed * 0.011), 16000)
    r.burnout?.set(spinning * 0.45 * dry, 0.95 + speed * 0.01)
    r.gravel?.set(grass ? Math.min(0.5, speed * 0.035 + skid * 0.3) : 0, 0.85 + Math.min(0.4, speed * 0.02))
    r.scrape?.set(drive.driving ? drive.fx.scrape * 0.55 : 0, 0.8 + Math.min(0.5, speed * 0.025))
    drive.fx.scrape *= Math.exp(-9 * dt)
    const hand = drive.driving && !mine?.spec.moto && input.keys.has('Space')
    if (hand && !before.current.hand) sfx.handbrake()
    before.current.hand = hand

    // ---- The engines around: each keeps its place until it is out of the picture ----
    near.length = 0
    let siren: LiveVehicle | null = null
    let sirenD = Infinity
    for (const v of fleet.live.values()) {
      const d = Math.hypot(v.x - me.x, v.z - me.z)
      if (v.siren && d < sirenD) [siren, sirenD] = [v, d]
      if (d < HEARD && !v.spec.bike && (v.occupant === 'npc' || v.occupant === 'cop') && !v.condition.burnt) near.push({ v, d })
    }
    near.sort((x, y) => x.d - y.d)
    const chosen = near.slice(0, OTHERS)
    for (const slot of r.others) if (!chosen.some((c) => c.v.id === slot.of)) slot.of = null
    for (const { v } of chosen) {
      if (r.others.some((s) => s.of === v.id)) continue
      const free = r.others.find((s) => s.of === null)
      if (free) free.of = v.id
    }
    for (const slot of r.others) {
      const v = slot.of === null ? undefined : fleet.live.get(slot.of)
      if (!v) {
        slot.engine.run(null)
        continue
      }
      const p = placed(v, 26)
      const { car, spec } = v
      // Big ones growl lower.
      const size = spec.moto ? 1 : 1 - Math.min(0.2, Math.max(0, spec.mass - 1150) / 5000)
      const pitch = doppler(v, Math.sin(car.yaw) * car.speed, Math.cos(car.yaw) * car.speed) * size
      slot.engine.run(spec.moto ? 'moto' : 'car', p.gain * (drive.driving ? 0.3 : 0.42), car.revs, car.load, p.pan, pitch)
    }

    // ---- Siren, and the people around ----
    if (siren) {
      const p = placed(siren, 70)
      const pitch = doppler(siren, Math.sin(siren.car.yaw) * siren.car.speed, Math.cos(siren.car.yaw) * siren.car.speed)
      r.siren?.set(p.gain * 0.4, pitch, 9000 * (1 - p.far) + 900, p.pan)
    } else r.siren?.set(0)
    const quiet = drive.driving ? 0.45 : 1
    // What people have to talk over.
    const loud = (motor || fly.on ? 0.3 + 0.5 * (mine?.car.load ?? 0.6) : 0) + weather.rain * 0.45 + surroundings.busy * 0.25 + surroundings.stadium * 0.5 + (chosen[0] ? 0.35 * placed(chosen[0].v, 26).gain : 0) + (siren ? 0.5 * placed(siren, 70).gain : 0)
    room.noise += (Math.min(1, loud) - room.noise) * Math.min(1, dt * 1.5)
    r.market?.set(surroundings.busy * 0.2 * quiet)
    r.crowd?.set(surroundings.stadium * 0.26 * quiet)
    r.party?.set(surroundings.party * 0.2 * quiet, 1, 2600)
    r.people?.set(surroundings.park * 0.2 * quiet)
  })

  return null
}
