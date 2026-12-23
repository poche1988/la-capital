import { buildingExtras, facadeDetails, generateBuildings, SIDEWALK_HEIGHT, type Building } from './buildings'
import { DEFAULT_LAYOUT, generateLayout, type Layout, type LayoutConfig } from './layout'
import {
  boulevardMedian,
  crosswalks,
  emptyPropSet,
  laneMarkings,
  mergeInto,
  plaza,
  roadSurfaces,
  sidewalk,
  streetFurniture,
} from './props'
import { streetLife } from './streetLife'
import { createRng, deriveSeed } from './rng'
import { column, type Box, type Vec3 } from './types'

export interface NeighborhoodData {
  readonly layout: Layout
  readonly buildings: readonly Building[]
  readonly spawn: Vec3
  /** Thin ground-level surfaces (roads, sidewalks, grass, markings). Receive shadows only. */
  readonly flats: readonly Box[]
  /** Solid shapes that cast shadows (building bodies, cornices, lamps, fountain...). */
  readonly solids: readonly Box[]
  readonly windows: readonly Box[]
  /** Pitched roofs (prism geometry). */
  readonly roofs: readonly Box[]
  readonly trunks: readonly Box[]
  readonly crowns: readonly Box[]
  readonly colliders: readonly Box[]
}

const CORNICE_COLOR = '#efe8da'

/** Pure and deterministic: the same seed always produces the same neighbourhood. */
export function generateNeighborhood(seed: number, config: LayoutConfig = DEFAULT_LAYOUT): NeighborhoodData {
  const layout = generateLayout(config)
  const props = emptyPropSet()
  const buildings: Building[] = []
  const windows: Box[] = []
  const roofs: Box[] = []

  props.flats.push(...roadSurfaces(layout), ...laneMarkings(layout), ...crosswalks(layout))
  mergeInto(props, boulevardMedian(layout))

  for (const block of layout.blocks) {
    const rng = createRng(deriveSeed(seed, block.col * 100 + block.row))
    const walk = sidewalk(block)
    props.flats.push(walk)
    props.colliders.push(walk)

    if (block.kind === 'plaza') {
      mergeInto(props, plaza(block, rng))
      continue
    }

    mergeInto(props, streetFurniture(block, rng))
    mergeInto(props, streetLife(block, createRng(deriveSeed(seed, 200000 + block.col * 100 + block.row))))
    for (const building of generateBuildings(block, rng)) {
      buildings.push(building)
      const body = column(building.cx, building.cz, building.w, building.d, SIDEWALK_HEIGHT, SIDEWALK_HEIGHT + building.h, building.color)
      props.solids.push(body)
      props.colliders.push(body)
      props.solids.push(
        column(building.cx, building.cz, building.w + 0.5, building.d + 0.5, SIDEWALK_HEIGHT + building.h, SIDEWALK_HEIGHT + building.h + 0.5, CORNICE_COLOR),
      )
      const extras = buildingExtras(building, SIDEWALK_HEIGHT, createRng(deriveSeed(seed, 100000 + buildings.length)))
      props.solids.push(...extras.solids)
      roofs.push(...extras.roofs)
      const details = facadeDetails(building, SIDEWALK_HEIGHT)
      windows.push(...details.windows, details.door)
    }
  }

  return {
    layout,
    buildings,
    spawn: [layout.boulevard.center + 10, 1.2, 0],
    flats: props.flats,
    solids: props.solids,
    windows,
    roofs,
    trunks: props.trunks,
    crowns: props.crowns,
    colliders: props.colliders,
  }
}
