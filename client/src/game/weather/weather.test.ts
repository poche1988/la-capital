import { describe, expect, it } from 'vitest'
import { debugWeather, describeWeather, overcastAmount, parseOpenMeteo, rainAmount, stepWeather, weather, wetness } from './weather'

const reading = {
  current: { temperature_2m: 21.4, precipitation: 2.5, cloud_cover: 96, wind_speed_10m: 6.2, wind_direction_10m: 140, weather_code: 63 },
  hourly: { precipitation: [0.4, 1.1, null] },
}

describe('Rosario weather', () => {
  it('parses an Open-Meteo reading', () => {
    const s = parseOpenMeteo(reading)!
    expect(s.cloud).toBeCloseTo(0.96)
    expect(s.rainMm).toBe(2.5)
    expect(s.recentMm).toBeCloseTo(1.5)
    expect(s.wind).toBe(6.2)
    expect(s.code).toBe(63)
    expect(parseOpenMeteo({})).toBeNull()
    expect(parseOpenMeteo(null)).toBeNull()
  })

  it('a clear sky is dry and bright; rain greys it and wets the streets', () => {
    const clear = debugWeather('?clima=despejado')!
    expect(overcastAmount(clear)).toBe(0)
    expect(rainAmount(clear.rainMm, clear.code)).toBe(0)
    expect(wetness(clear)).toBe(0)
    const rain = parseOpenMeteo(reading)!
    expect(overcastAmount(rain)).toBeGreaterThan(0.9)
    expect(rainAmount(rain.rainMm, rain.code)).toBeGreaterThan(0.4)
    expect(wetness(rain)).toBe(1)
  })

  it('streets stay wet after a shower has stopped', () => {
    const after = debugWeather('?clima=mojado')!
    expect(rainAmount(after.rainMm, after.code)).toBe(0)
    expect(wetness(after)).toBe(1)
  })

  it('rain shows even when the gauge reads 0 mm but the code says drizzle', () => {
    expect(rainAmount(0, 51)).toBeGreaterThan(0)
    expect(rainAmount(30, 65)).toBe(1)
  })

  it('names the weather in Spanish', () => {
    expect(describeWeather(0)).toBe('Despejado')
    expect(describeWeather(95)).toBe('Tormenta')
    expect(describeWeather(1234)).toBe('Variable')
  })

  it('glides towards a new reading and strikes lightning only in storms', () => {
    weather.target = debugWeather('?clima=despejado')!
    weather.overcast = 0
    expect(stepWeather(30)).toBe(false)
    weather.target = debugWeather('?clima=tormenta')!
    stepWeather(1)
    expect(weather.overcast).toBeGreaterThan(0)
    expect(weather.overcast).toBeLessThan(1)
    let bolts = 0
    for (let i = 0; i < 600; i++) if (stepWeather(0.1, () => 0.5)) bolts++
    expect(bolts).toBeGreaterThan(2)
    expect(weather.flash).toBeLessThanOrEqual(1)
  })
})
