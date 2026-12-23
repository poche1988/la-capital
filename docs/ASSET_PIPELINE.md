# ASSET_PIPELINE

Every third-party file the game ships is registered in `assets/manifest.json` and checked by `npm run assets:validate` (run from `client/`).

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
