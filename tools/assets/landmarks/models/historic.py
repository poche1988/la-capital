"""Historic centre: buildings around Plaza 25 de Mayo, along Peatonal Cordoba and the theatres."""
from kit import *


def F(h, w, wh, z=.9, **k):
    return dict(h=h, w=w, wh=wh, z=z, **k)


def mid(a, b, t=.5):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def chamfer(ring, i, d):
    """Cuts corner i of a ring; the cut becomes side i."""
    n = len(ring)
    p, a, b = ring[i], ring[i - 1], ring[(i + 1) % n]
    f = lambda q: mid(p, q, d / math.dist(p, q))
    return ring[:i] + [f(a), f(b)] + ring[i + 1:]


def look(k, ring, corner, h=22, d=55):
    """Preview from the street in front of side or corner `corner`."""
    a, b = ring[corner], ring[(corner + 1) % len(ring)]
    c = mid(a, b)
    l = math.dist(a, b)
    n = ((b[1] - a[1]) / l, -(b[0] - a[0]) / l)
    k.views += [((c[0] + n[0] * d, c[1] + n[1] * d, 7), (c[0], c[1], h * .5)), ((c[0] + n[0] * d * .9 + n[1] * d * .8, c[1] + n[1] * d * .9 - n[0] * d * .8, h * 1.35), (c[0], c[1], h * .4))]


def leones(k, s):
    R, C, S = s.ring('w187197923'), '98584a', 'b58a77'
    sh = dict(kind='shutter', tint='3d6650', trim=.18, trimcol=S, arch=1, sill=True)
    k.palace(R, [F(5.8, 1.35, 3.5, 1.1, arch=1, rust=True, trim=.2, trimcol=S, panes=(2, 3), sill=True, doors={5: (2,)} if False else {}),
                 F(5.0, 2.3, 3.3, .8, pair=True, quoins=True, **sh), F(4.3, 2.1, 2.7, .7, pair=True, quoins=True, **sh)],
             {'step': 4.1, 1: 0, 2: 0}, col=C, balustrade=True, crownh=1.0, crownout=.9)
    for i, L in k.sides(R, 0, (5,)):
        # portico with the two marble lions, on the plaza
        a, b = L / 2 - 5.6, L / 2 + 5.6
        k.box('granite', '8c8680', a - .6, b + .6, -3.6, 0, 0, .75)
        k.solid_box(a - .6, b + .6, -3.6, 0, 0, .75)
        k.steps(a + 1.6, b - 1.6, -5.4, -3.6, .03, .75, 'granite', '9c958c', n=5)
        for x in (a, a + .95, a + 3.6, a + 4.55, b - 4.55, b - 3.6, b - .95, b):
            k.column(x, -2.9, .75, 5.0, .34, 'doric', 'granite', 'b98672')
        k.box('plaster', S, a - .5, b + .5, -3.4, 0, 5.75, 6.5)
        k.cornice([(a - .5, 0), (a - .5, -3.4), (b + .5, -3.4), (b + .5, 0)], 6.5, .45, .35, 'plaster', S, False)
        k.balustrade([(a - .4, 0), (a - .4, -3.3), (b + .4, -3.3), (b + .4, 0)], 6.95, .95, 'plaster', S)
        for x in (a + 2.3, L / 2, b - 2.3):
            k.box('wood', '8d6330', x - .95, x + .95, -.16, 0, .75, 4.6)
            k.box('gold', 'b98a3c', x - .8, x + .8, -.2, 0, 3.6, 4.4)
            with k.detail():
                for q in range(3):
                    for d in (-.45, .45):
                        k.box('wood', 'a67a40', x + d - .32, x + d + .32, -.22, 0, 1.0 + q * .85, 1.7 + q * .85)
        for x, y in ((a - 2.0, 0), (b + 2.0, 0)):
            k.box('granite', '8c8680', x - .75, x + .75, -4.6, -1.8, 0, 1.25)
            k.solid_box(x - .75, x + .75, -4.6, -1.8, 0, 2.2)
            k.lion(x, -3.2, 1.25, 2.2)
        # clock crest and flags
        z = 16.1
        k.box('plaster', S, L / 2 - 2.6, L / 2 + 2.6, -.3, .4, z, z + 2.4)
        k.pediment(L / 2 - 2.6, L / 2 + 2.6, z + 2.4, 1.1, .3, 'plaster', S, .4)
        clock(k, L / 2, z + 1.25, -.32, .95)
        k.flag(L / 2, .2, z + 3.4, 6, 1.8, yaw=10)
    look(k, R, 5, 18, 34)


def clock(k, x, z, y, r):
    """Clock face on a wall frame."""
    ring = [(x + r * math.cos(TAU * i / 20), y, z + r * math.sin(TAU * i / 20)) for i in range(20)]
    k.emit('lit', 'efe9d8', ring, (tuple(range(20)),))
    for i in range(20):
        a, b = ring[i], ring[(i + 1) % 20]
        o = lambda p: (x + (p[0] - x) * 1.14, y - .05, z + (p[2] - z) * 1.14)
        k.quad('metal', '3a3a38', a, b, o(b), o(a)) if False else k.quad('metal', '3a3a38', o(a), o(b), b, a)
    k.box('metal', '1c1c1c', x - .03 * r, x + .03 * r, y - .04, y - .01, z, z + r * .8)
    k.box('metal', '1c1c1c', x, x + r * .55, y - .04, y - .01, z - .035 * r, z + .035 * r)
    with k.detail():
        for i in range(12):
            a = TAU * i / 12
            k.box('metal', '1c1c1c', x + r * .86 * math.cos(a) - .04 * r, x + r * .86 * math.cos(a) + .04 * r, y - .03, y - .005, z + r * .86 * math.sin(a) - .06 * r, z + r * .86 * math.sin(a) + .06 * r)


def catedral(k, s):
    C, D, G = 'cdc4ae', 'bdb29b', '3f4a3f'
    with k.at(-27.65, -.73, 0, -12.2):
        W = 8.6
        hn = 13.5
        def wallrun(p, q, h, n, w=1.5, wh=3.4, z=7.4):
            with k.wall(p, q):
                L = math.dist(p, q)
                ops = [dict(u=L * (i + .5) / n, z=z, w=w, h=wh, arch=1, trim=.2, panes=(3, 4)) for i in range(n)]
                k.facade(L, 0, h, ops, 'plaster', C)
                k.box('granite', G, 0, L, -.08, 0, 0, 1.5)
                for i in range(n + 1):
                    k.pilaster(min(max(L * i / n, .4), L - .4), .7, 1.5, h - .3, .18, 'plaster', C, 'tuscan')
        wallrun((5.6, -W), (56, -W), hn, 10)
        wallrun((56, -W), (56, 12.2), hn, 4)
        wallrun((56, 12.2), (43.6, 12.2), hn, 2)
        wallrun((43.6, 12.2), (43.6, W), hn, 1, 1)
        wallrun((29.1, W), (26.2, W), hn, 1, 1)
        wallrun((26.2, W), (26.2, 18.2), hn, 2, 1.2)
        wallrun((26.2, 18.2), (14.4, 18.2), hn, 3, 1.3)
        wallrun((14.4, 18.2), (14.4, W), hn, 2, 1.2)
        wallrun((14.4, W), (5.6, W), hn, 2)
        for r in ([(5.6, -W), (56, -W), (56, W), (5.6, W)], [(14.4, W), (26.2, W), (26.2, 18.2), (14.4, 18.2)], [(43.6, W), (56, W), (56, 12.2), (43.6, 12.2)]):
            k.solid(r, 0, hn)
        body = [(5.6, -W), (56, -W), (56, 12.2), (43.6, 12.2), (43.6, W), (26.2, W), (26.2, 18.2), (14.4, 18.2), (14.4, W), (5.6, W)]
        k.cornice(body, hn - .1, .8, .7, 'plaster', C)
        k.flat_roof(body, hn, 1.5, 'plaster', C, 'a9a08c')
        # chapel of the Virgin: round apse on the north side
        ap = arc(36.2, W, 7.1, 0, 180, 12, 7.4)
        for a, b in zip(ap, ap[1:]):
            with k.wall(a, b):
                L = math.dist(a, b)
                k.facade(L, 0, 10.5, [dict(u=L / 2, z=5.6, w=.95, h=2.8, arch=1, trim=.14)], 'plaster', C)
                k.box('granite', G, 0, L, -.06, 0, 0, 1.5)
        k.cornice(ap, 10.4, .6, .5, 'plaster', C, False)
        k.lathe('slate', '4a4f50', [(7.2, 0), (6.2, 1.6), (4, 2.9), (0, 3.6)], 36.2, W, 10.9, 24, 60)
        k.solid(ap, 0, 10.5)
        # barrel vault over the nave with lunettes
        v = [(-5.2 * math.cos(math.pi * i / 12), hn + .4 + 4.2 * math.sin(math.pi * i / 12)) for i in range(13)]
        for (y0, z0), (y1, z1) in zip(v, v[1:]):
            k.quad('zinc', '8f8a7d', (6.5, y0, z0), (6.5, y1, z1), (54, y1, z1), (54, y0, z0)) if False else k.quad('concrete', '9d9583', (6.5, y0, z0), (54, y0, z0), (54, y1, z1), (6.5, y1, z1))
        k.emit('plaster', C, [(54, a, b) for a, b in v], (tuple(range(13)),))
        # crossing: drum, dome and lantern
        x, y, z = 38, 0, hn + 1.2
        k.prism('plaster', C, ngon(8, 8.2, x, y, math.pi / 8), z - 1, z + 2.4)
        dr = ngon(16, 6.6, x, y)
        for i, L in k.sides(dr, z + 2.4):
            k.facade(L, 0, 6, [dict(u=L / 2, z=1.0, w=1.15, h=3.8, arch=1, trim=.14, pane='lit')], 'plaster', C)
            k.pilaster(0.05, .5, 0, 6, .3, 'plaster', D, 'corinth')
        k.cornice(dr, z + 8.3, .9, .75, 'plaster', C)
        k.dome(x, y, z + 9.2, 6.7, 7.2, 'slate', '2c3130', 32, 16, '3a413f')
        k.lathe('plaster', C, [(1.9, 0), (1.9, .4), (1.35, .5), (1.35, 3.0), (1.75, 3.2), (1.75, 3.5)], x, y, z + 16.2, 12)
        for i in range(8):
            a = TAU * i / 8
            k.tube('plaster', D, (x + 1.5 * math.cos(a), y + 1.5 * math.sin(a), z + 16.7), (x + 1.5 * math.cos(a), y + 1.5 * math.sin(a), z + 19.2), .16, 6)
        k.dome(x, y, z + 19.7, 1.6, 1.5, 'slate', '2c3130', 12)
        k.cross(x, y, z + 21.2, 2.8, yaw=90)
        # west front
        zt = 17.0
        for sy in (-1, 1):
            y0, y1 = sorted((sy * 3.4, sy * W))
            tw = [(0, y0), (5.6, y0), (5.6, y1), (0, y1)]
            k.solid(tw, 0, 30)
            for i, L in k.sides(tw):
                if i == 1 and False:
                    continue
                ops = [dict(u=L / 2, z=2.0, w=1.3, h=3.6, arch=1, trim=.2, hood='ped'), dict(u=L / 2, z=9.3, w=1.2, h=3.4, arch=1, trim=.18)]
                k.facade(L, 0, zt, ops if i != 1 else [], 'plaster', C)
                k.box('granite', G, 0, L, -.1, 0, 0, 1.6)
                for u in (.45, L - .45):
                    k.pilaster(u, .75, 1.6, 8.0, .2, 'plaster', C, 'ionic')
                    k.pilaster(u, .75, 8.9, zt - .3, .2, 'plaster', C, 'corinth')
            k.cornice(tw, 8.0, .7, .5, 'plaster', C)
            k.cornice(tw, zt - .2, .9, .7, 'plaster', C)
            cx, cy = 2.8, (y0 + y1) / 2
            b2 = rect(cx - 2.3, cy - 2.1, cx + 2.3, cy + 2.1)
            for i, L in k.sides(b2, zt + .7):
                k.facade(L, 0, 6.4, [dict(u=L / 2, z=1.2, w=1.5, h=4.0, arch=1, trim=.2, kind='win', tint='15181a', pane='glass', panes=(1, 8))], 'plaster', C)
                for u in (.35, L - .35):
                    k.pilaster(u, .55, .3, 6.2, .18, 'plaster', C, 'corinth')
            k.poly('plaster', C, offset(tw, .5), zt + .7)
            k.cornice(b2, zt + 7.0, .7, .55, 'plaster', C)
            for a in (-1, 1):
                for b in (-1, 1):
                    k.urn(cx + a * 2.3, cy + b * 2.1, zt + .7, 1.5, 'plaster', C) if False else k.urn(cx + a * 2.2, cy + b * 2.0, zt + 7.7, 1.3, 'plaster', C)
            o = ngon(8, 1.95, cx, cy, math.pi / 8)
            for i, L in k.sides(o, zt + 7.7):
                k.facade(L, 0, 3.4, [dict(u=L / 2, z=.6, w=.72, h=2.2, arch=1, trim=.08, tint='15181a', pane='glass')], 'plaster', C)
            k.cornice(o, zt + 11.0, .45, .4, 'plaster', C, dentils=False)
            k.dome(cx, cy, zt + 11.5, 2.15, 3.0, 'slate', '66786a', 16, 8, '7f8f80')
            k.lathe('plaster', C, [(.45, 0), (.4, .9), (.55, 1.0), (0, 1.6)], cx, cy, zt + 14.4, 10)
            k.cross(cx, cy, zt + 15.8, 1.8, yaw=90)
        # portico: steps, four pairs of columns and pediment with the Virgin
        k.box('plaster', C, 0, .8, -3.4, 3.4, 0, zt - 2)
        k.solid_box(-.1, .8, -3.4, 3.4, 0, zt)
        with k.at(0, 0, 0, -90):   # local x = -v ... street on -y = west
            pass
        with k.wall((0, 7.4), (0, -7.4)):
            L = 14.8
            c = L / 2
            k.box('granite', 'a9a394', c - 6.2, c + 6.2, -3.3, 0, 0, .8)
            k.solid_box(c - 6.2, c + 6.2, -3.3, 0, 0, .8)
            k.steps(c - 6.2, c + 6.2, -5.0, -3.3, .03, .8, 'granite', 'b5ae9e', n=5)
            for x in (-5.5, -4.4, -1.9, 1.9, 4.4, 5.5):
                k.column(c + x, -2.6, .8, 7.0, .42, 'corinth', 'plaster', C)
            k.box('plaster', C, c - 6.1, c + 6.1, -3.2, 0, 7.8, 9.0)
            k.cornice([(c - 6.1, 0), (c - 6.1, -3.2), (c + 6.1, -3.2), (c + 6.1, 0)], 9.0, .6, .5, 'plaster', C, False)
            k.pediment(c - 6.1, c + 6.1, 9.6, 2.7, 3.2, 'plaster', C)
            for sx in (-1, 1):
                k.emit('tile', '8f8b80', [(c + sx * 6.4, -3.4, 9.9), (c + sx * 6.4, 0, 9.9), (c, 0, 12.7), (c, -3.4, 12.7)], ((0, 1, 2, 3),) if sx > 0 else ((3, 2, 1, 0),))
            # doors
            for x, w, h in ((0, 2.3, 5.0), (-3.6, 1.6, 3.9), (3.6, 1.6, 3.9)):
                k.box('wood', '4d3220', c + x - w / 2, c + x + w / 2, -.12, 0, .8, .8 + h)
                k.box('plaster', D, c + x - w / 2 - .3, c + x - w / 2, -.25, 0, .8, 1 + h)
                k.box('plaster', D, c + x + w / 2, c + x + w / 2 + .3, -.25, 0, .8, 1 + h)
                k.box('plaster', D, c + x - w / 2 - .4, c + x + w / 2 + .4, -.35, 0, 1 + h, 1.35 + h)
                with k.detail():
                    for sx in (-1, 1):
                        for q in range(3):
                            k.box('wood', '6a4830', c + x + sx * w * .24 - w * .17, c + x + sx * w * .24 + w * .17, -.17, 0, 1.1 + q * h * .31, 1.1 + q * h * .31 + h * .24)
            # upper front between the towers and the aedicule
            k.box('plaster', C, c - 3.5, c + 3.5, -.3, 0, 9, 14.4)
            k.cornice([(c - 3.5, 0), (c - 3.5, -.3), (c + 3.5, -.3), (c + 3.5, 0)], 14.4, .7, .5, 'plaster', C, False)
            k.pediment(c - 3.5, c + 3.5, 15.1, 1.7, .3, 'plaster', C, .5)
            k.box('plaster', D, c - 1.4, c + 1.4, -1.0, 0, 12.3, 12.9)
            for x in (-1.2, 1.2):
                k.column(c + x, -.75, 12.9, 3.0, .17, 'ionic', 'plaster', C, 10, solid=False)
            k.box('plaster', D, c - 1.5, c + 1.5, -1.0, 0, 15.9, 16.2)
            k.pediment(c - 1.5, c + 1.5, 16.2, .8, .9, 'plaster', C, .3)
            k.person(c, -.7, 12.9, 2.5, 0, 'robe', 'marble', 'e3ddcf')
            k.cross(c, 0, 17.6, 2.2)
    k.views += [((-75, 6, 9), (-20, -3, 13)), ((-60, 62, 42), (-2, 0, 12))]


def correo(k, s):
    R, C = s.ring('w187593732'), 'c8bca3'
    n = {1: 13, 2: 9, 3: 13}
    big = lambda i, b, k_: False
    z = 0
    fl = [F(5.4, 1.3, 3.0, 1.4, rust=True, trim=.16, sill=True), F(4.6, 1.3, 2.7, 1.0, rust=True, trim=.14, sill=True), F(4.6, 1.35, 2.9, .9, trim=.2, sill=True, hood='flat', pil='tuscan', pilw=.7), F(4.0, 1.35, 2.3, .9, trim=.18, sill=True)]
    zt = k.palace(R, fl, n, blank=(0,), col=C, crownh=1.1, crownout=1.1, parapet=.3)
    top = offset(R, -1.1)
    k.mansard(top, zt, 5.4, 2.6, 'slate', '565e66')
    k.solid(top, zt, zt + 5)
    for i, L in k.sides(R, 0, (1, 2, 3)):
        c = n[i]
        p = L / c
        # three great arches in the middle bays
        for b in ((c // 2 - 2, c // 2, c // 2 + 2)):
            u = p * (b + .5)
            pts = [(u - 1.95, .1), (u + 1.95, .1)] + [(u + 1.95 * math.cos(math.pi * t / 12), 6.6 + 1.95 * math.sin(math.pi * t / 12)) for t in range(13)]
            k.emit('plaster', shade(C, .96), [(a, -.16, h) for a, h in [(u - 2.5, 0), (u + 2.5, 0), (u + 2.5, 9.7), (u - 2.5, 9.7)]], ((0, 1, 2, 3),))
            k.emit('glass', '1f2a30', [(a, -.18, h) for a, h in pts], (tuple(range(len(pts))),))
            out = [(u + 2.4 * math.cos(math.pi * t / 12), 6.6 + 2.4 * math.sin(math.pi * t / 12)) for t in range(13)]
            for t in range(12):
                a, b2, c2, d = pts[2 + t], pts[3 + t], out[t + 1], out[t]
                k.quad('plaster', C, (a[0], -.34, a[1]), (d[0], -.34, d[1]), (c2[0], -.34, c2[1]), (b2[0], -.34, b2[1]))
                k.quad('plaster', shade(C, .85), (a[0], -.34, a[1]), (b2[0], -.34, b2[1]), (b2[0], -.16, b2[1]), (a[0], -.16, a[1]))
            for x in (-2.18, 2.18):
                k.box('plaster', C, u + x - .22, u + x + .22, -.34, 0, 0, 6.6)
            for x in (-.98, 0, .98):
                k.box('metal', '2b2b29', u + x - .05, u + x + .05, -.24, -.16, .1, 8.2)
            for h in (2.9, 4.7, 6.6):
                k.box('metal', '2b2b29', u - 1.95, u + 1.95, -.24, -.16, h - .06, h + .06)
            k.box('wood', '4a3220', u - .9, u + .9, -.26, -.16, .1, 2.8)
        for b in range(c):      # dormers
            u = p * (b + .5)
            if 3 < u < L - 3:
                k.box('plaster', C, u - .8, u + .8, .9, 3.2, zt, zt + 2.7)
                k.box('glass', '2a343a', u - .5, u + .5, .86, .9, zt + .7, zt + 2.2, False)
                pts = arc(u, zt + 2.7, 1.0, 0, 180, 8, .55)
                k.emit('plaster', C, [(a, .8, h) for a, h in pts], (tuple(range(9)),))
                for a, b2 in zip(pts, pts[1:]):
                    k.quad('zinc', '7d8285', (a[0], .8, a[1]), (a[0], 3.2, a[1]), (b2[0], 3.2, b2[1]), (b2[0], .8, b2[1]))
        k.box('plaster', C, L / 2 - 2, L / 2 + 2, .5, 3.4, zt, zt + 4)
        k.pediment(L / 2 - 2, L / 2 + 2, zt + 4, 1, -.3, 'plaster', C, 3)
        clock(k, L / 2, zt + 2.2, .48, 1.25)
        with k.detail():
            k.text('CORREOS Y TELECOMUNICACIONES', L / 2, 9.82, .42, 'bronze', '4a4032', .06, y=-.18)
    k.flag(*mid(top[2], top[3]), zt + 5.4, 8, 2)
    look(k, R, 2, 24, 48)


def boladenieve(k, s):
    R, C = s.ring('w912884415'), 'd2c4a6'
    fl = [F(5.0, 2.4, 3.9, .15, kind='shop', arch=.5, rust=True, trim=.12, tint='2a2f33'), F(3.6, 1.7, 2.4, .7, arch=1, trim=.16, balc=('stone', 1, .9)), F(3.7, 1.4, 2.6, .5, trim=.18, hood='flat', pil='ionic', pilw=.45), F(3.7, 1.4, 2.6, .5, trim=.18, hood='seg', pil='ionic', pilw=.45), F(3.4, 1.6, 2.2, .6, arch=1, trim=.16, pair=True)]
    zt = k.palace(R, fl, {2: 5, 3: 0, 4: 5}, blank=(0, 1), col=C, crownh=.8, crownout=.7, balustrade=True)
    c = (-5.4, 9.6)
    T = ngon(14, 4.3, *c)
    ft = [F(5.0, 1.35, 3.6, .15, kind='shop', arch=.4, tint='2a2f33'), F(3.6, 1.2, 2.4, .7, arch=1, trim=.12), F(3.7, 1.1, 2.6, .5, trim=.14), F(3.7, 1.1, 2.6, .5, trim=.14), F(3.4, 1.1, 2.2, .6, arch=1, trim=.12), F(5.4, .8, 3.8, .8, trim=.12, pil='corinth', pilw=.3, pair=False)]
    z = k.palace(T, ft, {'step': 1.8}, col=C, crownh=.8, crownout=.75, parapet=.1, solid=False)
    k.solid(ngon(8, 4.3, *c), 0, z)
    k.balustrade(ngon(14, 4.75, *c), 5.1, .95, 'plaster', C, True, post=3)
    k.lathe('plaster', C, [(4.0, 0), (4.0, 1.3), (4.15, 1.4), (4.15, 1.7), (3.7, 1.8)], *c, z, 28)
    k.dome(*c, z + 1.7, 3.6, 3.7, 'plaster', 'b9ab8c', 28, 14, 'a89a7c')
    k.lathe('plaster', C, [(1.2, 0), (1.0, .5), (.7, .7), (.7, 1.0)], *c, z + 5.2, 16)
    k.lathe('marble', 'f1efe8', [(1.0 * math.sin(math.pi * i / 12), 1.0 - 1.0 * math.cos(math.pi * i / 12)) for i in range(13)], *c, z + 6.0, 18, 180)
    with k.at(*c, z + .35, 45):
        k.text('LA BOLA DE NIEVE', 0, 0, .6, 'bronze', '4a4032', .06, y=-4.42, width=6) if False else None
    for i, L in k.sides(R, 0, (2, 4)):       # red and white awnings
        for b in range(5):
            u = L / 5 * (b + .5)
            for q in range(8):
                x0 = u - 1.3 + q * .325
                k.quad('cloth', 'b8302c' if q % 2 else 'efe9e0', (x0, -1.1, 2.9), (x0 + .325, -1.1, 2.9), (x0 + .325, -.02, 3.7), (x0, -.02, 3.7))
    look(k, R, 3, 32, 38)


def jockey(k, s):
    R, C = s.ring('w187593425'), 'd0c5ae'
    R = [R[0], R[1], R[2], R[3], R[4]]
    zt = k.palace(R, [F(5.2, 1.9, 3.5, .6, arch=1, rust=True, trim=.18), F(3.4, 1.5, 2.0, .8, rust=True), F(5.6, 1.7, 3.9, .3, arch=.4, trim=.2, hood='ped', pil='corinth', pilw=.6, pilh=9.7, balc=('stone', 1, .8), band=False), F(4.1, 1.5, 2.5, .8, trim=.18, sill=True), F(4.2, 1.4, 2.6, .8, trim=.16, sill=True), F(3.8, 1.4, 2.3, .8, trim=.16, sill=True)],
                  {0: 1, 1: 6, 4: 5}, blank=(2, 3), col=C, crownh=1.1, crownout=1.0, balustrade=True)
    m = mid(R[0], R[1])
    for i, L in k.sides(R, 0, (0,)):
        k.box('plaster', C, L / 2 - 2.4, L / 2 + 2.4, -.5, 0, 0, 6.4)
        pts = [(L / 2 - 1.2, .1), (L / 2 + 1.2, .1)] + [(L / 2 + 1.2 * math.cos(math.pi * t / 10), 3.6 + 1.2 * math.sin(math.pi * t / 10)) for t in range(11)]
        k.emit('wood', '4b3020', [(a, -.53, b) for a, b in pts], (tuple(range(len(pts))),))
        for sx in (-1, 1):
            k.column(L / 2 + sx * 1.9, -.95, .2, 5.4, .3, 'ionic', 'plaster', C, 12)
        k.box('plaster', C, L / 2 - 2.6, L / 2 + 2.6, -1.4, 0, 5.6, 6.3)
        k.balustrade([(L / 2 - 2.5, 0), (L / 2 - 2.5, -1.3), (L / 2 + 2.5, -1.3), (L / 2 + 2.5, 0)], 6.3, .95, 'plaster', C)
        k.steps(L / 2 - 1.6, L / 2 + 1.6, -1.5, -.6, .02, .2, 'granite', 'a9a394', n=1, solid=False)
        with k.at(L / 2, 3.2, zt):   # corner tower and lantern
            q = rect(-2.9, -2.9, 2.9, 2.9)
            k.solid(q, 0, 8)
            for j, W in k.sides(q, 0):
                k.facade(W, 0, 5.2, [dict(u=W / 2, z=1.3, w=1.6, h=3.0, arch=1, trim=.2)], 'plaster', C)
                for u in (.4, W - .4):
                    k.pilaster(u, .6, .3, 5.0, .15, 'plaster', C, 'corinth')
            k.cornice(q, 5.1, .7, .6, 'plaster', C)
            k.dome(0, 0, 5.8, 2.9, 3.2, 'slate', '4e565d', 20, 8)
            k.lathe('plaster', C, [(.8, 0), (.7, 1.6), (.95, 1.7), (.5, 2.3), (0, 3.0)], 0, 0, 8.8, 12)
    look(k, R, 0, 30, 36)


def fuentes(k, s):
    C = 'dfd8c8'
    R = [(-28.31, -31.27), (-11.14, -34.99), (-4.15, -4.93), (3.02, -9.51), (22.03, -13.64), (29.5, 20.7), (25.7, 26.65), (-17.22, 35.95)]
    zt = k.palace(R, [F(5.6, 2.3, 4.3, .4, kind='shop', trim=.18, rust=True, col='4a4b4a', trimcol='5c5d5a', tint='20272b'), F(4.4, 1.5, 2.8, .5, trim=.2, balc=('stone', 1, .9), hood='flat'), F(4.2, 1.4, 2.8, .4, trim=.2, hood='ped', balc=('iron', 2, .8)), F(4.0, 1.4, 2.7, .4, trim=.18, balc=('iron', 1, .7)), F(4.0, 1.4, 2.6, .5, trim=.18, hood='flat', sill=True), F(3.4, 1.5, 2.0, .7, trim=.14, pair=True, arch=1)],
                  {4: 9, 5: 1, 6: 11}, blank=(0, 1, 2, 3, 7), col=C, crownh=1.2, crownout=1.1, balustrade=True)
    for i, L in k.sides(R, 0, (4, 6)):       # attic gables over the pavilions
        for u in (L * .18, L * .82):
            k.box('plaster', C, u - 2.4, u + 2.4, -.2, .6, zt, zt + 2.2)
            pts = arc(u, zt + 2.2, 2.6, 0, 180, 12, 1.5)
            k.emit('plaster', C, [(a, -.3, b) for a, b in pts], (tuple(range(13)),))
            for a, b in zip(pts, pts[1:]):
                k.quad('plaster', C, (a[0], -.3, a[1]), (a[0], .6, a[1]), (b[0], .6, b[1]), (b[0], -.3, b[1]))
            k.urn(u, 0, zt + 3.7, 1.6, 'plaster', C)
    for i, L in k.sides(R, 0, (5,)):
        k.box('granite', '3c3e3e', L / 2 - 3.2, L / 2 + 3.2, -1.3, 0, 5.3, 6.4)
        k.pediment(L / 2 - 3.2, L / 2 + 3.2, 6.4, 1.5, 1.3, 'granite', '3c3e3e')
        for sx in (-1, 1):
            for d in (2.7, 1.7):
                k.column(L / 2 + sx * d, -.9, 0, 5.3, .33, 'corinth', 'granite', '3f4242', 14)
        k.box('bronze', '4c4030', L / 2 - 1.2, L / 2 + 1.2, -.12, 0, .1, 4.8)
        with k.at(L / 2, 3.6, zt):     # clock tower
            z = 0
            for a, h, w in ((3.1, 6.2, 1.5), (2.3, 4.6, 1.1)):
                q = rect(-a, -a, a, a)
                for j, W in k.sides(q, z):
                    k.facade(W, 0, h, [dict(u=W / 2, z=.7, w=w, h=h - 3.2 if z == 0 else h - 1.6, arch=1, trim=.16)], 'plaster', C)
                    if z == 0:
                        clock(k, W / 2, h - 1.25, -.12, .95)
                    for u in (.3, W - .3):
                        k.pilaster(u, .5, 0, h, .16, 'plaster', C, 'corinth')
                k.cornice(q, z + h, .6, .6, 'plaster', C)
                for c in q:
                    k.urn(c[0], c[1], z + h + .6, 1.3, 'plaster', C)
                z += h + .6
            k.lathe('plaster', C, [(2.0, 0), (1.7, .6), (1.2, 1.4), (1.0, 2.4), (1.25, 2.6), (1.1, 2.9)], 0, 0, z, 16)
            k.lathe('metal', '3d4347', [(1.1, 0), (.9, .8), (.45, 1.5), (.35, 2.5), (.6, 2.8), (.3, 3.3), (.1, 5), (0, 8.5)], 0, 0, z + 2.9, 12)
            k.solid(rect(-3, -3, 3, 3), 0, 14)
    look(k, R, 5, 44, 62)


def favorita(k, s):
    R, C = s.ring('w187592830'), 'd8cbb0'
    zt = k.palace(R, [F(5.4, 3.0, 4.2, .35, kind='shop', tint='2a3034', trim=.12), F(4.6, 2.4, 3.2, .6, arch=.5, trim=.16, pil='ionic', pilw=.6, pilh=9.0, band=False, panes=(3, 3)), F(4.4, 2.4, 2.9, .5, trim=.14, balc=('iron', 1, .6), panes=(3, 2)), F(4.0, 1.9, 2.4, .7, arch=1, trim=.14, pair=True)],
                  {0: 8, 3: 8, 4: 9, 5: 1}, blank=(1, 2), col=C, crownh=1.0, crownout=.9, balustrade=True)
    for i, L in k.sides(R, 0, (5,)):
        k.text('LA FAVORITA', L / 2, 5.0, .55, 'bronze', '5b4a2c', .08, y=-.02, width=4.6)
        k.box('plaster', C, L / 2 - 2.6, L / 2 + 2.6, -.15, 2, zt, zt + 1.2)
        with k.at(L / 2, 2.6, zt):
            o = ngon(12, 3.1)
            for j, W in k.sides(o):
                k.facade(W, 0, 4.4, [dict(u=W / 2, z=.9, w=.9, h=2.8, arch=1, trim=.12)], 'plaster', C)
                k.pilaster(.02, .3, 0, 4.4, .15, 'plaster', C, 'ionic')
            k.cornice(o, 4.3, .7, .6, 'plaster', C)
            k.dome(0, 0, 5.0, 3.1, 4.2, 'slate', '59626a', 24, 12)
            k.lathe('plaster', C, [(.7, 0), (.6, 1.3), (.85, 1.4), (.4, 2.0), (0, 2.8)], 0, 0, 9.0, 12)
            k.lathe('metal', '55595c', [(.06, 0), (.03, 3)], 0, 0, 11.6, 5)
    for i, L in k.sides(R, 0, (0, 4)):       # flat metal canopy over the shop windows
        k.box('metal', '34383b', .6, L - .6, -1.5, 0, 4.7, 4.9)
    look(k, R, 5, 26, 42)


def bolsa(k, s):
    R, C = s.ring('w188674124'), 'bdb3a0'
    fl = [F(5.6, 1.5, 3.3, 1.5, rust=True, trim=.16, sill=True, h2=0), F(5.4, 1.5, 3.7, .7, trim=.2, hood='ped', pil='corinth', pilw=.8, pilh=9.6, band=False), F(4.4, 1.5, 2.2, .9, trim=.16, sill=True)]
    street = {5: 7, 7: 0, 8: 0, 9: 11, 10: 24, 0: 0, 1: 0}
    n = len(R)
    # corner sides 6, 7, 8 around the south-east entrance are found by their short length
    corner = [i for i in range(n) if math.dist(R[i], R[(i + 1) % n]) < 10 and R[i][0] > 30]
    bays = {i: max(1, round(math.dist(R[i], R[(i + 1) % n]) / 4.6)) for i in range(n) if i not in corner}
    bays.update({i: 0 for i in corner})
    data = s.data['rings']['w188674124']['street']
    zt = k.palace(R, fl, bays, blank=tuple(i for i in range(n) if i not in data), col=C, crownh=1.3, crownout=1.2, balustrade=True)
    a, b = R[corner[0]], R[(corner[-1] + 1) % n]
    m = mid(a, b)
    with k.wall(a, b):
        L = math.dist(a, b)
        c = L / 2
        k.box('granite', '7f786b', c - 5.2, c + 5.2, -4.6, 1, 0, 1.0)
        k.solid_box(c - 5.2, c + 5.2, -4.6, 1, 0, 1.0)
        k.steps(c - 3.6, c + 3.6, -6.6, -4.6, .03, 1.0, 'granite', '8f8779', n=6)
        k.box('plaster', C, c - 5.4, c + 5.4, -3.0, 2, 1, 12.6)
        k.solid_box(c - 5.4, c + 5.4, -3.0, 2, 0, 14)
        for x in (-4.4, -3.1, 3.1, 4.4):
            k.column(c + x, -3.9, 1.0, 11.2, .5, 'corinth', 'plaster', C)
        pts = [(c - 1.5, 1), (c + 1.5, 1)] + [(c + 1.5 * math.cos(math.pi * t / 12), 6 + 1.5 * math.sin(math.pi * t / 12)) for t in range(13)]
        k.emit('wood', '2b211a', [(p, -3.04, q) for p, q in pts], (tuple(range(len(pts))),))
        o = [(c + 1.95 * math.cos(math.pi * t / 12), 6 + 1.95 * math.sin(math.pi * t / 12)) for t in range(13)]
        for t in range(12):
            k.quad('plaster', shade(C, 1.1), (pts[2 + t][0], -3.2, pts[2 + t][1]), (o[t][0], -3.2, o[t][1]), (o[t + 1][0], -3.2, o[t + 1][1]), (pts[3 + t][0], -3.2, pts[3 + t][1]))
        for x in (-1.2, 0, 1.2):
            k.box('glass', '20282d', c + x - .4, c + x + .4, -3.05, -3, 9.4, 11.4, False)
        curve = [(c - 5.6, 0), (c - 5.6, -4.0), (c - 3.6, -4.7), (c + 3.6, -4.7), (c + 5.6, -4.0), (c + 5.6, 0)]
        k.prism('plaster', C, curve, 12.2, 14.0, bottom=True)
        k.cornice(curve, 14.0, 1.1, .9, 'plaster', C, False)
        k.text('BOLSA DE COMERCIO', c, 12.75, .75, 'bronze', '4a4032', .08, y=-4.72, width=6.8)
        with k.at(c, 2.4, zt):
            k.lathe('plaster', C, [(5.4, -1), (5.4, 2.0), (5.7, 2.2), (5.7, 2.6), (5.0, 2.7)], 0, 0, 0, 28)
            for i in range(12):
                t = TAU * i / 12
                k.lathe('plaster', C, [(.7, .0), (.7, .15), (.4, .3)], 5.0 * math.cos(t), 5.0 * math.sin(t), 2.4, 8)
            k.dome(0, 0, 2.7, 4.9, 4.9, 'slate', '34465c', 28, 14, '53657a')
            k.lathe('plaster', C, [(1.1, 0), (.95, 1.8), (1.25, 1.95), (1.2, 2.2)], 0, 0, 7.4, 12)
            k.dome(0, 0, 9.6, 1.15, 1.1, 'slate', '34465c', 12)
            k.lathe('metal', '3a3d40', [(.12, 0), (.03, 2.6)], 0, 0, 10.6, 6)
    k.views += [((m[0] + 32, m[1] - 40, 6), (m[0], m[1], 11)), ((m[0] + 40, m[1] - 10, 34), (m[0] - 20, m[1] + 10, 8))]


def minetti(k, s):
    R, C, G = s.ring('w194451072'), 'c9c3b4', '3f6f5f'
    S = R[6], R[7]
    main = [i for i in range(len(R)) if math.dist(R[i], R[(i + 1) % len(R)]) > 20 and R[i][1] < 0 and R[(i + 1) % len(R)][1] < 0][0]
    L = math.dist(R[main], R[(main + 1) % len(R)])
    party = [i for i in range(len(R)) if i != main]
    # rear and party walls
    for i, W in k.sides(R, 0, party):
        ops = [] if W < 9 else [dict(u=W * (b + .5) / int(W / 4.4), z=13 + 3.3 * f, w=1.3, h=1.5) for f in range(9) for b in range(int(W / 4.4))]
        k.facade(W, 0, 42.8, ops, 'plaster', shade(C, .93))
    k.poly('concrete', '8f8a80', R, 42.8)
    k.solid(R, 0, 43)
    for i, W in k.sides(R, 0, (main,)):
        c = L / 2
        # red granite base with the entrance
        k.facade(L, 0, 5.4, [dict(u=u, z=.3, w=w, h=4.1, kind='shop', tint='20262a') for u, w in ((3.2, 3.8), (8.2, 3.8), (L - 8.2, 3.8), (L - 3.2, 3.8))] + [dict(u=c, z=.05, w=3.0, h=4.6, kind='glassdoor', frame='8a6a35', panes=(4, 3), pane='lit')], 'granite', '7a3b33')
        k.text('PALACIO MINETTI', c, 4.82, .34, 'gold', 'c9a45a', .05, width=4.4)
        k.box('granite', '7a3b33', -.05, L + .05, -.2, 0, 5.4, 5.9)
        k.facade(L, 5.9, 9.6, [dict(u=L * (b + .5) / 7, z=6.4, w=2.2, h=2.4, trim=.1, panes=(3, 1)) for b in range(7)], 'plaster', C)
        # stepped tower: five sets of ribbed piers, balconies between them
        def slab(x0, x1, y, z0, z1, n):
            with k.at(x0, y, 0):
                W = x1 - x0
                p = W / n
                fl = int((z1 - z0) / 3.3)
                k.facade(W, z0, z1, [dict(u=p * (b + .5), z=z0 + 3.3 * f + .7, w=min(1.7, p - 1.1), h=2.1, panes=(2, 1), frame='6b665c') for f in range(fl) for b in range(n)], 'plaster', C)
                for b in range(n + 1):
                    u = min(max(p * b, .4), W - .4)
                    k.box('plaster', shade(C, 1.05), u - .38, u + .38, -.5, 0, z0, z1 + .9)
                    with k.detail():
                        for d in (-.2, .2):
                            k.box('plaster', C, u + d - .07, u + d + .07, -.62, -.5, z0, z1 + .5)
                for f in range(fl):
                    for b in range(n):
                        k.box('plaster', shade(C, .9), p * b + .4, p * (b + 1) - .4, -.22, 0, z0 + 3.3 * f - .15, z0 + 3.3 * f + .5)
        slab(0, L, 0, 9.6, 42.8, 7)
        k.box('plaster', C, 0, L, .0, .3, 42.8, 43.7)
        slab(L * .14, L * .86, 1.6, 43.0, 49.8, 5)
        k.box('plaster', C, L * .14, L * .86, 2.1, 13, 42.8, 50.6)
        slab(L * .27, L * .73, 3.0, 50.4, 57.2, 3)
        k.box('plaster', C, L * .27, L * .73, 3.5, 14.5, 42.8, 58.2)
        k.box('plaster', C, L * .27, L * .73, 3.0, 3.5, 57.2, 58.2)
        k.solid_box(L * .27, L * .73, 3, 14.5, 53, 58)
        # stepped pyramid roof
        for q in range(8):
            a = 4.9 - q * .56
            k.box('paint', shade(G, .9 + .05 * (q % 2)), c - a, c + a, 8.7 - a, 8.7 + a, 58.2 + q * .9, 59.1 + q * .9, False)
        # Las Mellizas: twin bronze women with torches
        for sx in (-1, 1):
            k.box('plaster', C, c + sx * 4.6 - .9, c + sx * 4.6 + .9, 2.4, 4.4, 58.2, 60.0)
            k.person(c + sx * 4.6, 3.4, 60, 8 / 1.13, sx * 14, 'raise', 'bronze', G)
            k.lathe('lit', 'ffd890', [(.1, 0), (.4, .5), (0, 1.1)], c + sx * 4.6 - 2.05, 3.1, 67.5, 8)
    look(k, R, main, 64, 78)
    m = mid(R[main], R[(main + 1) % len(R)])
    k.views.append(((m[0] + 6, m[1] - 34, 52), (m[0], m[1], 58)))


def circulo(k, s):
    C = 'b3a48b'
    R = chamfer(s.ring('w361434794'), 0, 4.6)      # north-west corner; the cut is side 0
    zt = k.palace(R, [F(6.6, 1.9, 4.6, .15, arch=1, kind='door', tint='33291f', trim=.22, rust=True), F(7.0, 1.9, 4.4, 1.2, arch=1, trim=.22, sill=True, pil='corinth', pilw=.55, panes=(2, 4))], {0: 1, 1: 9, 4: 13}, blank=(2, 3), col=C, crownh=1.1, crownout=1.1, balustrade=True, bandh=.5)
    for i, L in k.sides(R, 6.6, (0, 4)):
        for u in ((L / 2,) if i == 0 else (L - 10.5, L - 6.3)):
            k.balcony(u, 3.2, .35, 1.1, 'plaster', C, 'stone')
    for i, L in k.sides(R, 0, (4,)):      # projecting centre with paired columns
        for u in (L - 13, L - 12.1, L - 8.8, L - 7.9, L - 4.6, L - 3.7):
            k.column(u, -.5, 7.6, 5.7, .3, 'corinth', 'plaster', C, 12, solid=False)
        k.box('plaster', C, L - 13.6, L - 3.1, -1.0, 0, 13.2, 14.0)
        k.box('plaster', C, L - 13.6, L - 3.1, -1.0, 0, 6.9, 7.6)
        k.pediment(L - 13.6, L - 3.1, 15.0, 1.7, 1.0, 'plaster', C)
        k.text('TEATRO EL CIRCULO', L - 8.35, 13.35, .5, 'bronze', '3f3526', .06, y=-1.0, width=7.5)
    # auditorium drum, conical roof and the stage house at the far end
    with k.at(*mid(R[1], R[2]), 0, math.degrees(math.atan2(R[3][1] - R[2][1], R[3][0] - R[2][0]))):
        k.lathe('plaster', shade(C, .95), [(13.5, zt - 1), (13.5, zt + 3.4), (13.9, zt + 3.6), (13.9, zt + 4)], 21, 0, 0, 36)
        k.lathe('zinc', '8b9093', [(14.1, 0), (9, 2.8), (4, 4.6), (2.2, 5.0)], 21, 0, zt + 4, 36, 60)
        k.lathe('plaster', C, [(2.2, 0), (2.2, 1.6), (2.5, 1.7), (0, 3.2)], 21, 0, zt + 8.9, 16)
        k.box('plaster', shade(C, .92), 35.5, 51.5, -13.5, 13.5, zt - 1, 25)
        k.gable(35.5, 51.5, -13.5, 13.5, 25, 3.2, 'zinc', '8b9093', 'plaster', shade(C, .92))
        k.solid_box(35.5, 51.5, -13.5, 13.5, zt, 25)
    look(k, R, 0, 20, 40)


def cabanellas(k, s):
    C = 'cdb893'
    R = chamfer(s.ring('w346600391'), 2, 5)      # north-east corner; the cut is side 2
    bays = {0: 9, 1: 8, 2: 1, 3: 8}
    zt = k.palace(R, [F(5.2, 2.6, 4.0, .3, kind='shop', tint='23282b', trim=.12), F(3.9, 1.5, 2.6, .5, trim=.18, rust=True, balc=('stone', 2, 1.0)), F(3.7, 1.5, 2.5, .4, arch=.4, trim=.18, balc=('iron', 1, .9)), F(3.7, 1.5, 2.5, .4, arch=.4, trim=.18, balc=('iron', 1, .9)), F(3.7, 1.4, 2.4, .5, arch=1, trim=.16, balc=('iron', 2, .8))], bays, blank=(4,), col=C, crownh=.9, crownout=.9)
    for i, L in k.sides(R, zt, (0, 1, 3)):     # undulating parapet
        n = bays[i]
        for b in range(n):
            u = L * (b + .5) / n
            if b % 2 == 0:
                pts = arc(u, 0, L / n * .62, 0, 180, 10, 2.0)
                k.emit('plaster', C, [(a, -.1, h + .3) for a, h in pts], (tuple(range(11)),))
                k.emit('plaster', C, [(a, .3, h + .3) for a, h in pts], (tuple(range(10, -1, -1)),))
                for a, b2 in zip(pts, pts[1:]):
                    k.quad('plaster', C, (a[0], -.1, a[1] + .3), (a[0], .3, a[1] + .3), (b2[0], .3, b2[1] + .3), (b2[0], -.1, b2[1] + .3))
    for i, L in k.sides(R, 0, (2,)):
        with k.at(L / 2, 2.2, 0):
            T = ngon(14, 3.6)
            z = k.palace(T, [F(5.2, 1.0, 3.6, .3, kind='shop', tint='23282b')] + [F(3.75, .95, 2.4, .5, arch=.6, trim=.12)] * 4 + [F(3.6, .9, 2.1, .7, arch=1, trim=.12)], {'step': 1.5}, col=C, crownh=.5, crownout=.8, parapet=.1, solid=False)
            k.solid(ngon(8, 3.6), 0, z)
            # belvedere of multifoil arches under a ribbed dome
            for q in range(10):
                a = TAU * q / 10
                k.column(3.0 * math.cos(a), 3.0 * math.sin(a), z, 2.8, .2, 'corinth', 'plaster', C, 10, solid=False)
            o = ngon(10, 3.25)
            for j, W in k.sides(o, z + 2.2):
                pts = [(0, 0)] + [(W * t / 12, .35 + .55 * math.sin(math.pi * t / 12) + .12 * abs(math.sin(math.pi * t / 3))) for t in range(1, 12)] + [(W, 0), (W, 1.5), (0, 1.5)]
                k.emit('plaster', C, [(a, 0, h) for a, h in pts], (tuple(range(len(pts))),))
                k.emit('plaster', C, [(a, .25, h) for a, h in pts], (tuple(range(len(pts) - 1, -1, -1)),))
            k.cornice(o, z + 3.7, .5, .6, 'plaster', C, dentils=False)
            k.dome(0, 0, z + 4.2, 3.3, 2.7, 'plaster', 'a59676', 24, 12, '8f8264')
            k.lathe('metal', '3f4244', [(.3, 0), (.2, .8), (.05, 1), (.03, 3.2)], 0, 0, z + 6.8, 8)
    look(k, R, 2, 34, 48)


def fracassi(k, s):
    C, D = 'd5c8a8', '7d6a50'
    R = s.ring('w316470838')
    # corner towards San Luis and Corrientes: side 3
    R = [R[0], R[1], mid(R[2], R[1], .08), mid(R[3], R[4], .1), R[4]] if False else R
    zt = k.palace(R, [F(5.4, 2.3, 4.0, .3, kind='shop', arch=.6, trim=.25, trimcol='a89f8d', col='bdb29a', rust=True, tint='22272a'), F(4.6, 1.4, 2.6, .9, trim=.28, trimcol='a3957a', sill=True, hood='seg'), F(3.4, 1.0, 2.0, .6, arch=1, trim=.16, trimcol='a3957a', pair=True)], {2: 5, 3: 1, 4: 5}, blank=(0, 1), col=C, crownh=.7, crownout=1.0, parapet=.2)
    k.hip([R[0], R[1], R[2], R[3]] if False else [R[4], R[0], R[1], R[2]], zt + .1, 2.4, 'tile', 'a2543a', .5)
    for i, L in k.sides(R, 0, (2, 4)):        # dark carved oriel bays with baroque gables
        for u in ((L * .3, L * .82) if i == 2 else (L * .2, L * .72)):
            k.box('plaster', D, u - 1.9, u + 1.9, -1.0, 0, 5.4, zt + 1.2)
            for zz in (6.3, 9.9):
                for d in (-1.1, 0, 1.1):
                    k.box('glass', '1d2325', u + d - .38, u + d + .38, -1.05, -.99, zz, zz + 2.1, False)
                for d in (-1.75, -.55, .55, 1.75):
                    k.lathe('plaster', shade(D, 1.2), [(.13, 0), (.1, .5), (.15, .9), (.1, 1.5), (.16, 2.3)], u + d, -1.1, zz, 6)
                k.box('plaster', shade(D, 1.15), u - 2.05, u + 2.05, -1.25, 0, zz + 2.3, zz + 2.7)
            pts = [(u - 1.9, zt + 1.2), (u + 1.9, zt + 1.2), (u + 1.7, zt + 2.2), (u + 1.0, zt + 2.6), (u + .8, zt + 3.5), (u, zt + 4.1), (u - .8, zt + 3.5), (u - 1.0, zt + 2.6), (u - 1.7, zt + 2.2)]
            k.emit('plaster', D, [(a, -1.0, b) for a, b in pts], (tuple(range(9)),))
            k.emit('plaster', D, [(a, -.5, b) for a, b in pts], (tuple(range(8, -1, -1)),))
            for q in range(1, 9):
                a, b = pts[q], pts[(q + 1) % 9]
                k.quad('plaster', D, (a[0], -1, a[1]), (a[0], -.5, a[1]), (b[0], -.5, b[1]), (b[0], -1, b[1]))
            k.urn(u, -.75, zt + 4.0, 1.1, 'plaster', D)
            for d in (-1.9, 1.9):
                k.urn(u + d, -.75, zt + 1.2, 1.2, 'plaster', D)
    c = mid(R[3], R[4], .0)
    c = (R[3][0] + (R[1][0] - R[3][0]) * .2, R[3][1] + (R[1][1] - R[3][1]) * .2)
    T = ngon(8, 6.0, *c, math.pi / 8)
    k.solid(T, 0, zt + 5)
    z = k.palace(T, [F(5.4, 2.0, 3.8, .3, kind='shop', arch=1, trim=.3, trimcol='9c968c', col='bdb29a', tint='22272a'), F(4.6, 1.5, 2.8, .8, trim=.4, trimcol='8b7a60', arch=1), F(3.4, .8, 2.0, .6, arch=1, trim=.14, pair=False), F(1.2, .2, .2, .4), F(3.4, 2.6, 2.1, .5, arch=1, trim=.12, pair=True)], {'step': 3.4}, col=C, crownh=.5, crownout=1.3, parapet=.05, solid=False)
    k.sweep('tile', 'a2543a', T, [(1.3, 0), (0, 1.0)], zt + .4)
    k.lathe('tile', 'a2543a', [(7.3, 0), (0, 1.9)], *c, z - .05, 8, a0=22.5, a1=382.5)
    for p in offset(T, 1.0):
        k.urn(*p, z, 1.0, 'plaster', D)
    look(k, R, 3, 20, 36)


def comedia(k, s):
    # The theatre stands on the corner of Mitre and Ricardone (north-east)
    C, D = 'd3c4a0', 'e2d7ba'
    R0 = ccw([(x + 920, 37 - z) for x, z in ((-944.5, 22.4), (-947.3, 38.7), (-920.2, 44.3), (-904.4, 47.5), (-900.6, 35.8), (-904.6, 31.2))])
    i0 = min(range(6), key=lambda i: math.dist(R0[i], (19.4, 1.2)))
    R = R0[i0:] + R0[:i0]        # side 0 = chamfer or its neighbour
    n = len(R)
    ch = [i for i in range(n) if math.dist(R[i], R[(i + 1) % n]) < 8 and R[i][0] > 10][0]
    lens = [math.dist(R[i], R[(i + 1) % n]) for i in range(n)]
    ns = (ch + 1) % n
    bays = {i: max(1, round(l / 3.6)) for i, l in enumerate(lens)}
    bays[ch] = 0
    zt = k.palace(R, [F(5.8, 1.5, 3.9, .1, arch=1, kind='door', tint='45281d', trim=.2, trimcol=D), F(5.4, 1.4, 3.0, 1.2, arch=1, trim=.22, trimcol=D, sill=True, pil='tuscan', pilw=.45)], bays, blank=tuple(i for i in range(n) if R[i][0] < -15 and R[(i + 1) % n][0] < -15), col=C, crownh=1.0, crownout=.9, balustrade=True)
    for i, L in k.sides(R, 0, (ch,)):
        c = L / 2
        pts = [(c - 1.1, .1), (c + 1.1, .1)] + [(c + 1.1 * math.cos(math.pi * t / 10), 3.4 + 1.1 * math.sin(math.pi * t / 10)) for t in range(11)]
        k.emit('wood', '4b2418', [(a, -.05, b) for a, b in pts], (tuple(range(13)),))
        for sx in (-1, 1):
            for d in (1.5, 2.2):
                k.column(c + sx * d, -.4, .1, 4.8, .2, 'ionic', 'plaster', D, 10)
        k.box('plaster', D, c - 2.6, c + 2.6, -.8, 0, 4.9, 5.7)
        k.text('TEATRO MUNICIPAL LA COMEDIA', c, 5.12, .3, 'bronze', '3f3526', .04, y=-.8, width=4.6)
        k.pediment(c - 2.6, c + 2.6, 5.7, 1.0, .8, 'plaster', D)
        for sx in (-1, 1):
            u = c + sx * 1.0
            q = [(u - .7, 7.2), (u + .7, 7.2)] + [(u + .7 * math.cos(math.pi * t / 10), 9 + .7 * math.sin(math.pi * t / 10)) for t in range(11)]
            k.emit('lit', '2c3a41', [(a, -.04, b) for a, b in q], (tuple(range(13)),))
            q2 = [(u + .95 * math.cos(math.pi * t / 10), 9 + .95 * math.sin(math.pi * t / 10)) for t in range(11)]
            for t in range(10):
                k.quad('plaster', D, (q[2 + t][0], -.12, q[2 + t][1]), (q2[t][0], -.12, q2[t][1]), (q2[t + 1][0], -.12, q2[t + 1][1]), (q[3 + t][0], -.12, q[3 + t][1]))
    k.gable(-20, 8, -9, 9, zt + .3, 3.5, 'zinc', '8b9093', 'plaster', C) if False else None
    look(k, R, ch, 14, 28)


def estevez(k, s):
    R, C = s.ring('w909057219'), 'd9cfb9'
    zt = k.palace(R, [F(5.2, 1.4, 3.2, 1.1, kind='shutter', tint='3a3f3a', trim=.22, rust=True, sill=True, hood='flat', door=(0, 2)), F(5.0, 1.4, 3.3, .5, trim=.22, hood='seg', balc=('iron', 1, .8), pil='ionic', pilw=.5)], {0: 5, 2: 5}, blank=(1, 3, 4), col=C, crownh=.9, crownout=.8, balustrade=True)
    for i, L in k.sides(R, 0, (0,)):
        k.box('plaster', C, L / 2 - 2.2, L / 2 + 2.2, -.2, .5, zt, zt + 1.6)
        k.pediment(L / 2 - 2.2, L / 2 + 2.2, zt + 1.6, 1.1, .3, 'plaster', C, .5)
        k.text('MUSEO MUNICIPAL DE ARTE DECORATIVO FIRMA Y ODILO ESTEVEZ', L / 2, 4.7, .3, 'bronze', '4a4032', .04, y=-.07, width=11)
    look(k, R, 0, 12, 26)


def memoria(k, s):
    """Mansion of the Museo de la Memoria: round glazed veranda and turret over a checkered terrace, olive slate mansards."""
    C, G = 'd8cfbc', '59603f'
    R = ccw([(8.7, -6.6), (7.7, -11.3), (-.2, -9.7), (-1.3, -14.9), (-24, -10.3), (-18.8, 15.1), (4.6, 10.3), (4.0, 7.4), (10.5, 6.1), (9.1, -.2)])
    n = len(R)
    ln = lambda i: math.dist(R[i], R[(i + 1) % n])
    west = [i for i in range(n) if R[i][0] < -15 and R[(i + 1) % n][0] < -15]
    bow = [i for i in range(n) if {R[i], R[(i + 1) % n]} == {(8.7, -6.6), (9.1, -.2)}]
    bays = {i: 0 if i in bow else max(1, round(ln(i) / 4.4)) for i in range(n)}
    zt = k.palace(R, [F(1.3, .7, .5, .45, col='a39b8a', band=False), F(4.6, 1.15, 2.4, 1.1, trim=.16, sill=True), F(4.6, 1.25, 2.6, .8, arch=1, trim=.16, sill=True)],
                  bays, blank=tuple(west), col=C, crownh=.9, crownout=.9, parapet=.2)
    k.mansard(offset(R, -.5), zt, 2.9, 1.7, 'slate', G)
    for i, L in k.sides(R, 0):
        if i in west or i in bow or L < 6:
            continue
        for u in (.35, L - .35):
            k.pilaster(u, .6, 1.3, 10.4, .16, 'plaster', C, 'tuscan')
        for t in range(int(L / 4.4)):       # dormers
            u = (t + .5) * L / int(L / 4.4)
            k.box('plaster', C, u - .7, u + .7, .7, 2.2, zt, zt + 1.9)
            k.box('lit', '2c363b', u - .45, u + .45, .66, .7, zt + .3, zt + 1.6, False)
            k.box('slate', G, u - .85, u + .85, .5, 2.4, zt + 1.9, zt + 2.05)
    # loggia with a balustrade on the Cordoba side
    for i, L in k.sides(R, 0):
        if L > 20 and i not in west and R[i][1] > 5:
            k.balcony(L * .5, 5.0, 5.9, 1.2, 'plaster', C, 'stone')
            k.box('metal', '2f9aa6', 1.1, 1.75, -.32, -.24, 3.2, 9.0)
    c = (9.4, -3.4)
    P = ngon(28, 3.3, *c)
    k.lathe('plaster', C, [(3.3, 0), (3.3, 10.5), (3.5, 10.6), (3.9, 11.1), (3.9, 11.4), (3.3, 11.45)], *c, 0, 28)
    k.dome(*c, 11.4, 3.3, 1.5, 'slate', G, 28, 14, '747b58')
    for a in (-64, -32, 0, 32, 64):
        w = math.radians(a)
        with k.at(c[0] + 3.3 * math.cos(w), c[1] + 3.3 * math.sin(w), 0, a + 90):
            q = [(-.42, 6.9), (.42, 6.9)] + [(.42 * math.cos(math.pi * t / 8), 8.9 + .42 * math.sin(math.pi * t / 8)) for t in range(9)]
            k.emit('lit', '27323a', [(x, -.05, z) for x, z in q], (tuple(range(len(q))),))
            k.box('plaster', C, -.6, .6, -.14, 0, 6.7, 6.9)
    # veranda: glass between posts, white band above and balustrade below
    vr = 5.2
    k.lathe('plaster', C, [(vr, 0), (vr, 1.5), (vr + .15, 1.55), (vr + .15, 1.7), (vr, 1.7)], *c, 0, 40)
    k.lathe('glass', '26313a', [(vr - .25, 1.7), (vr - .25, 4.3)], *c, 0, 40)
    k.lathe('plaster', C, [(vr - .3, 4.3), (vr + .1, 4.3), (vr + .1, 5.5), (vr + .3, 5.55), (vr + .3, 5.8), (vr, 5.8), (vr, 5.6), (0, 5.6)], *c, 0, 40)
    for t in range(15):
        w = math.radians(-98 + t * 14)
        with k.at(c[0] + vr * math.cos(w), c[1] + vr * math.sin(w), 0, math.degrees(w)):
            k.box('metal', '3a3f42', -.25, -.08, -.07, .07, 1.7, 4.3)
    k.solid(ngon(14, vr, *c), 0, 5.8)
    k.solid(ngon(10, 3.3, *c), 5.8, 11.4)
    # terrace in black and white squares behind the street balustrade
    T = [(9, -18), (19.5, -16), (15.6, 4.6), (10, 5.6)]
    k.prism('granite', 'a59e90', T, 0, .7)
    k.poly('paving', 'c9c6bd', T, .72)
    k.solid(T, 0, .72)
    for i in range(6):
        for j in range(13):
            if (i + j) % 2:
                x, y = 14.2 + i * .9 - (j - 6) * .17, -5 + (j - 6) * 1.5
                k.poly('paving', '3a3c40', [(x, y), (x + .9, y + .15), (x + .65, y + 1.6), (x - .25, y + 1.45)], .73)
    k.balustrade(T[:3], .7, 1.1, 'plaster', C)
    k.views += [((34, 24, 4), (6, 0, 6)), ((40, -14, 14), (4, 0, 5))]


def clubespanol(k, s):
    """Club Espanol (F. Roca i Simo, 1916): tapering pylons, sculpted caryatids, an iron and glass marquee and the coat of arms."""
    C, D = 'cfc4b0', 'bfb29a'
    R = [(-16.5, -18.9), (9.1, -25.0), (16.1, 18.5), (-9.5, 23.6)]
    H = 17.2
    for i, L in k.sides(R):
        if i:
            k.facade(L, 0, H, [], 'plaster', shade(C, .9))
    k.flat_roof(R, H, .8, 'plaster', C)
    k.solid(R, 0, H)
    for i, L in k.sides(R, 0, (0,)):
        c, B = L / 2, 4.3
        xs = [c - 1.5 * B, c - .5 * B, c + .5 * B, c + 1.5 * B]          # pylon axes
        sides = [2.9, L - 2.9]
        ops = [dict(u=u, z=1.2, w=2.1, h=3.0, kind='shutter', tint='8d9296', trim=.16) for u in sides] + [dict(u=u, z=6.4, w=2.0, h=3.6, trim=.22, sill=True, arch=.4) for u in sides] + [dict(u=u, z=11.2, w=2.0, h=2.6, trim=.2, sill=True) for u in sides]
        ops += [dict(u=c, z=.15, w=2.5, h=4.3, kind='door', tint='6e5527', reveal=.6)]
        ops += [dict(u=c + j * B, z=6.6, w=3.0, h=6.6, arch=.45, reveal=1.5, pane='lit', panes=(4, 4)) for j in (-1, 0, 1)]
        k.facade(L, 0, H, ops, 'plaster', C)
        k.rustic(L, 5.4, H - 1.6, ops, 'plaster', C, .62, .03)
        k.box('marble', 'aab2b4', 0, c - 1.7, -.12, 0, 0, 1.15)
        k.box('marble', 'aab2b4', c + 1.7, L, -.12, 0, 0, 1.15)
        for sx in (-1, 1):                       # reliefs by the door: seated figures
            u = c + sx * 3.4
            k.box('plaster', D, u - 1.5, u + 1.5, -.42, 0, 1.6, 2.0)
            k.box('plaster', D, u - 1.5, u + 1.5, -.22, 0, 2.0, 4.4)
            for d in (-.6, .6):
                k.person(u + d, -.35, 2.0, 1.75, sx * -25, 'sit', 'plaster', C)
            k.column(c + sx * 1.6, -.25, .15, 4.3, .17, 'corinth', 'plaster', C, 10)
        k.box('bronze', '8a7038', c - 1.2, c + 1.2, .5, .56, 3.5, 3.6)
        k.text('CLUB ESPAÑOL', c, 3.85, .34, 'lit', 'ffb44a', .03, y=.5, width=2.1)
        # marquee: scalloped iron ribbon that rises in the middle
        n = 24
        e = [(c - 6.6 + 13.2 * t / n, 5.0 + .75 * math.sin(math.pi * t / n) ** 2) for t in range(n + 1)]
        out = lambda t: 1.0 + 1.3 * math.sin(math.pi * t / n)
        for t in range(n):
            (x, z), (u, w) = e[t], e[t + 1]
            a, b = out(t), out(t + 1)
            k.quad('glass', '4a5a5c', (x, 0, z), (x, -a, z), (u, -b, w), (u, 0, w))
            k.quad('glass', '4a5a5c', (x, 0, z + .03), (u, 0, w + .03), (u, -b, w + .03), (x, -a, z + .03))
            k.quad('metal', '3d322c', (x, -a, z - .22), (u, -b, w - .22), (u, -b, w + .22), (x, -a, z + .22))
            k.quad('metal', '3d322c', (u, -b, w - .22), (x, -a, z - .22), (x, -a, z + .22), (u, -b, w + .22))
        for x in xs:                             # iron lyres that hang the marquee
            for d in (-.45, -.15, .15, .45):
                k.tube('metal', '3d322c', (x + d, -1.5, 5.2), (x + d * .55, -.35, 8.0), .035, 5)
            k.tube('metal', '3d322c', (x - .5, -.9, 6.7), (x + .5, -.9, 6.7), .035, 5)
        for x in xs:                             # battered pylons with a lantern of ironwork and a garland
            f = [(x - .95, -.75, 5.2), (x + .95, -.75, 5.2), (x + .62, -.4, 19.6), (x - .62, -.4, 19.6)]
            g = [(x - .95, .1, 5.2), (x + .95, .1, 5.2), (x + .62, .1, 19.6), (x - .62, .1, 19.6)]
            k.emit('plaster', C, f + g, ((0, 1, 2, 3), (1, 5, 6, 2), (4, 0, 3, 7), (3, 2, 6, 7), (4, 5, 1, 0)))
            k.lathe('metal', '3d322c', [(.05, 0), (.28, .3), (.33, .8), (.28, 1.2), (.05, 1.5)], x, -.85, 8.4, 10)
            k.box('plaster', D, x - .5, x + .5, -.66, -.4, 13.4, 14.5)
            k.box('plaster', D, x - .3, x + .3, -.62, -.4, 12.1, 13.4)
        for j in (-1, 0, 1):                     # caryatids, balconies and carved lintels
            m = c + j * B
            for sx in (-1, 1):
                k.box('plaster', D, m + sx * 1.42 - .24, m + sx * 1.42 + .24, -.45, 0, 8.6, 9.2)
                k.person(m + sx * 1.42, -.3, 9.2, 2.3, 0, 'robe', 'plaster', C)
            k.balcony(m, 2.6, 6.3, .8, 'plaster', C, 'stone')
            pts = [(m - 1.7 + 3.4 * t / 8, 12.9 + .55 * math.sin(math.pi * t / 8)) for t in range(9)]
            for (x, z), (u, w) in zip(pts, pts[1:]):
                k.box('plaster', D, x, u, -.28, 0, min(z, w), max(z, w) + .45)
        k.cornice([(0, 0), (L, 0)], 15.2, .5, .45, 'plaster', C, False)
        k.box('plaster', C, 0, L, -.1, .3, H, H + .9)
        for j, x in enumerate(xs[1:3]):          # crowned lions on the two middle pylons, arms between them
            k.box('plaster', D, x - .75, x + .75, -.55, .5, 19.6, 20.0)
            k.lion(x, 0, 20.0, 1.5, 0, 'plaster', C)
        k.box('plaster', C, xs[1], xs[2], -.15, .3, H, H + 1.3)
        k.lathe('plaster', D, [(0, 0), (1.1, .12), (1.2, .3), (0, .34)], sx=1, sy=1, x=c, y=0, z=H + 1.3, seg=20)
        k.emit('plaster', D, [(c + 1.05 * math.cos(TAU * t / 20), -.3, H + 2.2 + 1.25 * math.sin(TAU * t / 20)) for t in range(20)], (tuple(range(20)),))
        k.box('paint', 'a4372c', c - .5, c + .5, -.36, -.3, H + 1.5, H + 2.7)
        k.box('paint', 'd3a83a', c - .5, c, -.37, -.3, H + 2.1, H + 2.7)
        k.flag(xs[3] + 1.4, .4, H + .9, 5, 1.8)
    look(k, R, 0, 14, 24)


MODELS = {f.__name__: f for f in (leones, catedral, correo, boladenieve, jockey, fuentes, favorita, bolsa, minetti, circulo, cabanellas, fracassi, comedia, estevez, memoria, clubespanol)}
