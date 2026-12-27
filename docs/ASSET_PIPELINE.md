# ASSET_PIPELINE

Every third-party file the game ships is registered in `assets/manifest.json` and checked by `npm run assets:validate` (run from `client/`).

## Rebuild the street kit

Open Blender 5.3 and run `tools/assets/street.py` from a saved script or via `runpy.run_path` with its absolute path. It builds an isolated temporary scene and restores the previous scene. From the repository root run

```sh
npx --yes gltfpack@1.3.0 -i tools/worldgen/cache/street.glb -o client/public/models/street.glb -c -kn -noq
```

The named mesh origins match the client joints. Keep the names and local coordinates intact. The Meshopt decoder used by Drei is bundled with the client. Include `models/` alongside `textures/` in deployments.

## Add or change a car

1. Describe it in `tools/assets/cars_data.py`: length, width, height, wheelbase, the profile, and the lamps and grilles seen head-on.
2. `blender --background --factory-startup --python tools/assets/cars.py -- preview <name>` renders it into `tools/worldgen/cache/cars`.
3. Without names, `cars.py` exports every car to `tools/worldgen/cache/cars/cars.glb` and rewrites `client/src/game/vehicle/carSpecs.json`. Then run `npx --yes gltfpack@1.3.0 -i tools/worldgen/cache/cars/cars.glb -o client/public/models/cars.glb -c -kn -km`.
4. Add it to `VEHICLES` and `TRAFFIC` in `client/src/game/vehicle/kinds.ts`, then run `npm run assets:test` and `npm test`. `node tools/screens/play.mjs logo medium desktop cars door` photographs the cars in the game.

Motorbikes work the same way: `tools/assets/moto.py` writes `motos.glb` and `client/src/game/vehicle/motoSpecs.json`.

On a computer short of memory, `play.mjs` takes `LIGHT=1` (streets, vehicles and people only), `SMALL=1` (smaller window) and `BLIND=1` (checks the rules without drawing). `LIMIT=60` stops it after that many seconds.

## Status
| Step | Command | State |
|---|---|---|
| Validate licences, files, dimensions | `npm run assets:validate` | **done** (`tools/assets/validate.mjs`, tests: `npm run assets:test`) |
| Import approved assets | `assets:import` | planned (milestone M2) |
| Optimize: resize/compress textures, GLB conversion, LODs | `assets:optimize` | planned (M2) |
| Generate world | `world:generate` | exists as `tools/worldgen`, to be wired |

## Manifest entry
`id` (lower_snake_case, unique), `sourceUrl` (https), `author`, `license`, `category`, `files` (relative to `client/public`), optional `dimensions` (verified against the real image), `lods` (`[{file, triangles}]`), `attribution` (required for MIT / Apache-2.0 / CC-BY-4.0), `notes`.

## Rules
- Allow-list: CC0-1.0, MIT, Apache-2.0, CC-BY-4.0. Anything else (including "no licence") is rejected until a human reviews it.
- Assets are downloaded at development time and served from our own host; the game never fetches from third parties at runtime.
- Each asset page must be checked individually (OpenGameArt in particular mixes licences) before it is added.
