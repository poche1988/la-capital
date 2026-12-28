import data from './venues.json'

/** Bars and food places of the city on their real walls (tools/worldgen/venues.mjs). */
export type VenueKind = 'r' | 'b' | 'c' | 'i' | 'f'
export interface Front {
  /** Middle of the front on the wall, and where it looks. */
  readonly x: number
  readonly z: number
  readonly yaw: number
  readonly width: number
  /** Pavement before the kerb. */
  readonly pavement: number
  /** Of the building, up to 9 m. */
  readonly height: number
}
export interface Venue {
  readonly id: number
  readonly name: string
  readonly kind: VenueKind
  readonly fronts: readonly Front[]
}
export const VENUES: readonly Venue[] = (data as unknown as [string, VenueKind, ...number[][]][]).map(([name, kind, ...f], id) => ({
  id,
  name,
  kind,
  fronts: f.map(([x, z, yaw, width, pavement, height]) => ({ x: x!, z: z!, yaw: yaw!, width: width!, pavement: pavement!, height: height! })),
}))

export interface Style {
  readonly wall: string
  readonly sign: string
  readonly ink: string
  /** Two colours, for a striped awning; the same twice for a plain one; none for no awning. */
  readonly awning?: readonly [string, string]
  readonly extra?: 'guitar' | 'filete' | 'crush'
}
/** Fronts with something of their own that is written about or known. Colours of the chains, without their logos. */
const KNOWN: readonly (readonly [RegExp, Style])[] = [
  [/rock ?& ?feller/i, { wall: '#1c1a1b', sign: '#141213', ink: '#f2b632', awning: ['#8e1b1b', '#8e1b1b'], extra: 'guitar' }],
  [/^el cairo/i, { wall: '#2e2019', sign: '#241812', ink: '#e8c37a', awning: ['#6d1f22', '#6d1f22'] }],
  [/^bar blanco/i, { wall: '#efeae0', sign: '#183a63', ink: '#f6d77a', extra: 'filete' }],
  [/^el rosarino/i, { wall: '#d9c39a', sign: '#e8731a', ink: '#ffffff', extra: 'crush' }],
  [/mcdonald/i, { wall: '#3a3d3b', sign: '#a81d1a', ink: '#ffc72c' }],
  [/burger king/i, { wall: '#e9dcc3', sign: '#5a2413', ink: '#f7a31b' }],
  [/mostaza/i, { wall: '#26211f', sign: '#c8201d', ink: '#ffcf21' }],
  [/grido/i, { wall: '#e8f1f8', sign: '#1f4fa3', ink: '#ffffff', awning: ['#1f4fa3', '#ffffff'] }],
  [/bajo cero/i, { wall: '#eaf3f7', sign: '#1d6fb0', ink: '#ffffff' }],
  [/havanna/i, { wall: '#efe5cc', sign: '#f2c21a', ink: '#1f3d7a' }],
  [/freddo/i, { wall: '#efe7da', sign: '#4a2a1a', ink: '#f3e4c4' }],
  [/yomo|smart|esther/i, { wall: '#f6f0ea', sign: '#d8326b', ink: '#ffffff', awning: ['#d8326b', '#ffffff'] }],
  [/sunderland|wembley|buena medida|resorte|^el riel|gorostarzu|^el le[oó]n|comedor balcarce|la marina|piccolo|ancla|junior$/i, { wall: '#4a2c1b', sign: '#2f1b10', ink: '#f0d79a' }],
  [/chopp|munich/i, { wall: '#4d2f18', sign: '#1d3c26', ink: '#f3d06a', awning: ['#1d3c26', '#1d3c26'] }],
]
const PLAIN: Readonly<Record<VenueKind, readonly Style[]>> = {
  r: [
    { wall: '#6f2a20', sign: '#efe3c8', ink: '#6f2a20', awning: ['#6f2a20', '#efe3c8'] },
    { wall: '#e9dfca', sign: '#24402f', ink: '#f4e7c4', awning: ['#24402f', '#24402f'] },
    { wall: '#2b2b2c', sign: '#1c1c1d', ink: '#f2ede2' },
    { wall: '#b9835a', sign: '#3b2417', ink: '#f6d99a', awning: ['#c98b2f', '#f1e6cf'] },
    { wall: '#dcd3c2', sign: '#8f1f1f', ink: '#fff3d8', awning: ['#8f1f1f', '#8f1f1f'] },
  ],
  b: [
    { wall: '#1f2326', sign: '#141719', ink: '#ffb84a' },
    { wall: '#3c2519', sign: '#22140d', ink: '#f3cf87' },
    { wall: '#17303a', sign: '#0f2028', ink: '#7fe3e0' },
    { wall: '#4b1c2b', sign: '#2a0f18', ink: '#ff9fb6' },
    { wall: '#8a5a3b', sign: '#1d1a18', ink: '#ffffff', awning: ['#1d1a18', '#1d1a18'] },
  ],
  c: [
    { wall: '#e8dcc6', sign: '#5a3a24', ink: '#f7e8c8', awning: ['#5a3a24', '#e8dcc6'] },
    { wall: '#d6e0da', sign: '#2d5a50', ink: '#ffffff', awning: ['#2d5a50', '#2d5a50'] },
    { wall: '#f0e9e0', sign: '#f0e9e0', ink: '#33251c', awning: ['#b1483a', '#f0e9e0'] },
  ],
  i: [
    { wall: '#fbf3f0', sign: '#e0577a', ink: '#ffffff', awning: ['#f3a9bd', '#ffffff'] },
    { wall: '#eef6f4', sign: '#2f9c94', ink: '#ffffff', awning: ['#2f9c94', '#ffffff'] },
  ],
  f: [
    { wall: '#f0e7d4', sign: '#c4301f', ink: '#ffe9a6', awning: ['#c4301f', '#f0e7d4'] },
    { wall: '#2a2a2a', sign: '#f0a81c', ink: '#231a10' },
    { wall: '#dfe6e2', sign: '#23603c', ink: '#ffffff', awning: ['#23603c', '#ffffff'] },
  ],
}
export function styleOf(v: Pick<Venue, 'name' | 'kind'>): Style {
  const known = KNOWN.find(([re]) => re.test(v.name))
  if (known) return known[1]
  let h = 7
  for (const c of v.name) h = (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0
  return PLAIN[v.kind][h % PLAIN[v.kind].length]!
}

const CELL = 60
const cells = new Map<string, Front[]>()
for (const v of VENUES)
  for (const f of v.fronts) {
    const key = `${Math.floor(f.x / CELL)}_${Math.floor(f.z / CELL)}`
    cells.set(key, [...(cells.get(key) ?? []), f])
  }
/** Whether a stretch of wall is behind one of these fronts: it keeps its own shop windows and doors out of the way. */
export function behindFront(x: number, z: number, nx: number, nz: number): boolean {
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const f of cells.get(`${Math.floor(x / CELL) + i}_${Math.floor(z / CELL) + j}`) ?? []) {
        const [s, c, dx, dz] = [Math.sin(f.yaw), Math.cos(f.yaw), x - f.x, z - f.z]
        if (s * nx + c * nz > 0.95 && Math.abs(dx * s + dz * c) < 0.4 && Math.abs(dx * c - dz * s) < f.width / 2 + 1.2) return true
      }
  return false
}
