/**
 * Sound on phones and tablets. Safari only lets a page make noise from a finished gesture (touchend or click: a
 * pointerdown does not count), suspends the context when a call or another app takes the speaker, and silences Web Audio
 * with the ring switch unless the page says that it plays media.
 */
export const GESTURES = ['touchend', 'pointerup', 'click', 'keydown'] as const

/** 0.1 s of silence, looped: for iOS versions without `navigator.audioSession`, media playing makes the page a player. */
function silence(): string {
  const n = 800
  const b = new Uint8Array(44 + n).fill(128)
  const v = new DataView(b.buffer)
  const text = (at: number, s: string): void => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  v.setUint32(4, 36 + n, true)
  text(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, 1, true)
  v.setUint32(24, 8000, true)
  v.setUint32(28, 8000, true)
  v.setUint16(32, 1, true)
  v.setUint16(34, 8, true)
  text(36, 'data')
  v.setUint32(40, n, true)
  let s = ''
  for (const x of b) s += String.fromCharCode(x)
  return `data:audio/wav;base64,${btoa(s)}`
}
export const SILENCE = typeof btoa === 'function' ? silence() : ''

export const isApple = (agent: string, touchPoints: number): boolean => /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && touchPoints > 1)

let keeper: HTMLAudioElement | null = null
/** Call inside a gesture. */
export function becomePlayer(): void {
  const nav = globalThis.navigator as (Navigator & { audioSession?: { type: string } }) | undefined
  if (!nav) return
  if (nav.audioSession) {
    nav.audioSession.type = 'playback'
    return
  }
  if (!isApple(nav.userAgent, nav.maxTouchPoints ?? 0)) return
  if (!keeper) {
    keeper = new Audio(SILENCE)
    keeper.loop = true
    keeper.setAttribute('playsinline', '')
  }
  if (keeper.paused) void keeper.play().catch(() => undefined)
}
