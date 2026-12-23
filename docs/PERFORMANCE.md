# PERFORMANCE

Targets: 60 fps on integrated graphics at low quality. Measure before optimising.

## Real-Rosario streaming (current)
- Each chunk measures 250 × 250 m. Low quality loads up to 9 chunks (3×3), medium and high up to 25 (5×5). A 500 ms timer refreshes the loaded set on chunk or radius changes outside the render loop.
- The HUD reports FPS, draw calls, triangles and mean build time over the last 25 chunks. **Generación** measures CPU work in `buildChunk`, excluding download and rendering time. Compare the same route near El Coloso on a real GPU before changing quality defaults.
- The full map fetches one simplified overview when first opened. The player marker updates every 200 ms separately from the map canvas.
- Per chunk: one mesh per layer (facades, roofs, roads, paint, sidewalks) with shared materials, one fixed TrimeshCollider. Built in a Web Worker pool (`chunkBuilder.ts`), buffers transferred, geometries disposed on unload. Chunk cache capped at 120 (LRU).
- Street furniture, trees and lamp light pools are instanced (`Instances`). Area geometry, tree placement and furniture placement still run on the main thread when the loaded set changes.
- Lit windows, water waves and lamp glow are shader/uniform driven (no React updates per frame).
- Not done yet: LOD/impostors for distant chunks, frustum-based culling beyond three.js defaults, real-GPU measurements.

## Phase 1 demo neighbourhood
- Every static box (buildings, windows, road, props) is an instanced mesh grouped by material: ~25 draw calls, ~93k triangles at medium, ~15 draw calls at low.
- Physics is a single fixed body with many cuboid colliders; the player is a kinematic capsule with Rapier's character controller.
- Quality presets (`client/src/game/quality`): low (no shadows), medium, high (bigger shadow map, higher DPR cap, farther fog). Persisted in localStorage. The sun's shadow frustum (±60 m) follows the player.
- HUD shows FPS, draw calls and triangles.

## Not yet measured
Use headless screenshots for visual checks only. Measure frame rates on target hardware before claiming 60 fps.
