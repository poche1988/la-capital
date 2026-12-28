/** Shapes of the JSON files written by tools/worldgen (client/public/world). Keep in sync with tools/worldgen/src. */

export interface ChunkBuilding {
  readonly id: string
  /** Flat [x0, z0, x1, z1, ...] in metres, open ring. */
  readonly footprint: readonly number[]
  readonly height: number
  readonly kind: string
  /** 'ov': footprint from Overture Maps (absent: OpenStreetMap). */
  readonly src?: 'ov'
  /** 1: the height is an estimate (no height or floor count in the source data). */
  readonly est?: 1
}

export type RoadKind = 'primary' | 'secondary' | 'residential' | 'service' | 'footway'

export interface ChunkRoad {
  readonly id: string
  readonly kind: RoadKind
  readonly width: number
  /** Flat [x0, z0, x1, z1, ...]. */
  readonly points: readonly number[]
  /** Motorway/trunk (e.g. the Circunvalación): no sidewalks and no building frontage. */
  readonly motorway?: boolean
  /** Walked but not drawn: a landmark brings its own paving there. */
  readonly hidden?: boolean
  /** Pedestrian shopping street: the buildings along it have shops, as on an avenue. */
  readonly mall?: boolean
  /** One-way carriageway: dashed lanes, no double centre line. */
  readonly oneWay?: boolean
  /** Traffic goes the way the points are listed (motorways and their ramps). */
  readonly forward?: boolean
  /** On a bridge or its ramps: height over the ground of each point. Drawn by Bridges.tsx. */
  readonly heights?: readonly number[]
}

/** 'dirt': trodden earth of the settlements (villaHouses.ts), not in the map files. */
export type AreaKind = 'dirt' | 'park' | 'grass' | 'wood' | 'water' | 'pitch'

export interface ChunkArea {
  readonly id: string
  readonly kind: AreaKind
  /** Open ring, flat [x0, z0, ...]. */
  readonly ring: readonly number[]
  readonly name?: string
}

export interface ChunkTree {
  readonly id: string
  readonly x: number
  readonly z: number
}

export interface ChunkData {
  readonly id: string
  readonly cx: number
  readonly cz: number
  readonly buildings: readonly ChunkBuilding[]
  readonly roads: readonly ChunkRoad[]
  readonly areas: readonly ChunkArea[]
  readonly trees: readonly ChunkTree[]
  /** Overture Maps release merged into this chunk; real footprints cover it, so no procedural infill is added. */
  readonly overture?: string
}

export interface StadiumInfo {
  readonly id: string
  readonly name: string
  readonly x: number
  readonly z: number
  /** Mapped football pitch ring [x0,z0,...] if OSM has one. */
  readonly pitch?: readonly number[]
}

export interface WorldIndex {
  readonly chunkSize: number
  readonly chunks: readonly { readonly id: string; readonly cx: number; readonly cz: number }[]
  readonly stadiums: readonly StadiumInfo[]
  /** Monumento a la Bandera (lat/lon of world 0,0). */
  readonly origin?: { readonly lat: number; readonly lon: number }
  /** Playable city outline (inside the Circunvalación, closed by the Paraná), flat [x, z, ...]. */
  readonly boundary?: readonly number[]
}
