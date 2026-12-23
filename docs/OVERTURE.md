# Overture Maps buildings

OpenStreetMap remains the primary source for streets, paths, water, parks and the buildings it maps (about 26,000 inside the Circunvalación). OSM is missing most of Rosario's buildings. Until this step the client filled empty frontage with procedural lots that did not exist. [Overture Maps](https://docs.overturemaps.org/) now supplies the missing footprints, and the procedural infill is switched off wherever Overture data was merged.

## Source and licence

- Release `2026-12-16.0`, theme `buildings`, types `building` and `building_part`. They are read anonymously from the public GeoParquet on S3, `s3://overturemaps-us-west-2/release/…`, at no cost and with no API key.
- Licence: [ODbL](https://docs.overturemaps.org/attribution/), the same as OSM. Credit appears in `world/ATTRIBUTION.txt` and `index.json` → `sources`.
- Bounding box: S −33.05, W −60.80, N −32.86, E −60.60.
- The release yielded 374,829 buildings:

  | Source dataset | Buildings |
  |---|---|
  | Google Open Buildings | 235,280 |
  | Microsoft ML Buildings | 103,851 |
  | OpenStreetMap | 35,698 |

## Pipeline

1. `uv run --python 3.13 --with duckdb python tools/worldgen/overture.py` caches `tools/worldgen/cache/overture/{building,building_part}.json` (ignored, about 210 MB).
2. `node --max-old-space-size=8192 tools/worldgen/src/overture.ts <world> tools/worldgen/cache/overture/building.json <out>` merges into an existing world folder. For example, `<world>` can be the published `world/` extracted with `git archive origin/gh-pages world`. The merge writes chunks, index, overview and attribution to `<out>`.

Rules, tested in `src/overture.test.ts`:

- An Overture footprint is dropped as a duplicate when more than 20 % of it lies inside an existing building. Those buildings are the OSM ones and the Parque Independencia footprints from `park.py`. OSM always wins.
- It is dropped when more than 15 % of it lies on a non-footway road ribbon. That covers misaligned machine detections.
- It is dropped when more than 30 % lies on water or a pitch, and the same applies inside parks, woods and grass unless OSM is the source. In the Parque Independencia window, the lawns, lake, paths, tracks and garden surfaces built by `park.py` also count as open ground.
- Rings under 12 m² are dropped.
- Every added building carries `src: "ov"`.
- Height is Overture's measured `height`, or `num_floors × 3.2 m`. When neither exists, the same zoning estimate as untagged OSM buildings is used and flagged `est: 1`. Rings under 40 m² get one storey.

The 2026-12-16.0 run produced these counts:

| Result | Count |
|---|---|
| Added | 221,697 |
| Duplicates of OSM | 26,218 |
| On streets | 5,859 |
| On open ground | 771 |
| Too small | 7,165 |
| Outside the generated chunks | 113,134 |

Rosario now has about 247,700 buildings in 2,438 chunks. The chunk JSON grows from 15 MB to 49 MB in total; the largest chunk is 56 KB, and Pages serves it gzip-compressed.

## Known gaps

- **Heights are mostly estimates.** Only 5 of the added buildings have a measured height and 109 a floor count. The rest (`est: 1`) use the zoning estimate. Typical sources for real heights are a municipal cadastre with floor counts, or a free DSM/nDSM. None with a compatible licence has been integrated yet.
- Machine-detected outlines are simplified rectangles or polygons from imagery. They can merge adjoining row houses into one block and miss inner courtyards.
- `building_part` (2,293 parts, mostly OSM-derived) is cached but not used yet.
- Roof shape, facade material and colour are almost always empty for Rosario, so facades keep the procedural style and finish rules described in VISUAL_UPGRADE.md.
