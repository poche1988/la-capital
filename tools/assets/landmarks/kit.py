"""Modelling kit for Rosario's landmarks (Blender 5.3).

Everything is built in metres in a local frame: x east, y north, z up, so the standard glTF export (y up, z south) lands
straight on the game's axes. `at()` nests frames; a wall frame has x along the wall, the street on -y and the building on +y.

Two levels of detail: what is emitted inside `detail()` is only drawn near the player. `solid_*` feeds the collision mesh.
Materials are names that the client maps to its PBR materials (see landmarkMaterials.ts); colours are real sRGB colours.
"""
import math, random
from contextlib import contextmanager
import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

TAU = math.tau


def rgb(h):
    h = h.lstrip('#')
    f = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
    return tuple(f(int(h[i:i + 2], 16) / 255) for i in (0, 2, 4)) + (1.0,)


def shade(c, k):
    return tuple(min(1, v * k) for v in (c if isinstance(c, tuple) else rgb(c))[:3]) + (1.0,)


def area(r):
    return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r))) / 2


def ccw(r):
    r = [tuple(p) for p in r]
    if r[0] == r[-1]:
        r = r[:-1]
    return r if area(r) > 0 else r[::-1]


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def ngon(n, r, cx=0, cy=0, turn=0, ry=None):
    return [(cx + r * math.cos(turn + TAU * i / n), cy + (ry or r) * math.sin(turn + TAU * i / n)) for i in range(n)]


def arc(cx, cy, r, a0, a1, n, ry=None):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + (ry or r) * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def offset(path, d, closed=True):
    """Moves a path to its right (outwards for a counter-clockwise ring) with mitred corners."""
    n, out = len(path), []
    for i in range(n):
        dirs = []
        for a, b in ((i - 1, i), (i, i + 1)):
            if not closed and (a < 0 or b >= n):
                continue
            p, q = path[a % n], path[b % n]
            l = math.hypot(q[0] - p[0], q[1] - p[1]) or 1
            dirs.append(((q[1] - p[1]) / l, -(q[0] - p[0]) / l))
        if len(dirs) == 1:
            dirs *= 2
        (ax, ay), (bx, by) = dirs
        k = max(.3, 1 + ax * bx + ay * by)
        out.append((path[i][0] + d * (ax + bx) / k, path[i][1] + d * (ay + by) / k))
    return out


class Kit:
    def __init__(s, name):
        s.name, s.buf, s.hit = name, {}, ([], [])
        s.T = [(1, 0, 0, 0, 0)]
        s.lod = 'A'
        s.rng = random.Random(name)
        s.trees = []   # (x, y, species, height)
        s.floors = []  # walkable paving at street level: people keep walking there, only the generated ground and trees go
        s.clears = []  # rings where the generated trees, benches, paths and lawns give way

    # --- frames ---------------------------------------------------------------------------------------------------
    @contextmanager
    def at(s, x=0, y=0, z=0, deg=0):
        c, n, X, Y, Z = s.T[-1]
        a = math.radians(deg)
        s.T.append((c * math.cos(a) - n * math.sin(a), n * math.cos(a) + c * math.sin(a), X + c * x - n * y, Y + n * x + c * y, Z + z))
        try:
            yield s
        finally:
            s.T.pop()

    @contextmanager
    def detail(s):
        was, s.lod = s.lod, 'D'
        try:
            yield s
        finally:
            s.lod = was

    def wall(s, p, q, z=0):
        return s.at(p[0], p[1], z, math.degrees(math.atan2(q[1] - p[1], q[0] - p[0])))

    def sides(s, ring, z=0, only=None):
        """Yields (index, length) with the frame of each wall of a counter-clockwise ring."""
        for i, p in enumerate(ring):
            q = ring[(i + 1) % len(ring)]
            if only is None or i in only:
                with s.wall(p, q, z):
                    yield i, math.hypot(q[0] - p[0], q[1] - p[1])

    def pt(s, p):
        c, n, X, Y, Z = s.T[-1]
        return (X + c * p[0] - n * p[1], Y + n * p[0] + c * p[1], Z + p[2])

    # --- raw geometry ---------------------------------------------------------------------------------------------
    def emit(s, mat, col, verts, faces, smooth=False):
        V, F, C, S = s.buf.setdefault((mat, s.lod), ([], [], [], []))
        o = len(V)
        V.extend(s.pt(v) for v in verts)
        C.extend([col if isinstance(col, tuple) else rgb(col)] * len(verts))
        F.extend(tuple(o + i for i in f) for f in faces)
        S.extend([smooth] * len(faces))

    def quad(s, mat, col, a, b, c, d):
        s.emit(mat, col, (a, b, c, d), ((0, 1, 2, 3),))

    def poly(s, mat, col, ring, z, up=True, holes=()):
        loops = [[Vector((*p, 0)) for p in r] for r in (ring, *holes)]
        flat = [p for l in loops for p in l]
        tris = []
        for t in tessellate_polygon(loops):
            a, b, c = (flat[i] for i in t)
            turn = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)
            if abs(turn) > 1e-9:
                tris.append(t if (turn > 0) == up else t[::-1])
        s.emit(mat, col, [(p.x, p.y, z) for p in flat], tris)

    def box(s, mat, col, x0, x1, y0, y1, z0, z1, bottom=True):
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        f = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
        for face in f + ([(3, 2, 1, 0)] if bottom else []):
            s.emit(mat, col, [v[i] for i in face], ((0, 1, 2, 3),))

    def prism(s, mat, col, ring, z0, z1, top=True, bottom=False, topmat=None, topcol=None):
        ring = ccw(ring)
        for i, p in enumerate(ring):
            q = ring[(i + 1) % len(ring)]
            s.quad(mat, col, (*p, z0), (*q, z0), (*q, z1), (*p, z1))
        if top:
            s.poly(topmat or mat, topcol or col, ring, z1)
        if bottom:
            s.poly(mat, col, ring, z0, up=False)

    def loft(s, mat, col, a, za, b, zb, smooth=False):
        """Skin between two rings with the same number of points."""
        n = len(a)
        if smooth:
            s.emit(mat, col, [(*p, za) for p in a] + [(*p, zb) for p in b], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], True)
        else:
            for i in range(n):
                j = (i + 1) % n
                s.quad(mat, col, (*a[i], za), (*a[j], za), (*b[j], zb), (*b[i], zb))

    def lathe(s, mat, col, profile, x=0, y=0, z=0, seg=16, sharp=35, sx=1, sy=1, a0=0, a1=360):
        """Revolves [(r, z), ...] (bottom to top). Corners sharper than `sharp` degrees keep a hard edge."""
        runs, run = [], [profile[0]]
        for i in range(1, len(profile)):
            run.append(profile[i])
            if i + 1 < len(profile):
                (r0, z0), (r1, z1), (r2, z2) = profile[i - 1:i + 2]
                turn = math.degrees(math.atan2(z2 - z1, r2 - r1) - math.atan2(z1 - z0, r1 - r0))
                if abs((turn + 180) % 360 - 180) > sharp:
                    runs.append(run)
                    run = [profile[i]]
        runs.append(run)
        full = a1 - a0 >= 360
        cols = seg if full else seg + 1
        ang = [math.radians(a0 + (a1 - a0) * i / seg) for i in range(cols)]
        for run in runs:
            v = [(x + r * math.cos(a) * sx, y + r * math.sin(a) * sy, z + h) for r, h in run for a in ang]
            f = []
            for k in range(len(run) - 1):
                for i in range(seg):
                    j = (i + 1) % cols
                    quad = (k * cols + i, k * cols + j, (k + 1) * cols + j, (k + 1) * cols + i)
                    if run[k][0] < 1e-6:
                        quad = (quad[0], quad[2], quad[3])
                    elif run[k + 1][0] < 1e-6:
                        quad = quad[:3]
                    f.append(quad)
            s.emit(mat, col, v, f, seg > 6)

    def tube(s, mat, col, a, b, r, seg=6, r1=None):
        """Straight round bar between two points."""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        u = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized()
        w = d.cross(u)
        r1 = r if r1 is None else r1
        ring = lambda c, k: [tuple(c + u * math.cos(TAU * i / seg) * k + w * math.sin(TAU * i / seg) * k) for i in range(seg)]
        s.emit(mat, col, ring(a, r) + ring(b, r1), [(i, (i + 1) % seg, seg + (i + 1) % seg, seg + i) for i in range(seg)], True)

    def sweep(s, mat, col, path, profile, z=0, closed=True):
        """Moulding: `profile` is [(out, z), ...] from bottom to top, run along the right side of `path`."""
        rows = [offset(path, o, closed) for o, _ in profile]
        n = len(path)
        for k in range(len(profile) - 1):
            za, zb = z + profile[k][1], z + profile[k + 1][1]
            for i in range(n if closed else n - 1):
                j = (i + 1) % n
                s.quad(mat, col, (*rows[k][i], za), (*rows[k][j], za), (*rows[k + 1][j], zb), (*rows[k + 1][i], zb))
        if not closed:
            for i, turn in ((0, 1), (n - 1, -1)):
                pts = [(*rows[k][i], z + profile[k][1]) for k in range(len(profile))]
                pts += [(*path[i], z + profile[-1][1]), (*path[i], z + profile[0][1])]
                f = tuple(range(len(pts)))
                s.emit(mat, col, pts, (f if turn > 0 else f[::-1],))

    # --- collision ------------------------------------------------------------------------------------------------
    def solid(s, ring, z0, z1):
        ring = ccw(ring)
        V, F = s.hit
        o, n = len(V), len(ring)
        V.extend(s.pt((*p, z)) for z in (z0, z1) for p in ring)
        for i in range(n):
            j = (i + 1) % n
            F += [(o + i, o + j, o + n + j), (o + i, o + n + j, o + n + i)]
        for t in tessellate_polygon([[Vector((*p, 0)) for p in ring]]):
            a, b, c = (ring[i] for i in t)
            up = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]) > 0
            F.append(tuple(o + n + i for i in (t if up else t[::-1])))

    def solid_box(s, x0, x1, y0, y1, z0, z1):
        s.solid(rect(x0, y0, x1, y1), z0, z1)

    def ramp(s, x0, x1, y0, y1, z0, z1):
        """Walkable slope rising from z0 at y0 to z1 at y1 (what a flight of steps collides as)."""
        V, F = s.hit
        o = len(V)
        V.extend(s.pt(p) for p in ((x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1), (x0, y1, z0), (x1, y1, z0)))
        up = (0, 1, 2, 3) if y1 > y0 else (0, 3, 2, 1)
        F += [tuple(o + i for i in (up[0], up[1], up[2])), tuple(o + i for i in (up[0], up[2], up[3])), (o, o + 3, o + 4), (o + 1, o + 5, o + 2), (o + 4, o + 3, o + 2), (o + 4, o + 2, o + 5)]

    # --- architecture ---------------------------------------------------------------------------------------------
    def opening(s, o, col, mat):
        """Reveal, pane, frame and dressings of one opening; the wall around it is cut by `facade`."""
        u, z, w, h = o['u'], o['z'], o['w'], o['h']
        r, kind, rise = o.get('reveal', .28), o.get('kind', 'win'), o.get('arch', 0) * w / 2
        spring, half = z + h - rise, w / 2
        n = 0 if not rise else max(6, min(14, int(w * 5)))
        def line(g):  # outline grown by g, counter-clockwise from the bottom left
            k = half + g
            top = [(u + k * math.cos(math.pi * i / n), spring + (rise + g) * math.sin(math.pi * i / n)) for i in range(n + 1)] if n else [(u + k, z + h + g), (u - k, z + h + g)]
            return [(u - k, z), (u + k, z)] + top
        out = line(0)
        if n:
            for i in range(2, len(out) - 1):
                (a, za), (b, zb) = out[i], out[i + 1]
                s.quad(mat, col, (b, 0, zb), (a, 0, za), (a, 0, z + h), (b, 0, z + h))
        wallc = shade(col, .93)
        for i, a in enumerate(out):
            b = out[(i + 1) % len(out)]
            if a != b:
                s.quad(mat, wallc, (a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], r, b[1]), (a[0], r, a[1]))
        if kind == 'void':
            return
        fc = o.get('frame', '3b3a36')
        pane = o.get('pane') or ('lit' if s.rng.random() < .3 else 'glass')
        if kind in ('win', 'shop', 'glassdoor'):
            s.emit(pane, o.get('tint', '2c3a41'), [(a, r, b) for a, b in out], (tuple(range(len(out))),))
            f = o.get('fw', .07)
            inn = line(-f)
            inn[0], inn[1] = (u - half + f, z + f), (u + half - f, z + f)
            for i in range(len(out)):
                j = (i + 1) % len(out)
                if out[i] != out[j]:
                    s.quad('metal', fc, (out[i][0], r - .05, out[i][1]), (out[j][0], r - .05, out[j][1]), (inn[j][0], r - .05, inn[j][1]), (inn[i][0], r - .05, inn[i][1]))
            nx, nz = o.get('panes', (2, 2))
            with s.detail():
                for i in range(1, nx):
                    x = u - half + w * i / nx
                    top = spring + rise * math.sqrt(max(0, 1 - ((x - u) / half) ** 2)) if rise else z + h
                    s.box('metal', fc, x - .03, x + .03, r - .07, r, z, top, False)
                for i in range(1, nz):
                    zz = z + (spring - z if rise else h) * i / (nz - (1 if rise else 0) or 1)
                    s.box('metal', fc, u - half, u + half, r - .06, r, zz - .025, zz + .025)
        elif kind in ('shutter', 'door'):
            c = o.get('tint', '2f5a48' if kind == 'shutter' else '5a3a22')
            m = 'wood' if kind == 'door' else 'paint'
            s.emit(m, c, [(a, r, b) for a, b in out], (tuple(range(len(out))),))
            with s.detail():
                s.box(m, shade(c, .5), u - .02, u + .02, r - .03, r, z, z + h - .02, False)
                if kind == 'shutter':
                    for i in range(int((spring - z) / .16)):
                        s.box(m, shade(c, .8), u - half + .08, u + half - .08, r - .035, r, z + .06 + i * .16, z + .15 + i * .16, False)
                else:
                    for sx in (-1, 1):
                        for a, b in ((.06, .3), (.36, .92)):
                            x0, x1 = sorted((u + sx * half * .16, u + sx * half * .84))
                            s.box(m, shade(c, 1.35), x0, x1, r - .06, r, z + (spring - z) * a, z + (spring - z) * b, False)
        elif kind == 'blind':
            s.emit(mat, o.get('tint', shade(col, .9)), [(a, r, b) for a, b in out], (tuple(range(len(out))),))
        sw, sc, sm = o.get('trim', 0), o.get('trimcol', col), o.get('trimmat', mat)
        if sw:
            p = o.get('proud', .07)
            big = line(sw)
            for i in range(1, len(out) - 1 if n else len(out) - 0):
                j = (i + 1) % len(out)
                if out[i] == out[j]:
                    continue
                a, b, c, d = out[i], big[i], big[j], out[j]
                s.quad(sm, sc, (a[0], -p, a[1]), (b[0], -p, b[1]), (c[0], -p, c[1]), (d[0], -p, d[1]))
                s.quad(sm, sc, (b[0], -p, b[1]), (b[0], 0, b[1]), (c[0], 0, c[1]), (c[0], -p, c[1]))
                s.quad(sm, shade(sc, .9), (d[0], -p, d[1]), (d[0], 0, d[1]), (a[0], 0, a[1]), (a[0], -p, a[1]))
            if n:
                i, j = len(out) - 1, 0
                a, b, c, d = out[i], big[i], big[j], out[j]
                s.quad(sm, sc, (a[0], -p, a[1]), (b[0], -p, b[1]), (c[0], -p, c[1]), (d[0], -p, d[1]))
                s.quad(sm, sc, (b[0], -p, b[1]), (b[0], 0, b[1]), (c[0], 0, c[1]), (c[0], -p, c[1]))
            if o.get('key', n):
                s.box(sm, sc, u - .14, u + .14, -p - .1, 0, z + h - .1, z + h + sw + .14)
        if o.get('sill'):
            s.box(sm, sc, u - half - sw - .1, u + half + sw + .1, -.2, 0, z - .16, z)
            with s.detail():
                for sx in (-1, 1):
                    s.box(sm, sc, u + sx * half - .1, u + sx * half + .1, -.13, 0, z - .42, z - .16)
        hood = o.get('hood')
        if hood:
            e, zz = half + sw + .16, z + h + sw + .12
            s.box(sm, sc, u - e + .08, u + e - .08, -.14, 0, zz - .12, zz)
            s.box(sm, sc, u - e, u + e, -.26, 0, zz, zz + .14)
            if hood == 'ped':
                k = e * .5
                s.emit(sm, sc, [(u - e, -.26, zz + .14), (u + e, -.26, zz + .14), (u, -.26, zz + .14 + k), (u - e, 0, zz + .14), (u + e, 0, zz + .14), (u, 0, zz + .14 + k)], ((0, 1, 2), (1, 4, 5, 2), (3, 0, 2, 5)))
            elif hood == 'seg':
                pts = arc(u, zz + .14, e, 0, 180, 10, e * .42)
                s.emit(sm, sc, [(a, -.26, b) for a, b in pts], (tuple(range(len(pts))),))
                for a, b in zip(pts, pts[1:]):
                    s.quad(sm, sc, (a[0], -.26, a[1]), (a[0], 0, a[1]), (b[0], 0, b[1]), (b[0], -.26, b[1]))

    def facade(s, L, z0, z1, ops, mat='plaster', col='e8dcc4', x0=0):
        """Wall on y = 0 from x0 to L with real holes: `ops` are dicts read by `opening` (u = centre)."""
        ops = [o for o in ops if o['u'] - o['w'] / 2 > x0 + .02 and o['u'] + o['w'] / 2 < L - .02 and o['z'] + o['h'] < z1 + 1e-6]
        us = sorted({x0, L, *(round(o['u'] + k * o['w'] / 2, 4) for o in ops for k in (-1, 1))})
        zs = sorted({z0, z1, *(round(max(z0, o['z']), 4) for o in ops), *(round(o['z'] + o['h'], 4) for o in ops)})
        for a, b in zip(zs, zs[1:]):
            if b - a < 1e-3:
                continue
            m, start = (a + b) / 2, None
            for i in range(len(us)):
                hole = i == len(us) - 1 or any(abs((us[i] + us[i + 1]) / 2 - o['u']) < o['w'] / 2 and o['z'] < m < o['z'] + o['h'] for o in ops)
                if hole and start is not None:
                    s.quad(mat, col, (start, 0, a), (us[i], 0, a), (us[i], 0, b), (start, 0, b))
                    start = None
                elif not hole and start is None:
                    start = us[i]
        for o in ops:
            s.opening(o, col if isinstance(col, tuple) else rgb(col), mat)

    def balustrade(s, path, z, h=.95, mat='plaster', col='e8dcc4', closed=False, step=.3, post=2.6, w=.13):
        """Stone balustrade along the right-hand side of a path."""
        s.sweep(mat, col, path, [(-w, 0), (w, 0), (w, .14), (-w, .14)], z, closed)
        s.sweep(mat, col, path, [(-w, h - .14), (w + .03, h - .14), (w + .03, h), (-w - .03, h), (-w - .03, h - .14)], z, closed)
        pts = path + [path[0]] if closed else path
        for a, b in zip(pts, pts[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if L < .4:
                continue
            with s.wall(a, b, z):
                k = max(1, round(L / post))
                for i in range(k + 1):
                    x = L * i / k
                    s.box(mat, col, x - w - .02, x + w + .02, -w - .02, w + .02, 0, h + .04, False)
                with s.detail():
                    for i in range(k):
                        x0, x1 = L * i / k + .2, L * (i + 1) / k - .2
                        m = max(1, int((x1 - x0) / step))
                        for j in range(m):
                            s.lathe(mat, col, [(.05, .14), (.09, .32), (.045, .55), (.06, h - .14)], x0 + (x1 - x0) * (j + .5) / m, 0, 0, 5)

    def railing(s, path, z, h=1.0, col='24262a', closed=False, step=.14, mat='metal'):
        """Iron railing: rails always, bars only near."""
        pts = path + [path[0]] if closed else path
        for a, b in zip(pts, pts[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            with s.wall(a, b, z):
                s.box(mat, col, 0, L, -.025, .025, h - .05, h)
                s.box(mat, col, 0, L, -.015, .015, .08, .12)
                with s.detail():
                    for i in range(int(L / step) + 1):
                        s.box(mat, col, i * step - .009, i * step + .009, -.009, .009, .1, h - .04, False)

    def balcony(s, u, w, z, out=.9, mat='plaster', col='e8dcc4', kind='iron', brackets=2):
        """Balcony on a wall frame: slab, brackets and front."""
        s.box(mat, col, u - w / 2, u + w / 2, -out, 0, z - .18, z)
        s.box(mat, col, u - w / 2 - .05, u + w / 2 + .05, -out - .05, 0, z - .07, z)
        for i in range(brackets):
            x = u - w / 2 + .3 + (w - .6) * i / max(1, brackets - 1)
            v = [(x - .11, 0, z - .18), (x - .11, -out * .8, z - .18), (x - .11, 0, z - .8), (x + .11, 0, z - .18), (x + .11, -out * .8, z - .18), (x + .11, 0, z - .8)]
            s.emit(mat, col, v, ((0, 2, 1), (3, 4, 5), (1, 2, 5, 4)))
        p = [(u - w / 2 + .08, 0), (u - w / 2 + .08, -out + .08), (u + w / 2 - .08, -out + .08), (u + w / 2 - .08, 0)]
        s.balustrade(p, z, .95, mat, col, post=max(1.4, w / 2)) if kind == 'stone' else s.railing(p, z)

    def cornice(s, path, z, h=.6, out=.6, mat='plaster', col='e8dcc4', closed=True, dentils=True, back=0):
        """Classical cornice: bed moulding, dentils, corona and cyma."""
        p = [(back, 0), (out * .18, 0), (out * .25, h * .22), (out * .3, h * .45), (out * .85, h * .5), (out * .88, h * .72), (out, h * .92), (out, h), (back, h)]
        s.sweep(mat, col, path, p, z, closed)
        if dentils:
            pts = path + [path[0]] if closed else path
            with s.detail():
                for a, b in zip(pts, pts[1:]):
                    L = math.hypot(b[0] - a[0], b[1] - a[1])
                    k = max(.13, h * .28)
                    with s.wall(a, b, z):
                        for i in range(int(L / (2 * k))):
                            x = (i + .5) * L / int(L / (2 * k))
                            s.box(mat, col, x - k / 2, x + k / 2, -out * .62, -out * .22, h * .24, h * .48)

    def band(s, path, z, h=.25, out=.12, mat='plaster', col='e8dcc4', closed=True):
        s.sweep(mat, col, path, [(0, 0), (out, h * .15), (out, h * .85), (0, h)], z, closed)

    def column(s, x, y, z, h, r=.4, order='ionic', mat='plaster', col='e8dcc4', seg=16, base=True, solid=True):
        k = r
        if base:
            s.box(mat, col, x - 1.35 * k, x + 1.35 * k, y - 1.35 * k, y + 1.35 * k, z, z + .35 * k, False)
            s.lathe(mat, col, [(1.32 * k, .35 * k), (1.36 * k, .5 * k), (1.15 * k, .68 * k), (1.12 * k, .78 * k), (1.22 * k, .92 * k), (k, 1.05 * k)], x, y, z, seg, 60)
        cap = {'tuscan': .8, 'doric': .8, 'ionic': 1.0, 'corinth': 2.2}[order] * k
        b = 1.05 * k if base else 0
        s.lathe(mat, col, [(k, b), (k * .99, h * .35), (k * .86, h - cap)], x, y, z, seg)
        t = z + h - cap
        if order in ('tuscan', 'doric'):
            s.lathe(mat, col, [(.95 * k, 0), (.95 * k, .12 * k), (.88 * k, .14 * k), (.9 * k, .3 * k), (1.15 * k, .5 * k)], x, y, t, seg)
        elif order == 'ionic':
            s.lathe(mat, col, [(.86 * k, 0), (1.1 * k, .35 * k), (1.1 * k, .5 * k)], x, y, t, seg)
            for sx in (-1, 1):
                for a, b2 in ((y - 1.12 * k, y + 1.12 * k),):
                    s.tube(mat, col, (x + sx * 1.02 * k, a, t + .3 * k), (x + sx * 1.02 * k, b2, t + .3 * k), .34 * k, 8)
                    for yy, d in ((a, 1), (b2, -1)):
                        disc = [(x + sx * 1.02 * k + .34 * k * math.cos(TAU * i / 8), yy, t + .3 * k + .34 * k * math.sin(TAU * i / 8)) for i in range(8)]
                        s.emit(mat, col, disc, (tuple(range(8)) if d > 0 else tuple(range(7, -1, -1)),))
        else:
            s.lathe(mat, col, [(.88 * k, 0), (.92 * k, .9 * k), (1.05 * k, 1.5 * k), (1.35 * k, 1.9 * k)], x, y, t, seg)
            with s.detail():
                for row, (z0, m) in enumerate(((0, 8), (.75 * k, 8))):
                    for i in range(m):
                        a = TAU * (i + row / 2) / m
                        c, n = math.cos(a), math.sin(a)
                        q = lambda R, W, Z: (x + c * R - n * W, y + n * R + c * W, t + z0 + Z)
                        g = .32 * k
                        s.emit(mat, col, [q(.95 * k, -g, 0), q(.95 * k, g, 0), q(1.05 * k, g * .9, .6 * k), q(1.05 * k, -g * .9, .6 * k), q(1.38 * k, g * .5, .92 * k), q(1.38 * k, -g * .5, .92 * k), q(1.34 * k, 0, .7 * k)], ((0, 1, 2, 3), (3, 2, 4, 5), (5, 4, 6)))
        s.box(mat, col, x - 1.25 * k, x + 1.25 * k, y - 1.25 * k, y + 1.25 * k, z + h - .3 * k, z + h)
        if solid:
            s.solid(ngon(6, r, x, y), z, z + h)

    def pilaster(s, u, w, z0, z1, out=.14, mat='plaster', col='e8dcc4', order='ionic', base=.35):
        s.box(mat, col, u - w / 2, u + w / 2, -out, 0, z0, z1, False)
        s.box(mat, col, u - w / 2 - .08, u + w / 2 + .08, -out - .08, 0, z0, z0 + base, False)
        ch = {'tuscan': .3, 'ionic': .45, 'corinth': w * 1.15}[order]
        s.box(mat, col, u - w / 2 - .1, u + w / 2 + .1, -out - .12, 0, z1 - .14, z1)
        if order == 'corinth':
            s.emit(mat, shade(col, .96), [(u - w / 2, -out, z1 - ch), (u + w / 2, -out, z1 - ch), (u + w / 2 + .1, -out - .14, z1 - .14), (u - w / 2 - .1, -out - .14, z1 - .14)], ((0, 1, 2, 3),))
            with s.detail():
                for row in (0, 1):
                    for i in range(3):
                        x, zz = u + (i - 1) * w * .32, z1 - ch + row * ch * .4
                        s.emit(mat, col, [(x - w * .14, -out - .02, zz), (x + w * .14, -out - .02, zz), (x + w * .1, -out - .07, zz + ch * .3), (x - w * .1, -out - .07, zz + ch * .3), (x, -out - .2, zz + ch * .38)], ((0, 1, 2, 3), (3, 2, 4)))
        elif order == 'ionic':
            with s.detail():
                for sx in (-1, 1):
                    s.tube(mat, col, (u + sx * w * .48, -out - .16, z1 - .28), (u + sx * w * .48, 0, z1 - .28), .13, 8)
                    s.emit(mat, col, [(u + sx * w * .48 + .13 * math.cos(TAU * i / 8), -out - .16, z1 - .28 + .13 * math.sin(TAU * i / 8)) for i in range(8)], (tuple(range(8)),))

    def quoins(s, L, z0, z1, mat='plaster', col='e8dcc4', h=.5, out=.07):
        """Rusticated corner blocks at both ends of a wall."""
        for i in range(int((z1 - z0) / h)):
            w = .95 if i % 2 else .6
            for a, b in ((-out, w), (L - w, L + out)):
                s.box(mat, col, a, b, -out, 0, z0 + i * h + .03, z0 + (i + 1) * h - .03)

    def rustic(s, L, z0, z1, ops, mat='plaster', col='e8dcc4', h=.55, out=.06):
        """Horizontal rustication: raised courses, interrupted by the openings (near only)."""
        with s.detail():
            for i in range(int((z1 - z0) / h)):
                a, b = z0 + i * h + .035, z0 + (i + 1) * h - .035
                cuts = sorted((o['u'] - o['w'] / 2 - o.get('trim', 0) - .04, o['u'] + o['w'] / 2 + o.get('trim', 0) + .04) for o in ops if o['z'] < b and o['z'] + o['h'] + o.get('trim', 0) > a)
                x = 0
                for c, d in cuts + [(L, L)]:
                    if c - x > .15:
                        s.box(mat, col, x, c, -out, 0, a, b)
                    x = max(x, d)

    def pediment(s, x0, x1, z, rise, depth=.5, mat='plaster', col='e8dcc4', back=0, recess=.22):
        """Triangular pediment facing -y: raking cornices over a recessed tympanum."""
        c, t = (x0 + x1) / 2, .32
        s.emit(mat, shade(col, .96), [(x0, -depth + recess, z), (x1, -depth + recess, z), (c, -depth + recess, z + rise)], ((0, 1, 2),))
        for a, b in (((x0 - .25, z), (c, z + rise + .06)), ((c, z + rise + .06), (x1 + .25, z))):
            v = [(a[0], -depth - .2, a[1]), (b[0], -depth - .2, b[1]), (b[0], -depth - .2, b[1] + t), (a[0], -depth - .2, a[1] + t)]
            w = [(p[0], back, p[2]) for p in v]
            s.emit(mat, col, v + w, ((0, 1, 2, 3), (3, 2, 6, 7), (1, 0, 4, 5)))

    def mansard(s, ring, z, h, inset, mat='slate', col='4c535c', topcol='6b6f73', topmat='zinc', curb='plaster', curbcol='d8ccb4'):
        ring = ccw(ring)
        a, b = ring, offset(ring, -inset)
        mid = offset(ring, -inset * .62)
        s.loft(mat, col, a, z, mid, z + h * .55)
        s.loft(mat, col, mid, z + h * .55, b, z + h)
        s.poly(topmat, topcol, b, z + h)
        s.sweep('metal', shade(col, .7), b, [(-.05, 0), (.12, 0), (.12, .16), (-.05, .16)], z + h)
        return b

    def hip(s, ring4, z, rise, mat='tile', col='a4553a', eave=.5):
        """Hipped roof over a four-sided ring whose first side is a long one."""
        a = offset(ccw(ring4), eave)
        l0, l1 = math.dist(a[0], a[1]), math.dist(a[1], a[2])
        if l1 > l0:
            a = a[1:] + a[:1]
            l0, l1 = l1, l0
        m0 = tuple((a[0][i] + a[3][i]) / 2 for i in (0, 1))
        m1 = tuple((a[1][i] + a[2][i]) / 2 for i in (0, 1))
        k = min(.5, l1 / 2 / l0)
        r0 = tuple(m0[i] + (m1[i] - m0[i]) * k for i in (0, 1))
        r1 = tuple(m1[i] + (m0[i] - m1[i]) * k for i in (0, 1))
        P = lambda p, q: (*p, q)
        s.quad(mat, col, P(a[0], z), P(a[1], z), P(r1, z + rise), P(r0, z + rise))
        s.quad(mat, col, P(a[2], z), P(a[3], z), P(r0, z + rise), P(r1, z + rise))
        s.emit(mat, col, [P(a[1], z), P(a[2], z), P(r1, z + rise)], ((0, 1, 2),))
        s.emit(mat, col, [P(a[3], z), P(a[0], z), P(r0, z + rise)], ((0, 1, 2),))
        s.poly('wood', '6b5540', a, z, up=False)

    def gable(s, x0, x1, y0, y1, z, rise, mat='zinc', col='7b8388', wall=None, wallcol='e8dcc4', eave=.4):
        """Gabled roof with the ridge along x."""
        m = (y0 + y1) / 2
        k = rise / (m - y0) * eave
        a, b = x0 - eave * .5, x1 + eave * .5
        s.quad(mat, col, (a, y0 - eave, z - k), (b, y0 - eave, z - k), (b, m, z + rise), (a, m, z + rise))
        s.quad(mat, col, (b, y1 + eave, z - k), (a, y1 + eave, z - k), (a, m, z + rise), (b, m, z + rise))
        s.quad(mat, shade(col, .6), (b, y0 - eave, z - k - .02), (a, y0 - eave, z - k - .02), (a, m, z + rise - .02), (b, m, z + rise - .02))
        s.quad(mat, shade(col, .6), (a, y1 + eave, z - k - .02), (b, y1 + eave, z - k - .02), (b, m, z + rise - .02), (a, m, z + rise - .02))
        if wall:
            s.emit(wall, wallcol, [(x0, y1, z), (x0, y0, z), (x0, m, z + rise)], ((0, 1, 2),))
            s.emit(wall, wallcol, [(x1, y0, z), (x1, y1, z), (x1, m, z + rise)], ((0, 1, 2),))

    def flat_roof(s, ring, z, parapet=.9, mat='plaster', col='e8dcc4', roofcol='9a948a', t=.25):
        """Terrace behind a parapet. The wall below must reach z."""
        ring = ccw(ring)
        inner = offset(ring, -t)
        s.poly('concrete', roofcol, inner, z)
        s.loft(mat, col, ring, z, ring, z + parapet)
        n = len(ring)
        s.loft(mat, col, inner[::-1], z, inner[::-1], z + parapet)
        for i in range(n):
            j = (i + 1) % n
            s.quad(mat, col, (*ring[i], z + parapet), (*ring[j], z + parapet), (*inner[j], z + parapet), (*inner[i], z + parapet))

    def steps(s, x0, x1, y0, y1, z0, z1, mat='granite', col='b9b2a4', n=None, solid=True):
        """Flight rising from (y0, z0) to (y1, z1)."""
        n = n or max(1, round((z1 - z0) / .16))
        d = 1 if y1 > y0 else -1
        for i in range(n):
            a = y0 + (y1 - y0) * i / n
            s.box(mat, shade(col, 1 - .05 * (i % 2)), x0, x1, min(a, y1), max(a, y1), z0 + (z1 - z0) * i / n, z0 + (z1 - z0) * (i + 1) / n, False)
        if solid:
            s.ramp(x0, x1, y0 - d * .1, y1, z0, z1)

    def urn(s, x, y, z, h=1.1, mat='plaster', col='e8dcc4'):
        k = h
        s.box(mat, col, x - .2 * k, x + .2 * k, y - .2 * k, y + .2 * k, z, z + .18 * k)
        s.lathe(mat, col, [(.12 * k, .18 * k), (.08 * k, .28 * k), (.24 * k, .5 * k), (.27 * k, .68 * k), (.16 * k, .78 * k), (.1 * k, .9 * k), (0, k)], x, y, z, 8, 50)

    def dome(s, x, y, z, r, h, mat='slate', col='4c535c', seg=24, ribs=0, ribcol='6d747c', lip=.15, power=2.0):
        """Dome of radius r and height h, with optional ribs."""
        prof = [(r * math.cos(t * math.pi / 2) ** (2 / power), h * math.sin(t * math.pi / 2)) for t in [i / 9 for i in range(10)]]
        s.lathe(mat, col, [(r + lip, -.12), (r + lip, .02), (r, .03)], x, y, z, seg)
        s.lathe(mat, col, prof[:-1] + [(0, h)], x, y, z, seg, 60)
        for i in range(ribs):
            a = TAU * i / ribs
            pts = [(x + (q[0] + .04) * math.cos(a), y + (q[0] + .04) * math.sin(a), z + q[1]) for q in prof[:-1]]
            for p, q in zip(pts, pts[1:]):
                s.tube('metal', ribcol, p, q, max(.04, r * .016), 4)

    def cross(s, x, y, z, h=2, mat='metal', col='8d9296', yaw=0):
        with s.at(x, y, z, yaw):
            t = h * .045
            s.box(mat, col, -t, t, -t, t, 0, h)
            s.box(mat, col, -h * .27, h * .27, -t, t, h * .62, h * .62 + 2 * t)
            s.lathe(mat, col, [(h * .1, -h * .05), (h * .1, h * .05), (0, h * .1)], 0, 0, 0, 8)

    def flag(s, x, y, z, h=8, size=2.2, yaw=0, r=.06, polecol='e4e4e0'):
        """Pole with a waving Argentine flag."""
        s.lathe('metal', polecol, [(r, 0), (r * .6, h)], x, y, z, 8)
        s.lathe('gold', 'd4a838', [(0, h - .05), (r * 1.8, h + r), (0, h + r * 3)], x, y, z, 8)
        n, w = 8, size * 1.6
        with s.at(x, y, z + h - size - .15, yaw):
            for k, c in enumerate(('6cace4', 'f7f7f4', '6cace4')):
                z0, z1 = size * k / 3, size * (k + 1) / 3
                p = lambda i, zz: (w * i / n, .16 * size * math.sin(i * 1.05) * i / n, zz - .1 * size * (i / n) ** 2)
                for i in range(n):
                    s.emit('cloth', c, [p(i, z0), p(i + 1, z0), p(i + 1, z1), p(i, z1)], ((0, 1, 2, 3),))

    def lamp(s, x, y, z=0, h=4.6, heads=1, col='1d2422'):
        """Cast-iron lantern of the historic centre."""
        s.lathe('metal', col, [(.24, 0), (.24, .25), (.15, .4), (.13, .9), (.07, 1.05), (.055, h - .7)], x, y, z, 8, 50)
        s.solid(ngon(5, .16, x, y), z, z + 3)
        spots = [(0, 0, 0)] if heads == 1 else [(.55 * math.cos(TAU * i / heads), .55 * math.sin(TAU * i / heads), -.25) for i in range(heads)] + [(0, 0, 0)]
        for dx, dy, dz in spots:
            zz = z + h - .7 + dz
            if dx or dy:
                s.tube('metal', col, (x, y, zz - .25), (x + dx, y + dy, zz), .035, 5)
            s.lathe('metal', col, [(.05, -.02), (.12, .02)], x + dx, y + dy, zz, 6)
            s.lathe('lampglass', 'fff0cf', [(.12, .02), (.2, .5)], x + dx, y + dy, zz, 6)
            s.lathe('metal', col, [(.24, .5), (.1, .68), (.03, .74), (0, .86)], x + dx, y + dy, zz, 6)

    def text(s, txt, u, z, h, mat='bronze', col='4a4032', depth=.05, y=0, width=None, align='CENTER', bold=False, flat=False):
        """Raised lettering on a wall frame (reads from -y), as real geometry."""
        cu = bpy.data.curves.new('t', 'FONT')
        cu.body, cu.align_x, cu.size, cu.extrude, cu.resolution_u = txt, align, 1, 0, 1
        if bold:
            cu.offset = .012
        ob = bpy.data.objects.new('t', cu)
        bpy.context.scene.collection.objects.link(ob)
        me = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        P = [tuple(v.co) for v in me.vertices]
        faces = [tuple(p.vertices) for p in me.polygons]
        edges = {}
        for f in faces:
            for a, b in zip(f, f[1:] + f[:1]):
                edges[(a, b)] = edges.get((a, b), 0) + 1
        rim = [e for e in edges if (e[1], e[0]) not in edges]
        ys = [p[1] for p in P]
        k = h / .73
        xs = [p[0] for p in P]
        kx = k if width is None else min(k * 1.25, width / (max(xs) - min(xs)))
        if width is not None:
            kx = width / (max(xs) - min(xs))
        up = P[faces[0][0]] is not None and sum((P[f[1]][0] - P[f[0]][0]) * (P[f[2]][1] - P[f[0]][1]) - (P[f[2]][0] - P[f[0]][0]) * (P[f[1]][1] - P[f[0]][1]) for f in faces) > 0
        V = [(u + p[0] * kx, y - depth, z + p[1] * k) for p in P]
        W = [(v[0], y, v[2]) for v in V]
        s.emit(mat, col, V, faces if up else [f[::-1] for f in faces])
        if depth > .02 and not flat:
            n = len(V)
            with s.detail():
                s.emit(mat, shade(col, .8), V + W, [(b, a, a + n, b + n) if up else (a, b, b + n, a + n) for a, b in rim])
        ob.to_mesh_clear()
        bpy.data.objects.remove(ob)
        bpy.data.curves.remove(cu)

    def tree(s, x, y, kind, h):
        p = s.pt((x, y, 0))
        s.trees.append((p[0], p[1], kind, h))

    def floor(s, ring):
        s.floors.append([s.pt((*p, 0))[:2] for p in ring])

    def clear(s, ring):
        s.clears.append([s.pt((*p, 0))[:2] for p in ring])

    # --- sculpture ------------------------------------------------------------------------------------------------
    _figures = {}

    def figure(s, key, parts, x, y, z, h, yaw=0, mat='marble', col='e9e4d8', voxel=.045, faces=1500):
        """Sculpted figure: overlapping capsules (ax, ay, az, bx, by, bz, ra, rb) fused by a voxel remesh, facing -y."""
        if key not in Kit._figures:
            import bmesh
            bm = bmesh.new()
            for ax, ay, az, bx, by, bz, ra, rb in parts:
                a, b = Vector((ax, ay, az)), Vector((bx, by, bz))
                n = max(1, int((b - a).length / (min(ra, rb) * .55)))
                for i in range(n + 1):
                    t = i / n
                    r = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=(ra + (rb - ra) * t) * 1.05)
                    bmesh.ops.translate(bm, verts=r['verts'], vec=a.lerp(b, t))
            me = bpy.data.meshes.new('fig')
            bm.to_mesh(me)
            bm.free()
            ob = bpy.data.objects.new('fig', me)
            bpy.context.scene.collection.objects.link(ob)
            m = ob.modifiers.new('r', 'REMESH')
            m.mode, m.voxel_size = 'VOXEL', voxel
            sm = ob.modifiers.new('s', 'SMOOTH')
            sm.iterations, sm.factor = 2, .5
            d = ob.modifiers.new('d', 'DECIMATE')
            ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
            count = len(ev.data.polygons)
            d.ratio = 1
            sm2 = ob.modifiers
            tri = sum(len(p.vertices) - 2 for p in ev.data.polygons)
            d.ratio = min(1, faces / max(1, tri))
            data = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
            Kit._figures[key] = ([tuple(v.co) for v in data.vertices], [tuple(p.vertices) for p in data.polygons], max(v.co.z for v in data.vertices))
            bpy.data.objects.remove(ob)
        V, F, top = Kit._figures[key]
        k = h / top
        with s.at(x, y, z, yaw):
            s.emit(mat, col, [(a * k, b * k, c * k) for a, b, c in V], F, True)

    def person(s, x, y, z, h, yaw=0, pose='stand', mat='marble', col='e9e4d8'):
        """Draped or uniformed figure. pose: stand, robe, raise, flag, sit."""
        head = [(0, -.02, 1.66, 0, -.02, 1.74, .1, .11), (0, 0, 1.48, 0, -.01, 1.6, .065, .06)]
        torso = [(0, 0, 1.0, 0, 0, 1.36, .15, .17), (-.17, 0, 1.4, .17, 0, 1.4, .085, .085)]
        legs = [(-.09, 0, .95, -.11, -.02, .06, .1, .06), (.09, 0, .95, .12, .04, .06, .1, .06), (-.11, -.12, .04, -.11, .04, .05, .05, .06), (.12, -.06, .04, .12, .1, .05, .05, .06)]
        robe = [(0, 0, 1.0, 0, .02, .08, .17, .27), (-.12, -.06, .9, -.2, -.1, .06, .09, .1), (.12, -.05, .9, .2, -.06, .06, .09, .1), (0, -.1, .8, .03, -.18, .06, .07, .09)]
        down = [(-.24, 0, 1.38, -.3, .02, 1.1, .07, .055), (-.3, .02, 1.1, -.24, -.12, .88, .055, .045), (.24, 0, 1.38, .31, .02, 1.12, .07, .055), (.31, .02, 1.12, .2, -.16, 1.0, .055, .045)]
        up = [(-.24, 0, 1.38, -.42, -.05, 1.62, .07, .055), (-.42, -.05, 1.62, -.5, -.08, 1.95, .055, .045)] + down[2:]
        cape = [(-.12, .1, 1.4, -.26, .16, .3, .1, .14), (.12, .1, 1.4, .26, .16, .3, .1, .14), (0, .12, 1.4, 0, .18, .25, .1, .16)]
        parts = {'stand': torso + legs + down + head + [(0, 0, 1.0, 0, 0, .72, .16, .19)], 'robe': torso + robe + down + head, 'raise': torso + robe + up + head + cape,
                 'flag': torso + legs + up + head + cape + [(-.5, -.08, .1, -.5, -.08, 2.3, .03, .03)],
                 'sit': [(0, 0, .55, 0, 0, .95, .17, .17), (-.17, 0, 1.0, .17, 0, 1.0, .085, .085), (0, -.02, 1.27, 0, -.02, 1.35, .1, .11), (0, 0, 1.08, 0, 0, 1.2, .065, .06), (-.1, 0, .5, -.13, -.45, .5, .1, .08), (.1, 0, .5, .13, -.45, .5, .1, .08), (-.13, -.45, .5, -.13, -.42, .05, .08, .07), (.13, -.45, .5, .13, -.42, .05, .08, .07), (0, .05, .3, 0, .05, .0, .24, .28), (-.24, 0, .98, -.28, -.2, .7, .065, .05), (.24, 0, .98, .28, -.2, .7, .065, .05)]}[pose]
        s.figure('p-' + pose, parts, x, y, z, h, yaw, mat, col)

    def lion(s, x, y, z, L=1.8, yaw=0, mat='marble', col='ddd6c8'):
        """Couchant lion, head towards -y."""
        p = [(0, .7, .3, 0, -.35, .36, .26, .27), (0, -.45, .5, 0, -.62, .74, .3, .27), (0, -.72, .86, 0, -.86, .84, .22, .15), (0, -.92, .78, 0, -1.0, .76, .1, .08), (-.24, .62, .2, -.26, .25, .14, .2, .11), (.24, .62, .2, .26, .25, .14, .2, .11),
             (-.2, -.45, .22, -.2, -1.05, .1, .13, .09), (.2, -.45, .22, .2, -1.05, .1, .13, .09), (-.16, -.68, 1.04, -.17, -.7, 1.08, .07, .05), (.16, -.68, 1.04, .17, -.7, 1.08, .07, .05), (.2, .9, .12, .4, .5, .08, .05, .06)]
        s.figure('lion', p, x, y, z, L * .55, yaw, mat, col, .04, 1800)

    def horseman(s, x, y, z, h, yaw=0, mat='bronze', col='4b5a4c'):
        p = [(0, .62, 1.25, 0, -.45, 1.3, .3, .29), (0, -.5, 1.45, 0, -.85, 2.0, .22, .14), (0, -.88, 2.02, 0, -1.25, 1.82, .13, .08), (0, .75, 1.3, 0, 1.05, .55, .08, .06),
             (-.17, -.45, 1.1, -.18, -.75, .72, .11, .07), (-.18, -.75, .72, -.18, -.62, .4, .06, .06), (.17, -.45, 1.1, .17, -.5, .05, .11, .06), (-.17, .62, 1.15, -.18, .75, .6, .16, .08), (-.18, .75, .6, -.18, .62, .05, .07, .06), (.17, .62, 1.15, .18, .5, .6, .16, .08), (.18, .5, .6, .18, .62, .05, .07, .06),
             (0, .05, 1.65, 0, .02, 2.1, .16, .17), (-.18, .02, 2.12, .18, .02, 2.12, .08, .08), (0, 0, 2.3, 0, 0, 2.42, .09, .11), (-.12, .1, 2.52, .12, .1, 2.52, .07, .07), (-.2, .05, 1.6, -.33, -.15, 1.05, .1, .07), (.2, .05, 1.6, .33, -.15, 1.05, .1, .07), (.24, 0, 2.1, .5, -.35, 2.3, .07, .05), (.5, -.35, 2.3, .68, -.7, 2.42, .05, .045), (-.24, 0, 2.1, -.2, -.35, 1.75, .07, .05)]
        s.figure('horse', p, x, y, z, h, yaw, mat, col, .045, 2600)

    def rock(s, x, y, z, w, d, h, mat='marble', col='e4dfd3', yaw=0):
        """Rough-hewn block behind a sculpture."""
        rnd = random.Random(round(w * 97 + h * 31 + x))
        rows = []
        for k in range(6):
            t = k / 5
            rows.append([((w / 2 * (1 - .18 * t) + rnd.uniform(-.06, .06) * w) * math.cos(a) * 1.1, (d / 2 * (1 - .2 * t) + rnd.uniform(-.06, .06) * d) * math.sin(a) * 1.1, h * t + (rnd.uniform(-.05, .05) * h if 0 < k else 0)) for a in [TAU * i / 10 for i in range(10)]])
        with s.at(x, y, z, yaw):
            for a, b in zip(rows, rows[1:]):
                for i in range(10):
                    j = (i + 1) % 10
                    s.quad(mat, col, a[i], a[j], b[j], b[i])
            s.emit(mat, col, rows[-1], (tuple(range(10)),))

    # --- whole buildings ------------------------------------------------------------------------------------------
    def palace(s, ring, floors, bays, blank=(), mat='plaster', col='e8dcc4', roof='flat', top=None, margin=.0, solid=True, bandh=.28, crown=True, crownh=.8, crownout=.7, parapet=1.0, balustrade=False):
        """Multi-storey eclectic building over a surveyed ring.

        floors: dicts with h and the opening (w, z, wh, arch, kind, trim, hood, sill...), rust=True, pil=order, balc=(kind, every, out).
        bays: {side: count} or a spacing in metres. blank: party walls. Returns the height of the cornice."""
        ring = ccw(ring)
        n = len(ring)
        z = 0
        for fi, f in enumerate(floors):
            m, c = f.get('mat', mat), f.get('col', col)
            for i, L in s.sides(ring, z):
                if i in blank:
                    s.facade(L, 0, f['h'], [], 'plaster', f.get('blankcol', shade(c, .92)))
                    continue
                k = bays.get(i, 0) if isinstance(bays, dict) else max(0, int(L / bays))
                if isinstance(bays, dict) and i not in bays:
                    k = max(0, int(L / bays.get('step', 4)))
                pitch = L / k if k else L
                ops = []
                for b in range(k):
                    u = pitch * (b + .5)
                    o = {**f, 'u': u, 'z': f.get('z', .9), 'h': f['wh']}
                    if f.get('door') == (i, b) or b in f.get('doors', {}).get(i, ()):
                        o.update(z=.02, h=f['wh'] + f.get('z', .9) - .02, kind='door', sill=None, w=f.get('doorw', f['w']), tint=f.get('doortint', '4a3220'))
                    if f.get('pair') and pitch > 2.6:
                        w = f['w'] * .46
                        for sx in (-1, 1):
                            ops.append({**o, 'u': u + sx * w * .62, 'w': w})
                        continue
                    ops.append(o)
                s.facade(L, 0, f['h'], ops, m, c)
                if f.get('rust'):
                    s.rustic(L, 0, f['h'] - .1, ops, m, c)
                if f.get('quoins'):
                    s.quoins(L, 0, f['h'], m, c)
                if f.get('pil') and k:
                    for b in range(k + 1):
                        u = min(max(pitch * b, .3), L - .3)
                        s.pilaster(u, f.get('pilw', .5), 0, f.get('pilh', f['h']), .14, m, c, f['pil'])
                if f.get('balc') and k:
                    kind, every, out = f['balc']
                    for b in range(k):
                        if every(b, k, i) if callable(every) else b % every == 0:
                            s.balcony(pitch * (b + .5), min(pitch * .9, f['w'] + 1.1), f.get('z', .9) - .02 if f.get('z', .9) < .5 else .02, out, m, c, kind)
            z += f['h']
            street = [i for i in range(n) if i not in blank]
            if fi < len(floors) - 1 and f.get('band', True):
                if blank:
                    for i in street:
                        s.band([ring[i], ring[(i + 1) % n]], z - bandh / 2, bandh, .16, m, c, False)
                else:
                    s.band(ring, z - bandh / 2, bandh, .16, m, c)
        if crown:
            if blank:
                for run in s.runs(n, blank):
                    s.cornice([ring[i % n] for i in run], z, crownh, crownout, mat, col, False)
            else:
                s.cornice(ring, z, crownh, crownout, mat, col)
        zt = z + (crownh if crown else 0)
        if roof == 'flat':
            s.flat_roof(ring, z, (crownh if crown else 0) + (.12 if balustrade else parapet), mat, col)
            if balustrade:
                for run in s.runs(n, blank):
                    s.balustrade([ring[i % n] for i in run] if blank else offset(ring, -.2), zt + .1, 1.0, mat, col, closed=not blank)
        if solid:
            s.solid(ring, 0, zt + (parapet if roof == 'flat' else 0))
        return zt

    @staticmethod
    def runs(n, blank):
        """Chains of vertex indices along the consecutive street sides."""
        if not blank:
            return [list(range(n + 1))]
        start = next(i for i in range(n) if i in blank)
        out, cur = [], []
        for k in range(1, n + 1):
            i = start + k
            if i % n in blank:
                if cur:
                    out.append(cur)
                cur = []
            else:
                cur = cur or [i]
                cur.append(i + 1)
        if cur:
            out.append(cur)
        return out

    # --- output ---------------------------------------------------------------------------------------------------
    def build(s, collection):
        """Turns the buffers into Blender objects '<A|D>_<material>' plus the collision mesh 'hit'."""
        tris = {'A': 0, 'D': 0}
        for (mat, lod), (V, F, C, S) in s.buf.items():
            me = bpy.data.meshes.new(f'{lod}_{mat}')
            me.from_pydata(V, [], F)
            at = me.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
            at.data.foreach_set('color', [x for c in C for x in c])
            me.polygons.foreach_set('use_smooth', S)
            m = bpy.data.materials.get(mat) or bpy.data.materials.new(mat)
            me.materials.append(m)
            me.update()
            collection.objects.link(bpy.data.objects.new(me.name, me))
            tris[lod] += sum(len(f) - 2 for f in F)
        if s.hit[0]:
            me = bpy.data.meshes.new('hit')
            me.from_pydata(*[s.hit[0], [], s.hit[1]])
            collection.objects.link(bpy.data.objects.new(me.name, me))
        return tris
