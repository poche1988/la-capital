# PERFORMANCE

Targets: 60 fps on integrated graphics at low quality. Measure before optimising.

## Real-Rosario streaming (current)
- Each chunk measures 250 × 250 m. Low quality loads up to 9 chunks (3×3), medium and high up to 25 (5×5). A 500 ms timer refreshes the loaded set on chunk or radius changes outside the render loop.
- The HUD reports FPS, draw calls, triangles and mean build time over the last 25 chunks. **Generación** measures CPU work in `buildChunk`, excluding download and rendering time. Compare the same route near El Coloso on a real GPU before changing quality defaults.
- The full map fetches one simplified overview when first opened. The player marker updates every 200 ms separately from the map canvas.
- Per chunk: one mesh per layer (facades, roofs, roads, paint, sidewalks) with shared materials, one fixed TrimeshCollider. Built in a Web Worker pool (`chunkBuilder.ts`), buffers transferred, geometries disposed on unload. Chunk cache capped at 120 (LRU).
- Street furniture, vegetation, balconies, shopfronts and lamp light pools are instanced. Balcony and shop transforms arrive from the worker. Detailed modules draw within 85 m, tree meshes to 220, 360 or 480 m by preset (full detail to 18, 28 or 48 m, a flat image beyond 60, 85 or 130 m) and grass blades to 60 m on medium and 90 m on high. Area geometry, tree placement and furniture placement still run on the main thread when the loaded set changes.
- Lit windows, water waves and lamp glow are shader/uniform driven (no React updates per frame).
- Not done yet: LOD for distant buildings, frustum-based culling beyond three.js defaults. Iris Xe measurements are in [GRAPHICS_OVERHAUL.md](GRAPHICS_OVERHAUL.md).

## Start

Measured on 29 December 2026 on an Intel Iris Xe laptop, production build, Chrome, medium preset, files served locally:

- While choosing a player the page used to stop 13 times (10 s in all, one stop of 3.2 s, on the published site): the whole city was being built behind the selector. Now nothing is built until "Jugar": one stop of 0.3 s.
- A direct start (`?jugador=`) went from 53 s to 11 s in an unminified build. The first figure is from a slow moment of the machine, so take the direction, not the ratio. Three changes did it: shadows are asked for as `percentage` (three turns its default into that at the first draw, and every shader compiled twice), shaders compile in the background (`ShaderGate.tsx`) and `nearRoad` skips far stretches.
- Most of what is left is React building the scene, texture uploads, and the shaders of the post-processing, which still compile on the spot.

## Ultra

Work of 29 December 2026 to have the Ultra preset run on an Intel Iris Xe laptop (i7-1355U, 16 GB) without taking anything out of the picture. All in `client/src/game/gpu`:

- **Compiling** (`warm.ts`, `UltraEffects.tsx`): nothing is drawn until the first view is built (`shaderGate.assembled`), because each light that joins later changes every shader. Then one of each kind of thing in the scene, also hidden ones, is compiled with `PassNode.compileAsync`, several shaders at a time, and drawn once behind the loading screen. Vehicles that are seldom there from the start have a hidden sample (`VehicleFleet.tsx`). No pipeline is created while playing in the routes measured.
- **Memory** (`pack.ts`, `bc7.ts`): pictures from files are compressed to BC7 on the card by a compute shader and swapped in place; the original is closed. Those that would lose too much (over 8.2 of mean squared error, some normal maps) stay as they are. About 0.5 GB less. Whoever swaps a texture that others use must call `startOver` (`frugal.ts`).
- **Script time** (`frugal.ts`, `places.ts`): with motion vectors on, three prepares every object again for every pass. What did not change since the last frame is left out, and prepared anyway once in 16 frames. Positions are worked out once a frame, and not for what is hidden. `frugal.ts` relies on internals of three r187 and switches itself off if they are missing: check it when updating three.
- **Pixels** (`sharpness.ts`, `upscale.ts`, `pipeline.ts`): between 67 % and 100 % of the width and height is drawn, by how the computer copes, and a temporal pass rebuilds the rest. It is three's TAAU with its lock on thin features let go in motion (it left specks on arms and legs), a sharper read of the past, and a slight sharpening. The scale is remembered in `la-capital.nitidez`.
- **Fewer triangles and draws**: people past 17 m use their lighter body, cars past 38 m are one piece per material (3 draws and 2 shadows instead of 10 and 8), shadows are drawn every other frame, and the minimap is a picture that is moved and turned.

Published version against this one, production builds, 1920×1000, alternated on that laptop after it had warmed up and with other programs open:

| | Before | After |
|---|---|---|
| Standing at El Cairo | 13 to 15 fps | 19 to 22 fps |
| Running along Oroño | 13 to 14 fps | 18 to 20 fps |
| Loading | 32 to 37 s | 23 to 30 s |
| Memory of the page and the graphics process | 3.05 GB | 2.49 GB |

With the machine cool it loaded in 13 to 14 s and ran at some 30 fps. In a run of one minute on the hot machine 50 of 1036 frames took more than 80 ms and the longest 210 ms, so it is not smooth yet in that state. What sets the pace there is the script: the post-processing passes, cars and people take most of it. Next candidates: render bundles for the still city, fewer passes in the bloom, simpler ground meshes in the distance.

This kind of laptop shares some 15 W between processor and graphics. After about 20 s of load the same work takes twice as long, so only compare runs made one after the other, alternating versions, and never two browsers at once.

To measure: `?nitidez=0.67` holds the scale; in development `?gputime` turns on GPU timestamps and `?gputime&nokeep` turns `frugal.ts` off.

## Phase 1 demo neighbourhood
- Every static box (buildings, windows, road, props) is an instanced mesh grouped by material: ~25 draw calls, ~93k triangles at medium, ~15 draw calls at low.
- Physics is a single fixed body with many cuboid colliders; the player is a kinematic capsule with Rapier's character controller.
- Quality presets persist in localStorage. Low disables shadows, medium uses a 1536² shadow map and high uses 2048² with a higher DPR cap and farther fog. The sun's shadow frustum (±42 m) follows the player. Ultra (WebGPU only) keeps the high shadow and fog settings, caps the resolution scale at 1 and adds SSGI, SSR and temporal upscaling. See [Ultra](#ultra).
- HUD shows FPS, draw calls and triangles.

## Not yet measured
Use headless screenshots for visual checks only. Measure frame rates on target hardware before claiming 60 fps.
