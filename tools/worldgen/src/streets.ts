/**
 * Street directory for the start screen: every named street of a built world with its line and house numbers.
 *
 *   node src/streets.ts [world dir]      writes <world>/streets.json (default client/public/world)
 *
 * Names and house numbers come from OpenStreetMap (ODbL); the lines come from the chunks, so places always match the map.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { alongNumbers, KERB, type Street } from '../../../client/src/world/streets.ts'
import { project } from './project.ts'

export interface NamedWay {
  readonly id: number
  readonly tags: Readonly<Record<string, string>>
}
export interface AddressPoint {
  readonly lat?: number
  readonly lon?: number
  readonly center?: { readonly lat: number; readonly lon: number }
  readonly tags: Readonly<Record<string, string>>
}
export interface Line {
  readonly id: string
  readonly kind: string
  readonly width: number
  readonly points: readonly number[]
  readonly motorway?: boolean
}

/** An address this far from its own street belongs to a namesake in the next town, or is mistyped. */
const MAX_OFF_STREET = 60
/** A number is left out if its neighbours already place it this precisely (metres). */
const TOLERANCE = 3

const nearestOn = (lines: readonly Line[], x: number, z: number): { x: number; z: number; d: number; width: number } => {
  let best = { x, z, d: Infinity, width: 0 }
  for (const { points: p, width } of lines)
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [ax, az, bx, bz] = [p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!]
      const l = (bx - ax) ** 2 + (bz - az) ** 2
      const t = l ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l)) : 0
      const [qx, qz] = [ax + (bx - ax) * t, az + (bz - az) * t]
      const d = Math.hypot(x - qx, z - qz)
      if (d < best.d) best = { x: qx, z: qz, d, width }
    }
  return best
}

/** Drops the numbers that interpolation between the kept ones already gives (one side of the street at a time). */
function thin(numbers: readonly (readonly [number, number, number])[]): number[] {
  const out: [number, number, number][] = []
  for (const parity of [0, 1]) {
    const side = numbers.filter((n) => n[0] % 2 === parity)
    let from = 0
    side.forEach((n, i) => {
      const next = side[i + 1]
      if (i > 0 && next) {
        const ends = [side[from]!, next].flat()
        const fits = side.slice(from + 1, i + 1).every((m) => {
          const at = alongNumbers(ends, m[0])
          return at !== null && Math.hypot(at.x - m[1], at.z - m[2]) <= TOLERANCE
        })
        if (fits) return
      }
      out.push([...n])
      from = i
    })
  }
  return out.sort((a, b) => a[0] - b[0]).flat()
}

export function buildStreets(ways: readonly NamedWay[], addresses: readonly AddressPoint[], roads: ReadonlyMap<string, Line>): Street[] {
  const named = new Map<string, { lines: Line[]; alts: Set<string>; numbers: Map<number, [number, number, number]> }>()
  for (const { id, tags } of ways) {
    const road = roads.get('w' + id)
    const name = tags['name']
    // Nobody lives on the ring road, a cycle lane or a park path.
    if (!road || !name || road.motorway || (road.kind === 'footway' && tags['highway'] !== 'pedestrian')) continue
    const s = named.get(name) ?? { lines: [], alts: new Set<string>(), numbers: new Map() }
    named.set(name, s)
    s.lines.push(road)
    for (const k of ['short_name', 'alt_name', 'loc_name']) for (const a of tags[k]?.split(';') ?? []) if (a.trim() && a.trim() !== name) s.alts.add(a.trim())
  }
  for (const a of addresses) {
    const s = named.get(a.tags['addr:street'] ?? '')
    const text = a.tags['addr:housenumber'] ?? ''
    const number = parseInt(text, 10)
    const at = a.center ?? a
    // "bis" numbers run the other way from the start of the street.
    if (!s || !(number > 0) || number > 20000 || /bis/i.test(text) || at.lat === undefined || at.lon === undefined || s.numbers.has(number)) continue
    const [x, z] = project({ lat: at.lat, lon: at.lon })
    const on = nearestOn(s.lines, x, z)
    if (on.d > MAX_OFF_STREET) continue
    const out = on.d > 0.5 ? (on.width / 2 + KERB) / on.d : 0
    s.numbers.set(number, [number, Math.round(on.x + (x - on.x) * out), Math.round(on.z + (z - on.z) * out)])
  }
  return [...named].sort(([a], [b]) => a.localeCompare(b, 'es')).map(([name, s]) => ({
    n: name,
    ...(s.alts.size ? { a: [...s.alts] } : {}),
    w: Math.max(...s.lines.map((l) => l.width)),
    l: s.lines.map((l) => l.points.map(Math.round)),
    h: thin([...s.numbers.values()].sort((a, b) => a[0] - b[0])),
  }))
}

const here = dirname(fileURLToPath(import.meta.url))
const BOX = '-33.025,-60.735,-32.865,-60.6'

async function overpass<T>(query: string): Promise<T[]> {
  const cache = resolve(here, '../cache')
  const file = join(cache, `${createHash('sha1').update(query).digest('hex').slice(0, 16)}.json`)
  if (!existsSync(file)) {
    const res = await fetch(process.env['OVERPASS_URL'] ?? 'https://overpass-api.de/api/interpreter', {
      method: 'POST',
      signal: AbortSignal.timeout(195_000),
      headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'la-capital-worldgen/0.1' },
      body: `data=${encodeURIComponent(query)}`,
    })
    const text = await res.text()
    const answer = res.ok ? (JSON.parse(text) as { elements?: unknown[]; remark?: string }) : null
    if (!answer?.elements?.length || answer.remark) throw new Error(`Overpass: HTTP ${res.status} ${answer?.remark ?? ''}`)
    mkdirSync(cache, { recursive: true })
    writeFileSync(file, text)
  }
  return (JSON.parse(readFileSync(file, 'utf8')) as { elements: T[] }).elements
}

async function main(): Promise<void> {
  const world = resolve(process.argv[2] ?? resolve(here, '../../../client/public/world'))
  const ways = await overpass<NamedWay>(`[out:json][timeout:180];way[highway][name](${BOX});out tags qt;`)
  const addresses = await overpass<AddressPoint>(`[out:json][timeout:180];nwr["addr:housenumber"]["addr:street"](${BOX});out center tags qt;`)
  const roads = new Map<string, Line>()
  for (const f of readdirSync(join(world, 'chunks'))) for (const r of (JSON.parse(readFileSync(join(world, 'chunks', f), 'utf8')) as { roads: Line[] }).roads) roads.set(r.id, r)
  const streets = buildStreets(ways, addresses, roads)
  if (streets.length < 100) throw new Error(`Only ${streets.length} streets: wrong world folder?`)
  const text = JSON.stringify(streets)
  writeFileSync(join(world, 'streets.json'), text)
  console.log(`${streets.length} streets, ${streets.filter((s) => s.h.length).length} with house numbers, ${Math.round(text.length / 1024)} kB`)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
