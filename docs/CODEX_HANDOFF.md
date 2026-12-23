# Handoff prompt for Codex — La Capital

> **Historical handoff from 2026-12-23.** The original small extract and pending download in §11 have been superseded. The full city now spans 2,438 chunks. The [public repository](https://github.com/poche1988/la-capital) uses `main` for source and `gh-pages` for the game and world. A fresh checkout streams the published map at runtime. See [WORLD_GENERATION.md](WORLD_GENERATION.md) and [PERFORMANCE.md](PERFORMANCE.md) for current behaviour. Start the client on [localhost:5180](http://localhost:5180).

---

You are taking over **La Capital**, a browser-based 3D open-world game set in the real city of **Rosario, Argentina**. The goal is a **low-budget "Vice City" of Rosario**: walk and drive a faithful, streamed Rosario (the real OpenStreetMap city between the Paraná river and the Avenida de Circunvalación), with a warm golden-hour / humid-neon-night look, Argentine football-culture flavour, free to play in the browser. It is built with zero paid assets and almost no running cost.

Repository: `c:\Dev\La Capital` (git, branch `main`, remote `origin`). Read `AGENTS.md` first (project rules; identical to `CLAUDE.md`, which also has Spanish sections), then `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, `docs/WORLD_GENERATION.md`, `docs/VISUAL_UPGRADE.md`, `docs/PERFORMANCE.md`, and every file you are about to change.

**Language:** the user writes in Spanish (Rioplatense). Answer in Spanish. Write code, comments, docs and commit messages in English, and in-game UI text in Spanish.

## 1. Non-negotiable rules

- **Budget.**
  - Do not buy assets, services, subscriptions or infrastructure, or add any recurring cost, without the user's explicit approval.
  - Third-party assets must have an allow-listed licence: CC0-1.0, MIT, Apache-2.0 or CC-BY-4.0. Register each one in `assets/manifest.json` and `docs/ASSET_LICENSES.md`, and pass `npm run assets:validate` (from `client/`).
  - Download assets at development time and serve them ourselves. Never hotlink at runtime.
  - Do not scrape kenney.nl: its pages declare `noai` and a text-and-data-mining (TDM) reservation. If a Kenney or Quaternius model is wanted, ask the user to download it, then integrate it.
- **Money.**
  - Mercado Pago is sandbox only.
  - The virtual currency can never be redeemed for money.
  - No gambling, no loot boxes, no paid randomness, no pay-to-win.
- **Branding.**
  - No real club crests or logos.
  - The factions are fictional: **La Fiebre** (red/black, inspired by Newell's Old Boys) and **Los Guerreros** (blue/yellow, inspired by Rosario Central).
  - Two exceptions were explicitly requested by the user and are already in the game, both on El Coloso: the fascia text `CLUB LA LEPRA · ESTADIO EL COLOSO` on La Visera, and `1974 / 10 / LIONEL MESSI` on the north stand.
  - Ask before adding any other real name or brand. Shop and brand signs must be invented.
- **Server authority.** The server is authoritative for economy, movement, paint and missions. Never trust the client for damage, money or teleports.
- **Verify before you claim.**
  - After every significant change, run build + tests + lint, and check visuals with screenshots.
  - Say plainly what is unverified.
  - Headless screenshots run on software rendering (SwiftShader, 0–1 fps), so never report fps from them. Real-GPU fps has **never** been measured; ask the user to measure it.
- **Docs.** Keep `docs/*.md`, `README.md`, `AGENTS.md` and `CLAUDE.md` in sync. Edit both `AGENTS.md` and `CLAUDE.md` the same way.
- **Windows environment.**
  - PowerShell plus Git Bash; use absolute paths.
  - Python is not installed, so write scripts in Node (v26).
  - The file system is case-insensitive: never create two files whose names differ only by case.
- **Processes.** Stop only processes you started, by PID. Check for an existing La Capital server on port 5180 before starting another.
- **NuGet** is restricted to nuget.org by `server/nuget.config`.
- **OpenStreetMap.**
  - Keep the ODbL attribution (`client/public/world/ATTRIBUTION.txt`, the full-map caption).
  - Overpass etiquette: generic User-Agent `la-capital-worldgen/0.1`, on-disk cache, at least 2.5 s between requests, at most 2 concurrent requests.
  - Never send the user's personal data to external services.
- **Population and tone.**
  - NPCs: 80 % ordinary citizens and 20 % fans (barras), split between the factions and concentrated near their stadium.
  - The game is about rivalry and territory (painting, banners), not graphic violence.

## 2. Stack and commands

- **client/**
  - Stack: Vite 8, React 19, TypeScript 7 strict, three 0.187, @react-three/fiber 9, drei 10, @react-three/rapier 2, @react-three/postprocessing 3, zustand 5, vitest 5, oxlint.
  - Commands: `npm run dev` (http://localhost:5180), `npx tsc -b`, `npm test`, `npm run lint` (warnings are tolerated, errors are not), `npm run build`, `npm run assets:validate`.
- **server/**
  - ASP.NET Core modular monolith with Clean Architecture (Domain ← Application ← Infrastructure/Api), targeting net11.0 for now and to be pinned to .NET 10 LTS later.
  - EF Core + PostgreSQL (`docker compose up -d db`), Serilog, a `/health` endpoint, one `Player` entity and an initial migration.
  - There is **no SignalR hub, no auth and no game logic yet**.
  - Commands: `dotnet build`, `dotnet test`.
- **tools/worldgen/**
  - Offline OSM → chunk pipeline: Node TypeScript with native type stripping, tests via `node --test`.
  - Run `node src/build.ts rosario` for the whole city (Overpass, cached in `tools/worldgen/cache/`, git-ignored). The `monumento` preset is a quick test area.
- **tools/screens/** — Playwright visual checks: `npm install`, then `node shot.mjs <outDir> '[[x,z,yaw,pitch,dist],...]' --hour 19 [--wait 12] [--quality medium] [--spawn] [--map] [--native]`, with the dev server running.
- **tools/assets/** — the asset-manifest validator.
- **MCP** — `.mcp.json` and `.codex/config.toml` declare `playwright` (`@playwright/mcp`) and `blender` (`uvx blender-mcp`). Blender MCP also needs uv, Blender and its add-on, none of which are installed.
- **CI** — `.github/workflows/ci.yml`.

## 3. World and coordinates

- **Origin and axes.**
  - (0,0,0) is the **Monumento Nacional a la Bandera** (-32.947713, -60.630465). +x is east and +z is south (north = -z); units are metres.
  - `client/src/world/geoProjection.ts` holds the WGS84 metres-per-degree at -32.95°: `latLonToWorld`, `worldToLatLon`, `worldToChunkCoords` → `"chunk_x_z"`, and `CHUNK_SIZE = 250`.
  - The world generator imports this file and `client/src/world/urbanZone.ts` directly (`.ts` import paths), so keep both pure and import-free apart from each other.
- **Data files.**
  - Chunks: `client/public/world/chunks/<cx>_<cz>.json`.
  - `index.json`: `{chunkSize, origin, chunks[{id,cx,cz,buildings,roads}], stadiums[{id,name,x,z,pitch?}], boundary}`.
  - `overview.json`: `{boundary, roads[{k,p}], water[], parks[]}` in whole metres, used by the full map (M).
- **Chunk format.** `ChunkData = {id, cx, cz, buildings[{id, footprint (flat open ring), height, kind}], roads[{id, kind: primary|secondary|residential|service|footway, width, motorway?, points (flat)}], areas[{id, kind: park|grass|wood|water|pitch, ring, name?}], trees[{id,x,z}], landmarks}`.
  - Areas are pre-clipped per chunk, with ids `id@cx_cz`. The Paraná and lagoons come from multipolygons, using outer rings only (islands are not cut out yet).
  - Roads are copied into every chunk within 40 m of them.
- **Boundary.** The playable city is everything inside the Avenida de Circunvalación (OSM `ref=RNA008`), open on the river side and cut at the avenue's north and south ends (`tools/worldgen/src/boundary.ts`).
- **Building heights.** `height` tag, else `building:levels` × 3.2 m, else the density model in `urbanZone.ts` (towers at the microcentro and along Bv. Oroño, 1–2 storeys in the barrios).
- **Conventions.**
  - Forward = (sin yaw, cos yaw); models face +z; increasing yaw turns left.
  - The orbit camera sits at focus + (sin yaw·cos p, sin p, cos yaw·cos p)·dist.
- **Stadiums** come from `index.json`:
  - El Coloso = Estadio Marcelo Bielsa (`w462624889`, Newell's-inspired, La Fiebre).
  - Gigante de Arroyito (`w73878564`, Los Guerreros).
  - Jorge Newbery (`w80117689`).
  - On-screen names come from `displayName` in `stadiums.ts`.

## 4. What exists in the client

- **Streaming** (`client/src/game/realWorld/`).
  - `RealWorld.tsx` keeps a 3×3 window on low quality and a 5×5 window on medium and high. It checks every 0.5 s and sets React state only when the set of chunks changes.
  - Chunk meshes are built in a **Web Worker pool**: `chunkBuild.ts` (pure, tested) → `chunkWorker.ts` → `chunkBuilder.ts`. Buffers are transferred, and geometries are disposed when the chunk unloads.
  - Each chunk has one fixed `TrimeshCollider` for its buildings. The visual ground is a plane. A Rapier half-space provides contact at y = 0.
  - `chunkStore.ts` handles fetching, an LRU cache of 120 chunks, and `overview.json`.
- **Buildings.**
  - OSM footprints plus **procedural infill** (`infill.ts`): lots of 1–3 × 8.66 m, flush with the sidewalk, on empty street frontage. Infill is deterministic, and each lot belongs to the chunk that contains its centre. It is needed because OSM maps only a fraction of Rosario's buildings.
  - Facades (`facades.ts`, `facadeMesh.ts`, `facadeAtlas.ts`) come from a canvas atlas with 8 styles × 4 bay types (door/shop/window/balcony), cut into 3.5 m bays × storeys, with a tint per building.
  - Night windows: an emissive glass mask plus an `onBeforeCompile` patch light random windows using a per-bay `flat` attribute `aBay` and the shared `nightUniform`.
  - Roofs use triplanar brick (`mesh.ts`).
- **Streets.**
  - Road ribbons use triplanar asphalt, with 2.4 m sidewalks and markings (dashed centre line, double yellow, edge lines).
  - Ground ribbons force their normals up and use `side = 2`, because their winding is inconsistent.
  - polygonOffset stack: land -1, sidewalk -2, asphalt -3, paint -5, lamp light pools -6.
- **Dressing.**
  - `streetFurniture.ts`: lamps every 30 m on alternating sides, shade trees every 17 m, and benches, all instanced through `game/world/Instances.tsx`.
  - Lamp heads and additive light pools follow the night factor through the `nightGlows` registry.
  - `trees.ts` fills parks with trees.
- **Water.** `water.ts` is one shared standard material whose wave normals are computed in world space from `timeUniform`. Water sits at y ≈ 0.025, above the single ground plane; it is not sunk to -0.5 m.
- **Time of day.**
  - `game/timeOfDay.ts` holds the keyframes; the pure function `skyAt(hour)` is tested.
  - Presets: Mañana 9, Mediodía 13, **Atardecer en el Paraná 19 (default)**, Noche 23. T cycles the presets; Y runs the clock (24 h ≈ 12 min).
  - `Atmosphere.tsx` mutates the sun, the hemisphere light, `FogExp2` and the Sky uniforms every frame. The Sky box follows the camera.
  - `Effects.tsx`: N8AO (high quality only), Bloom, HueSaturation, BrightnessContrast, Vignette, ACES tone mapping, and SMAA (high only).
- **Player.**
  - A kinematic capsule with the Rapier character controller and manual gravity (Physics gravity is 0).
  - A procedural articulated avatar (half red / half black kit) driven by a tested locomotion state machine.
  - The follow camera does a raycast to avoid walls.
- **Vehicles** (`game/vehicle/`).
  - `dynamics.ts` is a kinematic bicycle model, **not** a raycast-suspension vehicle.
  - `DrivableCar.tsx`: E enters within 3.6 m and exits below 5 m/s; W/S throttle, A/D steer; chase camera.
  - `TrafficCar.tsx` drives back and forth along one road polyline. `CarModel.tsx` is a procedural extruded body.
  - Only one parked car and one traffic car exist, both near the spawn.
- **NPCs.** `game/npc/population.ts` is the spawn plan (80/20, tested). `RealCrowd.tsx` handles crowds around the stadiums and along roads.
- **UI.** HUD (fps / draw calls / triangles, quality selector, car prompts). The minimap rotates with the camera, and M opens the full map.
- **Dev hook (DEV only).** `window.__lc = { playerRig, cameraRig, locomotionDebug, timeOfDay }`.
- **Spawn and demo.** The player spawns on the street about 90 m south of El Coloso (`App.tsx`). `?map=demo` loads the old Phase 1 procedural neighbourhood (`game/world/`).
- **Performance rules** (also in `AGENTS.md`):
  - Never cause React or zustand re-renders from inside `useFrame`; mutate refs and uniforms instead.
  - Instance repeated props.
  - Run heavy generation in workers.

## 5. El Coloso: protect it

El Coloso is a hand-built model of Newell's stadium that the user reviewed in detail and with many explicit requirements. It lives in `coloso.ts`, `cornerDoor.ts`, `stadiums.ts` and `surround.ts`, and is pinned by `coloso.test.ts` and `exits.test.ts`. Its features:

- the pitch runs north–south;
- the lower ring has progressive, connected corners;
- four corner doors with open leaves and walkable exits (wedge-following 2 m slice colliders);
- black/red colour split per stand;
- three tall tiers, with stepped upper silhouettes and a step count set per stand;
- La Visera roof over the west stand, with the "LA LEPRA" fascia and a line of VIP boxes at pitch level;
- `1974 / 10 / LIONEL MESSI` lettering on the north stand;
- a ring of trees and palms around the stadium.

OSM buildings and infill are excluded around it (`stadiumExclusions`). Do not restyle or "simplify" it without asking. Any change must keep its tests green and be checked with screenshots. Every dimension is an estimate, and the user offered photos of each stand if needed.

## 6. Verified vs not verified

- **Verified** (unit tests and headless screenshots):
  - chunk streaming with the worker;
  - infill and facades at dusk;
  - lit windows at night;
  - lamp light pools at night;
  - time-of-day presets;
  - roads, markings and sidewalks;
  - the El Coloso tests;
  - the car model rendering;
  - the projection and boundary maths;
  - the worldgen tests.
- **Not verified:**
  - fps on a real GPU;
  - driving feel and enter/exit in a real browser (headless input is too slow);
  - real-GPU performance while driving along the river at dusk and at night.

## 7. Known issues and tech debt

- Infill and sidewalks skip motorways such as the Circunvalación. Small infill overlaps are possible at chunk borders.
- Paraná islands (inner rings) are drawn as water. There is no shoreline foam, and the costanera is not modelled.
- Trees, street furniture and areas are rebuilt on the main thread for **all** loaded chunks whenever the chunk set changes. Move them into the per-chunk worker build.
- No LOD or impostors: beyond the current chunk window the city is just fog. A Vice City vista needs a cheap far skyline.
- The per-chunk trimesh contains every building triangle. Per-building cuboid colliders would be cheaper.
- Keep the generated world on `gh-pages` and out of the source branch. Preserve the existing map and attribution when refreshing just the client.
- Vehicles are kinematic: no suspension, no drift, no car-vs-car collisions. Traffic is a single car.
- The avatar is built from primitives, and NPCs are simple.
- `docs/COLOSO.md` is missing. Some docs may lag behind; fix them whenever you notice.

## 8. Backlog toward "Vice City de Rosario" on a low budget

Work in this order. Each step should be small, tested, checked with screenshots, documented and committed.

**P0 — Stabilise the city**
1. Measure frame rates on target hardware. The HUD shows FPS, draw calls, triangles and mean chunk build time. Tune infill density and draw distance per quality preset.
2. Build trees, furniture and areas per chunk in the worker. Replace the trimesh with per-building cuboid colliders.
3. Add a far skyline: low-poly silhouettes of the chunks beyond R, made from a per-chunk height summary written by worldgen, plus fog tuning for dusk vistas.

**P1 — Vice City feel (single player)**
4. Build a road graph in worldgen (intersections, one-way streets) → traffic AI that keeps its lane and yields at intersections, plus GPS routing on the minimap.
5. Vehicle feel:
   - arcade model with drift, or the Rapier raycast vehicle;
   - collisions with traffic;
   - several procedural car types and colours;
   - headlights and brake lights at night;
   - horn, respawn.
6. Pedestrians on the sidewalks, instanced with LOD, following the 80/20 population, who get out of the way of cars.
7. Hand-built landmarks, made in code like El Coloso:
   - Monumento a la Bandera (it sits at the origin);
   - Parque de España and the costanera;
   - palms along Bv. Oroño;
   - Parque Independencia lake;
   - Gigante de Arroyito for Los Guerreros;
   - the Rosario–Victoria bridge on the horizon.
8. Neon nights: procedural fictional shop signs (emissive atlas), wet-looking asphalt at night, bloom tuning.
9. Radio stub: royalty-free/CC music only, with a licence flag, off by default.

**P2 — Gameplay loop**
10. A data-driven mission framework (delivery, taxi, races, faction errands) with HUD objectives.
11. Factions and territory painting (wall decals, cooldowns, daily caps), server-authoritative once multiplayer exists.

**P3 — Multiplayer** (Phase 3 in `docs/ROADMAP.md`)
12. ASP.NET Identity + JWT.
13. A SignalR hub with a 20 Hz authoritative tick and chunk-based interest management, behind an `IGameTransport` seam.
14. Client prediction and reconciliation for the local player, an interpolation buffer for remote players, and rate limits.
15. Economy ledger and inventory.

**P4 — Hosting at almost zero cost**
16. GitHub Pages hosts the single-player game and city data. Revisit hosting for the API and PostgreSQL before multiplayer deployment. Add no recurring cost without explicit approval.

## 9. How to work

- Before each step, tell the user your plan in Spanish. Then carry it out without asking about trivial choices: pick a sensible default and say which one you picked.
- Ask only for decisions that belong to the user: branding, anything paid, the world-data and git policy, art direction.
- Put logic in pure, unit-tested modules, following the existing `*.test.ts` files, and keep R3F components thin.
- After each step:
  - client: `npx tsc -b`, `npm test`, `npm run lint`, `npm run build`;
  - worldgen, if you touched it: `npm test`;
  - screenshots with `tools/screens`, at dusk (19) and at night (23);
  - update the docs and commit.
- Never call something "working" unless you saw it work. Report failures with their output.

## 10. Lessons already learned

- three.js `Sky`: the 450 m box must follow the camera. Its `sunPosition` expects large units, so multiply the unit vector by 450000.
- Per-bay random ids must be `flat` varyings: an interpolated float fed through `fract(sin(...))` turns into noise.
- In the patched emissive shader, assign `totalEmissiveRadiance = ...` rather than adding to it with `+=`. Otherwise the white base emissive makes every wall glow.
- Triplanar materials take a `brightness` parameter, and vertex colours multiply the texture, so keep road vertex colours light.
- Overpass on 2026-12-23: the main server often returned 502/504 for 0.02° tiles, and the kumi and private.coffee mirrors returned HTML errors with HTTP 200. The cache now stores only valid JSON, and failing tiles are split into sub-tiles automatically.
- Headless Chromium needs the SwiftShader flags used in `tools/screens/shot.mjs`, and takes about 10 s after a teleport before chunks and colliders are ready.
- The Vite worker is created with `new Worker(new URL('./chunkWorker.ts', import.meta.url), { type: 'module' })`; in vitest the builder falls back to building synchronously.

## 11. World data and visual checks

The first full-city build replaced the old three-area extract. It uses the Monumento origin, city boundary, overview and motorway flags. For updated counts and regeneration commands, see [WORLD_GENERATION.md](WORLD_GENERATION.md). The minimap opens a north-up city map with zoom, drag, **Mi ubicación** and **Ver ciudad**. Check spawn, motorway frontage, the city overview and the Paraná at dusk and night after changes to the pipeline.

**Visual check spots in the new coordinates** (`[x, z, yaw, pitch, dist]` for `tools/screens/shot.mjs`; yaw 0 looks north, -1.57 looks east):
- Monumento a la Bandera / Parque Nacional a la Bandera: `[0, 0, 0.8, 0.35, 40]`
- Paraná shore, looking east: `[150, 0, -1.57, 0.25, 30]`
- Plaza 25 de Mayo (microcentro): `[-826, 101, 0.3, 0.3, 30]`
- Bv. Oroño: `[-1593, 500, 0, 0.3, 30]`
- El Coloso from the south (spawn side), about: `[-2900, 1010, 0, 0.35, 60]`
- Gigante de Arroyito, about: `[-4111, -3739, 0.5, 0.4, 80]`

The last two are converted from the old data; exact centres are in the regenerated `index.json` (`stadiums`). Dusk is `--hour 19`, night `--hour 23`.
