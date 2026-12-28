import { useFrame } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { input, readAxes } from '../input/input'
import { drive } from '../vehicle/vehicleStore'
import { nightUniform } from '../timeOfDay'
import { weather } from '../weather/weather'
import { fleet, playerCar } from '../vehicle/fleet'
import { playerRig } from '../player/rig'
import { audio, falloff, unlockAudio } from './sfx'
import { fly } from '../fly/fly'
import { engineNote } from './engine'
import { radioFor, readyRadio } from './radio'
import { GESTURES } from './unlock'

interface Loops {
  engineA: OscillatorNode
  engineB: OscillatorNode
  engineFilter: BiquadFilterNode
  engineGain: GainNode
  roadFilter: BiquadFilterNode
  roadGain: GainNode
  squeal: OscillatorNode
  squealGain: GainNode
  cityGain: GainNode
  rainGain: GainNode
  windFilter: BiquadFilterNode
  windGain: GainNode
  siren: OscillatorNode
  sirenGain: GainNode
}

function startLoops(): Loops | null {
  const a = audio()
  if (!a) return null
  const { ctx, out, noise } = a
  const loopNoise = (): AudioBufferSourceNode => {
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = true
    src.start(0, Math.random() * 1.9)
    return src
  }
  // Engine: a sawtooth and a square an octave down, through a low-pass that opens with the throttle.
  const engineFilter = ctx.createBiquadFilter()
  engineFilter.type = 'lowpass'
  engineFilter.Q.value = 2
  const engineGain = ctx.createGain()
  engineGain.gain.value = 0
  const engineA = ctx.createOscillator()
  engineA.type = 'sawtooth'
  const engineB = ctx.createOscillator()
  engineB.type = 'square'
  const bGain = ctx.createGain()
  bGain.gain.value = 0.5
  engineA.connect(engineFilter)
  engineB.connect(bGain).connect(engineFilter)
  engineFilter.connect(engineGain).connect(out)
  engineA.start()
  engineB.start()
  // Tyres on asphalt.
  const roadFilter = ctx.createBiquadFilter()
  roadFilter.type = 'bandpass'
  roadFilter.Q.value = 0.6
  const roadGain = ctx.createGain()
  roadGain.gain.value = 0
  loopNoise().connect(roadFilter).connect(roadGain).connect(out)
  // Tyre squeal in hard turns.
  const squeal = ctx.createOscillator()
  squeal.type = 'sawtooth'
  squeal.frequency.value = 820
  const squealFilter = ctx.createBiquadFilter()
  squealFilter.type = 'bandpass'
  squealFilter.frequency.value = 1300
  squealFilter.Q.value = 3
  const squealGain = ctx.createGain()
  squealGain.gain.value = 0
  squeal.connect(squealFilter).connect(squealGain).connect(out)
  squeal.start()
  // Distant city: low rumble of traffic and wind.
  const cityFilter = ctx.createBiquadFilter()
  cityFilter.type = 'lowpass'
  cityFilter.frequency.value = 260
  const cityGain = ctx.createGain()
  cityGain.gain.value = 0
  loopNoise().connect(cityFilter).connect(cityGain).connect(out)
  // Rain: hiss of drops on pavement, roofs and leaves.
  const rainHigh = ctx.createBiquadFilter()
  rainHigh.type = 'highpass'
  rainHigh.frequency.value = 700
  const rainLow = ctx.createBiquadFilter()
  rainLow.type = 'lowpass'
  rainLow.frequency.value = 7000
  const rainGain = ctx.createGain()
  rainGain.gain.value = 0
  loopNoise().connect(rainHigh).connect(rainLow).connect(rainGain).connect(out)
  // Wind: a resonant band that wanders.
  const windFilter = ctx.createBiquadFilter()
  windFilter.type = 'bandpass'
  windFilter.Q.value = 1.4
  windFilter.frequency.value = 400
  const windGain = ctx.createGain()
  windGain.gain.value = 0
  loopNoise().connect(windFilter).connect(windGain).connect(out)
  // Police siren: a wailing sawtooth through a band-pass, like a horn speaker.
  const siren = ctx.createOscillator()
  siren.type = 'sawtooth'
  const sirenFilter = ctx.createBiquadFilter()
  sirenFilter.type = 'bandpass'
  sirenFilter.frequency.value = 1100
  sirenFilter.Q.value = 1.2
  const sirenGain = ctx.createGain()
  sirenGain.gain.value = 0
  siren.connect(sirenFilter).connect(sirenGain).connect(out)
  siren.start()
  return { engineA, engineB, engineFilter, engineGain, roadFilter, roadGain, squeal, squealGain, cityGain, rainGain, windFilter, windGain, siren, sirenGain }
}

/** Engine, tyres and city ambience. Parameters glide with setTargetAtTime so nothing clicks; no React state per frame. */
export function Soundscape() {
  const loops = useRef<Loops | null>(null)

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

  useFrame(() => {
    radioFor(drive.driving && !playerCar()?.spec.bike && !playerCar()?.flood.drowned)
    const a = audio()
    if (!a) return
    loops.current ??= startLoops()
    const l = loops.current
    if (!l) return
    const t = a.ctx.currentTime
    const speed = Math.abs(drive.car.speed)
    const throttle = drive.driving ? Math.max(0, Math.abs(readAxes(input.keys).z)) : 0
    // The paramotor: a small two-stroke that never changes gear.
    const note = fly.on ? engineNote(3 + fly.glide.power * 9, fly.glide.power) : engineNote(speed, throttle)
    // One small cylinder sings higher than a car.
    const spec = fleet.live.get(fleet.playerCarId ?? -1)?.spec
    const pitch = fly.on ? 2.1 : spec?.moto ? 1.5 : 1
    const motor = fly.on || (drive.driving && !spec?.bike)
    l.engineA.frequency.setTargetAtTime(note.hz * pitch, t, 0.05)
    l.engineB.frequency.setTargetAtTime((note.hz * pitch) / 2, t, 0.05)
    l.engineFilter.frequency.setTargetAtTime(note.cutoff, t, 0.08)
    l.engineGain.gain.setTargetAtTime(motor ? note.gain : 0, t, 0.12)

    l.roadFilter.frequency.setTargetAtTime(300 + speed * 22, t, 0.1)
    l.roadGain.gain.setTargetAtTime(fly.on ? Math.min(0.14, fly.glide.v * 0.009) : drive.driving ? Math.min(0.16, speed * (motor ? 0.008 : 0.005)) : 0, t, 0.1)

    // Tyres squeal while they slide or lock (dynamics.ts skid); wet tyres hiss instead.
    const squeal = drive.driving ? drive.fx.skid * (1 - weather.wet * 0.7) : 0
    l.squeal.frequency.setTargetAtTime(760 + squeal * 260 + Math.sin(t * 31) * 25, t, 0.03)
    l.squealGain.gain.setTargetAtTime(squeal * 0.09, t, 0.06)

    l.cityGain.gain.setTargetAtTime(0.11 - nightUniform.value * 0.05, t, 0.5)
    l.rainGain.gain.setTargetAtTime(weather.rain * 0.16, t, 0.8)
    let nearest = Infinity
    for (const v of fleet.live.values()) if (v.siren) nearest = Math.min(nearest, Math.hypot(v.x - playerRig.position.x, v.z - playerRig.position.z))
    l.siren.frequency.setTargetAtTime(720 + 480 * (0.5 + 0.5 * Math.sin(t * 2.4)), t, 0.03)
    l.sirenGain.gain.setTargetAtTime(Number.isFinite(nearest) ? falloff(nearest / 3) * 0.07 : 0, t, 0.2)
    const gust = Math.max(0, weather.wind - 4) / 10
    l.windFilter.frequency.setTargetAtTime(300 + Math.sin(t * 0.7) * 120 + Math.sin(t * 0.23) * 90 + gust * 300, t, 0.4)
    l.windGain.gain.setTargetAtTime(Math.min(0.12, gust * 0.1) * (0.7 + 0.3 * Math.sin(t * 0.5)), t, 0.6)
  })

  return null
}
