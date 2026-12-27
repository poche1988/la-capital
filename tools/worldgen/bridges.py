"""Bridges, ramps and loops of the Circunvalacion and the rest of the city (docs/RELIEF.md).

uv run --python 3.13 --with numpy --with scipy --with shapely python bridges.py      (after relief.py)

OpenStreetMap says where a road is a bridge and what passes under it, not how high it is. Heights are worked out: every
deck clears what it crosses, and from there the road comes down along the network at the slope of its class. Reads the
built map and cache/relief/{ways.json,grid.npy}; writes client/public/relief/bridges/<sector>.bin (geometry, in drawn
heights) and client/src/game/realWorld/bridges.json (which stretches of road are raised, and by how much).
"""
import glob
import heapq
import json
import math
import re
import struct
import time
from collections import defaultdict
from pathlib import Path

import numpy as np
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import spsolve
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon

started = time.time()
stamp = lambda: print(f'[{time.time() - started:.0f} s]', end=' ', flush=True)
ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / 'tools/worldgen/cache/relief'
OUT = ROOT / 'client/public/relief/bridges'
JSON = ROOT / 'client/src/game/realWorld/bridges.json'
SPACING = 5.0
CELL = 2.5
grid = np.load(CACHE / 'grid.npy')
X0, Z0, STEP = -9000, -8500, 5
LOW = -21.0     # the river


def ground(x, z):
    """Drawn height of the natural ground: the triangles of client/src/world/relief.ts."""
    u, v = (np.asarray(x, float) - X0) / STEP, (np.asarray(z, float) - Z0) / STEP
    i, j = np.clip(np.floor(u).astype(int), 0, grid.shape[1] - 2), np.clip(np.floor(v).astype(int), 0, grid.shape[0] - 2)
    fu, fv = u - i, v - j
    a, b, c, d = grid[j, i], grid[j, i + 1], grid[j + 1, i], grid[j + 1, i + 1]
    return np.where(fu + fv <= 1, a + (b - a) * fu + (c - a) * fv, d + (c - d) * (1 - fu) + (b - d) * (1 - fv))


# ---- Roads of the game, with the tags the game does not keep ----
elements = json.loads((CACHE / 'ways.json').read_text('utf8'))['elements']
tags = {f"w{e['id']}": e.get('tags', {}) for e in elements if e['type'] == 'way'}
roads, houses = {}, {}
for f in glob.glob(str(ROOT / 'client/public/world/chunks/*.json')):
    chunk = json.loads(Path(f).read_text('utf8'))
    for r in chunk['roads']:
        roads[r['id']] = r
    for b in chunk['buildings']:
        houses[b['id']] = b['footprint']
marks = json.loads((ROOT / 'client/src/game/realWorld/landmarks.json').read_text('utf8'))['landmarks']
grounds = [Polygon([(r[i], r[i + 1]) for i in range(0, len(r), 2)]) for m in marks for r in m['clear'] + m.get('floors', []) if len(r) >= 6]
modelled = STRtree(grounds)

# The survey of ways has its own projection constants; the shared nodes give the shift and the scale.
pairs = []
for e in elements:
    r = roads.get(f"w{e['id']}") if e['type'] == 'way' else None
    if r and len(r['points']) == 2 * len(e['geometry']):
        pairs += [(g['lon'], g['lat'], r['points'][2 * i], r['points'][2 * i + 1]) for i, g in enumerate(e['geometry'])]
pairs = np.array(pairs)
fx, fz = np.polyfit(pairs[:, 0], pairs[:, 2], 1), np.polyfit(pairs[:, 1], pairs[:, 3], 1)
project = lambda g: (float(np.polyval(fx, g['lon'])), float(np.polyval(fz, g['lat'])))


class Way:
    def __init__(s, ident, pts, kind, t):
        s.id, s.kind, s.tags = ident, kind, t
        hw = t.get('highway', '')
        s.bridge = t.get('bridge') not in (None, 'no') and t.get('highway') is not None
        try:
            s.layer = int(float(t.get('layer', 1 if s.bridge else 0)))
        except ValueError:
            s.layer = 0
        s.link = hw.endswith('_link')
        s.fast = hw.startswith(('motorway', 'trunk'))
        s.foot = kind == 'footway'
        lanes = int(t['lanes']) if t.get('lanes', '').isdigit() else 0
        s.oneway = hw.startswith('motorway') or t.get('oneway') == 'yes'
        base = {'primary': 14, 'secondary': 11, 'residential': 8, 'service': 5, 'footway': 2}.get(kind, 4)
        s.width = 6.5 + 3.4 * (max(1, lanes) - 1) if s.link and s.fast else 3.6 * max(2, lanes) + 2.8 if s.fast and s.oneway else base
        if s.foot:
            s.width = 2.6
        s.slope = .10 if s.foot else .065 if s.link else .04 if s.fast else .06 if kind in ('primary', 'secondary') else .07
        # Points every few metres; the surveyed ones are kept.
        s.pts, s.old = [], []
        for i, p in enumerate(pts):
            if i:
                q = pts[i - 1]
                n = max(1, math.ceil(math.dist(p, q) / SPACING))
                for k in range(1, n):
                    s.pts.append((q[0] + (p[0] - q[0]) * k / n, q[1] + (p[1] - q[1]) * k / n))
                    s.old.append(False)
            s.pts.append(tuple(p))
            s.old.append(True)
        s.line = LineString(s.pts)
        s.cum = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.array(s.pts), axis=0).T))])


ways = {}
for ident, r in roads.items():
    p = r['points']
    pts = [(p[0], p[1])]
    for i in range(2, len(p), 2):
        if math.dist(pts[-1], (p[i], p[i + 1])) > .02:
            pts.append((p[i], p[i + 1]))
    t = tags.get(ident, {})
    if len(pts) < 2 or (r['kind'] == 'footway' and not (t.get('bridge') and t.get('highway') in ('footway', 'path', 'steps', 'cycleway'))):
        continue
    w = Way(ident, pts, r['kind'], t)
    if w.foot and any(grounds[k].distance(w.line) < 6 for k in modelled.query(w.line.buffer(6))):
        continue    # footbridges of the landmarks come with their models
    ways[ident] = w
# Only what is within reach of a ramp matters.
spans_ = STRtree([w.line for w in ways.values() if w.bridge or w.layer > 0])
ways = {k: w for k, w in ways.items() if len(spans_.query(w.line.buffer(450), 'intersects'))}
# Railways and streams are crossed, not drawn.
under = []
for e in elements:
    t = e.get('tags', {})
    if e['type'] != 'way':
        continue
    if t.get('railway') in ('rail', 'disused', 'abandoned', 'construction') or t.get('waterway') in ('river', 'stream', 'canal'):
        w = Way(f"w{e['id']}", [project(g) for g in e['geometry']], 'rail' if t.get('railway') else 'water', t)
        w.layer = int(float(t.get('layer', 0) or 0))
        w.width = 5 if w.kind == 'rail' else 4
        under.append(w)

# ---- One network of nodes ----
key = lambda p: (round(p[0] * 20), round(p[1] * 20))
index, pos, edges = {}, [], []
for w in ways.values():
    w.n = []
    for i, p in enumerate(w.pts):
        k = key(p) if w.old[i] else ('', w.id, i)
        if k not in index:
            index[k] = len(pos)
            pos.append(p)
        w.n.append(index[k])
pos = np.array(pos)
G = ground(pos[:, 0], pos[:, 1])
N = len(pos)
adj = defaultdict(list)    # node -> [node, length, edge]
steep = []
owner = defaultdict(list)  # node -> [(way, position)]
for w in ways.values():
    for i, n in enumerate(w.n):
        owner[n].append((w, i))
        if i:
            a, l = w.n[i - 1], w.cum[i] - w.cum[i - 1]
            adj[a].append((n, l, len(steep)))
            adj[n].append((a, l, len(steep)))
            steep.append(w.slope)

# Between its ends a bridge ignores the ground: it goes straight over valleys and creeks.
B = G.copy()
bridged = {n for w in ways.values() if w.bridge for n in w.n[1:-1]}
ends = {n for w in ways.values() if w.bridge for n in (w.n[0], w.n[-1])}
bridged |= {n for n in ends if len(owner[n]) > 1 and all(w.bridge for w, _ in owner[n])}
if bridged:
    inside = np.array(sorted(bridged))
    B[inside] = np.maximum(B[inside], np.array([max((B[m] for m, _, _ in adj[n] if m not in bridged), default=-99) for n in inside]))
    # Straight lines between the ends: the steady state of the network, solved at once.
    at_, M, rhs = {n: i for i, n in enumerate(inside)}, lil_matrix((len(inside), len(inside))), np.zeros(len(inside))
    for n, i in at_.items():
        M[i, i] = 1e-9
        for m, l, _ in adj[n]:
            k = 1 / max(l, .1)
            M[i, i] += k
            if m in at_:
                M[i, at_[m]] -= k
            else:
                rhs[i] += k * B[m]
    B[inside] = spsolve(M.tocsr(), rhs)

# ---- What every bridge crosses ----
lower = list(ways.values()) + under
tree = STRtree([w.line for w in lower])
crossings, pins, crossed_by = [], set(), defaultdict(set)
for w in ways.values():
    if w.layer <= 0 or not (w.bridge or w.fast):
        continue
    for k in tree.query(w.line):
        v = lower[k]
        if v is w or v.layer >= w.layer or v.layer < 0 or v.tags.get('tunnel'):
            continue
        hit = w.line.intersection(v.line)
        if hit.is_empty:
            continue
        for q in getattr(hit, 'geoms', [hit]):
            q = q.representative_point()
            if hasattr(v, 'n') and any(key(w.pts[i]) == key((q.x, q.y)) for i in (0, -1)):
                continue
            s, r = w.line.project(q), v.line.project(q)
            i, j = int(np.searchsorted(w.cum, s)), int(np.searchsorted(v.cum, r))
            i, j = min(max(i, 1), len(w.pts) - 1), min(max(j, 1), len(v.pts) - 1)
            d1, d2 = np.subtract(w.pts[i], w.pts[i - 1]), np.subtract(v.pts[j], v.pts[j - 1])
            sin = abs(d1[0] * d2[1] - d1[1] * d2[0]) / (np.hypot(*d1) * np.hypot(*d2))
            if sin < .12:
                continue
            reach = min(30, (v.width / 2 + 1.5 + w.width / 2 * math.sqrt(1 - sin * sin)) / sin)
            over = [n for n, c in zip(w.n, w.cum) if abs(c - s) <= reach] or [w.n[i]]
            thick = .55 if w.foot else 1.15
            clear = {'rail': 6.0, 'water': 0, 'footway': 2.7, 'service': 4.2}.get(v.kind, 5.1) + thick
            crossings.append((w, over, v, v.n[j] if hasattr(v, 'n') else None, (q.x, q.y), clear))
            crossed_by[w.id].add(v.id)
            if hasattr(v, 'n') and v.layer == 0 and not v.foot:
                pins.update(n for n, c in zip(v.n, v.cum) if abs(c - r) <= w.width / 2 + 9)
stamp()
print(len(ways), 'ways,', N, 'nodes,', sum(w.bridge for w in ways.values()), 'bridges,', len(crossings), 'crossings')

# Roads that leave another at a narrow angle share its surface until they part: tie their nodes together.
ties = []
for n, own in owner.items():
    arms = [(w, i, d) for w, i in own for d in (1, -1) if 0 <= i + d < len(w.n) and (w.fast or w.link or w.bridge)]
    for a in range(len(arms)):
        for b in range(a + 1, len(arms)):
            (u, i, d), (v, j, e) = arms[a], arms[b]
            if u is v:
                continue
            far = lambda w, i, d: np.subtract(w.pts[min(max(i + 3 * d, 0), len(w.pts) - 1)], w.pts[i])
            p, q = far(u, i, d), far(v, j, e)
            if np.dot(p, q) < .55 * np.hypot(*p) * np.hypot(*q):
                continue
            k = j
            for m in range(i + d, len(u.n) if d > 0 else -1, d):
                while 0 <= k + e < len(v.n) and math.dist(v.pts[k + e], u.pts[m]) < math.dist(v.pts[k], u.pts[m]):
                    k += e
                gap = math.dist(v.pts[k], u.pts[m])
                if gap > (u.width + v.width) / 2 + .6:
                    break
                if u.n[m] != v.n[k]:
                    ties.append((u.n[m], v.n[k]))
for a, b in ties:
    adj[a].append((b, .6, len(steep)))
    adj[b].append((a, .6, len(steep)))
    steep.append(.02)
steep = np.array(steep)

# ---- Heights: as low as the crossings allow, coming down at the slope of each road ----
source = {}


def descend(tops):
    """Largest height that each node needs, and the edge by which it got it."""
    Z, via = B.copy(), {}
    heap = [(-h, n) for n, h in tops.items() if h > B[n]]
    for h, n in heap:
        Z[n] = max(Z[n], -h)
    heapq.heapify(heap)
    while heap:
        h, n = heapq.heappop(heap)
        if -h < Z[n] - 1e-9:
            continue
        for m, l, e in adj[n]:
            z = -h - l * steep[e]
            if z > Z[m] + 1e-6:
                Z[m] = z
                via[m] = (n, e)
                heapq.heappush(heap, (-z, m))
    return Z, via


tops = {}
main_bridge = [w for w in ways.values() if 'Rosario' in w.tags.get('bridge:name', w.tags.get('name', '')) and w.tags.get('bridge') == 'cantilever' or w.tags.get('name') == 'Puente Nuestra Señora del Rosario']
stamp()
print('Rosario-Victoria pieces in the map:', len(main_bridge))
for turn in range(40):
    Z, via = descend(tops)
    new = {}
    for w, over, v, n, at, clear in crossings:
        if v.kind == 'water':
            continue
        # A crossed road that is lifted itself (three levels) pushes what is above it.
        low = Z[n] if n is not None else float(ground(*at))
        if n is not None and n in pins:
            low = B[n]
        for m in over:
            new[m] = max(new.get(m, -99), low + clear)
    # Streets that go under a bridge stay down: the ramps that would lift them get steeper instead.
    worse = 0
    for n in pins:
        if Z[n] > B[n] + .12:
            worse += 1
            m = n
            for _ in range(400):
                if m not in via:
                    break
                m, e = via[m]
                steep[e] = min(.16, steep[e] * 1.12)
    if new == tops and not worse:
        break
    tops = new
stamp()
print('settled after', turn, 'rounds; streets still lifted under a bridge:', worse)

# Rounded crests and sags: relax the network, never below what it has to clear.
lifted = np.array(sorted({n for n in range(N) if Z[n] > B[n] + .02}))
edge = {m for n in lifted for m, _, _ in adj[n]} | set(lifted.tolist())
for _ in range(3):
    edge |= {m for n in list(edge) for m, _, _ in adj[n]}
free = np.array(sorted(n for n in edge if n not in pins and len(adj[n]) > 1))
floor = np.where(np.isin(np.arange(N), list(bridged)), np.minimum(B, Z), B)
for n, h in tops.items():
    floor[n] = max(floor[n], h)
width = max(len(adj[n]) for n in free)
near = np.zeros((len(free), width), int)
wt = np.zeros((len(free), width))
for i, n in enumerate(free):
    for k, (m, l, _) in enumerate(adj[n]):
        near[i, k], wt[i, k] = m, 1 / max(l, .5)
wt /= wt.sum(1, keepdims=True)
for _ in range(70):
    Z[free] = np.maximum(Z[free] * .4 + (Z[near] * wt).sum(1) * .6, floor[free])
raise_ = Z - G
stamp()
print('highest deck over its ground', round(float(raise_.max()), 1))

# ---- Stretches ----
class Run:
    """A stretch of road that leaves the ground: positions, heights, sideways directions and whether it is a deck."""


runs, report = [], defaultdict(lambda: [0, 0.0, 0.0])
pieces = {}
over_nodes = {n for _, over, _, _, _, _ in crossings for n in over}
for w in ways.values():
    up = np.array([raise_[n] > .14 or (n in bridged and raise_[n] > .05) for n in w.n])
    if not up.any():
        continue
    # Close gaps under 25 m and drop specks.
    idx = np.flatnonzero(up)
    groups = np.split(idx, np.flatnonzero(np.diff(idx) > 5) + 1)
    spans = [(max(0, g[0] - 1), min(len(w.n) - 1, g[-1] + 1)) for g in groups if raise_[[w.n[i] for i in g]].max() > .3]
    if not spans:
        continue
    out, last = [], 0
    height = [max(0.0, float(raise_[n])) for n in w.n]
    flat = lambda a, b: [i for i in range(a, b + 1) if w.old[i] or i in (a, b)]
    for a, b in spans:
        if a > last:
            out.append((flat(last, a), False))
        out.append((list(range(a, b + 1)), True))
        last = b
        r = Run()
        r.way, r.a, r.b = w, a, b
        r.p = np.array(w.pts[a:b + 1])
        r.z = np.array([Z[n] for n in w.n[a:b + 1]])
        r.g = np.array([G[n] for n in w.n[a:b + 1]])
        r.deck = np.array([(w.foot and raise_[n] > .5) or (w.bridge and raise_[n] > .6) for n in w.n[a:b + 1]])
        d = np.diff(r.p, axis=0)
        # Continue the direction of the road that goes on past the end.
        def beyond(n, i):
            best = None
            for v, j in owner[n]:
                for e in (1, -1):
                    if 0 <= j + e < len(v.pts) and not (v is w and a <= j + e <= b):
                        q = np.subtract(v.pts[j + e], v.pts[j])
                        q = q / (np.hypot(*q) or 1)
                        c = float(np.dot(q, i))
                        if c > .75 and (best is None or c > best[0]):
                            best = (c, q)
            return None if best is None else best[1]
        d = d / np.hypot(d[:, 0], d[:, 1])[:, None]
        first, final = beyond(w.n[a], -d[0]), beyond(w.n[b], d[-1])
        d = np.vstack([d[:1] if first is None else -first[None], d, d[-1:] if final is None else final[None]])
        n1 = np.stack([-d[:, 1], d[:, 0]], 1)
        m = n1[:-1] + n1[1:]
        r.n = m / np.maximum((m * n1[1:]).sum(1), .5)[:, None]
        r.t = np.stack([r.n[:, 1], -r.n[:, 0]], 1)
        r.t /= np.hypot(r.t[:, 0], r.t[:, 1])[:, None]
        r.cum = w.cum[a:b + 1] - w.cum[a]
        runs.append(r)
        if w.bridge:
            e = report[w.tags.get('name', w.kind)]
            e[0] += 1
            e[1] = max(e[1], float((r.z - r.g).max()))
            slopes = np.abs(np.diff(r.z)) / np.maximum(np.diff(r.cum), .5)
            e[2] = max(e[2], float(slopes.max()))
    if last < len(w.n) - 1:
        out.append((flat(last, len(w.n) - 1), False))
    pieces[w.id] = [{'p': [round(c, 2) for i in ids for c in w.pts[i]], **({'h': [round(height[i], 2) for i in ids]} if raised else {})} for ids, raised in out]
for name, (n, h, s) in sorted(report.items(), key=lambda e: -e[1][0]):
    print(f'  {name[:44]:44s} {n:3d} pieces, up to {h:4.1f} m, steepest {s * 100:4.1f} %'.encode('ascii', 'replace').decode())

# ---- Geometry ----
SECTOR = 250
sheets = defaultdict(lambda: defaultdict(lambda: ([], [], [])))     # sector -> material -> positions, colours, triangles


def emit(mat, col, verts, faces, at=None):
    verts = np.asarray(verts, float)
    c = verts.mean(0) if at is None else at
    s = (math.floor(c[0] / SECTOR), math.floor(c[2] / SECTOR))
    V, C, F = sheets[s][mat]
    o = len(V)
    V.extend(map(tuple, verts))
    C.extend([col] * len(verts) if not isinstance(col, list) else col)
    F.extend(tuple(o + i for i in f) for f in faces)


hexa = lambda c: tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
CONCRETE, DARK, ASPHALT, WHITE, YELLOW, STEEL = map(hexa, ('b9b4a8', '8d897f', '6b6a68', 'e9e7df', 'd9b23a', '9aa0a3'))


def strip(r, i, mat, col, section, closed=False):
    """Extrudes a cross-section [(sideways, up), ...] between nodes i and i + 1 of a run, facing right of its direction."""
    for (u0, h0), (u1, h1) in zip(section, section[1:] + (section[:1] if closed else [])):
        q = []
        for k, u, h in ((i, u0, h0), (i + 1, u0, h0), (i + 1, u1, h1), (i, u1, h1)):
            q.append((r.p[k][0] + r.n[k][0] * u, r.z[k] + h, r.p[k][1] + r.n[k][1] * u))
        emit(mat, col, q, ((0, 1, 2), (0, 2, 3)))


def box(mat, col, c, t, along, across, y0, y1):
    n = (-t[1], t[0])
    v = [(c[0] + t[0] * a + n[0] * b, y, c[1] + t[1] * a + n[1] * b) for y in (y0, y1) for a, b in ((-along, -across), (along, -across), (along, across), (-along, across))]
    for f in ((4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0), (0, 1, 2, 3)):
        emit(mat, col, [v[i] for i in f], ((0, 1, 2), (0, 2, 3)), (c[0], 0, c[1]))


def column(c, r, y0, y1, seg=10):
    ring = [(c[0] + r * math.cos(2 * math.pi * i / seg), c[1] + r * math.sin(2 * math.pi * i / seg)) for i in range(seg)]
    emit('concrete', CONCRETE, [(x, y, z) for y in (y0, y1) for x, z in ring], [f for i in range(seg) for f in ((i, seg + i, (i + 1) % seg), ((i + 1) % seg, seg + i, seg + (i + 1) % seg))])


everything = list(ways.values())
road_tree = STRtree([w.line for w in everything])


def z_at(w, x, z):
    s = w.line.project(Point(x, z))
    return float(np.interp(s, w.cum, [Z[n] for n in w.n]))


def occupied(x, z, y, own, margin):
    """Whether another road passes here at about this height."""
    p = Point(x, z)
    for k in road_tree.query(p.buffer(12)):
        v = everything[k]
        if v is not own and v.line.distance(p) < v.width / 2 + margin and abs(z_at(v, x, z) - y) < 1.3:
            return True
    return False


rail_tree = STRtree([w.line for w in under])
lamps = 0
for r in runs:
    w, half = r.way, r.way.width / 2
    yellow = not w.oneway and not w.foot
    lanes = max(2, round((w.width - 2) / 3.6)) if w.oneway and not w.link else 1 if w.link and w.width < 8 else 2
    sides = {}
    for s in (-1, 1):
        for i in range(len(r.p) - 1):
            m, n = (r.p[i] + r.p[i + 1]) / 2, (r.n[i] + r.n[i + 1]) / 2
            q = m + n * s * (half + .3)
            sides[s, i] = not occupied(q[0], q[1], (r.z[i] + r.z[i + 1]) / 2, w, -.1)
    top = .035 if w.foot else .05
    for i in range(len(r.p) - 1):
        strip(r, i, 'floor' if w.foot else 'asphalt', CONCRETE if w.foot else ASPHALT, [(half, top), (-half, top)])
        deck = r.deck[i] and r.deck[i + 1]
        mid = (r.z[i] - r.g[i] + r.z[i + 1] - r.g[i + 1]) / 2
        if not w.foot:
            for s in (-1, 1):
                if sides[s, i]:
                    strip(r, i, 'paint', WHITE, [(s * (half - .45) + .07, top + .012), (s * (half - .45) - .07, top + .012)])
            if yellow:
                for u in (-.16, .16):
                    strip(r, i, 'paint', YELLOW, [(u + .06, top + .012), (u - .06, top + .012)])
            elif lanes > 1 and int(r.cum[i] / 5) % 2 == 0:
                for k in range(1, lanes):
                    u = -half + 1 + (w.width - 2) * k / lanes
                    strip(r, i, 'paint', WHITE, [(u + .07, top + .012), (u - .07, top + .012)])
        if deck:
            W = half + .42
            edge_ = [(W, .02), (W, -.45), (W - .9, -.55), (W - 1.3, -1.15), (-W + 1.3, -1.15), (-W + .9, -.55), (-W, -.45), (-W, .02)]
            if w.foot:
                edge_ = [(half + .1, 0), (half + .1, -.5), (-half - .1, -.5), (-half - .1, 0)]
            strip(r, i, 'concrete', CONCRETE, edge_[::-1])
        for s in (-1, 1):
            if not sides[s, i]:
                continue
            wall = [(s * (half + .2), -.2), (s * (half + .2), 1.05)]
            if w.foot:
                if deck:
                    for h in (.5, 1.05):
                        strip(r, i, 'metal', STEEL, [(s * half, h), (s * half, h + .06)])
                        strip(r, i, 'metal', STEEL, [(s * half, h + .06), (s * half, h)])
                    box('metal', STEEL, r.p[i] + r.n[i] * s * half, r.t[i], .03, .03, r.z[i], r.z[i] + 1.1)
                    strip(r, i, 'wall', STEEL, wall)
            elif deck:
                a, b = (half + .02, half + .42) if s > 0 else (-half - .42, -half - .02)
                j = [(a, .02), (a, .12), (a + .14, .32), (a + .18, .85), (b - .1, .85), (b, .02)] if s > 0 else [(a, .02), (a + .1, .85), (b - .18, .85), (b - .14, .32), (b, .12), (b, .02)]
                strip(r, i, 'concrete', CONCRETE, j)
                strip(r, i, 'wall', CONCRETE, wall)
            elif mid > 1.2:
                u = s * (half + .5)
                strip(r, i, 'metal', STEEL, [(u, .42), (u + .05, .5), (u, .58), (u + .05, .66), (u, .74)])
                strip(r, i, 'metal', STEEL, [(u, .74), (u + .05, .66), (u, .58), (u + .05, .5), (u, .42)])
                box('metal', DARK, r.p[i] + r.n[i] * u, r.t[i], .05, .05, r.z[i] - .5, r.z[i] + .72)
                strip(r, i, 'wall', STEEL, wall)
    # Piers, clear of what passes below; abutments where the deck meets the ground.
    since = 99.0
    every = 15 if w.foot else 21
    for i in range(1, len(r.p) - 1):
        since += r.cum[i] - r.cum[i - 1]
        before, after = r.deck[i - 1], r.deck[i + 1]
        if not r.deck[i]:
            continue
        if not before or not after or i == 1 and w.foot and not r.deck[0]:
            low = min(r.g[i], float(ground(*(r.p[i] + r.n[i] * half))), float(ground(*(r.p[i] - r.n[i] * half)))) - .4
            if r.z[i] - r.g[i] > .7:
                box('concrete', CONCRETE, r.p[i], r.t[i], .45, half + .42 if not w.foot else half, low, r.z[i] - .06)
                box('wall', CONCRETE, r.p[i], r.t[i], .45, half, low, r.z[i] - .3)
            since = 6
            continue
        if since < every or r.z[i] - r.g[i] < 2.2:
            continue
        c = Point(*r.p[i])
        reach = half + 1
        if any(everything[k] is not w and everything[k].line.distance(c) < everything[k].width / 2 + reach * .9 and z_at(everything[k], *r.p[i]) < r.z[i] - 2 for k in road_tree.query(c.buffer(24))):
            continue
        if any(under[k].kind == 'rail' and under[k].line.distance(c) < 3.2 + half * .7 for k in rail_tree.query(c.buffer(16))):
            continue
        since = 0
        low, soffit = float(ground(*r.p[i])) - .5, r.z[i] - (.5 if w.foot else 1.12)
        if w.foot:
            column(r.p[i], .28, low, soffit)
            box('wall', DARK, r.p[i], r.t[i], .28, .28, low, soffit)
            continue
        n = 1 if w.width < 8 else 2 if w.width < 13 else 3
        box('concrete', CONCRETE, r.p[i], r.t[i], .6, half - .5, soffit - .9, soffit)
        for k in range(n):
            u = 0 if n == 1 else (-1 + 2 * k / (n - 1)) * (half - 1.7)
            q = r.p[i] + r.n[i] * u
            column(q, .62 if n > 1 else .8, low, soffit - .85)
            box('wall', DARK, q, r.t[i], .6, .6, low, soffit)
    # Lamp posts of the avenue go up with it.
    if not w.foot and (w.fast or w.kind in ('primary', 'secondary')):
        s, since = 1, 20.0
        for i in range(1, len(r.p) - 1):
            since += r.cum[i] - r.cum[i - 1]
            if since < 36 or not sides[s, i] or r.z[i] - r.g[i] < 1:
                continue
            since = 0
            lamps += 1
            c, t = r.p[i] + r.n[i] * s * (half + .55), r.t[i]
            box('metal', DARK, c, t, .09, .09, r.z[i] - .6, r.z[i] + 9)
            tip = r.p[i] + r.n[i] * s * (half - 1.6)
            box('metal', DARK, (c + tip) / 2, t, .05, 1.1, r.z[i] + 8.9, r.z[i] + 9)
            box('lamp', (255, 225, 170), tip, t, .16, .4, r.z[i] + 8.84, r.z[i] + 8.96)

# ---- Embankments: a height map that carries the raised roads, slopes 1:2, and gives way to the streets beside them ----
cells = defaultdict(lambda: -99.0)
hw_, sz = 4000, None
gx0, gz0 = min(r.p[:, 0].min() for r in runs) - 60, min(r.p[:, 1].min() for r in runs) - 60
gx0, gz0 = math.floor(gx0 / CELL) * CELL, math.floor(gz0 / CELL) * CELL
nx = int((max(r.p[:, 0].max() for r in runs) + 60 - gx0) / CELL) + 2
nz = int((max(r.p[:, 1].max() for r in runs) + 60 - gz0) / CELL) + 2
earth = np.full((nz, nx), -99., 'f4')
core = np.full((nz, nx), -99., 'f4')
limit = np.full((nz, nx), 999., 'f4')
covered = np.zeros((nz, nx), bool)


def around(p, q, reach):
    i0, i1 = int((min(p[0], q[0]) - reach - gx0) / CELL), int((max(p[0], q[0]) + reach - gx0) / CELL) + 2
    j0, j1 = int((min(p[1], q[1]) - reach - gz0) / CELL), int((max(p[1], q[1]) + reach - gz0) / CELL) + 2
    i0, j0 = max(0, i0), max(0, j0)
    s = np.s_[j0:min(nz, j1), i0:min(nx, i1)]
    if s[0].start >= s[0].stop or s[1].start >= s[1].stop:
        return None
    x, z = np.meshgrid(gx0 + np.arange(s[1].start, s[1].stop) * CELL, gz0 + np.arange(s[0].start, s[0].stop) * CELL)
    d = np.subtract(q, p)
    raw = ((x - p[0]) * d[0] + (z - p[1]) * d[1]) / max(1e-6, d @ d)
    t = np.clip(raw, 0, 1)
    return s, t, raw * np.hypot(*d), np.hypot(x - p[0] - d[0] * t, z - p[1] - d[1] * t)


for r in runs:
    half = r.way.width / 2
    # Every cell takes the height of the nearest point of the run, not of whatever stretch is highest.
    reach = half + 5 + 2 * max(0, float((r.z - r.g).max()))
    whole = around(r.p.min(0), r.p.max(0), reach)
    if whole is None:
        continue
    win = whole[0]
    shape_ = whole[1].shape
    best, here, past = np.full(shape_, 1e9), np.zeros(shape_), np.zeros(shape_)
    last = len(r.p) - 2
    for i in range(last + 1):
        p, q = r.p[i], r.p[i + 1]
        deck = bool(r.deck[i] and r.deck[i + 1])
        got = around(p, q, reach)
        if got is None:
            continue
        s, t, along, d = got
        covered[s] |= d < half + 1.5
        if deck:
            continue
        len_ = float(np.hypot(*(q - p)))
        z = r.z[i] + (r.z[i + 1] - r.z[i]) * t - .13
        # In front of an abutment the bank falls away under the deck; a run that just ends is taken on by the next road.
        off = np.where((along < 0) & (i == 0 or bool(r.deck[i])), -along, 0) + np.where((along > len_) & (i == last or bool(r.deck[i + 1])), along - len_, 0)
        loose = (i == 0) & (along < -1.2) & (not r.deck[0]) | (i == last) & (along > len_ + 1.2) & (not r.deck[-1])
        w = np.s_[s[0].start - win[0].start:s[0].stop - win[0].start, s[1].start - win[1].start:s[1].stop - win[1].start]
        closer = (d < best[w]) & ~loose
        best[w] = np.where(closer, d, best[w])
        here[w] = np.where(closer, z, here[w])
        past[w] = np.where(closer, off, past[w])
    z = np.where(past > 1.2, here - 1.3 - past / 1.5, here)
    z = np.where(best < 1e8, z - np.maximum(0, best - half - 1.3) / 2, -99)
    earth[win] = np.maximum(earth[win], z)
    core[win] = np.maximum(core[win], np.where((best < half + .9) & (past <= 1.2), here, -99))
# Streets on the ground, and raised roads for those above them, keep their width.
near_runs = STRtree([LineString(r.p) if len(r.p) > 1 else Point(r.p[0]) for r in runs])
for w in ways.values():
    if w.foot or not len(near_runs.query(w.line.buffer(45))):
        continue
    kerb = 0 if w.fast else 2.2
    for i in range(len(w.pts) - 1):
        a, b = w.n[i], w.n[i + 1]
        if (w.bridge and raise_[a] > .6 and raise_[b] > .6):
            continue
        got = around(w.pts[i], w.pts[i + 1], w.width / 2 + 24)
        if got is None:
            continue
        s, t, _, d = got
        limit[s] = np.minimum(limit[s], Z[a] + (Z[b] - Z[a]) * t - .1 + np.maximum(0, d - w.width / 2 - 1.2 - kerb) * .9)
for ident, fp in houses.items():
    pts = [(fp[i], fp[i + 1]) for i in range(0, len(fp), 2)]
    if len(pts) < 3:
        continue
    c = pts[0]
    i, j = int((c[0] - gx0) / CELL), int((c[1] - gz0) / CELL)
    if not (0 <= i < nx and 0 <= j < nz) or earth[max(0, j - 20):j + 20, max(0, i - 20):i + 20].max(initial=-99) < -90:
        continue
    for p, q in zip(pts, pts[1:] + pts[:1]):
        got = around(p, q, 14)
        if got is not None:
            s, t, _, d = got
            limit[s] = np.minimum(limit[s], float(ground(*c)) + np.maximum(0, d - 1) * 1.2)
xg, zg = np.meshgrid(gx0 + np.arange(nx) * CELL, gz0 + np.arange(nz) * CELL, sparse=True)
some = earth > -90
nat = np.full_like(earth, 0)
jj, ii = np.nonzero(some | (np.roll(some, 1, 0) | np.roll(some, -1, 0) | np.roll(some, 1, 1) | np.roll(some, -1, 1)))
nat[jj, ii] = ground(gx0 + ii * CELL, gz0 + jj * CELL)
top = np.maximum(np.minimum(earth, limit), core)
top = np.where(some & (top > nat + .04), top, nat - .35)
high = some & (top > nat)
covered |= top > nat + .12
c4 = high[:-1, :-1] | high[1:, :-1] | high[:-1, 1:] | high[1:, 1:]
GRASS, WALL = np.array((122, 134, 84)), np.array(CONCRETE)
quads = 0
by_sector = defaultdict(list)
for j, i in zip(*np.nonzero(c4)):
    by_sector[math.floor((gx0 + (i + .5) * CELL) / SECTOR), math.floor((gz0 + (j + .5) * CELL) / SECTOR)].append((j, i))
for s, list_ in by_sector.items():
    seen, V, C, F = {}, [], [], []
    def vert(j, i, steep_):
        k = (j, i, steep_)
        if k not in seen:
            seen[k] = len(V)
            V.append((gx0 + i * CELL, float(top[j, i]), gz0 + j * CELL))
            C.append(tuple(WALL if steep_ else GRASS))
        return seen[k]
    for j, i in list_:
        h = [top[j, i], top[j, i + 1], top[j + 1, i], top[j + 1, i + 1]]
        flag = bool(max(h) - min(h) > 3.4)
        a, b, c, d = vert(j, i, flag), vert(j, i + 1, flag), vert(j + 1, i, flag), vert(j + 1, i + 1, flag)
        F += [(a, c, b), (b, c, d)] if abs(h[1] - h[2]) <= abs(h[0] - h[3]) else [(a, c, d), (a, d, b)]
        quads += 1
    sheets[s]['earth'] = (V, C, F)

# ---- Files ----
ORDER = ['asphalt', 'paint', 'concrete', 'metal', 'lamp', 'floor', 'earth', 'wall']
OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob('*.bin'):
    old.unlink()
total = tris = 0
for (cx, cz), mats in sheets.items():
    body = b''
    for name in ORDER:
        V, C, F = mats.get(name, ([], [], []))
        v = np.round((np.array(V, float).reshape(-1, 3) - (cx * SECTOR + 125, 0, cz * SECTOR + 125)) * 100).astype('<i2')
        f = np.array(F, '<u4').reshape(-1, 3)
        # Every face looks out; what was wound the other way shows from both sides anyway.
        body += struct.pack('<2I', len(v), len(f)) + v.tobytes() + b'\0' * (-v.nbytes % 4) + np.array(C, 'u1').reshape(-1, 3).tobytes() + b'\0' * (-3 * len(v) % 4) + (f if len(v) > 65535 else f.astype('<u2')).tobytes()
        body += b'\0' * (-len(body) % 4)
        tris += len(f)
    (OUT / f'{cx}_{cz}.bin').write_bytes(b'BRG1' + body)
    total += len(body)
# Where something generated for flat ground (a tree, a bench, a lamp) would stick out of a bank or a deck: 5 m cells.
cover = {}
for j, i in zip(*np.nonzero(covered)):
    x, z = gx0 + i * CELL, gz0 + j * CELL
    s = (math.floor(x / SECTOR), math.floor(z / SECTOR))
    k = int((z - s[1] * SECTOR) // 5) * 50 + int((x - s[0] * SECTOR) // 5)
    cover.setdefault(f'{s[0]}_{s[1]}', set()).add(k)
def packed(cells_):
    bits = bytearray(313)
    for k in cells_:
        bits[k >> 3] |= 1 << (k & 7)
    return bits.hex()
# The map gives ramps the width and both directions of an avenue.
shape = {w.id: ({'w': round(w.width, 1)} if w.fast else {}) | ({'one': 1} if w.oneway else {}) for w in ways.values() if w.fast}
JSON.write_text(json.dumps({'sectors': sorted(f'{a}_{b}' for a, b in sheets), 'shape': shape, 'roads': pieces, 'cover': {k: packed(v) for k, v in sorted(cover.items())}}, separators=(',', ':')) + '\n', 'utf8', newline='\n')
stamp()
print(len(runs), 'raised stretches,', len(sheets), 'sectors,', total // 1024, 'kB,', tris, 'triangles,', quads, 'bank cells,', lamps, 'lamps; json', JSON.stat().st_size // 1024, 'kB')
np.savez_compressed(CACHE / 'bridges.npz', pos=pos, Z=Z, G=G, top=top, nat=nat, org=(gx0, gz0))
