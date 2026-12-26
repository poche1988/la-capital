# ASSET_LICENSES

Register third-party art assets here and in `assets/manifest.json`.

## Street models

`client/public/models/street.glb` is original project art built in Blender from `tools/assets/street.py`. The car, joint-local player meshes, pedestrian parts, trees and facade modules use authored shapes and vertex colours. No third-party model files were imported. Keep the original assets separate from the CC0 texture credits.

## Image-based lighting

[Venice Sunset](https://polyhaven.com/a/venice_sunset) by Greg Zaal, Poly Haven, [CC0 1.0](https://polyhaven.com/license). The 1K HDR file is bundled locally for reflections and ambient lighting. Daytime uses [Kloofendal 48d Partly Cloudy](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky) by Greg Zaal and Jarod Guest, Poly Haven, CC0 1.0.

## OpenStreetMap data

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the [Open Database Licence](https://opendatacommons.org/licenses/odbl/1-0/). The [published database](https://github.com/poche1988/la-capital/tree/gh-pages/world) includes the chunk files, overview, index and `ATTRIBUTION.txt`. The full map displays the credit in Spanish.

## Textures (CC0, Poly Haven, 1k JPG: diffuse, GL normal, roughness)
Stored in `client/public/textures/`. Source: https://polyhaven.com (license: CC0 1.0, no attribution required).
| Asset | Used for |
|---|---|
| rough_concrete | El Coloso stands, concourse paving, sidewalks, concrete facades, facade plinths and grime |
| aerial_grass_rock | El Coloso pitch, parks and terrain |
| brick_wall_001 | roofs (triplanar), exposed-brick facades |
| beige_wall_001 | painted plaster on facades |
| asphalt_02 | roads (triplanar) |
| jacaranda_tree, tree_small_02 | tree bark and leaves, composed by `tools/assets/forest.py` |

Lawns use [Grass004](https://ambientcg.com/view?id=Grass004) by ambientCG (CC0 1.0).

## Characters and animations

Pedestrians and the player use the mannequin and clips of the [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) by Quaternius (CC0 1.0), with an MPFB 2 head (CC0) and an original clothing atlas. client/public/park/fight.glb holds only nine of its clips (Punch_Jab, Punch_Cross, Hit_Chest, Hit_Head, Death01, and for cars Interact, Sitting_Enter, Sitting_Exit, Driving_Loop), exported by `tools/assets/fight_clips.py` from the cached library. Ragdolls use [Rapier](https://rapier.rs) (Apache-2.0), which the project already depends on; blood is original procedural geometry.

## Code libraries and sound

The sun position comes from [astronomy-engine](https://github.com/cosinekitty/astronomy) (MIT), an npm dependency with no data files. All sound is synthesised at runtime with the Web Audio API, so the game ships no audio files.

Live weather comes from [Open-Meteo](https://open-meteo.com/) (free, no key; data under CC-BY 4.0). The HUD weather badge credits it with a link. Only Rosario's fixed coordinates are sent.

## Registry
The machine-checked list is `assets/manifest.json` (see ASSET_PIPELINE.md). Code repositories evaluated: ecctrl (MIT), Sketchbook (MIT, archived, reference only), Procedural-City-Generator (no licence: not reusable). Originals created in-project (El Coloso, trees, palms) are our own.

## Parque Independencia

See [park provenance](PARK.md) and the [public attribution](../client/public/park/ATTRIBUTION.txt) for the OSM and municipal data, CC0 models and material sources.
