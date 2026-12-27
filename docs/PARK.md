# Parque Independencia

> The Museo Castagnino and Museo Histórico Provincial are now drawn from the models in [LANDMARKS.md](LANDMARKS.md); their older versions in `park.glb` are skipped.

The browser loads a local overlay when the active chunk window reaches the park. The Rosario map still streams from Pages. No server, economy or movement rules change.

## Evidence and limits

The [municipal park inventory](https://datosabiertos.rosario.gob.ar/dataset/b79de690-7089-44b2-9929-c7569bef9198) supplies 17 polygons for COD_EV_PL 717 under ODC-By. The [municipal WMS](https://www.rosario.gob.ar/wms/planobase?request=GetCapabilities&version=1.1.1&service=wms) was consulted for metadata only. No imagery was copied. [OpenStreetMap](https://www.openstreetmap.org/copyright) supplies the waterways, grounds, towers, building outlines and paths. See [attribution](../client/public/park/ATTRIBUTION.txt).

The [lake relation](https://www.openstreetmap.org/relation/3383727) has two interior rings. The compiled surface spans 21,367 square metres excluding islands. The lawn has a real cutout and overlapping legacy area IDs are suppressed. The background plane does not write depth. An opaque local water shader uses the existing HDR environment for highlights. Reflections do not include a second rendering of nearby geometry.

The [racecourse](https://www.openstreetmap.org/relation/17750644) and three track centre lines define the horse tracks. The [municipal stadium](https://www.openstreetmap.org/way/80117689) uses a running oval instead of automatically framing the smallest mapped sports surface as a soccer pitch. The Coloso uses OSM nodes 4578340421 through 4578340424 with clearance towards the pitch where necessary. The stadium and the club's grounds are described in [COLOSO.md](COLOSO.md).

Ten surveyed monuments stand at their OSM node positions and face the nearest path. There are two statues on pedestals: Garibaldi and the Monumento a la Madre. There are seven busts: Beethoven, Carlos Pellegrini, Artigas, Güemes, José Hernández, Pérez Galdós and Isaac Newell. The tenth is the bandstand-viewpoint, a glorieta. A monument whose base would overlap water, a road or a building is left out, never moved, and the run prints it. Venus Mujer is left out this way, because its node is on the lake. Belgrano and the Diana Cazadora bust fall outside the park outline and are not placed. The bronze figures are generic, not portraits. Pedestal and bandstand dimensions are estimates. Trees, benches and lamps keep clear of monument bases. The pedestals and the bandstand platform have colliders.

The run also writes the park outline to cache/park/zone.json. The Overture merge ([OVERTURE.md](OVERTURE.md)) uses it, together with the park's lawns, lake, paths and tracks, to keep machine-detected buildings out of the park. A check of the merged chunks found 0 Overture buildings inside the outline.

Tree positions combine OSM-surveyed trees with seeded fill trees on eligible lawn only. The fill trees are plausible positions, not survey points. The park has 6,074 trees: a second pass in `park.py` closes the groves and leaves clearings (see [RELIEF.md](RELIEF.md)).

Facade detailing, heights, track widths, lane widths, extra vegetation, garden beds, boats, furniture and fountain arcs are interpretations. Four tower bases are checked with a 1.15 m buffer. Assertions apply to the cached geometry and rounded planting positions in this window only. Unverified generic buildings inside the racing club are omitted. The scene has exterior shells and simplified wall colliders. The cafe sign is fictional. The city's generic infill is disabled in the 64-chunk window. This is not an as-built survey.

## Refresh

Use Node 24 from the repository root. Run `node tools/worldgen/park-inputs.mjs` to cache missing source files. The two Overpass extracts and 64 nearby chunks live under ignored `tools/worldgen/cache/park`. The extractor reads the client projection constants. Upstream data can change, so review IDs and rerun all checks after refreshing.

Extract [Ground037](https://ambientcg.com/view?id=Ground037) 1K JPG in the cache. Run `uv run --python 3.13 --with shapely --with pillow python tools/worldgen/park.py`. A failing clearance check aborts before the client data is written. The output pairs layout.json with parkData.json. Publish them together with the matching model pack.

Use Blender 5.3 with the scripts in tools/assets. Run park_models.py in Blender via MCP, or headless with `blender --background --factory-startup --python tools/assets/park_models_cli.py`. Both write cache/park/park.glb. It creates and removes its own temporary scene. The other scripts reset Blender and must run in separate background processes with factory startup.

- park_import.py reads the 1K glTF folders for [tree_small_02](https://polyhaven.com/a/tree_small_02), [street_lamp_01](https://polyhaven.com/a/street_lamp_01) and [shrub_01](https://polyhaven.com/a/shrub_01). The client no longer uses its tree output (see [GRAPHICS_OVERHAUL.md](GRAPHICS_OVERHAUL.md)). The high-poly leaves are replaced by crossed alpha-tested cards. Run with ual.glb in the cache.
- park_people.py combines the CC0 base mesh from [MPFB 2.0.18](https://extensions.blender.org/add-ons/mpfb/) with the [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html). The input ual.glb from the [glTF mirror](https://github.com/J-Ponzo/gltf-universal-animation-library) has SHA-256 b94b87af722757a3e8971d97e0968c4fca3a1963ec49f216c1935618a9723a09. The atlas is procedural.
- park_stride.py bakes eight phases from walker.glb for distant crowds. The near rigs and instances sample the same phase and shirt palette. Only 2, 5 or 8 pedestrian rigs animate per frame depending on the graphics preset.
- Compress each GLB from the cache with `gltfpack -i INPUT -o client/public/park/NAME.glb -c -kn -noq`. Keep named nodes. Check `node --test tools/assets/park.test.mjs`.

## Visual comparisons

From tools/screens run `node park.mjs antes` and `node park.mjs despues`. Playwright uses temporary Vite servers on ports 5181 and 5182. The baseline is 9f757b3. Aerial inspection extends camera clipping and fog range for both runs. Ground views use the default medium preset, 1024 × 576 at 16:30. Output goes into the ignored cache. Compare draw calls, triangles and per-sector generation time. Streaming and system load affect timings. These samples do not measure frame rate on a player's hardware.
Run `node park-report.mjs` from the same directory after both complete to write comparacion.html alongside the image folders.
