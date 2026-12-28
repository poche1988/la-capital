"""Terrain heights of Rosario from the Copernicus GLO-30 surface model (docs/RELIEF.md).

uv run --python 3.13 --with rasterio --with numpy --with scipy --with pillow python tools/worldgen/relief.py

Reads cache/relief/copernicus.tif and the built map; writes client/public/relief/relief.bin and cache/relief/preview.png.
GLO-30 is a surface model: roofs and crowns are in it. The city stands on a plateau cut by the ravine of the Paraná and
two creek valleys, so the ground is the lower of (a) an opening that drops anything narrower than 150 m and (b) the
smooth plateau, a low percentile of a 600 m window.
"""
import glob
import json
import struct
from pathlib import Path

import numpy as np
import rasterio
from affine import Affine
from PIL import Image
from rasterio.features import rasterize
from rasterio.merge import merge
from scipy import ndimage as nd
from scipy.special import ndtri

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / 'tools/worldgen/cache/relief'
OUT = ROOT / 'client/public/relief'
LAT0, LON0, MLAT, MLON = -32.947713, -60.630465, 110908.0, 93491.0
CX0, CZ0, CX, CZ = -36, -34, 48, 65       # sectors of 250 m covered
STEP = 5                                   # metres between samples of a rough sector; 25 elsewhere
DATUM = 25.0                               # metres above sea level drawn as y = 0: the plateau of the centre
RIVER = 4.0
X0, Z0, NX, NZ = CX0 * 250, CZ0 * 250, CX * 50 + 1, CZ * 50 + 1


def plan(ring):
    return {'type': 'Polygon', 'coordinates': [[(ring[i], ring[i + 1]) for i in range(0, len(ring), 2)] + [(ring[0], ring[1])]]}


GRID = Affine(STEP, 0, X0 - STEP / 2, 0, STEP, Z0 - STEP / 2)


def mask(rings):
    shapes = [plan(r) for r in rings if len(r) >= 6]
    return rasterize(shapes, (NZ, NX), transform=GRID).astype(bool) if shapes else np.zeros((NZ, NX), bool)


def smooth(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


index = json.loads((ROOT / 'client/public/world/index.json').read_text('utf8'))
mapped = {(c['cz'] - CZ0, c['cx'] - CX0) for c in index['chunks']}
waters = {}
for f in glob.glob(str(ROOT / 'client/public/world/chunks/*.json')):
    for a in json.loads(Path(f).read_text('utf8'))['areas']:
        if a['kind'] == 'water':
            waters.setdefault(a['id'].split('@')[0], {})[a['id']] = a['ring']
water = mask([r for parts in waters.values() for r in parts.values()])

# ---- Surface model around the city, in its own 30 m pixels ----
tiles30 = [rasterio.open(CACHE / f) for f in ('copernicus.tif', 'copernicus_s.tif')]
box = (LON0 + (X0 - 900) / MLON, LAT0 - (Z0 + (NZ - 1) * STEP + 900) / MLAT, LON0 + (X0 + (NX - 1) * STEP + 900) / MLON, LAT0 - (Z0 - 900) / MLAT)
dsm, T = merge(tiles30, bounds=box)
dsm = dsm[0].astype('f4')
px = (T.c + (np.arange(dsm.shape[1]) + 0.5) * T.a - LON0) * MLON
pz = (LAT0 - (T.f + (np.arange(dsm.shape[0]) + 0.5) * T.e)) * MLAT
ix = np.clip(((px - X0) / STEP).round().astype(int), 0, NX - 1)
iz = np.clip(((pz - Z0) / STEP).round().astype(int), 0, NZ - 1)
shore = nd.distance_transform_edt(~water) * STEP
wet = (shore[np.ix_(iz, ix)] < 18) | (dsm < RIVER + 0.6)

low = nd.minimum_filter(np.where(wet, 999, dsm), size=(5, 6))
opened = nd.maximum_filter(np.where(low > 900, -999, low), size=(5, 6))
high = ~wet & (dsm > 19)
table = nd.percentile_filter(np.where(high, dsm, 999), 6, size=(20, 24))
known = table < 60
blur = lambda v, s: nd.gaussian_filter(v, s)
plateau = blur(np.where(known, table, 0), 6) / np.maximum(blur(known.astype('f4'), 6), 1e-3)
# Within a couple of metres of the plateau the difference is left-over roofs and yards, not ground.
lift = np.where(known, plateau - opened, 0)
step = smooth((lift - 1.2) / 2.2)
flatland = np.where(known, plateau * (1 - step) + np.minimum(opened, plateau) * step, opened)
land = np.where(wet | (opened < -900), np.nan, flatland)
near = nd.distance_transform_edt(np.isnan(land), return_distances=False, return_indices=True)
land = blur(land[tuple(near)], 0.75)

# ---- 5 m grid ----
xs, zs = X0 + np.arange(NX) * STEP, Z0 + np.arange(NZ) * STEP
gz, gx = np.interp(zs, pz, np.arange(len(pz))), np.interp(xs, px, np.arange(len(px)))
H = nd.map_coordinates(land, np.meshgrid(gz, gx, indexing='ij'), order=3, mode='nearest').astype('f4')
H = np.maximum(H, RIVER + 2.4)


def level(where, height, blend):
    """Flattens an area, easing into the surroundings over `blend` metres."""
    global H
    z, x = np.nonzero(where)
    m = int(blend / STEP) + 2
    s = np.s_[max(0, z.min() - m): z.max() + m, max(0, x.min() - m): x.max() + m]
    d = nd.distance_transform_edt(~where[s]) * STEP
    k = smooth(1 - d / blend)
    H[s] = H[s] * (1 - k) + (np.mean(H[where]) if height is None else height) * k


def rect(x0, x1, z0, z1):
    out = np.zeros((NZ, NX), bool)
    out[int((z0 - Z0) / STEP): int((z1 - Z0) / STEP) + 1, int((x0 - X0) / STEP): int((x1 - X0) / STEP) + 1] = True
    return out


def disc(x, z, r):
    out = np.zeros((NZ, NX), bool)
    i0, i1, j0, j1 = int((z - r - Z0) / STEP), int((z + r - Z0) / STEP) + 2, int((x - r - X0) / STEP), int((x + r - X0) / STEP) + 2
    out[i0:i1, j0:j1] = np.hypot(xs[None, j0:j1] - x, zs[i0:i1, None] - z) <= r
    return out


# The models stand on level ground. The Monumento climbs the ravine: river front, patio, Propileo, Pasaje Juramento.
marks = json.loads((ROOT / 'client/src/game/realWorld/landmarks.json').read_text('utf8'))['landmarks']
for m in marks:
    if m['id'] in ('monumento', 'espana', 'anfiteatro') or m['id'].startswith(('orono', 'cordoba', 'sanmartinp')):
        continue
    ground = disc(m['x'], m['z'], m['radius'] * 0.8)
    if np.ptp(H[ground]) > 0.6:
        print(f"{m['id']:14s} {H[ground].min():5.1f} to {H[ground].max():5.1f} m, level {H[ground].mean():.1f}")
        level(ground, None, 28)
for s in index['stadiums']:
    level(disc(s['x'], s['z'], 150 if 'Gigante' in s['name'] or 'Bielsa' in s['name'] else 70), None, 60)
# Two more are built against the ravine: Parque de Espana, with its quay low by the river, and the amphitheatre, whose
# back row is at the height of the park behind it.
xx, zz = np.meshgrid(xs, zs)
at = {m['id']: (m['x'], m['z']) for m in marks}
t = np.radians(-48.2)
e, n = xx - at['espana'][0], at['espana'][1] - zz
u, v = np.cos(t) * e + np.sin(t) * n, np.cos(t) * n - np.sin(t) * e
level((u > -78) & (u < 96) & (v > -26) & (v < 90), 14.0, 40)
e, n = xx - at['anfiteatro'][0] - 13, at['anfiteatro'][1] - 20 - zz
r, a = np.hypot(e, n), np.degrees(np.arctan2(n, e)) % 360
level((r < 20) | ((r < 64) & (a > 180) & (a < 288)) | (np.hypot(e - 5, n - 7) < 18), 16.2, 15)
axis = np.interp(xs, [-140, -124, -118, -66, -26, 38, 110], [25.4, 24.0, 20.2, 17.4, 17.0, 13.0, 12.8])
side = nd.distance_transform_edt(~rect(-140, 110, -42, 52)) * STEP
k = smooth(1 - side / 34)
H = H * (1 - k) + axis[None, :] * k

# ---- Water: the river and what joins it at one level, every other sheet at the lowest ground around it ----
wide = np.zeros((NZ, NX), bool)
low = np.zeros((NZ, NX), bool)     # water that is at the level of the river beyond doubt
for parts in waters.values():
    m = mask(parts.values())
    if m.any() and np.percentile(H[m], 10) < 9.5:
        low |= m
low = nd.binary_dilation(low, iterations=3)
for ident, parts in waters.items():
    m = mask(parts.values())
    if not m.any():
        continue
    around = nd.binary_dilation(m, iterations=2)
    floor = float(np.percentile(H[around], 10))
    area = m.sum() * STEP * STEP
    if area < 1500:   # fountains and pools stand on the ground as it is
        continue
    # The mouth of a creek lies in a cut the surface model is too coarse to see: it is as low as the river it opens into.
    mouth = 9.5 <= floor < 12.5 and (m & low).any()
    if mouth:
        print('mouth', ident, round(floor, 1), int(area))
        level(around, RIVER, 16)
    flat = RIVER if mouth or floor < 9.5 else floor - (0.8 if area > 3000 else 0.3)
    if flat > RIVER:
        H[nd.binary_dilation(m)] = flat
        level(around, flat, 25)
        continue
    inside = nd.distance_transform_edt(m) * STEP
    narrow = m & (nd.maximum_filter(inside, size=21) < 22)
    wide |= m & ~narrow
    H[nd.binary_dilation(narrow)] = flat

# The bank of the Parana goes on under the water, which is drawn level: where they meet is a smooth line, and the crest
# keeps to the surveyed shore. Distances come from the blurred coverage of the outline, finer than the samples.
s = 4
cover = np.zeros((NZ, NX), 'f4')
river = [r for parts in waters.values() for r in parts.values() if len(r) >= 6]
for z0 in range(0, NZ, 400):
    n = min(400, NZ - z0)
    T4 = Affine(STEP / s, 0, X0 - STEP / 2, 0, STEP / s, Z0 - STEP / 2 + z0 * STEP)
    fine4 = rasterize([plan(r) for r in river], (n * s, NX * s), transform=T4, all_touched=False).astype('f4')
    cover[z0: z0 + n] = fine4.reshape(n, s, NX, s).mean((1, 3))
SIGMA = 1.1
soft = np.clip(blur(cover, SIGMA), 1e-4, 1 - 1e-4)
near_shore = ndtri(soft) * SIGMA * STEP
far = nd.distance_transform_edt(wide) * STEP - STEP / 2
inward = np.where(np.abs(near_shore) < 6, near_shore, np.where(wide, np.maximum(far, 6), -6))
# Waist-deep by the shore, then sloping down to seven metres: enough to dive, and for a car to vanish.
bed = RIVER - 1.5 - np.clip((inward - 8) * 0.12, 0, 5.5)
slope = np.clip(1 - (inward - 1) / 11, 0, 1)
beside = nd.binary_dilation(wide, iterations=2)
H = np.where(beside, np.minimum(H, bed + (H - bed) * slope), H)

# ---- Sectors: 25 m samples everywhere, 5 m ones where straight lines between those would miss the ground ----
H -= DATUM
coarse = H[::5, ::5]


def facets(c, n):
    """Heights on the two triangles of each cell (split from its x1,z0 corner to x0,z1), `n` steps per cell."""
    r, q = c.shape[0] - 1, c.shape[1] - 1
    z, x = np.meshgrid(np.arange(r * n + 1), np.arange(q * n + 1), indexing='ij')
    i, j = np.minimum(z // n, r - 1), np.minimum(x // n, q - 1)
    v, u = (z - i * n) / n, (x - j * n) / n
    a, b, d, e = c[i, j], c[i, j + 1], c[i + 1, j], c[i + 1, j + 1]
    return np.where(u + v <= 1, a + (b - a) * u + (d - a) * v, e + (d - e) * (1 - u) + (b - e) * (1 - v))


plain = facets(coarse, 5)
rough = {(i, j) for i in range(CZ) for j in range(CX) if (i, j) in mapped and np.abs(H[i * 50: i * 50 + 51, j * 50: j * 50 + 51] - plain[i * 50: i * 50 + 51, j * 50: j * 50 + 51]).max() > 0.4}
fine = np.where(np.zeros_like(H, bool), H, plain)
for i, j in rough:
    s = np.s_[i * 50: i * 50 + 51, j * 50: j * 50 + 51]
    fine[s] = H[s]
for i, j in rough:   # seams with sectors that only have 25 m samples follow their straight lines
    for di, dj, edge in ((-1, 0, np.s_[i * 50, j * 50: j * 50 + 51]), (1, 0, np.s_[i * 50 + 50, j * 50: j * 50 + 51]), (0, -1, np.s_[i * 50: i * 50 + 51, j * 50]), (0, 1, np.s_[i * 50: i * 50 + 51, j * 50 + 50])):
        if (i + di, j + dj) not in rough:
            fine[edge] = plain[edge]
OUT.mkdir(parents=True, exist_ok=True)
cm = lambda v: np.round(v * 100).astype('<i2').tobytes()
tiles = sorted(rough)
blob = struct.pack('<4s7i', b'REL1', CX0, CZ0, CX, CZ, 25, STEP, len(tiles)) + cm(coarse)
blob += b''.join(struct.pack('<2h', CX0 + j, CZ0 + i) for i, j in tiles)
blob += b''.join(cm(fine[i * 50: i * 50 + 51, j * 50: j * 50 + 51]) for i, j in tiles)
(OUT / 'relief.bin').write_bytes(blob)
print(len(tiles), 'rough sectors,', len(blob) // 1024, 'kB; heights', fine.min(), fine.max())
np.save(CACHE / 'grid.npy', fine.astype('f4'))

gy, gxx = np.gradient(fine, STEP)
shade = np.clip(0.75 - gxx * 3 - gy * 3, 0.2, 1.3)
t = (fine - fine.min()) / np.ptp(fine)
rgb = np.stack([70 + 150 * t, 120 + 60 * t, 90 + 20 * t], -1) * shade[..., None]
rgb[water] = (50, 90, 140)
Image.fromarray(np.clip(rgb, 0, 255).astype('u1')).save(CACHE / 'preview.png')
a = lambda x, z: round(float(fine[round((z - Z0) / STEP), round((x - X0) / STEP)]) + DATUM, 1)
print('Monumento z=0', [a(x, 0) for x in range(-300, 301, 30)])
print('Urquiza z=900', [a(x, 900) for x in range(300, 1000, 40)], 'z=1250', [a(x, 1250) for x in range(300, 1000, 40)])
print('Orono/Pellegrini', a(-1950, 1050), 'Parque', a(-2700, 700), 'Gigante', a(-4112, -3739), 'Plaza 25', a(-240, -68))
