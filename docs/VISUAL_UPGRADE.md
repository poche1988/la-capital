# Visual upgrade (milestone V1)

All free, no new dependencies. Everything is generated at load time or uses the CC0 Poly Haven textures in `assets/manifest.json`.

| Area | What changed | Where |
|---|---|---|
| Facades | Walls are cut into ~3.5 m bays and ~3.2 m storeys. Each bay maps to one cell of a procedural atlas (8 styles x door / shop / window / balcony): frames, shutters, grilles, awnings, balcony railings, street numbers. One texture, one material, one draw call per chunk. Deterministic per building id. On bare-wall pixels (a mask baked next to the atlas) the shader lays a real CC0 finish projected in world space along each wall, with its normal map: painted plaster with grime streaks, exposed brick (about a quarter of low houses) or bare concrete (some towers), plus a dark stone plinth under plastered walls. | `facadeAtlas.ts`, `facades.ts`, `facadeMesh.ts` |
| Roofs | Brick PBR texture (triplanar), tinted per building. | `RealWorld.tsx` |
| Roads | Triplanar asphalt, sidewalks and lane markings. Motorways have dashed white lane dividers and edge lines. | `mesh.ts` (`buildRoadDetails`) |
| Street furniture | Instanced lamps, benches and shade trees. Motorways keep lighting and skip benches and street trees. | `streetFurniture.ts` |
| Light | The sky follows the camera, with a moving sun, hemisphere light and exponential fog. | `Atmosphere.tsx` |
| Vehicles | A parked, drivable car and one ambient car use a procedural body and wheels. | `game/vehicle/` |

## Time of day and night lighting

The game always runs on **Rosario's real time and weather**. The sun's direction is astronomically correct for Rosario (32.95° S, 60.63° W, UTC−3) at the current instant (`game/sun.ts`). The colour keyframes were tuned on a summer day (24 December); `skyHourAt` maps the real sun to the summer hour with the same altitude on the same side of noon, so a winter dusk at 18:00 gets dusk colours. Weather (`game/weather`) comes from Open-Meteo every ten minutes: clouds grey the sky and dim the sun, rain draws streaks and thickens the fog, the asphalt only turns wet and reflective while it rains or for a while after, and storms flash lightning with thunder. Debug overrides for screenshots: `?hora=23.5` and `?clima=despejado|nublado|niebla|lluvia|mojado|tormenta`. Libraries evaluated for bigger visual gains, and the Ultra (WebGPU) preset built from them, are in GRAPHICS_LIBRARIES.md. `game/timeOfDay.ts` supplies lighting keyframes. `Atmosphere.tsx` updates uniforms directly each frame.

A glass mask and per-bay identifier vary night lighting across windows. Streetlamp heads and additive pools brighten after dusk. The river uses animated wave normals in world space.

## Known limits
- Deterministic infill supplements sparse OSM footprints. Adjacent chunks can produce overlapping lots.
- River islands still render as water because the generator ignores inner rings.
- Distant silhouettes, facade normal maps and a texture bleed check remain open.
- Use screenshots for visual review and a real GPU for performance checks.
