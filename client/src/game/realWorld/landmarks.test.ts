/// <reference types="node" />
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildChunk } from './chunkBuild'
import { pointInRing } from './areas'
import { LANDMARKS, applyRules, cleared, landmarkTrees, landmarksIn } from './landmarkRules'
import data from './landmarks.json'
import type { ChunkData } from './types'

const WORLD = 'public/world/chunks/'
const chunkAt = (x: number, z: number): ChunkData => JSON.parse(readFileSync(`${WORLD}${Math.floor(x / 250)}_${Math.floor(z / 250)}.json`, 'utf8')) as ChunkData
const byId = (id: string) => LANDMARKS.find((l) => l.id === id)!
/** The map lives on gh-pages; a fresh checkout (CI) has none, so the cases that read it are skipped there. */
const mapped = it.skipIf(!existsSync(WORLD))
const place = (id: string) => ({ x: byId(id).x, z: byId(id).z })

describe('Landmarks', () => {
  it('has a model on disk for every entry, and unique ids', () => {
    expect(new Set(LANDMARKS.map((l) => l.id)).size).toBe(LANDMARKS.length)
    for (const l of LANDMARKS) expect(existsSync(`public/landmarks/${l.id}.glb`), l.id).toBe(true)
  })

  it('includes everything the city is known for, and neither stadium', () => {
    const ids = new Set(LANDMARKS.map((l) => l.id))
    for (const id of ['monumento', 'leones', 'catedral', 'boladenieve', 'fuentes', 'circulo', 'terminal', 'patio', 'norte', 'central', 'macro', 'espana', 'anfiteatro', 'castagnino', 'marc', 'derecho', 'puertonorte', 'plaza25', 'pringles', 'orono0', 'cordoba0']) expect(ids.has(id), id).toBe(true)
    expect(LANDMARKS.some((l) => /gigante|coloso|estadio/i.test(l.id + l.name))).toBe(false)
  })

  mapped('hides the generated buildings each model replaces, and only those', () => {
    const { x, z } = place('leones')
    const raw = chunkAt(x, z)
    const hidden = new Set(LANDMARKS.flatMap((l) => l.hide))
    const out = applyRules(raw)
    expect(raw.buildings.some((b) => byId('leones').hide.includes(b.id))).toBe(true)
    expect(out.buildings.some((b) => hidden.has(b.id))).toBe(false)
    expect(out.buildings.length).toBeGreaterThan(raw.buildings.length / 2)
  })

  mapped('takes generated lawns and trees off a square but keeps its paths for walkers', () => {
    const { x, z } = place('plaza25')
    const raw = chunkAt(x, z)
    const out = applyRules(raw)
    expect(cleared(x, z)).toBe(true)
    expect(out.trees.some((t) => cleared(t.x, t.z))).toBe(false)
    expect(out.areas.length).toBeLessThan(raw.areas.length)
    const kept = out.roads.filter((r) => r.hidden)
    expect(kept.length).toBeGreaterThan(0)
    for (const r of kept) expect(r.points).toEqual(raw.roads.find((o) => o.id === r.id)!.points)
  })

  mapped('never cuts or hides a street', () => {
    for (const id of ['plaza25', 'orono3', 'espana', 'terminal']) {
      const { x, z } = place(id)
      const raw = chunkAt(x, z)
      const streets = (c: ChunkData) => c.roads.filter((r) => ['primary', 'secondary', 'residential'].includes(r.kind))
      // A bridge splits its street in pieces: same street, same id before the ^.
      expect([...new Set(streets(applyRules(raw)).map((r) => r.id.split('^')[0]))]).toEqual(streets(raw).map((r) => r.id))
      expect(streets(applyRules(raw)).some((r) => r.hidden)).toBe(false)
    }
  })

  mapped('gives Bv. Oroño two one-way carriageways of 10 m', () => {
    const { x, z } = place('orono3')
    const lanes = applyRules(chunkAt(x, z)).roads.filter((r) => data.narrow.includes(r.id))
    expect(lanes.length).toBeGreaterThan(0)
    for (const r of lanes) expect(r).toMatchObject({ width: 10, oneWay: true })
  })

  mapped('lines the pedestrian streets with shops', () => {
    const { x, z } = place('cordoba1')
    const chunk = applyRules(chunkAt(x, z))
    expect(chunk.roads.some((r) => r.mall && r.hidden)).toBe(true)
    const drawn = { ...chunk, roads: chunk.roads.filter((r) => !r.hidden) }
    const shops = (roads: ChunkData['roads']) => buildChunk(drawn, { chunkSize: 250, exclusions: [], adjacentRoads: roads }).shops.length
    expect(shops(chunk.roads.filter((r) => !r.hidden || r.mall))).toBeGreaterThan(shops(drawn.roads) * 1.2)
  })

  mapped('plants no tree inside a building or on the asphalt', () => {
    const sample = LANDMARKS.filter((l) => l.trees.length > 0)
    for (const l of sample)
      for (let i = 0; i < l.trees.length; i += 4) {
        const [tx, tz] = [l.trees[i]!, l.trees[i + 1]!]
        const file = `${WORLD}${Math.floor(tx / 250)}_${Math.floor(tz / 250)}.json`
        if (!existsSync(file)) continue
        const chunk = applyRules(cache(file))
        expect(chunk.buildings.filter((b) => pointInRing(b.footprint, tx, tz)).map((b) => b.id), `${l.id} ${tx},${tz}`).toEqual([])
        for (const r of chunk.roads) {
          if (!['primary', 'secondary', 'residential'].includes(r.kind)) continue
          for (let k = 2; k < r.points.length; k += 2) {
            const [a, b, u, v] = r.points.slice(k - 2, k + 2) as [number, number, number, number]
            const t = Math.max(0, Math.min(1, ((tx - a) * (u - a) + (tz - b) * (v - b)) / ((u - a) ** 2 + (v - b) ** 2 || 1)))
            expect(Math.hypot(tx - a - (u - a) * t, tz - b - (v - b) * t), `${l.id} ${tx},${tz} on ${r.id}`).toBeGreaterThan(r.width / 2)
          }
        }
      }
  })

  it('streams with the sectors', () => {
    const { x, z } = place('catedral')
    const here = [{ cx: Math.floor(x / 250), cz: Math.floor(z / 250) }]
    expect(landmarksIn(here).map((l) => l.id)).toContain('catedral')
    expect(landmarksIn(here).map((l) => l.id)).not.toContain('terminal')
    expect(landmarkTrees(here).length).toBeLessThan(landmarkTrees(LANDMARKS.map((l) => ({ cx: Math.floor(l.x / 250), cz: Math.floor(l.z / 250) }))).length)
  })
})

const files = new Map<string, ChunkData>()
function cache(file: string): ChunkData {
  let c = files.get(file)
  if (!c) files.set(file, (c = JSON.parse(readFileSync(file, 'utf8')) as ChunkData))
  return c
}
