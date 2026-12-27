"""Monumento Nacional a la Bandera (Bustillo and Guido, 1957): Pasaje Juramento, Propileo, Patio Civico and tower."""
from kit import *

T = 'b9ac95'    # San Juan travertine
TD = 'a5977f'
W = 'd9d5cb'    # white marble of Pasaje Juramento
B = '6b4a40'    # reddish stone of the pools
G = '5f8472'    # weathered bronze


def slab(k, u0, u1, v0, v1, z0, z1, mat='trav', col=T, solid=True):
    k.box(mat, col, u0, u1, v0, v1, z0, z1, False)
    if solid:
        k.solid_box(u0, u1, v0, v1, z0, z1)


def group(k, u, v, h, yaw, n=2, plinth=1.1):
    """One of Lola Mora's marble groups on its grey plinth."""
    k.box('granite', '9b968c', u - 1.25, u + 1.25, v - 1.1, v + 1.1, 0, plinth, False)
    k.box('granite', 'aaa59a', u - 1.05, u + 1.05, v - .9, v + .9, plinth, plinth + .15, False)
    k.solid_box(u - 1.25, u + 1.25, v - 1.1, v + 1.1, 0, plinth + h)
    with k.at(u, v, plinth + .15, yaw):
        k.rock(0, .25, 0, 1.5, 1.1, h * .42)
        k.person(0, .1, h * .22, h * .8, 0, 'raise' if n % 2 else 'robe')
        if n > 1:
            k.person(.62, -.25, 0, h * .6, 35, 'sit')


def propileo(k):
    z0, zc, zt = 2.8, 13.9, 18.0
    u0, u1, v0, v1 = -52, -37.2, -18.2, 23.6
    # podium
    slab(k, -54.4, -34.4, -21.4, 26.4, 0, z0)
    with k.at(0, 0, 0, 90):   # west stairs: local x = v, local y = -u
        k.steps(-17.6, 23, 62.4, 54.4, .05, z0, 'trav', TD, n=17)
        for a, b in ((-21.4, -17.6), (23, 26.4)):
            k.box('trav', T, a, b, 54.4, 62.8, 0, 1.6)
            k.solid_box(a, b, 54.4, 62.8, 0, 1.6)
    # end masses with their niches
    for a, b, d in ((-21.4, -17.8, 1), (23.1, 26.4, -1)):
        k.box('trav', T, -54.2, -34.6, a, b, z0, 17.2)
        k.solid_box(-54.2, -34.6, a, b, z0, 17.2)
        k.box('trav', TD, -53.6, -35.2, a + .3, b - .3, 17.2, 17.7)
        # vertical flutes on the outer face
        for i in range(12):
            y = b if d < 0 else a
            k.box('trav', TD, -53 + i * 1.55, -52.4 + i * 1.55, min(y, y - d * .14), max(y, y - d * .14), 5, 16)
        inner = b if d > 0 else a
        with k.at(-44.6, inner, z0, 180 if d < 0 else 0):  # niche faces the gallery (towards +v for the south mass)
            f = 1
            k.box('trav', TD, -1.9, 1.9, -.02, .25, 0, .9)
            pts = [(-1.35, .27, 1.0), (1.35, .27, 1.0)] + [(1.35 * math.cos(math.pi * i / 12), .27, 6.4 + 1.35 * math.sin(math.pi * i / 12)) for i in range(13)]
            k.emit('lit', 'c9964e', pts, (tuple(range(len(pts)))[::-1],))
            k.box('bronze', G, -.5, .5, .3, 1.1, .9, 1.3)
            k.person(0, .75, 1.3, 2.5, 180, 'robe', 'bronze', '4c5a4c')
        for u in (-54.2, -34.6):   # bronze urns/reliefs at the foot of the masses
            s = -1 if u < -45 else 1
            k.box('trav', T, u if s > 0 else u - 2, u + 2 if s > 0 else u, a + .5, b - .5, z0 if s < 0 else 1.6, 4.1)
            k.lathe('bronze', G, [(.35, 0), (.5, .2), (1.15, .75), (1.2, 1.1), (.95, 1.25), (.3, 1.3), (0, 1.35)], u + s, (a + b) / 2, 4.1, 14)
    # roof: entablature ring with coffered soffit
    k.box('trav', T, u0, u1, v0, v1, 17.4, zt, False)
    with k.at(0, 0, 0):
        ring = rect(u0, v0, u1, v1)
        k.loft('trav', T, ring, zc, ring, 17.4)
        inner = offset(ring, -1.6)
        k.loft('trav', TD, inner[::-1], zc + .5, inner[::-1], 17.0)
        k.poly('trav', T, ring, zc, False, [inner])
        k.poly('trav', TD, inner, 17.0, False)
        k.loft('trav', TD, inner[::-1], zc, inner[::-1], zc + .5)
        k.poly('trav', T, offset(ring, .28), zt, True)
        k.sweep('trav', T, ring, [(0, 0), (.28, .12), (.28, .55), (0, .55)], zt - .55)
        k.sweep('trav', TD, ring, [(0, 0), (.1, .05), (.1, .3), (0, .3)], zc + .15)
        for v in [v0 + (v1 - v0) * i / 13 for i in range(1, 13)]:   # beams between the two rows
            k.box('trav', T, u0 + 1.5, u1 - 1.5, v - .4, v + .4, 15.2, 17.0)
        for u in (-47.2, -42):
            k.box('trav', T, u - .35, u + .35, v0 + 1.5, v1 - 1.5, 15.6, 17.0)
    k.solid_box(u0, u1, v0, v1, zc, zt)
    n = 12
    pitch = (v1 - v0) / (n + 1)
    for i in range(n):
        v = v0 + pitch * (i + 1)
        for u, s in ((u0 + 1.05, -1), (u1 - 1.05, 1)):
            k.box('trav', T, u - 1.0, u + 1.0, v - .52, v + .52, z0, zc, False)
            k.box('trav', TD, u - 1.08, u + 1.08, v - .6, v + .6, z0, z0 + .25)
            k.solid_box(u - 1.0, u + 1.0, v - .52, v + .52, z0, zc)
            # bronze torcheres
            x = u + s * 1.55
            k.lathe('bronze', G, [(.26, 0), (.24, .12), (.1, .25), (.075, 1.7), (.12, 1.8), (.09, 1.95), (.42, 2.3), (.44, 2.36), (.34, 2.34)], x, v, z0, 10)
            k.poly('lit', 'dfe8ff', ngon(10, .34, x, v), z0 + 2.34)
    txt = 'Y LOS LIBRES DEL MUNDO RESPONDEN    AL GRAN PUEBLO ARGENTINO, SALUD'
    with k.wall((u0, v1), (u0, v0)):
        k.text(txt, (v1 - v0) / 2, 15.35, .95, 'trav', '8f8470', .1, width=36.5, bold=True)
    with k.wall((u1, v0), (u1, v1)):
        k.text('SU TRONO DIGNISIMO ABRIERON    LAS PROVINCIAS UNIDAS DEL SUD', (v1 - v0) / 2, 15.35, .95, 'trav', '8f8470', .1, width=35, bold=True)
    # votive flame over the tomb of the Unknown Soldier
    c = (v0 + v1) / 2
    k.box('trav', TD, -46.6, -42.6, c - 2, c + 2, z0, z0 + .3)
    k.lathe('bronze', '54705f', [(1.1, 0), (1.1, .25), (.7, .45), (.75, .8), (1.15, 1.15), (1.2, 1.3), (.9, 1.32)], -44.6, c, z0 + .3, 16)
    k.solid(ngon(8, 1.1, -44.6, c), z0, z0 + 1.6)
    for i in range(7):
        a = i * 2.4
        r = .12 + .07 * i
        k.lathe('flame', ('ffd27a', 'ff9a3a', 'ff6a1c')[i % 3], [(.16, 0), (.2, .25), (.1, .7), (0, 1.35 - .1 * i)], -44.6 + r * math.cos(a), c + r * math.sin(a), z0 + 1.55, 6)


def patio(k):
    z0 = 2.8
    # broad terraces falling towards the tower
    n, ua, ub = 24, -34.4, 40
    for i in range(n):
        a, b = ua + (ub - ua) * i / n, ua + (ub - ua) * (i + 1) / n
        z = z0 - (z0 - .16) * (i + 1) / n
        va, vb = -17.6, 22.6
        k.quad('trav', shade(T, .97 if i % 2 else 1.0), (a, va, z), (b, va, z), (b, vb, z), (a, vb, z))
        k.quad('trav', TD, (a, vb, z), (a, va, z), (a, va, z + (z0 - .16) / n), (a, vb, z + (z0 - .16) / n))
    with k.at(0, 0, 0, 90):
        k.ramp(-17.6, 22.6, -ub, -ua, .16, z0)
    slab(k, 40, 60, -11, 17.6, 0, .16)
    k.box('trav', T, 40, 58, -17.6, -11, 0, .16, False)
    k.box('trav', T, 40, 60, 17.6, 22.6, 0, .16, False)
    # flanking walls with their benches
    for a, b, u1 in ((-21.4, -17.6, 46), (22.6, 26.3, 60.6)):
        ring = [(-34.4, a), (u1, a), (u1, b), (-34.4, b)]
        k.box('trav', T, -34.4, u1, a, b, 0, 1.0, False)
        k.solid_box(-34.4, u1, a, b, 0, 1.0)
        for i in range(5):     # the walls step down with the patio
            e = -34.4 + (i + 1) * 9
            top = 3.4 - i * .5
            k.box('trav', T, -34.4 + i * 9, e, a, a + .7, 1, top)
            k.box('trav', T, -34.4 + i * 9, e, b - .7, b, 1, top)
            k.box('grass', '5f7f3c', -34.4 + i * 9, e, a + .7, b - .7, 1.0, top - .25, False)
            k.solid_box(-34.4 + i * 9, e, a, b, 1, top)
        k.box('trav', TD, 10.6, u1, a + .2, b - .2, 1.0, 1.18)
    for i in range(7):
        for v in (-19.5, 24.5):
            u = -21.7 + i * 6
            k.lathe('trav', TD, [(.5, 0), (.4, .5)], u, v, max(1.2, 3.1 - i * .4), 8)
            k.flag(u, v, max(1.2, 3.1 - i * .4), 9, 1.5, yaw=20)


def tower(k):
    # hull of the ship: terraced base
    base = [(40.1, -11.2), (53.9, -11.4), (62.9, -11.5), (62.9, -8), (78.9, -8), (80.3, -5.5), (82.5, -2.8), (82.6, 7.4), (81.3, 10), (79.7, 13.1), (64.1, 13.4), (64.2, 17.3), (41.3, 17.7), (41.2, 11), (55.1, 10.7), (55, -2.3), (54.8, -5.4), (40.1, -5.3)]
    k.prism('trav', T, base, 0, 7.0)
    k.solid(base, 0, 7.0)
    k.sweep('trav', TD, ccw(base), [(0, 0), (.22, .0), (.22, .5), (0, .7)], 0)
    k.sweep('trav', T, ccw(base), [(0, 0), (.18, .08), (.18, .4), (0, .4)], 6.6)
    # rostra-like long reliefs between the two arms that embrace the patio
    with k.wall((55, 10.7), (55, -5.4)):
        k.box('trav', TD, .3, 4.4, -.9, 0, 0, 5.6)
        k.box('trav', TD, 11.7, 15.8, -.9, 0, 0, 5.6)
        k.box('metal', '37342f', 5.6, 10.4, -.08, 0, .1, 5.2)
        for i in range(9):
            k.box('bronze', '6a6248', 5.6 + i * .6 - .04, 5.6 + i * .6 + .04, -.16, 0, .1, 5.2)
        k.box('trav', T, 5.0, 11.0, -.5, 0, 5.2, 6.2)
        k.steps(4.4, 11.7, -4.6, -.1, .16, .75, 'trav', TD)
        for i, x in enumerate((1.2, 3.2, 12.8, 14.8)):
            k.person(x, -1.05, 1.2, 3.4, 0, ('robe', 'stand')[i % 2], 'trav', T)
    # second terrace
    t2 = [(56.6, -7), (77.5, -6.4), (80, -3), (81, 2.4), (80, 8), (77.5, 11.5), (56.6, 12)]
    k.prism('trav', T, t2, 7, 10)
    k.sweep('trav', TD, ccw(t2), [(0, 0), (.15, .05), (.15, .35), (0, .35)], 9.65)
    t3 = [(58, -4.6), (74.5, -4.2), (78.6, 2.5), (74.5, 9.4), (58, 9.8)]
    k.prism('trav', T, t3, 10, 13)
    k.prism('trav', TD, offset(ccw(t3), -.7), 13, 14.2)
    k.solid(t2, 7, 13)
    # shaft, 70 m: stepped buttresses, deep vertical flutes and the crowned lookout
    cx, cy = 64.75, 2.7
    def sh(a, b, z0, z1, col=T):
        k.box('trav', col, cx - a, cx + a, cy - b, cy + b, z0, z1, False)
    sh(6.2, 5.6, 13, 21); sh(5.4, 4.9, 21, 27.5)
    for s in (-1, 1):
        k.box('trav', TD, cx - 4.8, cx + 4.8, cy + s * 4.45 - .25, cy + s * 4.45 + .25, 27.5, 34)
    sh(4.35, 4.0, 13, 60.5)
    for face in range(4):
        with k.at(cx, cy, 0, face * 90):
            a, d = (4.35, 4.0) if face % 2 == 0 else (4.0, 4.35)
            for x, w, t, zt in ((-a + .55, 1.1, .32, 58.5), (a - .55, 1.1, .32, 58.5), (-1.25, .5, .22, 57), (1.25, .5, .22, 57)):
                k.box('trav', T, x - w / 2, x + w / 2, -d - t, -d, 27.5, zt)
            k.box('trav', shade(T, .74), -1.0, 1.0, -d - .03, -d, 28, 56.5, False)
            for i in range(9):
                k.box('glass', '20262a', -.42, .42, -d - .06, -d, 29.5 + i * 3, 31.1 + i * 3, False)
            k.box('trav', T, -1.6, 1.6, -d - .4, -d, 57, 58.2)
            # shoulders and lookout
            k.box('trav', T, -a + .6, a - .6, -d - .1, -d + .5, 60.5, 61.6)
            k.box('trav', T, -a + 1.1, a - 1.1, -d + .7, -d + 1.4, 60.5, 67)
            for x in (-1.5, 0, 1.5):
                k.box('metal', '1c1e20', x - .42, x + .42, -d + .64, -d + .72, 62.2, 65.4, False)
            k.box('trav', TD, -a + .9, a - .9, -d + .45, -d + .8, 65.8, 66.4)
    sh(3.3, 3.0, 60.5, 67); sh(2.7, 2.4, 67, 69); sh(1.9, 1.7, 69, 70)
    k.lathe('metal', '8d9296', [(.08, 0), (.03, 5)], cx, cy, 70, 6)
    k.box('lit', 'ff4030', cx - .15, cx + .15, cy - .15, cy + .15, 75, 75.3)
    # coat of arms and masks on the patio side of the tower
    with k.wall((cx - 6.2, cy + 5.6), (cx - 6.2, cy - 5.6)):
        k.lathe('trav', TD, [(1.7, 0), (1.5, .5), (0, .5)], 5.6, 0, 0, 20) if False else None
        ring = [(5.6 + 1.5 * math.cos(TAU * i / 20), -.22, 17 + 1.9 * math.sin(TAU * i / 20)) for i in range(20)]
        k.emit('trav', TD, ring, (tuple(range(20)),))
        for i in range(20):
            a, b = ring[i], ring[(i + 1) % 20]
            k.quad('trav', T, b, a, (a[0], 0, a[2]), (b[0], 0, b[2]))
        k.box('trav', T, 5.15, 6.05, -.36, -.2, 16.1, 18)
    # prow: La Patria Abanderada (Bigatti and Fioravanti) with the rivers at her sides
    prow = [(76, -3.2), (82.2, -1.2), (85.6, 2.3), (82.2, 5.8), (76, 7.8)]
    k.prism('trav', T, prow, 0, 11)
    k.solid(prow, 0, 11)
    k.sweep('trav', TD, ccw(prow), [(0, 0), (.3, .1), (.3, .6), (0, .7)], 10.3)
    k.prism('trav', TD, offset(ccw(prow), -1.2), 11, 12)
    k.person(82.6, 2.3, 12, 6, 90, 'flag', 'bronze', '4d6a5b')
    k.flag(82.0, 5.0, 12, 7.5, 2.2, yaw=90) if False else None
    for v, y in ((-5.8, 60), (10.4, 120)):
        k.box('granite', '8f887a', 80.2, 83.6, v - 1.7, v + 1.7, 0, 1.9)
        k.solid_box(80.2, 83.6, v - 1.7, v + 1.7, 0, 5)
        k.rock(82, v, 1.9, 2.8, 2.4, 1.6, yaw=20)
        k.person(82, v, 2.6, 4.6, y, 'raise')
    # water basin and round steps on the river side
    for i, r in enumerate((12.5, 11.4, 10.3)):
        p = arc(80, 2.3, r, -78, 78, 18)
        k.prism('trav', (T, TD, T)[i], p, 0, .14 * (i + 1))
        k.solid(p, 0, .14 * (i + 1))
    k.person(56.7, 2.7, 10, 4.2, -90, 'robe', 'trav', T)


def juramento(k):
    # red-brown terraces to both sides of the walkway, as steps in the paving
    for a, b in ((-26, 1.2), (7.6, 35)):
        for i in range(6):
            u = -136 + i * 5.2
            k.box('paving', '8d5a4c' if i % 2 else '7a4a3e', u, u + 5.2, a, b, 0, .1 + .005 * i, False)
        k.box('trav', 'a99b84', -104.8, -62.4, a, b, 0, .09, False)
        k.solid_box(-136, -62.4, a, b, 0, .1)
    k.box('trav', 'a99b84', -76.4, -62.4, 1.2, 7.6, 0, .09, False)
    # pools
    for a, b in ((-14.4, .6), (8.4, 25)):
        for x0, x1, y0, y1 in ((-105, -76.4, a - .9, a), (-105, -76.4, b, b + .9), (-105, -104.1, a, b), (-77.3, -76.4, a, b)):
            k.box('granite', B, x0, x1, y0, y1, 0, .62)
            k.solid_box(x0, x1, y0, y1, 0, .62)
        k.poly('water', '3f5a58', rect(-104.1, a, -77.3, b), .42)
        k.solid_box(-104.1, -77.3, a, b, 0, .3)
        for x in (-99, -82):
            for r in (.0,):
                k.lathe('foam', 'f2f7f8', [(.12, 0), (.08, .9), (.2, 1.5), (0, 1.75)], x, (a + b) / 2 + 4, .4, 7)
    # white marble causeway
    k.box('marble', W, -141, -70, 1.6, 7.4, 0, .55, False)
    k.solid_box(-141, -70, 1.6, 7.4, 0, .55)
    with k.at(0, 0, 0, 90):
        k.steps(1.6, 7.4, 142.2, 141, .03, .55, 'marble', W, n=4)
        k.steps(1.6, 7.4, 68.8, 70, .03, .55, 'marble', W, n=4)
    with k.detail():
        for i in range(47):
            k.box('marble', shade(W, .86), -140.5 + i * 1.5, -140.46 + i * 1.5, 1.7, 7.3, .55, .553, False)
        for v in (3.5, 5.5):
            k.box('marble', shade(W, .86), -141, -70, v - .02, v + .02, .55, .553, False)
    for v0, v1 in ((1.2, 1.7), (7.3, 7.8)):
        k.box('marble', W, -106, -77, v0, v1, .0, 1.15)
        k.solid_box(-106, -77, v0, v1, 0, 1.15)
        s = -1 if v0 < 4 else 1
        o = 1.45 if s < 0 else 7.55       # the parapets flare out where the causeway meets the esplanade
        k.prism('marble', W, [(-77, o - .3), (-70, o + s * 3.2 - .3), (-70, o + s * 3.2 + .3), (-77, o + .3)], 0, 1.05)
        k.solid([(-77, o - .3), (-70, o + s * 3.2 - .3), (-70, o + s * 3.2 + .3), (-77, o + .3)], 0, 1.05)
    for u, v, h, y, n in ((-96.4, 16.2, 3.0, -90, 1), (-110.4, -17, 2.8, -70, 2), (-106.6, 28.4, 2.7, -110, 1), (-81.4, 20.5, 3.1, -60, 2), (-90, -7, 3.1, -90, 2), (-82, -11, 2.6, -120, 1), (-72.5, -6.5, 2.9, -90, 2), (-72.5, 15.6, 2.9, -90, 1)):
        group(k, u, v, h, y, n)


def monumento(k, s):
    with k.at(0, 0, 0, -13.8):
        # the whole plot is paved in travertine
        plot = [(-62.4, -26.4), (46, -24.6), (58.4, -24.1), (67.6, -23.7), (88.4, -20.7), (99.2, -17.6), (106.8, -14.9), (114.6, -11.6), (123.6, -7.2), (128.4, -3.6), (131, -.7), (130.6, 1.7), (127, 5.2), (119.9, 10.1), (111.6, 14.6), (100.5, 20.3), (86.8, 25), (69.7, 29.3), (60.8, 30.2), (-62.4, 33)]
        k.prism('trav', 'a99b84', plot, 0, .09)
        k.solid(plot, 0, .09)
        k.clear([(-143, -27), (46, -25.5), (88.4, -21.5), (114.6, -12.4), (131.5, 0), (111.6, 15.4), (86.8, 26), (60.8, 31), (-143, 36.5)])
        propileo(k)
        patio(k)
        tower(k)
        juramento(k)
        k.lathe('trav', T, [(2.2, 0), (2.2, .4), (1.3, .5), (1.2, 1.4), (.6, 1.6)], 124.4, .3, .08, 20)
        k.solid(ngon(8, 1.3, 124.4, .3), 0, 3)
        k.flag(124.4, .3, 1.6, 44, 9, yaw=-60, r=.3)
        for i in range(9):
            for v in (-23, 29):
                u = 50 + i * 7 if v < 0 else 66
        for u, v in ((98, -13), (98, 17), (110, -8), (110, 11), (-66, -23), (-66, 30), (-58, -24), (-58, 30)):
            k.lamp(u, v, .09, 5.2, 3)
    k.views = [((-105, 22, 9), (-20, 10, 9)), ((-10, -60, 45), (0, 5, 8)), ((130, -60, 22), (55, -10, 25)), ((-37, 14, 7), (70, -13, 22)), ((-190, 90, 60), (-70, 20, 0))]


MODELS = {'monumento': monumento}
