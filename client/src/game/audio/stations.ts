/** Stations heard in Rosario, by their public live streams. `find` looks a new address up if they stop answering. */
export interface Station {
  readonly id: string
  readonly name: string
  readonly dial: string
  readonly about: string
  readonly urls: readonly string[]
  readonly find: string
}
export const STATIONS: readonly Station[] = [
  { id: 'cadena3', name: 'Cadena 3 Rosario', dial: 'FM 97.9', about: 'Noticias y fútbol', urls: ['https://playerservices.streamtheworld.com/api/livestream-redirect/c3rosario.mp3', 'https://liveradio.mediainbox.net/radio3.mp3'], find: 'Cadena 3 Rosario' },
  { id: 'lt8', name: 'LT8 Radio Rosario', dial: 'AM 830', about: 'Fútbol y actualidad', urls: ['https://stream.lt8.com.ar:8443/lt8radio.mp3'], find: 'LT8' },
  { id: 'lt3', name: 'LT3', dial: 'AM 680', about: 'La radio de los barrios', urls: ['https://playerservices.streamtheworld.com/api/livestream-redirect/LT3AAC.aac'], find: 'LT3 AM 680' },
  { id: 'radio2', name: 'Radio 2', dial: 'AM 1230', about: 'Noticias y deportes', urls: ['https://streaming320tb.locucionar.com/proxy/radio2?mp=/stream'], find: 'Radio 2 AM 1230' },
  { id: 'lared', name: 'La Red Rosario', dial: 'FM 98.3', about: 'Todo deporte', urls: ['https://stream.lt8.com.ar:8443/laredrosario.mp3', 'https://playerservices.streamtheworld.com/api/livestream-redirect/LA_RED_AM910AAC.aac'], find: 'La Red Rosario' },
  { id: 'nacional', name: 'Nacional Rosario', dial: 'AM 1300', about: 'Radio pública', urls: ['https://sa.mp3.icecast.magma.edge-access.net/sc_rad5'], find: 'Nacional Rosario' },
  { id: 'delsiglo', name: 'Del Siglo', dial: 'FM 99.5', about: 'Música y clásicos', urls: ['https://stream.lt8.com.ar:8443/delsiglo995.mp3'], find: 'Del Siglo' },
  { id: 'boing', name: 'Boing', dial: 'FM 97.3', about: 'Música', urls: ['https://streaming.redboing.com/radio/8000/radio.aac'], find: 'Boing' },
  { id: 'rio', name: 'Río', dial: 'FM 96.9', about: 'Música', urls: ['https://streaming.redboing.com/radio/8070/radio.mp3'], find: 'Rio FM 96.9 Rosario' },
  { id: 'metropolitana', name: 'Metropolitana', dial: 'FM 103.7', about: 'Música', urls: ['https://https.nvradios.com/listen/metropolitana/radio.mp3'], find: 'Metropolitana 103.7' },
]
/** One further stop on the dial is silence, as in any car. */
export const OFF = STATIONS.length
export const turn = (at: number, by: number): number => (((at + by) % (OFF + 1)) + OFF + 1) % (OFF + 1)

/** Addresses the open directory radio-browser.info knows for a station: secure ones that a browser can play. */
export function playable(rows: unknown): string[] {
  if (!Array.isArray(rows)) return []
  return rows
    .filter((r): r is { url_resolved: string; hls?: number; lastcheckok?: number } => !!r && typeof (r as { url_resolved?: unknown }).url_resolved === 'string')
    .filter((r) => r.url_resolved.startsWith('https://') && !r.hls && r.lastcheckok !== 0)
    .map((r) => r.url_resolved)
}
