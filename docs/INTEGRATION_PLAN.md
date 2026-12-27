# INTEGRATION_PLAN: open-world engine and procedural city

Incremental: one subsystem per milestone, each with tests, docs, and the existing game still running. No rewrite.

## Repository analysis (what already exists)
- Streaming: 250 m OSM chunks, instanced rendering (`Instances`), triplanar PBR materials, quality presets, N8AO. Reuse and extend; do not replace.
- Player: custom Rapier capsule controller (`player/characterController.ts`, 29 lines, tested), `FollowCamera`, primitive-box `Avatar`.
- NPCs: `population`, `walkers`, `NpcCrowd`, `RealCrowd`.
- Handcrafted landmarks: El Coloso (`coloso*.ts`) and the Gigante de Arroyito (`gigante*.ts`); excluded from OSM buildings by `stadiumExclusions`, so generation never overwrites it.
- Missing: asset pipeline, glTF characters, vehicles, building library, workers, day/night.

## Licence findings (checked 2026-12 via the GitHub API)
| Repo | Licence | Decision |
|---|---|---|
| pmndrs/ecctrl | MIT, active | Candidate for the vehicle-free character controller. Spike in M3: adopt only if it beats our controller on collision + stairs; keep our interface (`characterController.ts`) as the seam. |
| swift502/Sketchbook | MIT, **archived** | Study only (animation state machine, vehicle/camera architecture). No dependency, no code copy. |
| photonlines/Procedural-City-Generator | **none declared = all rights reserved** | Cannot copy or adapt code. Only generic, well-known ideas (road networks, lot subdivision) will be reimplemented from scratch. |

## Milestones
1. **M1 Asset registry + licence validation** (done): `assets/manifest.json`, `assets:validate`, tests.
2. M2 Import/optimize scripts (texture resize/compress, GLB conversion, LOD generation, manifest writing).
3. M3 Character: CC0 rigged humanoid (Quaternius/Kenney) + animation state machine (idle/walk/run/sprint/jump/turn) with cross-fades; recolourable parts (hair, skin, shirt, trousers, shoes, faction). Ecctrl spike.
4. M4 Procedural buildings: deterministic seed -> building (component library: facades, windows, doors, balconies, roofs, storefronts), Rosario style, run in a Web Worker; deterministic object ids for networking.
5. M5 Vehicles: one drivable car (Rapier raycast vehicle), vehicle camera, enter/exit.
6. M6 Urban dressing (lamps, traffic lights, benches, bus stops, parked cars) with density per quality preset; day/night.
7. M7 Representative neighbourhood demo + measurements (fps on a real GPU, memory, draw calls, download size).

Docs per milestone: PROCEDURAL_GENERATION, WORLD_STREAMING, CHARACTER_SYSTEM, VEHICLE_SYSTEM, PERFORMANCE are created when their subsystem lands, not before.
