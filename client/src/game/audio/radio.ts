import { create } from 'zustand'
import { isMuted } from './sfx'
import { OFF, playable, STATIONS, turn } from './stations'
import { SILENCE } from './unlock'

/**
 * The car radio: real stations, live. The stream goes from the station straight to a media element, so nothing is
 * recorded or passed on, and it only plays while the player sits in a vehicle.
 */
const KEY = 'la-capital.radio'
const DIRECTORY = 'https://de1.api.radio-browser.info/json/stations/search?countrycode=AR&hidebroken=true&limit=6&name='
const LOUD = 0.8
/** Seconds of silence after which the next address is tried. */
const PATIENCE = 9

const stored = (): number => {
  try {
    const i = STATIONS.findIndex((s) => s.id === globalThis.localStorage?.getItem(KEY))
    return i >= 0 ? i : globalThis.localStorage?.getItem(KEY) === 'off' ? OFF : 0
  } catch {
    return 0
  }
}
export type Signal = 'off' | 'tuning' | 'live' | 'lost'
export const useRadio = create<{ at: number; signal: Signal; aboard: boolean }>(() => ({ at: stored(), signal: 'off', aboard: false }))

let el: HTMLAudioElement | null = null
let attempt = 0
let patience = 0

/** Call inside a gesture: Safari then lets this element change stations later on without another one. */
export function readyRadio(): void {
  if (el || typeof Audio === 'undefined') return
  el = new Audio()
  el.setAttribute('playsinline', '')
  el.preload = 'none'
  el.src = SILENCE
  void el.play().catch(() => undefined)
}

function silent(): void {
  attempt++
  globalThis.clearTimeout(patience)
  if (!el) return
  el.onplaying = el.onerror = null
  el.pause()
  // Dropping the address closes the connection: a paused live stream would keep downloading.
  el.removeAttribute('src')
  el.load()
}

function tune(): void {
  silent()
  const { at, aboard } = useRadio.getState()
  const s = STATIONS[at]
  if (!s || !aboard || isMuted()) {
    useRadio.setState({ signal: 'off' })
    return
  }
  readyRadio()
  const mine = attempt
  const radio = el
  if (!radio) return
  const queue = [...s.urls]
  let asked = false
  useRadio.setState({ signal: 'tuning' })
  const next = async (): Promise<void> => {
    globalThis.clearTimeout(patience)
    if (mine !== attempt) return
    if (!queue.length && !asked) {
      asked = true
      try {
        const known = playable(await (await fetch(DIRECTORY + encodeURIComponent(s.find))).json())
        queue.push(...known.filter((u) => !s.urls.includes(u)))
      } catch {
        // No directory either.
      }
      if (mine !== attempt) return
    }
    const url = queue.shift()
    if (!url) {
      useRadio.setState({ signal: 'lost' })
      return
    }
    radio.onplaying = () => {
      if (mine !== attempt) return
      globalThis.clearTimeout(patience)
      useRadio.setState({ signal: 'live' })
    }
    radio.onerror = () => void next()
    radio.src = url
    radio.volume = LOUD
    patience = globalThis.setTimeout(() => void next(), PATIENCE * 1000) as unknown as number
    radio.play().catch((e: unknown) => {
      // Changing station interrupts the play before it: not an error of this one.
      if (mine === attempt && (e as Error).name === 'NotAllowedError') useRadio.setState({ signal: 'lost' })
    })
  }
  void next()
}

export function changeStation(by: number): void {
  const at = turn(useRadio.getState().at, by)
  try {
    globalThis.localStorage?.setItem(KEY, STATIONS[at]?.id ?? 'off')
  } catch {
    // The choice just is not remembered.
  }
  useRadio.setState({ at })
  tune()
}

/** Turned down while somebody talks to the player: 1 is as loud as usual. */
export function radioUnder(k: number): void {
  if (el && useRadio.getState().signal === 'live' && Math.abs(el.volume - LOUD * k) > 0.01) el.volume = LOUD * k
}

let quiet = false
/** Once per frame: acts only when somebody gets in or out, or the sound is switched on or off. */
export function radioFor(aboard: boolean): void {
  if (aboard === useRadio.getState().aboard && quiet === isMuted()) return
  quiet = isMuted()
  useRadio.setState({ aboard })
  tune()
}
