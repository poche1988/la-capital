import { describe, expect, it } from 'vitest'
import { OFF, playable, STATIONS, turn } from './stations'
import { isApple, SILENCE } from './unlock'

describe('car radio', () => {
  it('only tunes secure addresses, so a page on https can play them', () => {
    expect(new Set(STATIONS.map((s) => s.id)).size).toBe(STATIONS.length)
    for (const s of STATIONS) {
      expect(s.urls.length).toBeGreaterThan(0)
      for (const u of s.urls) expect(u).toMatch(/^https:\/\//)
    }
  })
  it('goes round the dial both ways, with silence after the last station', () => {
    expect(turn(OFF - 1, 1)).toBe(OFF)
    expect(turn(OFF, 1)).toBe(0)
    expect(turn(0, -1)).toBe(OFF)
  })
  it('takes from the directory only what a browser can play', () => {
    const ok = { url_resolved: 'https://a/x.mp3', hls: 0, lastcheckok: 1 }
    expect(playable([ok, { ...ok, url_resolved: 'http://a/x.mp3' }, { ...ok, hls: 1 }, { ...ok, lastcheckok: 0 }, null, {}])).toEqual(['https://a/x.mp3'])
    expect(playable({ error: 1 })).toEqual([])
  })
})

describe('sound on phones', () => {
  it('knows an iPad that says it is a Mac', () => {
    expect(isApple('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true)
    expect(isApple('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false)
    expect(isApple('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 5)).toBe(true)
  })
  it('carries a valid silent file', () => {
    const b = atob(SILENCE.split(',')[1]!)
    expect(b.slice(0, 4)).toBe('RIFF')
    expect(b.slice(8, 12)).toBe('WAVE')
    expect(b.length).toBe(844)
  })
})
