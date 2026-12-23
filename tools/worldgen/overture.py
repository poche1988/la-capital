"""Cache Overture Maps buildings and building parts for Rosario (release pinned below; ODbL, see docs/OVERTURE.md).

    uv run --python 3.13 --with duckdb python tools/worldgen/overture.py [south west north east]

Reads the public GeoParquet on S3 anonymously with DuckDB (bbox predicate pushdown, so only the Rosario row groups are
downloaded) and writes cache/overture/{building,building_part}.json: id, geometry (GeoJSON), height, num_floors,
min_height, roof data, class and the per-feature source datasets. No API key, no cost.
"""
import json, os, sys, duckdb

RELEASE = '2026-12-16.0'
S, W, N, E = (float(v) for v in sys.argv[1:5]) if len(sys.argv) == 5 else (-33.05, -60.80, -32.86, -60.60)
OUT = os.path.join(os.path.dirname(__file__), 'cache', 'overture')
os.makedirs(OUT, exist_ok=True)

db = duckdb.connect()
for ext in ('httpfs', 'spatial'):
    db.execute(f'INSTALL {ext}; LOAD {ext};')
db.execute("SET s3_region='us-west-2';")
for kind in ('building', 'building_part'):
    out = os.path.join(OUT, f'{kind}.json')
    if os.path.exists(out):
        print('cached', out)
        continue
    extra = 'building_id' if kind == 'building_part' else 'class, subtype, has_parts'
    rows = db.execute(f"""
      SELECT id, ST_AsGeoJSON(geometry), height, num_floors, min_height, min_floor, roof_shape, roof_height,
             facade_material, roof_material, facade_color, roof_color, {extra},
             to_json(sources)
      FROM read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=buildings/type={kind}/*', hive_partitioning=1)
      WHERE bbox.xmin < {E} AND bbox.xmax > {W} AND bbox.ymin < {N} AND bbox.ymax > {S}
    """).fetchall()
    cols = ['id', 'geometry', 'height', 'num_floors', 'min_height', 'min_floor', 'roof_shape', 'roof_height',
            'facade_material', 'roof_material', 'facade_color', 'roof_color', *[c.strip() for c in extra.split(',')], 'sources']
    feats = []
    for r in rows:
        f = dict(zip(cols, r))
        f['geometry'] = json.loads(f['geometry'])
        f['sources'] = sorted({s.get('dataset') for s in json.loads(f['sources'] or '[]') if s})
        feats.append(f)
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump({'release': RELEASE, 'bbox': [S, W, N, E], 'features': feats}, fh)
    print(kind, len(feats), 'features ->', out)
