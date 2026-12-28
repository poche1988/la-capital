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

## Phase 1 demo neighbourhood
- Every static box (buildings, windows, road, props) is an instanced mesh grouped by material: ~25 draw calls, ~93k triangles at medium, ~15 draw calls at low.
- Physics is a single fixed body with many cuboid colliders; the player is a kinematic capsule with Rapier's character controller.
- Quality presets persist in localStorage. Low disables shadows, medium uses a 1536² shadow map and high uses 2048² with a higher DPR cap and farther fog. The sun's shadow frustum (±42 m) follows the player. Ultra (WebGPU only) keeps the high shadow and fog settings, caps the resolution scale at 1 and adds SSGI, SSR at half resolution and TRAA. It is meant for discrete GPUs and has not been measured on one yet.
- HUD shows FPS, draw calls and triangles.

## Not yet measured
Use headless screenshots for visual checks only. Measure frame rates on target hardware before claiming 60 fps.
