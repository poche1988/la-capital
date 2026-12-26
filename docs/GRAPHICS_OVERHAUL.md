# Graphics overhaul

Target area: about 200 × 200 m around the Parque Independencia lake. Base commit: 0595a21. Vegetation, roads, grass and lighting changes apply to the whole city. Gameplay, colliders and the server were not changed.

## What changed

| Area | Now | Where |
|---|---|---|
| Trees | Six modelled species (tipa, plane, jacaranda, poplar, palm, shrub) with two mesh levels and a flat image for the distance | `tools/assets/forest.py`, `Forest.tsx`, `forestLod.ts` |
| Grass | Instanced blades up to 60 m on medium and 90 m on high and ultra. Off on low. Never on sidewalks, streets or paths | `Lawn.tsx`, `lawnMask.ts` |
| Lawns | Grass004 surface with large-scale colour variation. Lawn triangles that faced down, and so rendered dark, now face up | `triplanar.ts`, `areas.ts` |
| Streets | Bends and joints between OSM ways are closed | `ribbon.ts`, `mesh.ts` |
| Crossings | Footpaths stop at the kerb, and a zebra is painted where one crosses a street | `footways.ts`, `mesh.ts` |
| Lake | Calmer ripples, reflections of the new trees | `water.ts`, `shoreReflection.ts` |
| Light | Daylight HDRI, stronger sun, less haze | `Atmosphere.tsx` |
| Grading | Contrast that never produces negative colours | `Grade.tsx`, `Effects.tsx` |
| Loading | Progress screen at start and when switching to Ultra | `LoadingScreen.tsx`, `ui/loading.ts`, `client/index.html` |

## Causes worth remembering

- **Spikes beside streets.** Each road segment was a separate rectangle. The outer side of every bend was an open wedge that showed the ground. Segments now share mitred corners, tight bends get a fan, and joints between different widths get a disc.
- **Black centre lines.** Yellow paint has almost no blue. The contrast effect made that channel negative and the next colour conversion returned NaN. Clamp before and after any grading.
- **Dark markings.** Double-sided materials flip the normal of a back face. Ground geometry must be wound upwards.
- **Ambient occlusion on medium.** Even at half resolution N8AO took frames from about 50 ms to as much as 533 ms on Iris Xe, so it runs on high only.

## Performance

Intel Iris Xe, 1280 × 720, medium, development build, original and new alternated on the same machine. Frames completed in 6 s:

| Spot | Original | New |
|---|---|---|
| Lawn by the café | 239, 128 | 228, 96 |
| Street with buildings | 223, 124, 125, 274 | 286, 123, 127, 152 |

Runs vary by a factor of two because the laptop throttles and other programs were open, so these figures do not show a reliable difference on the street. The lawn was slower in both pairs. An earlier set, before the last grass changes, was 7 to 14 % slower than the original. Ultra showed about 12 FPS on this GPU; it is meant for discrete cards. Triangles fell in 10 of the 13 fixed views and draw calls rose in 11. Triangles more than doubled in the lake shore and sunset views.

The largest steady CPU cost is `updateMatrixWorld`. Mounting vehicles as traffic respawns also costs time in both versions.

## Reproduce

1. Put the 1K glTF folders of [jacaranda_tree](https://polyhaven.com/a/jacaranda_tree) and [tree_small_02](https://polyhaven.com/a/tree_small_02) in `tools/worldgen/cache/park/jacaranda` and `tools/worldgen/cache/park/tree_small_02`.
2. `blender --background --factory-startup --python tools/assets/forest.py`
3. `npx --yes gltfpack@1.3.0 -i tools/worldgen/cache/park/forest.glb -o client/public/park/forest.glb -c -kn -kv -noq`
4. From `tools/screens`: `node views.mjs after medium`, then `node views-report.mjs before after`. The slider report is written to `tools/worldgen/cache/park/views/report.html`, which is not versioned. For the `before` stage, set `VIEWS_ROOT` to the `client` folder of a checkout of the base commit.
5. `node profile.mjs x z yaw pitch distance quality` measures one spot. `node boot.mjs` tests the loading screens against a running dev server.
