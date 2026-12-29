import { existsSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CHATS, doppler, FX, LOOPS, pickTake, placed, VOICES } from './bank'
import { shout } from './voices'

const e = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 }
describe('where a sound is', () => {
  it('fades with distance and goes to the side it is on', () => {
    expect(placed({ x: 0, z: -1 }, 24, e).gain).toBe(1)
    expect(placed({ x: 0, z: -30 }, 24, e).gain).toBeLessThan(0.25)
    // At yaw 0 the camera looks towards -z and has +x on its right.
    expect(placed({ x: 20, z: 0 }, 24, e).pan).toBeGreaterThan(0.5)
    expect(placed({ x: -20, z: 0 }, 24, e).pan).toBeLessThan(-0.5)
    expect(placed({ x: 20, z: 0 }, 24, { ...e, yaw: Math.PI }).pan).toBeLessThan(-0.5)
  })
  it('sounds higher coming and lower going', () => {
    expect(doppler({ x: 0, z: -50 }, 0, 20, e)).toBeGreaterThan(1.05)
    expect(doppler({ x: 0, z: -50 }, 0, -20, e)).toBeLessThan(0.95)
  })
})

describe('the recordings', () => {
  it('has every sound and every voice it lists', () => {
    for (const takes of Object.values(FX)) for (const [start, seconds] of takes) expect(start >= 0 && seconds > 0.02).toBe(true)
    for (const [start, seconds] of Object.values(LOOPS)) expect(start >= 0 && seconds > 0.3).toBe(true)
    const files = new Set(readdirSync('public/audio/voz'))
    let lines = 0
    for (const [group, list] of Object.entries(VOICES)) for (let i = 0; i < list.length; i++, lines++) expect(files.has(`${group}${i}.mp3`), `${group}${i}`).toBe(true)
    CHATS.forEach((_, i) => expect(files.has(`chat${i}.mp3`), `chat${i}`).toBe(true))
    expect(files.size).toBe(lines + CHATS.length)
    expect(existsSync('public/audio/fx.mp3') && existsSync('public/audio/loops.mp3')).toBe(true)
  })
  it('does not repeat a take twice in a row', () => {
    let before = -1
    for (let i = 0; i < 50; i++) {
      const n = pickTake('test', 4)
      expect(n).not.toBe(before)
      before = n
    }
  })
  it('says nothing without sound, and does not break', () => {
    expect(shout('crash', { x: 0, z: 0 }, 1, { now: 1 })).toBe(false)
  })
})
