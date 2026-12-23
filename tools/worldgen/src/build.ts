/**
 * Downloads OpenStreetMap data (ODbL, (c) OpenStreetMap contributors) for a bounding box, converts it to game space and
 * writes 250 m chunk files for the client.
 *
 *   node src/build.ts rosario              whole city inside the Avenida de Circunvalación, closed by the Paraná
 *   node src/build.ts <preset|s,w,n,e>...  [--out <dir>] [--tile <degrees>] [--clip]
 *
 * Requests are tiled, cached on disk (tools/worldgen/cache) and spaced out to be kind to the free Overpass service.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { boundToExtract, envelope, insideBoundary, type Boundary } from './boundary.ts'
import { CHUNK_SIZE, chunkWorld, type Chunk } from './chunks.ts'
import { clipRing, pointInRing, round1, simplify } from './geom.ts'
import { parseOsm, parseRelations, type OsmElement, type ParsedWorld } from './osm.ts'
import { ORIGIN, project } from './project.ts'
import { bboxText, downloadPairs, quadrants, tilePlan, type Box } from './tiles.ts'

const here = dirname(fileURLToPath(import.meta.url))
const CACHE_DIR = resolve(here, '../cache')
const DEFAULT_OUT = resolve(here, '../../../client/public/world')
/** Any public Overpass instance works; override with OVERPASS_URL to spread load across mirrors. */
const ENDPOINT = process.env['OVERPASS_URL'] ?? 'https://overpass-api.de/api/interpreter'
const DELAY_MS = 2500

// One start gate shared by the two download slots, including retries and sub-tiles.
let nextRequest = 0
async function waitForSlot(): Promise<void> {
  const now = Date.now()
  const start = Math.max(now, nextRequest)
  nextRequest = start + DELAY_MS
  if (start > now) await new Promise((r) => setTimeout(r, start - now))
}

/** Approximate areas (south, west, north, east). Verify against the landmarks the build reports. */
const PRESETS: Record<string, Box> = {
  newells: [-32.966, -60.672, -32.95, -60.652],
  central: [-32.922, -60.683, -32.906, -60.665],
  centro: [-32.955, -60.645, -32.94, -60.625],
  /** Monumento a la Bandera + Parque Nacional a la Bandera + Av. Belgrano: a quick test area. */
  monumento: [-32.956, -60.64, -32.94, -60.62],
  /** The Circunvalación spans lat -33.017..-32.873, lon -60.725..-60.617; east of it is the Paraná. */
  rosario: [-33.025, -60.735, -32.865, -60.6],
}

function tiles([s, w, n, e]: Box, size: number): Box[] {
  const out: Box[] = []
  for (let lat = s; lat < n - 1e-9; lat += size) {
    for (let lon = w; lon < e - 1e-9; lon += size) out.push([lat, lon, Math.min(lat + size, n), Math.min(lon + size, e)])
  }
  return out
}

const cacheFile = (query: string): string => join(CACHE_DIR, `${createHash('sha1').update(query).digest('hex').slice(0, 16)}.json`)

/** Runs an Overpass query once; the answer is cached on disk by the query's hash. */
async function overpass(query: string, attempts = 6): Promise<OsmElement[]> {
  const file = cacheFile(query)
  if (existsSync(file)) return (JSON.parse(readFileSync(file, 'utf8')) as { elements: OsmElement[] }).elements
  for (let attempt = 1; attempt <= attempts; attempt++) {
    await waitForSlot()
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      signal: AbortSignal.timeout(195_000),
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'la-capital-worldgen/0.1' },
      body: `data=${encodeURIComponent(query)}`,
    }).catch((e: unknown) => {
      console.warn(`  network error: ${String(e)}`)
      return null
    })
    if (res?.ok) {
      const text = await res.text().catch(() => '')
      // Only cache a complete JSON answer: mirrors sometimes return an HTML error page or a JSON "remark" (timeout).
      let parsed: { elements?: OsmElement[]; remark?: string } | null = null
      try {
        parsed = JSON.parse(text) as { elements?: OsmElement[]; remark?: string }
      } catch {
        parsed = null
      }
      if (Array.isArray(parsed?.elements) && !/error|timed out/i.test(parsed.remark ?? '')) {
        mkdirSync(CACHE_DIR, { recursive: true })
        writeFileSync(file, text)
        return parsed.elements
      }
      console.warn(`  bad answer (${parsed?.remark ?? text.slice(0, 80).replace(/\s+/g, ' ')}), retry ${attempt}`)
    } else {
      console.warn(`  HTTP ${res?.status ?? '-'}, retry ${attempt}`)
      if (res?.status === 429) {
        const retry = Number(res.headers.get('retry-after'))
        nextRequest = Math.max(nextRequest, Date.now() + (Number.isFinite(retry) && retry > 0 ? retry : 30) * 1000)
      }
    }
    if (attempt < attempts) await new Promise((r) => setTimeout(r, 8000 * attempt))
  }
  throw new Error('Overpass failed')
}

function tileQuery(box: Box): string {
  const b = bboxText(box)
  return `[out:json][timeout:180];(way["building"](${b});way["highway"](${b});way["leisure"="stadium"](${b});way["leisure"~"^(park|garden|pitch|recreation_ground)$"](${b});way["natural"~"^(water|wood)$"](${b});way["waterway"="riverbank"](${b});way["landuse"~"^(grass|forest|meadow)$"](${b});node["natural"="tree"](${b}););out body;>;out skel qt;`
}

/** A tile the server keeps failing on (too heavy) is split into four smaller ones, up to two levels deep. */
async function fetchTileAdaptive(box: Box, depth = 0): Promise<OsmElement[]> {
  try {
    return await overpass(tileQuery(box), depth < 2 ? 3 : 6)
  } catch (err) {
    if (depth >= 2) throw err
    console.warn(`  splitting ${bboxText(box)}`)
    const parts: OsmElement[] = []
    for (const q of quadrants(box)) parts.push(...(await fetchTileAdaptive(q, depth + 1)))
    return parts
  }
}

/** Multipolygon water and parks (the Paraná, lagoons, big parks) with full geometry. */
function fetchRelations(box: Box): Promise<OsmElement[]> {
  const b = bboxText(box)
  return overpass(
    `[out:json][timeout:180];(relation["type"="multipolygon"]["natural"="water"](${b});relation["type"="multipolygon"]["waterway"="riverbank"](${b});relation["type"="multipolygon"]["leisure"~"^(park|garden)$"](${b});relation["type"="multipolygon"]["landuse"~"^(grass|forest)$"](${b}););out body geom;`,
  )
}

/** The Avenida de Circunvalación 25 de Mayo (RNA008) as polylines in game space. */
async function fetchCircunvalacion(box: Box): Promise<number[][]> {
  const b = bboxText(box)
  const els = (await overpass(`[out:json][timeout:90];way["highway"]["ref"="RNA008"](${b});out body geom;`)) as unknown as {
    geometry?: { lat: number; lon: number }[]
  }[]
  return els.map((w) => (w.geometry ?? []).flatMap((p) => project(p)))
}

function mean(values: readonly number[], offset: number): number {
  let sum = 0
  let n = 0
  for (let i = offset; i < values.length; i += 2) [sum, n] = [sum + (values[i] ?? 0), n + 1]
  return sum / n
}

function merge(parts: ParsedWorld[]): ParsedWorld {
  // The same OSM way can be both a building and a stadium. Deduplicate within each layer.
  const keep = <T extends { id: string }>(items: T[]): T[] => {
    const seen = new Set<string>()
    return items.filter((i) => (seen.has(i.id) ? false : (seen.add(i.id), true)))
  }
  return {
    buildings: keep(parts.flatMap((p) => p.buildings)),
    roads: keep(parts.flatMap((p) => p.roads)),
    landmarks: keep(parts.flatMap((p) => p.landmarks)),
    areas: keep(parts.flatMap((p) => p.areas)),
    trees: keep(parts.flatMap((p) => p.trees)),
  }
}

/** Keeps what lies inside the city boundary; roads are kept whole if any vertex is inside. Areas are clipped later. */
function clip(world: ParsedWorld, b: Boundary): ParsedWorld {
  const anyInside = (pts: readonly number[]): boolean => {
    for (let i = 0; i + 1 < pts.length; i += 2) if (insideBoundary(b, pts[i] ?? 0, pts[i + 1] ?? 0)) return true
    return false
  }
  return {
    buildings: world.buildings.filter((x) => insideBoundary(b, mean(x.footprint, 0), mean(x.footprint, 1))),
    roads: world.roads.filter((r) => anyInside(r.points)),
    landmarks: world.landmarks.filter((l) => anyInside(l.footprint)),
    areas: world.areas,
    trees: world.trees.filter((t) => insideBoundary(b, t.x, t.z)),
  }
}

function chunkInside(c: Chunk, b: Boundary): boolean {
  const [x, z] = [c.cx * CHUNK_SIZE, c.cz * CHUNK_SIZE]
  return [
    [x, z],
    [x + CHUNK_SIZE, z],
    [x, z + CHUNK_SIZE],
    [x + CHUNK_SIZE, z + CHUNK_SIZE],
    [x + CHUNK_SIZE / 2, z + CHUNK_SIZE / 2],
  ].some(([px, pz]) => insideBoundary(b, px ?? 0, pz ?? 0))
}

/** Index entry for a stadium; includes the mapped football pitch (if any within 150 m) so the client can orient it. */
function stadiumEntry(l: ParsedWorld['landmarks'][number], areas: ParsedWorld['areas']) {
  const x = Math.round(mean(l.footprint, 0))
  const z = Math.round(mean(l.footprint, 1))
  let pitch: number[] | undefined
  let best = 150
  for (const a of areas) {
    if (a.kind !== 'pitch') continue
    const d = Math.hypot(mean(a.ring, 0) - x, mean(a.ring, 1) - z)
    if (d < best) [pitch, best] = [a.ring.map((v) => Math.round(v * 10) / 10), d]
  }
  return { id: l.id, name: l.name, x, z, ...(pitch ? { pitch } : {}) }
}

/** Compact chunk JSON: coordinates rounded to 10 cm. */
function compact(c: Chunk): object {
  return {
    id: c.id,
    cx: c.cx,
    cz: c.cz,
    buildings: c.buildings.map((b) => ({ ...b, footprint: round1(b.footprint) })),
    roads: c.roads.map((r) => ({ ...r, points: round1(r.points) })),
    landmarks: c.landmarks.map((l) => ({ ...l, footprint: round1(l.footprint) })),
    areas: c.areas.map((a) => ({ ...a, ring: round1(a.ring) })),
    trees: c.trees.map((t) => ({ id: t.id, x: Math.round(t.x * 10) / 10, z: Math.round(t.z * 10) / 10 })),
  }
}

/** Light whole-city layer for the full-screen map: main roads, water, parks and the boundary, simplified, whole metres. */
function overview(world: ParsedWorld, boundary: Boundary | null): object {
  const ints = (v: readonly number[]): number[] => v.map((n) => Math.round(n))
  return {
    boundary: boundary ? boundary.ring : null,
    roads: world.roads
      .filter((r) => r.kind === 'primary' || r.kind === 'secondary' || r.kind === 'residential')
      .map((r) => ({ k: r.kind[0], p: ints(simplify(r.points, 4)) })),
    water: world.areas.filter((a) => a.kind === 'water').map((a) => ints(simplify(a.ring, 10))),
    parks: world.areas.filter((a) => a.kind === 'park' || a.kind === 'wood' || a.kind === 'grass').map((a) => ints(simplify(a.ring, 6))),
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  const valueOf = (flag: string): string | undefined => {
    const i = args.indexOf(flag)
    return i >= 0 ? args[i + 1] : undefined
  }
  const targets = args.filter((a, i) => !a.startsWith('--') && !['--out', '--tile'].includes(args[i - 1] ?? ''))
  if (targets.length === 0) throw new Error(`Give presets (${Object.keys(PRESETS).join(', ')}) and/or south,west,north,east`)
  const out = resolve(valueOf('--out') ?? DEFAULT_OUT)
  const whole = targets.includes('rosario')
  const tileSize = Number(valueOf('--tile') ?? (whole ? 0.02 : 0.01))
  if (!Number.isFinite(tileSize) || tileSize <= 0) throw new Error('Invalid tile size')
  const boxes = targets.map((t) => PRESETS[t] ?? (t.split(',').map(Number) as Box))
  if (boxes.some((box) => box.length !== 4 || box.some((v) => !Number.isFinite(v)))) throw new Error('Bad bounding box')

  const grid = boxes.flatMap((box) => tiles(box, tileSize))
  if (args.includes('--reverse')) grid.reverse()
  console.log(`${grid.length} tile(s) of ${tileSize}° for ${targets.join(' + ')}`)
  let boundary: Boundary | null = null
  if (whole || args.includes('--clip')) {
    const lines = await fetchCircunvalacion(PRESETS.rosario!)
    const extent = envelope(lines, project({ lat: -32.95, lon: -60.668 }))
    const [s, w, n, e] = PRESETS.rosario!
    boundary = boundToExtract(extent, project({ lat: s, lon: w }), project({ lat: n, lon: e }))
    console.log(`  clipping to the Circunvalación (${lines.length} ways)`)
  }
  // Keep a full chunk of overlap beyond the outline for roads and cross-border features.
  const relevant = ([s, w, n, e]: Box): boolean => {
    if (!boundary) return true
    const [x0, z1] = project({ lat: s, lon: w })
    const [x1, z0] = project({ lat: n, lon: e })
    return clipRing(boundary.ring, x0 - CHUNK_SIZE, z0 - CHUNK_SIZE, x1 + CHUNK_SIZE, z1 + CHUNK_SIZE).length > 0
  }
  const pending = grid.filter(relevant).flatMap((box) => tilePlan(box, (b) => existsSync(cacheFile(tileQuery(b))))).filter((t) => relevant(t.box))
  const jobs: (() => Promise<ParsedWorld>)[] = boxes.map((box) => async () => {
    console.log(`  multipolygons ${bboxText(box)}`)
    return { buildings: [], roads: [], landmarks: [], trees: [], areas: parseRelations(await fetchRelations(box)) }
  })
  for (const [i, { box, depth }] of pending.entries()) jobs.push(async () => {
    console.log(`  tile ${i + 1}/${pending.length} ${bboxText(box)}`)
    return parseOsm(await fetchTileAdaptive(box, depth))
  })
  const parts = await downloadPairs(jobs, (run) => run())
  const merged = merge(parts)
  const world = boundary ? clip(merged, boundary) : merged
  const chunks = [...chunkWorld(world).values()].filter((c) => !boundary || chunkInside(c, boundary))

  if (!chunks.length) throw new Error('No chunks generated, previous world kept')
  if (whole) {
    if (!world.landmarks.some((l) => l.id === 'w462624889')) throw new Error('Missing El Coloso')
    if (!world.landmarks.some((l) => l.id === 'w73878564')) throw new Error('Missing Arroyito stadium')
    if (!chunks.some((c) => c.cx === 2 && c.cz === 0 && c.areas.some((a) => a.kind === 'water' && pointInRing(a.ring, 600, 1)))) {
      throw new Error('Missing Paraná at the Monumento')
    }
    if (!world.roads.some((r) => r.motorway)) throw new Error('Missing motorways')
  }

  // Publish the index only after writing all the new chunks. Remove obsolete chunk files last.
  const dir = join(out, 'chunks')
  mkdirSync(dir, { recursive: true })
  const stale = new Set(readdirSync(dir).filter((name) => /^-?\d+_-?\d+\.json$/.test(name)))
  const index: { id: string; cx: number; cz: number; buildings: number; roads: number }[] = []
  for (const c of chunks) {
    writeFileSync(join(dir, `${c.id}.json`), JSON.stringify(compact(c)))
    stale.delete(`${c.id}.json`)
    index.push({ id: c.id, cx: c.cx, cz: c.cz, buildings: c.buildings.length, roads: c.roads.length })
  }
  writeFileSync(join(out, 'overview.json'), JSON.stringify(overview(world, boundary)))
  writeFileSync(
    join(out, 'index.json'),
    JSON.stringify({
      chunkSize: CHUNK_SIZE,
      origin: ORIGIN,
      chunks: index,
      stadiums: world.landmarks.map((l) => stadiumEntry(l, world.areas)),
      ...(boundary ? { boundary: boundary.ring } : {}),
    }),
  )
  writeFileSync(join(out, 'ATTRIBUTION.txt'), 'Map data (c) OpenStreetMap contributors, available under the Open Database Licence (ODbL): https://www.openstreetmap.org/copyright\n')
  for (const f of stale) rmSync(join(dir, f))
  console.log(`${world.buildings.length} buildings, ${world.roads.length} roads, ${world.areas.length} areas, ${world.trees.length} trees, ${chunks.length} chunks -> ${out}`)
  for (const l of world.landmarks) console.log(`  stadium: "${l.name}" (${l.id})`)
}

await main()
