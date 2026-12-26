"""Cars seen on Argentine streets, at their published size, as one GLB plus the numbers the game needs.

Run: blender --background --factory-startup --python cars.py [-- preview] [-- preview name name ...]
Each car is a lofted shell (profile, belt line and plan curves from cars_data.py) into which windows, lamps, grilles,
door gaps and wheel arches are cut, so panels stay smooth across every cut. The driver's door is a separate part.
Shapes are modelled from dimensions and general proportions; there are no badges, logos or brand names on them.
`d` is the distance behind the nose; game axes otherwise (x driver's side, y up, z towards the nose).
"""
import json
import sys
from math import atan2, cos, hypot, pi, sin
from pathlib import Path
from time import time

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).parent))
import solids  # noqa: E402
from cars_data import CARS  # noqa: E402
from solids import box, both, cyl, lathe, prism, put, tube  # noqa: E402

ROOT = Path(__file__).parents[2]
CACHE = ROOT / 'tools/worldgen/cache/cars'
CACHE.mkdir(parents=True, exist_ok=True)

COLOURS = {
    'black': (0.012, 0.012, 0.014), 'plastic': (0.028, 0.028, 0.03), 'dark': (0.006, 0.006, 0.007), 'gap': (0.004, 0.004, 0.004), 'seam': (0.3, 0.3, 0.3),
    'chrome': (0.62, 0.64, 0.67), 'silver': (0.4, 0.42, 0.44), 'lens': (0.13, 0.145, 0.16), 'smoke': (0.05, 0.055, 0.06),
    'cloth': (0.03, 0.03, 0.034), 'rubber': (0.014, 0.014, 0.015), 'amber': (0.75, 0.2, 0.02), 'white': (0.82, 0.83, 0.85),
    'plate': (0.75, 0.76, 0.78), 'plateblue': (0.01, 0.06, 0.32), 'red': (0.42, 0.01, 0.015),
    'taxi': (0.84, 0.5, 0.012), 'police': (0.012, 0.05, 0.24),
}
GROUPS = ['Paint', 'Trim', 'Glass', 'Front', 'Rear']
PAINT, TRIM, GLASS, FRONT, REAR = range(5)
PALETTE = list(COLOURS)


def curve(points):
    """Monotone cubic (Fritsch-Carlson): no overshoot between the given points."""
    x, y = (np.array(v, float) for v in zip(*points))
    h, s = np.diff(x), np.diff(y) / np.diff(x)
    m = np.zeros(len(x))
    m[0], m[-1] = s[0], s[-1]
    for i in range(1, len(x) - 1):
        if s[i - 1] * s[i] > 0:
            a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (a + b) / (a / s[i - 1] + b / s[i])

    def at(q):
        q = min(max(q, x[0]), x[-1])
        i = min(int(np.searchsorted(x, q, 'right')) - 1, len(h) - 1)
        t = (q - x[i]) / h[i]
        return float((1 + 2 * t) * (1 - t) ** 2 * y[i] + t * (1 - t) ** 2 * h[i] * m[i] + t * t * (3 - 2 * t) * y[i + 1] + t * t * (t - 1) * h[i] * m[i + 1])

    return at


def smooth(t):
    t = min(1, max(0, t))
    return t * t * (3 - 2 * t)


def convex(points):
    pts = sorted(set((round(a, 5), round(b, 5)) for a, b in points))

    def half(seq):
        out = []
        for p in seq:
            while len(out) > 1 and (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0]) <= 1e-7:
                out.pop()
            out.append(p)
        return out[:-1]

    return half(pts) + half(pts[::-1])


def region(points, grow=0.0):
    """Half-planes (nu, nv, c): inside where nu*u + nv*v <= c."""
    out = []
    ring = convex(points)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        n = Vector((b[1] - a[1], a[0] - b[0])).normalized()
        out.append((n.x, n.y, n.x * a[0] + n.y * a[1] + grow))
    return out


VIEWS = {  # u axis, v axis, facing
    'left': ((0, 0, 1), (0, 1, 0), (1, 0, 0)), 'right': ((0, 0, 1), (0, 1, 0), (-1, 0, 0)),
    'front': ((1, 0, 0), (0, 1, 0), (0, 0, 1)), 'rear': ((1, 0, 0), (0, 1, 0), (0, 0, -1)), 'top': ((1, 0, 0), (0, 0, 1), (0, 1, 0)),
}


class Car:
    def __init__(self, name, c):
        self.name, self.c = name, c
        self.L, self.W, self.H, self.r = c['L'], c['W'], c['H'], c['r']
        self.hw = self.W / 2
        self.gc = c.get('gc', 0.17)
        self.axles = (c['fo'], c['fo'] + c['wb'])
        L, g = self.L, self.gc
        self.top, self.belt = curve(c['top']), curve(c['belt'])
        self.low = curve([(0, g + 0.2), (0.03, g + 0.08), (0.12, g + 0.02), (0.4, g), (L - 0.6, g), (L - 0.15, g + 0.05), (L - 0.03, g + 0.14), (L, g + 0.24)])
        k = c.get('square', 0.0)  # 0 rounded ends in plan, 1 boxy ends
        f = lambda v: v + (1 - v) * k * 0.6
        self.wide = curve([(0, f(0.74)), (0.03, f(0.835)), (0.1, f(0.905)), (0.25, f(0.955)), (0.55, 0.985), (1.0, 1), (L - 1.1, 1), (L - 0.5, f(0.975)), (L - 0.2, f(0.935)), (L - 0.07, f(0.88)), (L - 0.02, f(0.83)), (L, f(0.77))])
        self.tumble = c.get('tumble', 0.3)
        self.R = self.r * 1.1 + 0.03
        self.cowl, self.screen = c['screen']
        self.gate, self.glassend = c['rear']  # roof end, bottom of the rear glass
        self.build()

    def z(self, d):
        return self.L / 2 - d

    def section(self, d):
        w, lo, t = self.hw * self.wide(d), self.low(d), self.top(d)
        b = min(self.belt(d), t - 0.035)
        s = b - lo
        cr = self.c.get('crease', 0.74)
        pts = [(0, lo), (0.62 * w, lo), (0.9 * w, lo + 0.004)]
        pts += [(w * x, lo + s * f) for f, x in ((0.05, 0.955), (0.13, 0.975), (0.3, 0.99), (0.5, 1), (cr - 0.08, 0.998), (cr, 0.994), (cr + 0.045, 0.978), (0.93, 0.966), (1, 0.945))]
        h, xb = t - b, 0.945 * w
        xr = xb - self.tumble * h
        crown = min(0.045, h * 0.3)
        rise = h - crown
        up = [(xb - self.tumble * h * 0.3, b + 0.3 * rise), (xb - self.tumble * h * 0.62, b + 0.62 * rise), (xr + 0.004, b + 0.87 * rise), (xr - 0.022, b + 0.955 * rise), (xr - 0.065, b + rise), (xr * 0.55, t - crown * 0.3), (0, t)]
        hood = [(xb * x, b + h * y) for x, y in ((0.975, 0.3), (0.945, 0.5), (0.9, 0.66), (0.82, 0.8), (0.7, 0.89), (0.4, 0.97), (0, 1))]
        k = smooth((h - 0.06) / 0.28)
        return pts + [(hx + (ux - hx) * k, hy + (uy - hy) * k) for (ux, uy), (hx, hy) in zip(up, hood)]

    def place(self, x, y, d):
        q = (x / self.hw) ** 2
        bow = 0.11 * q * (1 - smooth(d / 1.0)) - 0.07 * q * smooth((d - self.L + 0.8) / 0.8)
        return Vector((x, y, self.z(d) - bow))

    def side(self, d, y, off=0.0, s=1):
        """Point on the flank."""
        pts = self.section(d)[2:]
        for a, b in zip(pts, pts[1:]):
            if a[1] <= y <= b[1] and b[1] > a[1]:
                t = (y - a[1]) / (b[1] - a[1])
                p = self.place(a[0] + (b[0] - a[0]) * t + off, y, d)
                return Vector((p.x * s, p.y, p.z))
        return Vector((s * (self.hw + off), y, self.z(d)))

    def loft(self):
        ends = [0, 0.006, 0.02, 0.04, 0.07, 0.11, 0.17, 0.24]
        ds = set(ends + [self.L - e for e in ends] + [p[0] for p in self.c['top']])
        for d in np.arange(0.32, self.L - 0.28, 0.12):
            if min(abs(d - e) for e in ds) > 0.05:
                ds.add(float(d))
        ds = sorted(ds)
        ds = [d for i, d in enumerate(ds) if i == 0 or d - ds[i - 1] > 0.004]
        bm = bmesh.new()
        rows = []
        for d in ds:
            half = [self.place(x, y, d) for x, y in self.section(d)]
            full = half + [Vector((-p.x, p.y, p.z)) for p in half[-2:0:-1]]
            rows.append([bm.verts.new(p) for p in full])
        n = len(rows[0])
        for a, b in zip(rows, rows[1:]):
            for i in range(n):
                bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        for row, flip in ((rows[0], True), (rows[-1], False)):
            for i in range(n // 2):
                q = (row[i], row[i + 1], row[(n - i - 1) % n], row[(n - i) % n])
                q = list(dict.fromkeys(q))
                if len(q) > 2:
                    bm.faces.new(q[::-1] if flip else q)
        bm.normal_update()
        if sum(f.normal.dot(f.calc_center_median() - Vector((0, 0.7, 0))) > 0 for f in bm.faces) < len(bm.faces) / 2:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.normal_update()
        self.N = bm.verts.layers.float_vector.new('N')
        self.G, self.C, self.D = (bm.faces.layers.int.new(k) for k in 'GCD')
        for v in bm.verts:
            v[self.N] = v.normal
        self.bm = bm

    def cut(self, view, planes, group=None, colour='black', only=None, face=0.25, near=None, door=False, remove=False, where=None):
        """Cuts a convex region seen from `view` out of the faces that look that way, and repaints it."""
        u, v, n = (Vector(a) for a in VIEWS[view]) if isinstance(view, str) else view
        faces = []
        for f in self.bm.faces:
            if only is not None and f[self.G] not in only or face is not None and f.normal.dot(n) < face:
                continue
            c = f.calc_center_median()
            if near and not near[0] <= self.L / 2 - c.z <= near[1] or where and not where(c):
                continue
            faces.append(f)
        # Faces that lie wholly outside are dropped first: cutting them would only add slivers.
        for nu, nv, c in planes:
            no = u * nu + v * nv
            faces = [f for f in faces if min(no.dot(x.co) for x in f.verts) < c - 1e-6]
        for nu, nv, c in planes:
            if not faces:
                return
            no = u * nu + v * nv
            faces = [f for f in faces if min(no.dot(x.co) for x in f.verts) < c - 1e-6]
            split = [f for f in faces if max(no.dot(x.co) for x in f.verts) > c + 1e-5]
            if not split:
                continue
            keep = set(faces) - set(split)
            geom = set(split)
            for f in split:
                geom.update(f.edges)
                geom.update(f.verts)
            out = bmesh.ops.bisect_plane(self.bm, geom=list(geom), dist=1e-6, plane_co=no * c, plane_no=no)['geom']
            faces = list(keep) + [f for f in out if isinstance(f, bmesh.types.BMFace) and no.dot(f.calc_center_median()) < c]
        if remove:
            bmesh.ops.delete(self.bm, geom=faces, context='FACES')
            return
        for f in faces:
            if door:
                f[self.D] = 1
            if group is not None:
                f[self.G], f[self.C] = group, PALETTE.index(colour)

    def line(self, view, path, width=0.006, **kw):
        """A panel gap: the paint itself, darker, so it does not break into dots on white cars seen from afar."""
        for a, b in zip(path, path[1:]):
            a, b = Vector(a), Vector(b)
            t = (b - a).normalized() * width / 2
            n = Vector((-t.y, t.x))
            self.cut(view, region([a - t + n, a - t - n, b + t + n, b + t - n]), PAINT, 'seam', only=(PAINT,), **kw)

    def sides(self, planes, *a, **kw):
        for v in ('left', 'right'):
            self.cut(v, planes, *a, **kw)

    def sideline(self, path, **kw):
        for v in ('left', 'right'):
            self.line(v, [(self.z(d), y) for d, y in path], **kw)

    # ---------------------------------------------------------------- cuts
    def build(self):
        c, z = self.c, self.z
        self.loft()
        # Wheel arches, cut first so later cuts skip them.
        clad = c.get('clad')
        if clad:
            self.cut('left', [(0, 1, clad)], TRIM, 'plastic', face=None)
        circle = lambda d, R: region([(z(d) + R * cos(a), self.r + R * sin(a)) for a in np.linspace(0, 2 * pi, 29)[:-1]])
        for d in self.axles:
            for s in (1, -1):
                hub = lambda p: p.x * s > 0.58 * self.hw
                if clad:
                    self.cut('left', circle(d, self.R + 0.065), TRIM, 'plastic', face=None, where=lambda p: hub(p) and p.x * s > 0.8 * self.hw)
                self.cut('left', circle(d, self.R), face=None, where=hub, remove=True)
        for f in self.bm.faces:
            if f.normal.y < -0.7 and f.calc_center_median().y < self.gc + 0.05:
                f[self.G], f[self.C] = TRIM, PALETTE.index('dark')
        self.windows()
        self.doors()
        lamp_y = self.fascia('front')
        self.fascia('rear')
        self.panels(lamp_y)
        if c.get('livery'):
            self.livery(c['livery'])
        self.collect()
        self.wells()
        self.extras()
        self.cabin()
        self.wheel()
        self.lamp_y = lamp_y

    def windows(self):
        c, z = self.c, self.z
        a, splits, low, high = c['glass']
        belt = lambda d: self.belt(d) + 0.012
        roof = lambda d: min(self.top(max(0, d - 0.085)) - 0.05, self.top(d) - 0.085)
        pts = [(z(a), belt(a)), (z(low), belt(low))]
        for d in np.linspace(a, high, 16):
            if roof(d) > belt(d) + 0.03:
                pts.append((z(d), roof(d)))
        self.dlo = region(pts, 0.016)
        self.sides(self.dlo, TRIM, 'black', face=0.3)
        marks = [a - 0.2, *splits, low + 0.3]
        for p, q in zip(marks, marks[1:]):
            e = [(1, 0, z(p) - 0.03), (-1, 0, -z(q) - 0.03)]
            self.sides(region(pts, -0.006) + e, GLASS, face=0.3, only=(TRIM,))
        for view, lo, hi, near in (('front', self.cowl, self.screen, (self.cowl - 0.12, self.screen + 0.12)), ('rear', self.glassend, self.gate, (self.gate - 0.05, self.glassend + 0.16))):
            if view == 'rear' and c.get('panelvan'):
                continue
            edge = []
            for d, k in ((lo, 1), (hi, 0)):
                s = self.section(d)
                edge.append((s[16][0], s[18][1]))
            (x0, y0), (x1, y1) = edge
            pane = [(s * x, y) for s in (1, -1) for x, y in ((x0, y0 + 0.02), (x1, y1 - 0.02))]
            self.cut(view, region(pane, 0.012), TRIM, 'black', only=(PAINT,), face=0.05, near=near)
            self.cut(view, region(pane, -0.022), GLASS, only=(TRIM,), face=0.05, near=near, where=lambda p: p.y > min(y0, y1))
        # Black cowl under the wipers.
        w = 0.8 * self.hw
        self.cut('top', region([(-w, z(self.cowl - 0.09)), (w, z(self.cowl - 0.09)), (w, z(self.cowl + 0.03)), (-w, z(self.cowl + 0.03))]), TRIM, 'plastic', only=(PAINT,), face=0.4)

    def doors(self):
        z, c = self.z, self.c
        df, db, dr = c['doors']
        sill = self.gc + 0.13
        self.sill = sill
        belt = lambda d: self.belt(d) + 0.012
        top = [(z(df), belt(df)), (z(db), belt(db))]
        rect = region([(z(df), sill), (z(db), sill), *top])
        inside = [(1, 0, z(df)), (-1, 0, -z(db))]
        n = Vector((top[1][1] - top[0][1], top[0][0] - top[1][0])).normalized() * -1
        if n.y > 0:
            n = -n
        above = [(n.x, n.y, n.x * top[0][0] + n.y * top[0][1])]
        for planes in (rect, self.dlo + inside + above):
            self.cut('left', planes, door=True, face=0.2, near=(df - 0.05, db + 0.05))
        self.sideline([(df, belt(df)), (df, sill + 0.03), (df + 0.03, sill), (db, sill), (db, belt(db))])
        back = [(dr, belt(dr)), (dr, 0.75 if dr > self.axles[1] - self.R else sill), ]
        self.sideline([(db, sill), (min(dr, self.axles[1] - self.R + 0.02), sill)])
        self.sideline(back)

    def fascia(self, end):
        """Lamps, grilles and trim, listed in cars_data.py as seen from in front or behind."""
        near = lambda wrap: (-0.1, wrap) if end == 'front' else (self.L - wrap, self.L + 0.1)
        lamp = 0.6
        for kind, points, *opt in self.c['nose' if end == 'front' else 'tail']:
            opt = opt[0] if opt else {}
            wrap = opt.get('wrap', 0.3)
            shapes = [[(s * x, y) for x, y in points] for s in (1, -1)]
            if opt.get('centre', min(p[0] for p in points) <= 0):
                shapes = [shapes[0] + shapes[1]]
            for sh in shapes:
                g = {'lamp': FRONT, 'tail': REAR}.get(kind, TRIM)
                reg = region(sh)
                self.cut(end, reg, g, 'black' if g != TRIM else kind, face=opt.get('face', 0.1), near=near(wrap), only=opt.get('only'))
                ys = [p[1] for p in sh]
                for i in range(opt.get('slats', 0)):
                    n = opt['slats']
                    y, h = min(ys) + (max(ys) - min(ys)) * (i + 1) / (n + 1), opt.get('thick', 0.006)
                    self.cut(end, [*reg, (0, 1, y + h), (0, -1, -y + h)], TRIM, opt.get('slat', 'smoke'), face=0.1, near=near(wrap), only=(TRIM,))
                if opt.get('bars'):
                    xs = [p[0] for p in sh]
                    n = opt['bars']
                    for i in range(n):
                        x, h = min(xs) + (max(xs) - min(xs)) * (i + 1) / (n + 1), opt.get('thick', 0.012)
                        self.cut(end, [*reg, (1, 0, x + h), (-1, 0, -x + h)], TRIM, opt.get('slat', 'smoke'), face=0.1, near=near(wrap), only=(TRIM,))
            if kind == 'lens':
                lamp = sum(p[1] for p in points) / len(points)
        return lamp

    def panels(self, lamp_y):
        c, z = self.c, self.z
        hood = c.get('hood', 0.14)
        w = [self.section(d)[13][0] - 0.015 for d in (hood, self.cowl * 0.6, self.cowl - 0.05)]
        path = [(w[0] * 0.86, z(hood)), (w[1], z(self.cowl * 0.6)), (w[2], z(self.cowl - 0.05))]
        for s in (1, -1):
            self.line('top', [(s * x, y) for x, y in path], face=0.3, near=(0, self.cowl))
        self.line('top', [(-w[0] * 0.86, z(hood)), (w[0] * 0.86, z(hood))], face=0.15, near=(0, 0.6))
        y = self.top(self.L - 0.12)
        fa, ra = self.axles
        self.sideline([(0.34, lamp_y - 0.06), (fa - self.R + 0.05, self.r + 0.25)])
        self.sideline([(self.L - 0.36, 0.62 + self.gc / 2), (ra + self.R - 0.04, self.r + 0.24)])
        gx, gy = c.get('gatex', 0.66) * self.hw, c.get('gatey', 0.5)
        if c.get('bed'):
            b0 = c['bed']
            self.sideline([(b0, self.belt(b0)), (b0, self.gc + 0.1)], width=0.02)
            x = 0.83 * self.hw
            self.cut('top', region([(-x, z(b0 + 0.05)), (x, z(b0 + 0.05)), (x, z(self.L - 0.07)), (-x, z(self.L - 0.07))]), TRIM, 'plastic', face=0.5, near=(b0, self.L))
            for i in range(1, 4):
                zz = z(b0 + (self.L - b0) * i / 4)
                self.cut('top', region([(-x, zz - 0.006), (x, zz - 0.006), (x, zz + 0.006), (-x, zz + 0.006)]), TRIM, 'gap', only=(TRIM,), face=0.5, near=(b0, self.L))
        self.line('rear', [(-gx, gy), (gx, gy)], near=(self.L - 0.5, self.L + 0.1), face=0.2)
        for s in (1, -1):
            self.line('rear', [(s * gx, gy), (s * gx * 1.02, y - 0.02)], near=(self.L - 0.5, self.L + 0.1), face=0.2)
        self.line('left', [(z(self.axles[1] + 0.1), self.belt(self.axles[1]) - 0.2), (z(self.axles[1] + 0.24), self.belt(self.axles[1]) - 0.2), (z(self.axles[1] + 0.24), self.belt(self.axles[1]) - 0.35), (z(self.axles[1] + 0.1), self.belt(self.axles[1]) - 0.35), (z(self.axles[1] + 0.1), self.belt(self.axles[1]) - 0.2)], width=0.005)

    def livery(self, kind):
        if kind == 'taxi':
            a, b = self.cowl, self.glassend
            n = Vector((self.belt(b) - self.belt(a), self.z(a) - self.z(b))).normalized()
            if n.y > 0:
                n = -n
            c = n.x * self.z(a) + n.y * (self.belt(a) + 0.03)
            self.cut('left', [(n.x, n.y, c), (1, 0, self.z(a - 0.1)), (-1, 0, -self.z(b + 0.12))], TRIM, 'taxi', only=(PAINT,), face=None)
        else:
            lo, hi = self.belt(2) - 0.33, self.belt(2) - 0.12
            self.cut('left', [(0.03, 1, hi), (-0.03, -1, -lo)], TRIM, 'police', only=(PAINT,), face=None)

    def collect(self):
        """Splits the shell into parts: faces with their colour and the normals of the uncut surface."""
        self.parts = {}
        for f in self.bm.faces:
            name = GROUPS[f[self.G]]
            if f[self.D]:
                name = 'Door' + name
            v = [x.co.copy() for x in f.verts]
            colour = PALETTE[f[self.C]]
            self.add(name, v, [x[self.N].copy().normalized() for x in f.verts], COLOURS[colour] if f[self.G] != PAINT or colour == 'seam' else (1, 1, 1))
        self.bm.free()

    def add(self, name, verts, normals, colour):
        self.parts.setdefault(name, []).append((verts, normals, colour))

    # ---------------------------------------------------------------- separate pieces
    def wells(self):
        for d in self.axles:
            for s in (1, -1):
                arc = [(self.z(d) + self.R * cos(a), self.r + self.R * sin(a)) for a in np.linspace(-0.45, pi + 0.45, 21)]
                x1 = 0.6 * self.hw
                pts = []
                for zz, y in arc:
                    lo = self.low(self.L / 2 - zz)
                    p = self.side(self.L / 2 - zz, max(y, lo + 0.02), 0, s)
                    pts.append((Vector((p.x, y, p.z)), Vector((s * x1, y, zz)), y > lo + 0.01))
                for (a, b, ka), (e, f, kb) in zip(pts, pts[1:]):
                    v = [a, b, f, e]
                    n = (b - a).cross(e - a).normalized()
                    self.add('Trim', v, [n] * 4, COLOURS['dark'])
                self.add('Trim', [p[1] for p in pts], [Vector((s, 0, 0))] * len(pts), COLOURS['dark'])
                if not self.c.get('clad'):
                    lip = [a + Vector((s * 0.002, 0, 0)) for a, b, k in pts if k]
                    tube('Paint', lip, 0.012, sides=5)

    def extras(self):
        c, z = self.c, self.z
        df, db, dr = c['doors']
        for s in (1, -1):
            door = 'Door' if s > 0 else ''
            # Mirror.
            d = c['glass'][0] + c.get('mirror', 0.17)
            p = self.side(d, self.belt(d) + 0.02, 0, s)
            y = p.y + 0.075
            box(door + 'Trim', p.x + s * 0.03, p.y + 0.015, p.z, 0.12, 0.03, 0.05, COLOURS['black'], 0.01)
            box(door + 'Paint', p.x + s * 0.125, y, p.z + 0.02, 0.19, 0.135 * c.get('mirrors', 1), 0.085, bevel=0.035, ry=-s * 0.12, taper=0.8)
            box(door + 'Trim', p.x + s * 0.125, y, p.z - 0.026, 0.165, 0.11 * c.get('mirrors', 1), 0.012, COLOURS['lens'], 0.004)
            for i, dd in enumerate((db - 0.17, dr - 0.17)):
                q = self.side(dd, self.belt(dd) - c.get('handle', 0.115), 0.016, s)
                mat = c.get('handles', 'Paint')
                box((door if i == 0 else '') + ('Paint' if mat == 'Paint' else 'Trim'), q.x, q.y, q.z, 0.022, 0.026, 0.17, COLOURS.get(mat, COLOURS['black']), 0.009)
            if c.get('rails'):
                a, b = self.screen + 0.25, self.gate - 0.15
                path = []
                for i, dd in enumerate(np.linspace(a, b, 7)):
                    sec = self.section(dd)[15]
                    path.append(Vector((s * (sec[0] - 0.03), sec[1] + (0.012 if i in (0, 6) else 0.045), z(dd))))
                tube('Trim', path, 0.014, COLOURS[c['rails']], 7)
            # Wipers.
            q = self.top(self.cowl)
            tube('Trim', [(s * 0.28 + 0.12, q + 0.012, z(self.cowl - 0.02)), (s * 0.28 - 0.4, self.top(self.cowl + 0.09) + 0.004, z(self.cowl + 0.075))], 0.006, COLOURS['black'], 5)
        # Plates: white with the blue Mercosur strip.
        for y, zz, s, d in ((c.get('platef', 0.45), 1, 1, 0), (c.get('plater', 0.75), -1, -1, self.L)):
            at = self.skin(y, d)
            box('Trim', 0, y, at + s * 0.006, 0.42, 0.135, 0.014, COLOURS['plate'], 0.0)
            box('Trim', 0, y + 0.052, at + s * 0.0075, 0.4, 0.028, 0.014, COLOURS['plateblue'], 0.0)
            for i in range(7):
                box('Trim', -0.15 + i * 0.05, y - 0.018, at + s * 0.0075, 0.026, 0.06, 0.014, COLOURS['gap'], 0.0)
        if c.get('spare'):
            self.tyre('Trim', Matrix.Translation((0, 0.88, z(self.L) - 0.1)) @ Matrix.Rotation(pi / 2, 4, 'Y'), 0.9)
        fin = self.gate - 0.12
        if c.get('fin', True):
            prism('Trim', [(z(fin) + 0.09, self.top(fin - 0.09) - 0.01), (z(fin) - 0.05, self.top(fin + 0.05) - 0.01), (z(fin) - 0.055, self.top(fin) + 0.06), (z(fin) - 0.01, self.top(fin) + 0.055)], -0.014, 0.014, COLOURS['black'], 0.006)
        else:
            tube('Trim', [(0, self.top(fin) - 0.01, z(fin)), (0, self.top(fin) + 0.3, z(fin) - 0.26)], 0.004, COLOURS['black'], 4)
        cyl('Trim', (-0.45 * self.hw, self.gc + 0.07, z(self.L - 0.1)), (0, 0, 1), 0.028, 0.16, COLOURS['silver'], 10)
        if c.get('bed') and c.get('bar'):
            b = c['bed']
            y = self.top(b + 0.2)
            tube('Trim', [(-0.8 * self.hw, y, z(b + 0.75)), (-0.72 * self.hw, y + 0.5, z(b + 0.25)), (0.72 * self.hw, y + 0.5, z(b + 0.25)), (0.8 * self.hw, y, z(b + 0.75))], 0.036, COLOURS[c['bar']], 10)
        if c.get('livery') == 'police':
            for s in (1, -1):
                self.text('POLICÍA', 0.2, s)
        if c.get('livery') == 'taxi':
            for s in (1, -1):
                self.text('TAXI', 0.16, s)

    def skin(self, y, d):
        """z of the nose (d=0) or tail (d=L) on the centre line at height y."""
        s = 1 if d == 0 else -1
        for i in range(1, 60):
            q = d + s * i * 0.008
            if self.low(q) <= y <= self.top(q):
                return self.z(q - s * 0.008)
        return self.z(d)

    def text(self, word, size, s):
        cu = bpy.data.curves.new('t', 'FONT')
        cu.body, cu.size, cu.align_x, cu.align_y, cu.resolution_u = word, size, 'CENTER', 'CENTER', 2
        ob = bpy.data.objects.new('t', cu)
        bpy.context.scene.collection.objects.link(ob)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(ob)
        d = (self.c['doors'][1] + 0.02) if len(word) > 4 else (self.c['doors'][0] + self.c['doors'][1]) / 2
        d = (self.c['doors'][0] + self.c['doors'][1]) / 2
        y = self.belt(d) - 0.24
        wide = 1.25
        for p in me.polygons:
            v = []
            for i in p.vertices:
                co = me.vertices[i].co
                v.append(self.side(d + s * co.x * wide * -1 if s < 0 else d - co.x * wide * -1, y + co.y, 0.004, s))
            n = Vector((s, 0, 0))
            if (v[1] - v[0]).cross(v[2] - v[0]).x * s < 0:
                v.reverse()
            self.add('DoorTrim' if s > 0 else 'Trim', v, [n] * len(v), COLOURS['white' if self.c['livery'] == 'police' else 'taxi'])

    def cabin(self):
        """A dark cabin with seats, dashboard and wheel: seen through the glass and past the open door."""
        c, z = self.c, self.z
        df, db, dr = c['doors']
        dash = c['glass'][0] + 0.1
        back = c.get('bed', self.L - 0.45) - 0.12
        if not c.get('bed'):
            back = min(back, self.glassend - 0.05)
        floor, w = self.gc + 0.09, self.hw - 0.09
        belt = min(self.belt(d) for d in (dash, db, back)) - 0.02
        cloth, black = COLOURS['cloth'], COLOURS['black']
        box('Trim', 0, floor, z((dash + back) / 2), 2 * w, 0.02, back - dash, COLOURS['dark'], 0)
        box('Trim', 0, (floor + belt) / 2, z(dash - 0.02), 2 * w, belt - floor, 0.02, COLOURS['dark'], 0)
        box('Trim', 0, (floor + belt) / 2, z(back), 2 * w, belt - floor, 0.02, COLOURS['dark'], 0)

        def wall(name, s, a, b):
            # A grid, not a box: it has to buckle together with the skin outside it.
            across, up = max(2, round((b - a) / 0.14)), 4
            at = lambda i, j: Vector((s * w, floor + (belt - floor) * j / up, z(a + (b - a) * i / across)))
            for i in range(across):
                for j in range(up):
                    self.add(name, [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], [Vector((-s, 0, 0))] * 4, cloth)

        wall('Trim', -1, dash, back)
        wall('Trim', 1, db + 0.01, back)
        wall('DoorTrim', 1, df + 0.02, db - 0.01)
        box('DoorTrim', w - 0.04, belt - 0.2, z((df + db) / 2), 0.07, 0.05, (db - df) * 0.6, black, 0.015)
        # Headlining.
        r0, r1 = self.screen + 0.03, self.gate - 0.05
        ring = [Vector((s * (self.section(d)[16][0] - 0.02), self.section(d)[16][1] - 0.03, z(d))) for d, s in ((r0, 1), (r0, -1), (r1, -1), (r1, 1))]
        self.add('Trim', ring, [Vector((0, -1, 0))] * 4, cloth)
        seat = self.seat = (round(0.215 * self.W, 3), round(0.17 + (self.H - 1.46) * 0.85 + c.get('sit', 0), 3), round(z(db) + 0.22, 3))
        sy, sz = seat[1] + 0.16, seat[2]
        rows = [(sz - 0.02, (seat[0], -seat[0]))]
        gap = 0.82
        if sz - gap > z(back) + 0.1:
            rows.append((sz - gap, (0.31 * self.W * 0.8, 0, -0.31 * self.W * 0.8)))
        for zz, xs in rows:
            for x in xs:
                wide = 0.5 if len(xs) == 2 else 0.44
                box('Trim', x, sy, zz + 0.08, wide, 0.16, 0.5, cloth, 0.05)
                box('Trim', x, sy + 0.36, zz - 0.25, wide * 0.94, 0.62, 0.13, cloth, 0.05, rx=-0.2)
                if x:
                    box('Trim', x, sy + 0.73, zz - 0.33, 0.25, 0.16, 0.08, cloth, 0.03, rx=-0.2)
        box('Trim', 0, belt - 0.06, z(dash + 0.2), 2 * w - 0.06, 0.2, 0.42, black, 0.05)
        box('Trim', 0, sy + 0.02, sz + 0.2, 0.2, 0.2, 0.7, black, 0.03)
        centre, tilt = Vector((seat[0], min(seat[1] + 0.7, belt + 0.09), sz + 0.27)), Matrix.Rotation(-0.45, 3, 'X')
        tube('Trim', [centre + tilt @ Vector((0.18 * cos(a), 0.18 * sin(a), 0)) for a in [2 * pi * i / 18 for i in range(18)]], 0.015, black, 6, True)
        for a in (0, pi, -pi / 2):
            tube('Trim', [centre, centre + tilt @ Vector((0.17 * cos(a), 0.17 * sin(a), 0))], 0.012, black, 5)
        tube('Trim', [centre, centre + Vector((0, -0.06, 0.3))], 0.03, black, 6)

    def tyre(self, mesh, move, k=1.0):
        r, w = self.r * k, self.c.get('tyre', 0.2) * 0.5
        rim = r * self.c.get('rim', 0.68)
        lathe(mesh, [(rim, -w * 0.92), (r * 0.93, -w), (r * 0.985, -w * 0.82), (r, -w * 0.5), (r, w * 0.5), (r * 0.985, w * 0.82), (r * 0.93, w), (rim, w * 0.92), (rim * 0.97, w * 0.7), (rim * 0.97, -w * 0.7)], COLOURS['rubber'], 26, move)
        return rim, w

    def wheel(self):
        rim, w = self.tyre('Wheel', Matrix())
        kind, n = self.c.get('wheel', ('five', 5))
        metal = COLOURS['silver'] if kind != 'steel' else (0.2, 0.21, 0.22)
        black = self.c.get('darkwheel')
        face = (0.05, 0.052, 0.056) if black else metal
        lathe('Wheel', [(rim, w * 0.93), (rim * 0.93, w * 0.9), (rim * 0.9, w * 0.2), (rim * 0.98, w * 0.2)], metal if not black else face, 26)
        cyl('Wheel', (w * 0.1, 0, 0), (1, 0, 0), rim * 0.95, 0.02, COLOURS['dark'], 24)
        cyl('Wheel', (w * 0.35, 0, 0), (1, 0, 0), rim * 0.62, 0.02, (0.16, 0.16, 0.17), 20)
        x0, x1 = w * 0.55, w * 0.84
        hub = rim * 0.24
        for i in range(n):
            a = 2 * pi * i / n
            pairs = ((-0.16, 0.07), (0.16, 0.07)) if kind == 'twin' else ((0, 0.17 if kind == 'five' else 0.075 if kind == 'multi' else 0.2),)
            for off, half in pairs:
                p = []
                for rad, h, x in ((hub * 0.7, half * 1.0, x1), (rim * 0.93, half * (0.62 if kind != 'steel' else 1), x1 * 0.93)):
                    p.append([(rad, off * rad + sgn * h * rim * (0.9 if rad < rim / 2 else 1), x) for sgn in (-1, 1)])
                turn = Matrix.Rotation(a, 4, 'X')
                ring = lambda dx: [turn @ Vector((x - dx, t, rad)) for rad, t, x in (*p[0], *p[1][::-1])]
                put('Wheel', solids.hull([ring(0.035), ring(0)]), face, 0.006, 1)
        cyl('Wheel', (x1 * 0.97, 0, 0), (1, 0, 0), hub, 0.03, face, 18, 0.008)
        cyl('Wheel', (x1 * 0.97 + 0.012, 0, 0), (1, 0, 0), hub * 0.5, 0.02, COLOURS['smoke'], 14)
        self.track = round(self.side(self.axles[0], self.belt(self.axles[0]) * 0.75).x - w - 0.022, 3)

    # ---------------------------------------------------------------- output
    def meshes(self):
        for name, parts in solids.groups.items():
            for me in parts:
                me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
                me.set_sharp_from_angle(angle=0.65)
                col = me.color_attributes['Color'].data
                for p in me.polygons:
                    self.add(name, [me.vertices[i].co.copy() for i in p.vertices], [me.corner_normals[i].vector.copy() for i in p.loop_indices], (1, 1, 1) if 'Paint' in name else tuple(col[p.loop_start].color)[:3])
        solids.groups.clear()
        out = []
        flip = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
        for name, faces in self.parts.items():
            verts, index, polys, normals, colours = [], {}, [], [], []
            for v, n, c in faces:
                p = []
                for co in v:
                    k = (round(co.x, 5), round(co.y, 5), round(co.z, 5))
                    if k not in index:
                        index[k] = len(verts)
                        verts.append(flip @ co)
                    p.append(index[k])
                if len(set(p)) < len(p):
                    keep = [i for i in range(len(p)) if p[i] not in p[:i]]
                    if len(keep) < 3:
                        continue
                    p, n = [p[i] for i in keep], [n[i] for i in keep]
                polys.append(p)
                normals += [flip @ q for q in n]
                colours += [(*c, 1)] * len(p)
            me = bpy.data.meshes.new(name)
            me.from_pydata(verts, [], polys)
            me.polygons.foreach_set('use_smooth', [True] * len(polys))
            me.normals_split_custom_set(normals)
            if 'Trim' in name or 'Paint' in name or name == 'Wheel':
                layer = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
                layer.data.foreach_set('color', np.array(colours, 'f').ravel())
                me.color_attributes.active_color_index = me.color_attributes.render_color_index = 0
            m = bpy.data.materials.new(f'{self.name}.{name}')
            m.use_nodes = True
            me.materials.append(m)
            ob = bpy.data.objects.new(f'{self.name}.{name}', me)
            bpy.context.scene.collection.objects.link(ob)
            out.append(ob)
        self.objects = out
        self.tris = {ob.name.split('.')[1]: sum(len(p.vertices) - 2 for p in ob.data.polygons) for ob in out}
        return self

    def spec(self):
        c = self.c
        df, db, _ = c['doors']
        r3 = lambda v: round(v, 3)
        half = [r3(self.W / 2), r3(self.H / 2), r3(self.L / 2)]
        return {
            'label': c['label'], 'size': half, 'wheelRadius': self.r, 'axleFront': r3(self.z(self.axles[0])), 'axleRear': r3(self.z(self.axles[1])),
            'track': self.track, 'wheelBase': c['wb'], 'seat': self.seat, 'lampY': r3(self.lamp_y), 'roof': r3(self.top((self.screen + self.gate) / 2)), 'roofZ': r3(self.z((self.screen + self.gate) / 2)),
            'door': {'front': r3(self.z(df)), 'length': r3(db - df), 'bottom': r3(self.sill), 'top': r3(self.top(db) - 0.07), 'side': r3(self.side(df, self.belt(df) - 0.15).x)},
        }


def preview(cars, paints):
    """Contact sheets of the front, the rear and the side."""
    scene = bpy.context.scene
    cols = min(4, len(cars))
    for i, car in enumerate(cars):
        at = Vector(((i % cols) * 3.3 + (i // cols % 2) * 0.6, (i // cols) * 6.6, 0))
        paint = paints[i % len(paints)] if not car.c.get('livery') else ((0.9, 0.9, 0.9) if car.c['livery'] == 'police' else (0.01, 0.01, 0.012))
        for ob in car.objects:
            part = ob.name.split('.')[1]
            shader = next(n for n in ob.active_material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
            col = shader.inputs['Base Color']
            shader.inputs['Roughness'].default_value = 0.45
            if 'Paint' in part:
                col.default_value = (*paint, 1)
                shader.inputs['Coat Weight'].default_value, shader.inputs['Roughness'].default_value, shader.inputs['Metallic'].default_value = 1, 0.3, 0.3
            elif 'Glass' in part:
                col.default_value, shader.inputs['Alpha'].default_value, shader.inputs['Roughness'].default_value = (0.01, 0.02, 0.025, 1), 0.66, 0.05
            elif part in ('Front', 'Rear'):
                e = (1, 0.93, 0.8, 1) if part == 'Front' else (0.8, 0.01, 0.02, 1)
                col.default_value = e
                shader.inputs['Emission Color'].default_value, shader.inputs['Emission Strength'].default_value = e, 0.8 if part == 'Front' else 0.25
            else:
                v = ob.active_material.node_tree.nodes.new('ShaderNodeVertexColor')
                v.layer_name = 'Color'
                ob.active_material.node_tree.links.new(v.outputs['Color'], col)
            ob.location = at
            if part == 'Wheel':
                for d in car.axles:
                    for s in (1, -1):
                        o = bpy.data.objects.new('w', ob.data)
                        o.location = at + Vector((s * car.track, -car.z(d), car.r))
                        o.rotation_euler.z = 0 if s > 0 else pi
                        scene.collection.objects.link(o)
                ob.hide_render = True
    bpy.ops.mesh.primitive_plane_add(size=200)
    bpy.context.object.data.materials.append(bpy.data.materials.new('ground'))
    bpy.context.object.active_material.use_nodes = True
    next(n for n in bpy.context.object.active_material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (0.12, 0.12, 0.12, 1)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples, scene.cycles.use_denoising = 10, True
    scene.view_settings.view_transform = 'Standard'
    rows = (len(cars) + cols - 1) // cols
    scene.render.resolution_x, scene.render.resolution_y = (1500, 240 + 300 * rows)
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0.5, 0.58, 0.68, 1)
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 2.6, 0.05, (0.8, 0.3, 0.5)
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    cam.data.type = 'ORTHO'
    scene.collection.objects.link(cam)
    scene.camera = cam
    mid = Vector(((cols - 1) * 1.65 + 0.3, (rows - 1) * 3.3, 0.6))
    for name, direction in (('front', (0.62, -1, 0.42)), ('rear', (-0.62, 1, 0.42)), ('side', (1, -0.02, 0.12))):
        if f'no{name}' in args:
            continue
        v = Vector(direction).normalized()
        cam.location = mid + v * 60
        cam.rotation_euler = (-v).to_track_quat('-Z', 'Y').to_euler()
        sun.rotation_euler.z = 0.5 if name != 'rear' else 0.5 + pi
        cam.data.ortho_scale = (cols * 2.7 + 3.4) if name != 'side' else 6.4 * cols
        scene.render.filepath = str(CACHE / f'{name}-{cars[0].name}.png')
        bpy.ops.render.render(write_still=True)


args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
chosen = [a for a in args if a in CARS] or list(CARS)
bpy.ops.wm.read_factory_settings(use_empty=True)
cars = []
for name in chosen:
    t = time()
    cars.append(Car(name, CARS[name]).meshes())
    print('CAR', name, round(time() - t, 1), 's', sum(cars[-1].tris.values()), cars[-1].tris, cars[-1].seat, cars[-1].track)
if len(chosen) == len(CARS):
    bpy.ops.export_scene.gltf(filepath=str(CACHE / 'cars.glb'), export_format='GLB', export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_materials='EXPORT')
    data = {c.name: c.spec() for c in cars}
    (ROOT / 'client/src/game/vehicle/carSpecs.json').write_text('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}' for k, v in data.items()) + '\n}\n', encoding='utf-8', newline='\n')
if 'preview' in args:
    preview(cars, [(0.6, 0.62, 0.64), (0.35, 0.012, 0.015), (0.75, 0.75, 0.75), (0.03, 0.09, 0.25), (0.1, 0.11, 0.12)])
