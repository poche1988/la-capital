# Rosario map and streaming

The game covers Rosario between the Avenida de Circunvalación and the Paraná. The first full extract contains **2,438 chunks of 250 × 250 m**. The generator reported 25,954 buildings, 15,100 roads, 2,656 areas and 3,532 mapped trees. The world directory totals 10,872,266 bytes before HTTP compression. These counts precede procedural infill and vegetation. A fresh extract may differ as OpenStreetMap evolves.

## Play with the published data

The `main` branch contains the generator and client. The `gh-pages` branch contains the static game and [world data](https://github.com/poche1988/la-capital/tree/gh-pages/world). Vite selects the map source at startup or build time.

1. `VITE_WORLD_URL`, if set, points to a directory containing the index, overview and chunks. An external host must allow cross-origin reads.
2. If `client/public/world/index.json` exists, Vite serves the local world under the application's base path.
3. A fresh source checkout streams [the published map](https://poche1988.github.io/la-capital/world/index.json). Restart Vite after adding or removing a local map.

Press **M** or click the minimap to load the city overview. Drag to pan and use the wheel or **+ / −** to zoom. **Mi ubicación** centres on the player and **Ver ciudad** fits the entire city. Press **M** or **Esc** to close. If the index fails to load, retry or open `?map=demo` to play the procedural neighbourhood without map downloads.

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Keep `client/public/world/ATTRIBUTION.txt` and the in-game map credit with every release.

## Phase 1 procedural neighbourhood (client/src/game/world)
A pure, deterministic function `generateNeighborhood(seed, config)` (seeded mulberry32, per-block derived seeds) produces everything as `Box {position, scale, color}` lists:
- `layout.ts`: 4×3 grid of 70 m blocks, 14 m streets, a 34 m boulevard, a plaza block.
- `buildings.ts`: plots along each block perimeter facing the street, 4–8 floors by the boulevard and 1–4 elsewhere, windows and doors.
- `props.ts`: road surfaces, lane markings, crosswalks, sidewalks/kerbs, palm median, street trees, lamps, plaza.
Building ids are stable per seed (e.g. `b0-0-3`), the basis for persistent world objects later. Tests: `world.test.ts`.

## Rebuild the map locally

Run these commands from the repository root with Node 22.18+.

```sh
cd tools/worldgen
npm test
node src/build.ts rosario
```

The default output is `client/public/world/`. Use `node src/build.ts monumento --out cache/monumento` for a small test without replacing the city. The full preset starts with 56 tiles of 0.02°. The generator skips tiles outside the city plus a 250 m margin, spaces Overpass requests by at least 2.5 seconds and allows two in flight. Heavy tiles can split twice. Re-running the command reuses complete responses and subtiles in the ignored `tools/worldgen/cache/` directory.

The generator deduplicates features per layer and checks for a nonempty grid, El Coloso, Arroyito, motorways and Paraná water near the Monumento before writing the full extract. It writes `chunks/<cx>_<cz>.json` and `overview.json` before `index.json`, then removes obsolete chunk files. Publish the files from the same run together.

## Street directory and starting address

`cd tools/worldgen; node src/streets.ts` writes `client/public/world/streets.json` (about 1 MB, 400 kB compressed) from the built chunks plus OpenStreetMap street names and house numbers. Run it after rebuilding the map and **publish it with the rest of `world/`**: without it, the start screen cannot look up addresses. Each entry has the name (`n`), other names (`a`), roadway width (`w`), centrelines (`l`) and house numbers on the sidewalk (`h`, flat `[number, x, z]`, thinned to what interpolation cannot recover within 3 m). "Bis" numbers are left out.

The start screen (`ui/PlacePicker.tsx`) finds a street and number, a corner ("Córdoba y San Martín") or a street with `client/src/world/streets.ts`, and remembers the choice (`game/place.ts`). `clearOfBuildings` in `chunkStore.ts` moves the point towards the street if a footprint covers it. Choosing a place during a game reloads the page there. `cd tools/screens; node place.mjs` plays through it.

## Parks, water, trees and stadium pitches
- The generator also fetches `leisure=park|garden|pitch|recreation_ground`, `natural=water|wood`, `landuse=grass|forest|meadow` and tagged `natural=tree` nodes.
- Areas are clipped to each intersecting chunk. Trees belong to the chunk containing their coordinates.
- `index.json` stadium entries carry an optional `pitch` ring (nearest mapped pitch within 150 m). The client derives the pitch frame (centre, long axis, yaw) from it and builds the stadium maquette in that frame ("El Coloso" = Newell's ground, w462624889).
- Client renders areas as vertex-coloured triangulated polygons with a procedural grass texture, and trees as instanced cylinders, icosahedra and cones (OSM trees + deterministic scatter in parks/woods/grass, kept off roads).
- The client uses three stadium models. `useWorldIndex.ts` filters unrelated venues tagged as stadiums.

## Full city: Rosario inside the Circunvalación

- **Coordinates** (`client/src/world/geoProjection.ts`, imported by the worldgen too): origin (0,0,0) = Monumento Nacional a la Bandera (-32.947713, -60.630465); +x east, +z south; local equirectangular projection with the WGS84 metres-per-degree at -32.95° (110 908 m/° lat, 93 491 m/° lon). `latLonToWorld`, `worldToLatLon`, `worldToChunkCoords` ("chunk_x_z"), `CHUNK_SIZE = 250`.
- **Boundary** (`boundary.ts`) follows the outer envelope of the Avenida de Circunvalación (OSM `ref=RNA008`) with an 80 m margin. The generator clips the ring at the avenue's north and south ends and the extract limits on the river side. The index and overview share this outline. Building centres and trees must be inside it. A road needs at least one vertex inside.
- **Multipolygons** (`parseRelations`): the Paraná, lagoons and big parks are relations; outer member ways are stitched into rings, simplified to 2 m and **clipped to each chunk** (Sutherland–Hodgman), so a 40 km river becomes chunk-sized pieces (`id@cx_cz`). Inner rings (islands) are ignored for now.
- **Heights** (`client/src/world/urbanZone.ts`, shared): `height` tag, else `building:levels` × 3.2 m, else storeys from a density model: up to 14 storeys at the microcentro (Plaza 25 de Mayo) and along Bv. Oroño, falling to 1–2 storeys in the barrios.
- **Roads** are copied into every chunk within 40 m, so each chunk sees the streets around its edges.
- **Motorways** retain lighting, edge lines and white lane dividers. The client skips generated building frontage, sidewalks, benches, street trees and pedestrian routes on roads flagged `motorway`.
- **Overview** (`overview.json`): main roads, water and parks simplified to whole metres for the full-screen map (M), instead of loading every chunk.
- **Output size:** coordinates rounded to 10 cm.

## Block infill (client, `game/realWorld/infill.ts`)

OSM maps only part of Rosario's buildings. The missing footprints now come from Overture Maps (see [OVERTURE.md](OVERTURE.md)); chunks carrying an `overture` release get no procedural infill. Only chunks without Overture data (none in the current release) fall back to infill: each such chunk fills empty street frontage with lots of 1–3 × 8.66 m ("10 varas"), 14–30 m deep, flush with the sidewalk, skipping roads/sidewalks, mapped buildings, parks, water, stadium surroundings and anything outside the boundary. Deterministic (seeded by road id); a lot belongs to the chunk holding its centre. They use the same facade atlas, roofs and trimesh colliders as mapped buildings (kind `infill`).

## Ground heights and bridges

`relief.py` and `bridges.py` run after the map is built and write `client/public/relief/`. See [RELIEF.md](RELIEF.md).

## Streaming and memory

`RealWorld.tsx` checks the player's chunk every 500 ms. Low quality streams a 3×3 window, medium and high a 5×5 window. A worker pool builds meshes and building collider buffers per chunk. The client disposes of geometry on unload and shares materials. Map requests use `cache: 'no-store'`. The in-memory LRU retains up to 120 chunks and drops failed requests so a later visit can retry.
