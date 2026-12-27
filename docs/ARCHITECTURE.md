# Architecture (living document)

Modular monolith, Clean Architecture. Game simulation/networking is kept separate from application business logic.

- **Domain**: entities and rules, no dependencies.
- **Application**: use cases, interfaces (ports).
- **Infrastructure**: EF Core/PostgreSQL, external services.
- **Api** serves the HTTP health endpoint and wires up the application. SignalR is planned.

The [published game](https://poche1988.github.io/la-capital/) runs single-player simulation and rendering in the browser. It requires neither the API nor PostgreSQL. Multiplayer will require server authority over movement, economy, paint and missions.

## Static deployment
The source lives on `main`. GitHub Pages serves the client, textures and generated OSM data from `gh-pages`. The local dev server uses [port 5180](http://localhost:5180) with strict port selection. `worldSource.ts` reads the index, overview and nearby chunks from one base URL. See [map generation and source selection](WORLD_GENERATION.md).

## Decisions
- ADR-1: .NET 11 SDK used for now (installed); migrate to .NET 10 LTS before beta.
- ADR-2: NuGet isolated to nuget.org per repo.

## Client structure (current)
- `world/`: `geoProjection.ts` (origin = Monumento a la Bandera, WGS84 local metres, chunk ids) and `urbanZone.ts` (density/height model). Pure; also imported by `tools/worldgen`.
- `game/realWorld/`: real-Rosario streaming. `RealWorld.tsx` (3×3 chunks on low, 5×5 on medium and high, stadiums and terrain), `chunkStore` (fetch + LRU cache + overview), `chunkBuild`/`chunkWorker`/`chunkBuilder` (meshes + colliders built in a Web Worker pool), `infill` (procedural lots), `facades`/`facadeMesh`/`facadeAtlas` (canvas facade atlas + CC0 wall finishes + lit-window shader), `mesh` (roofs, roads, sidewalks, markings), `streetFurniture`, `trees`, `areas`, `water`, `triplanar`, El Coloso (`coloso`, `cornerDoor`, `stadiums`, `surround`), `RealCrowd`.
- `game/realWorld/cityGround.ts` installs a Rapier half-space at y = 0 to preserve ground contact across the city. A grass plane covers the grid visually.
- `game/player`: kinematic capsule (`characterController.ts`), procedural locomotion state machine, articulated avatar.
- `game/vehicle`: kinematic bicycle model with a slip angle (`dynamics.ts`: the direction of travel follows the heading only as fast as tyre grip allows, so hard turns, the Space handbrake and wet streets slide; wet roads also brake longer), `TyreFx.tsx` (skid marks on dry asphalt, tyre smoke, water spray when wet). `kinds.ts` describes the vehicle types (19 real cars plus the taxi and the patrol car from cars.glb, and the 4x4 from offroad.glb (`tools/assets/offroad.py`; the player's red one has no doors or roof, traffic gets the closed version)). `tools/assets/cars.py` writes both `cars.glb` and `carSpecs.json` (size, axles, track, door, seat, lamps), so model and physics cannot drift apart; `cars.ts` loads the parts by material name (`<car>.<part>`) and the driver's door is a real piece on its hinge. `fleet.ts` holds the fleet (zustand list for spawns, per-frame `fleet.live`) and the boarding state; `VehicleFleet.tsx` renders it, keeps ~6 traffic cars on roads near the player, sends patrols, arrests, and owns the single headlight spot and the two siren point lights (light counts never change, so no shader recompiles). `Vehicle.tsx` runs one vehicle by role (player, traffic on its street with following distance and overtaking, parked, patrol). `boardingLogic.ts` is the get-in/get-out sequence: walk to the driver's door, open it (Interact), yank a driver or officer out (they land as a ragdoll, stagger or fight), sit in (Sitting_Enter), close; the player is then shown seated (Driving_Loop) through the glass. `boardPath.ts` works out the way round the car and the points at the door; hands and feet reach handles, wheel, grips and pegs by two-bone IK (`player/limbs.ts`, `Human.hold`). Motorbikes (`motos.glb` and `motoSpecs.json`, both from `tools/assets/moto.py`) are the same vehicles with a `moto` spec; `moto.ts` turns a crashed one from a kinematic into a dynamic body and back. Rapier 0.19 keeps colliding with colliders switched off by `setEnabled(false)`, so the standing box is shrunk and loses its collision groups instead. `gang.ts` is the plan of the armed pairs, `camera/chase.ts` holds the aerial view and the glide that hides jumps of the camera's focus.
- `game/police`: `wanted.ts` turns crimes (punches, knockouts, run-overs, carjacking, hitting officers) into heat and 0–5 stars that cool only out of sight of police; `patrol.ts` is the patrol driver (steer at the suspect, brake in time beside one on foot, back out when stuck). Officers on foot are StreetFights actors with `cop` set: tougher, never flee, and they draw a pistol when `policeDraw` (combat/gun.ts) says so. Knocked out with stars, or boxed in by a patrol in a stopped car, means «TE AGARRÓ LA POLICÍA».
- `game/camera`: follow camera with Rapier raycast; `game/input`: keyboard/pointer singleton.
- `game/Atmosphere.tsx` + `game/timeOfDay.ts`: time-of-day keyframes (T cycles presets, Y runs the clock), FogExp2, sun following the player, night factor uniform. `game/sun.ts` takes the sun's direction from real astronomy (astronomy-engine, MIT) for Rosario on 24 December, so shadows point where they would in the real city. `game/Effects.tsx`: post-processing.
- `game/gpu`: the Ultra preset on WebGPU. `registry.ts` stays in the main bundle; `ultra.ts` (TSL twins of the custom shaders, node sky, renderer factory) and `pipeline.ts` (SSGI, SSR, TRAA, bloom) load as a separate chunk only when Ultra is chosen. See GRAPHICS_LIBRARIES.md.
- `game/useDisposeOnUnmount.ts`: disposes memoised GPU resources a tick late so StrictMode's test remount does not leave them disposed.
- `game/combat`: punches, NPC fights and brawls, run-overs, Rapier ragdolls and blood (see CHARACTER_SYSTEM.md).
- `game/weather`: `weather.ts` fetches Rosario's weather from Open-Meteo every ten minutes into a shared mutable object, glides towards each reading and fires lightning in storms; `wetUniform` feeds the asphalt shaders. `Rain.tsx` draws streaks in a box around the camera (CPU-updated line segments, so one material serves WebGL and WebGPU). `Atmosphere.tsx` reads the real clock (`sun.ts`: `rosarioHour`, `skyHourAt`, `sunDirectionAt`) and greys sky, sun, hemisphere light and fog with the weather.
- `game/audio`: procedural Web Audio with no sound files. `sfx.ts` covers punches, swings, falls and car impacts, with distance falloff and a remembered mute. `engine.ts` is a pure gearbox and RPM model. `Soundscape.tsx` runs the engine, road noise, tyre squeal, city hum, rain and wind loops; `sfx.thunder` follows lightning. The browser unlocks audio on the first click, key or touch. The 🔊 button in the HUD mutes it.
- `game/npc`: population plan (80 % citizens / 20 % fans) and walkers. `game/world`: the Phase 1 procedural demo neighbourhood (DEMO_MAP).
- `ui`: HUD with per-chunk generation time, rotating minimap and a north-up full map (M) with pan, zoom and player centring.

## Networking
Not implemented yet: no SignalR hub on the server and no client transport. Planned in Phase 3 (authoritative tick, chunk interest management, interpolation buffer for remote entities, client prediction + reconciliation for the local player).
