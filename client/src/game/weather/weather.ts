import { ROSARIO } from '../sun'

/**
 * Live weather over Rosario from Open-Meteo (free, no API key, CORS-enabled, CC-BY-4.0 data). Only the city's fixed
 * coordinates are sent; nothing about the player. Values glide towards each new reading so a change never pops.
 */
export interface WeatherSample {
  /** Cloud cover, 0…1. */
  readonly cloud: number
  /** Precipitation right now, mm/h. */
  readonly rainMm: number
  /** Precipitation over the last three hours, mm: puddles outlast the shower. */
  readonly recentMm: number
  /** Wind speed at 10 m, m/s, and the direction it blows FROM, degrees clockwise from north. */
  readonly wind: number
  readonly windFrom: number
  readonly temp: number
  /** WMO weather code. */
  readonly code: number
}

/** Street wetness for the ground shaders (0 dry … 1 soaked), updated once per frame. */
export const wetUniform = { value: 0 }

/** Shared, mutated in place; read it inside useFrame, never subscribe React to it. */
export const weather = {
  target: { cloud: 0.25, rainMm: 0, recentMm: 0, wind: 3, windFrom: 90, temp: 25, code: 1 } as WeatherSample,
  /** Smoothed values the renderer uses. */
  overcast: 0.2,
  rain: 0,
  wet: 0,
  wind: 3,
  windFrom: 90,
  /** Lightning flash, 0…1, decays every frame. */
  flash: 0,
  /** True once a real reading (or a debug override) arrived. */
  live: false,
}

const CODES: Record<number, string> = {
  0: 'Despejado', 1: 'Mayormente despejado', 2: 'Parcialmente nublado', 3: 'Nublado',
  45: 'Niebla', 48: 'Niebla con escarcha',
  51: 'Llovizna leve', 53: 'Llovizna', 55: 'Llovizna intensa', 56: 'Llovizna helada', 57: 'Llovizna helada',
  61: 'Lluvia leve', 63: 'Lluvia', 65: 'Lluvia fuerte', 66: 'Lluvia helada', 67: 'Lluvia helada',
  71: 'Nieve leve', 73: 'Nieve', 75: 'Nieve fuerte', 77: 'Granizo fino',
  80: 'Chaparrones', 81: 'Chaparrones', 82: 'Chaparrones fuertes',
  85: 'Nevadas', 86: 'Nevadas',
  95: 'Tormenta', 96: 'Tormenta con granizo', 99: 'Tormenta con granizo',
}

export function describeWeather(code: number): string {
  return CODES[code] ?? 'Variable'
}

export const isStorm = (code: number): boolean => code >= 95
const isFog = (code: number): boolean => code === 45 || code === 48
/** Codes that mean something falls from the sky, even when the gauge still reads 0 mm. */
const isWetCode = (code: number): boolean => (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95

/** 0…1 rain density for a precipitation rate: drizzle shows, 10 mm/h is a downpour. */
export function rainAmount(mmPerHour: number, code: number): number {
  const fromRate = Math.min(1, Math.sqrt(Math.max(0, mmPerHour) / 10))
  const fromCode = isWetCode(code) ? (isStorm(code) ? 0.7 : code % 10 === 5 || code === 82 ? 0.6 : 0.25) : 0
  return Math.max(fromRate, fromCode)
}

/** 0…1 wetness of the streets: wet while it rains, and for a while after a real shower. */
export function wetness(s: WeatherSample): number {
  return Math.min(1, Math.max(rainAmount(s.rainMm, s.code) * 2, s.recentMm / 2))
}

/** How grey the sky is, 0…1: cloud cover, made heavier by rain and fog. */
export function overcastAmount(s: WeatherSample): number {
  return Math.min(1, s.cloud ** 1.4 + rainAmount(s.rainMm, s.code) * 0.35 + (isFog(s.code) ? 0.4 : 0))
}

interface OpenMeteo {
  current?: {
    temperature_2m?: number
    precipitation?: number
    cloud_cover?: number
    wind_speed_10m?: number
    wind_direction_10m?: number
    weather_code?: number
  }
  hourly?: { precipitation?: (number | null)[] }
}

export function parseOpenMeteo(json: unknown): WeatherSample | null {
  const c = (json as OpenMeteo | null)?.current
  if (!c || typeof c.weather_code !== 'number') return null
  const past = (json as OpenMeteo).hourly?.precipitation ?? []
  return {
    cloud: Math.min(1, Math.max(0, (c.cloud_cover ?? 0) / 100)),
    rainMm: Math.max(0, c.precipitation ?? 0),
    recentMm: past.reduce<number>((sum, v) => sum + (v ?? 0), 0),
    wind: Math.max(0, c.wind_speed_10m ?? 0),
    windFrom: c.wind_direction_10m ?? 0,
    temp: c.temperature_2m ?? 20,
    code: c.weather_code,
  }
}

export const WEATHER_URL =
  'https://api.open-meteo.com/v1/forecast' +
  `?latitude=${ROSARIO.latitude.toFixed(2)}&longitude=${ROSARIO.longitude.toFixed(2)}` +
  '&current=temperature_2m,precipitation,cloud_cover,wind_speed_10m,wind_direction_10m,weather_code' +
  '&hourly=precipitation&past_hours=3&forecast_hours=0&wind_speed_unit=ms&timezone=UTC'

/** Debug override for screenshots and testing: `?clima=lluvia|tormenta|nublado|despejado|niebla`. */
export function debugWeather(search: string): WeatherSample | null {
  const k = new URLSearchParams(search).get('clima')
  const base = { recentMm: 0, wind: 4, windFrom: 120, temp: 22 }
  switch (k) {
    case 'despejado': return { ...base, cloud: 0, rainMm: 0, code: 0 }
    case 'nublado': return { ...base, cloud: 1, rainMm: 0, code: 3 }
    case 'niebla': return { ...base, cloud: 0.9, rainMm: 0, code: 45 }
    case 'lluvia': return { ...base, cloud: 1, rainMm: 4, recentMm: 6, code: 63 }
    case 'mojado': return { ...base, cloud: 0.6, rainMm: 0, recentMm: 4, code: 2 }
    case 'tormenta': return { ...base, cloud: 1, rainMm: 12, recentMm: 20, wind: 11, code: 95 }
    default: return null
  }
}

/** Fetches the reading now and every ten minutes. Returns a stop function. */
export function startWeatherFeed(): () => void {
  const forced = debugWeather(globalThis.location?.search ?? '')
  if (forced) {
    weather.target = forced
    snapWeather()
    return () => {}
  }
  let stopped = false
  const load = async (): Promise<void> => {
    try {
      const res = await fetch(WEATHER_URL)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const sample = parseOpenMeteo(await res.json())
      if (!sample || stopped) return
      const first = !weather.live
      weather.target = sample
      weather.live = true
      if (first) snapWeather()
    } catch (e) {
      console.warn('Clima de Rosario no disponible; sigue el último conocido', e)
    }
  }
  void load()
  const id = setInterval(() => void load(), 10 * 60_000)
  return () => {
    stopped = true
    clearInterval(id)
  }
}

/** Jumps straight to the target (first reading: the player should not watch the sky change on load). */
function snapWeather(): void {
  const s = weather.target
  weather.overcast = overcastAmount(s)
  weather.rain = rainAmount(s.rainMm, s.code)
  weather.wet = wetness(s)
  weather.wind = s.wind
  weather.windFrom = s.windFrom
  weather.live = true
}

let nextBolt = 6

/** Per-frame smoothing and lightning; `dt` in seconds. */
export function stepWeather(dt: number, random = Math.random): boolean {
  const s = weather.target
  const k = 1 - Math.exp(-dt / 20) // ~20 s glide between readings
  weather.overcast += (overcastAmount(s) - weather.overcast) * k
  weather.rain += (rainAmount(s.rainMm, s.code) - weather.rain) * k
  // Streets get wet quickly and dry slowly.
  const wet = wetness(s)
  weather.wet += (wet - weather.wet) * (wet > weather.wet ? k : 1 - Math.exp(-dt / 120))
  weather.wind += (s.wind - weather.wind) * k
  weather.windFrom = s.windFrom
  weather.flash = Math.max(0, weather.flash - dt * 4)
  if (!isStorm(s.code)) return false
  nextBolt -= dt
  if (nextBolt > 0) return false
  nextBolt = 5 + random() * 18
  weather.flash = 1
  return true
}
