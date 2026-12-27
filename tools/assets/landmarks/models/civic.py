"""Public buildings, stations, museums and parks away from the old square."""
from kit import *
from historic import F, mid, chamfer, look, clock


def frame(p, deg):
    """Survey point -> coordinates in a frame turned by deg."""
    a = math.radians(deg)
    return (p[0] * math.cos(a) + p[1] * math.sin(a), -p[0] * math.sin(a) + p[1] * math.cos(a))


def courts(k, outer, inner, z, slope=5.5, rise=3.2, mat='slate', col='5b636b', wall='d3c7ae', hall=None):
    """Roof ring over wings around courtyards: outer slope, flat ridge, inner slope; plus the courtyard walls."""
    a = offset(outer, -1.0)
    b = offset(a, -slope * .5)
    k.loft(mat, col, a, z, b, z + rise)
    holes = []
    for r in inner:
        r = ccw(r)
        w = r[::-1]
        for i, L in k.sides(w, 0):
            n = max(1, int(L / 4))
            ops = [dict(u=L * (j + .5) / n, z=zz, w=1.3, h=2.8, arch=1) for j in range(n) for zz in (1.0, 7.4)] if L > 5 else []
            k.facade(L, 0, z, ops, 'plaster', wall)
        k.solid(r, 0, .02) if False else None
        o = offset(r, slope * .5)
        k.loft(mat, col, o[::-1], z + rise, r[::-1], z) if False else k.loft(mat, col, r[::-1], z, o[::-1], z + rise)
        holes.append(o)
        k.poly('grass', '5f7f3c', r, .03)
    k.poly('zinc', '848a8e', b, z + rise, True, holes)
    k.solid(outer, 0, z)


def derecho(k, s):
    C, D = 'd0c4aa', 'c0b294'
    O, I1, I2 = s.ring('r2627653.0'), s.ring('r2627653.1'), s.ring('r2627653.2')
    big = [i for i in range(len(O)) if math.dist(O[i], O[(i + 1) % len(O)]) > 8]
    bays = {i: max(1, round(math.dist(O[i], O[(i + 1) % len(O)]) / 4.3)) if i in big else 0 for i in range(len(O))}
    bays = {i: 5 if i in big and 17 < math.dist(O[i], O[(i + 1) % len(O)]) < 19 else v for i, v in bays.items()}
    zt = k.palace(O, [F(1.4, .5, .4, .5, col='a39a88', band=True), F(6.0, 1.6, 3.9, .9, arch=1, rust=True, trim=.2, sill=True), F(6.4, 1.8, 4.2, .9, arch=1, trim=.2, pair=True, pil='corinth', pilw=.55, sill=True)], bays, col=C, roof='none', crownh=1.1, crownout=1.0, solid=False)
    k.balustrade(offset(O, -.2), zt + .05, 1.0, 'plaster', C, closed=True)
    courts(k, O, [I1, I2], zt, wall=shade(C, .95))
    # pavilions with pyramidal slate roofs on the four corners
    for c in ((13.5, -59.5), (-37, -49.5), (35.5, 49), (-15, 60)):
        with k.at(*c, zt, -12.2):
            q = rect(-6, -6, 6, 6)
            k.prism('plaster', C, q, -.5, 1.4)
            k.mansard(offset(q, -.3), 1.4, 6.0, 3.6, 'slate', '565e66')
            for p in q:
                k.urn(p[0], p[1], 1.4, 1.8, 'plaster', C)
            k.railing(rect(-2.2, -2.2, 2.2, 2.2), 7.4, .8, closed=True)
    # clock tower over the entrance on Plaza San Martin
    i = [j for j in range(len(O)) if 17 < math.dist(O[j], O[(j + 1) % len(O)]) < 19 and O[j][0] > 20][0]
    for _, L in k.sides(O, 0, (i,)):
        c = L / 2
        k.box('granite', 'a59c8b', c - 6, c + 6, -2.4, 0, 0, 1.4)
        k.steps(c - 5, c + 5, -5.4, -2.4, .03, 1.4, 'granite', 'b0a795')
        k.solid_box(c - 6, c + 6, -2.4, 0, 0, 1.4)
        for x in (-3.6, 0, 3.6):
            k.box('wood', '4f3322', c + x - .95, c + x + .95, -.12, 0, 1.4, 5.2)
        for x in (-5.4, -4.6, -1.9, 1.9, 4.6, 5.4):
            k.column(c + x, -.7, 7.6, 5.4, .3, 'corinth', 'plaster', C, 12, solid=False)
        k.box('plaster', C, c - 5.9, c + 5.9, -1.2, 0, 13.0, 13.9)
        k.pediment(c - 5.9, c + 5.9, zt + .1, 2.2, 1.1, 'plaster', C)
        with k.at(c, 6, zt):
            z = 0
            for a, h in ((4.2, 7.0), (3.3, 6.2)):
                q = rect(-a, -a, a, a)
                for j, W in k.sides(q, z):
                    k.facade(W, 0, h, [dict(u=W / 2 + d, z=1.2, w=1.0, h=h - 3.0, arch=1, trim=.16) for d in ((-1.5, 1.5) if z == 0 else (0,))], 'plaster', C)
                    for u in (.4, W - .4):
                        k.pilaster(u, .6, 0, h, .18, 'plaster', C, 'corinth')
                    if z > 0:
                        clock(k, W / 2, h + .2, -.5, 1.15)
                k.cornice(q, z + h, .7, .6, 'plaster', C)
                for p in q:
                    k.urn(p[0], p[1], z + h + .7, 1.6, 'plaster', C)
                k.solid(q, z, z + h)
                z += h + .7
            k.mansard(rect(-2.9, -2.9, 2.9, 2.9), z, 4.2, 1.7, 'slate', '565e66')
            k.lathe('plaster', C, [(1.0, 0), (.9, 1.8), (1.2, 1.9), (.5, 2.8), (0, 4.2)], 0, 0, z + 4.2, 12)
            k.solid(rect(-3, -3, 3, 3), z, z + 5)
    k.views += [((105, -45, 9), (20, -8, 14)), ((90, 110, 60), (10, 10, 8))]


def gobernacion(k, s):
    C = 'd6cab0'
    O = s.ring('w439210059')
    zt = k.palace(O, [F(1.2, .4, .3, .4, col='a39a88'), F(5.4, 1.5, 3.4, .9, rust=True, trim=.18, sill=True, arch=1), F(5.4, 1.5, 3.3, .8, trim=.2, hood='ped', sill=True), F(4.0, 1.4, 2.2, .8, trim=.16, sill=True)], 4.4, col=C, roof='none', crownh=1.1, crownout=1.0, solid=False)
    k.balustrade(offset(O, -.2), zt + .05, 1.0, 'plaster', C, closed=True)
    m = offset(O, -22)
    w = [m[0], mid(m[0], m[1], .44), mid(m[3], m[2], .44), m[3]], [mid(m[0], m[1], .56), m[1], m[2], mid(m[3], m[2], .56)]
    courts(k, O, w, zt, 8, 3.0, wall=shade(C, .95))
    for i, p in enumerate(O):
        q = offset(O, -7.5)[i]
        a = math.degrees(math.atan2(O[1][1] - O[0][1], O[1][0] - O[0][0]))
        with k.at(*q, zt, a):
            r = rect(-7, -7, 7, 7)
            k.prism('plaster', C, r, -.5, 1.6)
            k.mansard(offset(r, -.3), 1.6, 5.4, 3.4, 'slate', '565e66')
    for i, L in k.sides(O, 0, (1, 0, 2, 3)):       # porticoes on the four fronts, the largest towards Santa Fe
        c, n = L / 2, 5 if i in (1, 3) else 3
        W = n * 2.2
        k.box('granite', 'a59c8b', c - W - .6, c + W + .6, -3, 0, 0, 1.2)
        k.solid_box(c - W - .6, c + W + .6, -3, 0, 0, 1.2)
        k.steps(c - W + .4, c + W - .4, -5.6, -3, .03, 1.2, 'granite', 'b0a795')
        for j in range(n + 1):
            for y in (-2.3,):
                k.column(c - W + j * 2 * W / n, y, 1.2, 10.6, .52, 'corinth', 'plaster', C)
        k.box('plaster', C, c - W - .8, c + W + .8, -3, 0, 11.8, 13.2)
        k.cornice([(c - W - .8, 0), (c - W - .8, -3), (c + W + .8, -3), (c + W + .8, 0)], 13.2, .7, .6, 'plaster', C, False)
        k.pediment(c - W - .8, c + W + .8, 13.9, 3.2, 3, 'plaster', C)
        k.box('wood', '4f3322', c - 1.3, c + 1.3, -.1, 0, 1.2, 5.2)
        if i == 1:
            k.text('GOBIERNO DE LA PROVINCIA DE SANTA FE', c, 12.2, .5, 'bronze', '4a4032', .06, y=-3.0, width=13)
            k.flag(c, 1, 17, 8, 2.4)
    look(k, O, 1, 18, 60)


def terminal(k, s):
    C, D, R = 'dcd2b6', 'cbbf9f', '3d4246'
    with k.at(0, 0, 0, -11.6):
        H = ccw([(-1.9, -20.5), (4.3, -17.7), (4.4, .4), (-.5, 4.5), (-17.8, 4.2), (-22.4, .1), (-21.9, -14), (-15.5, -20.4)])
        zt = 10.5
        for i, L in k.sides(H):
            ops = []
            if L > 16:
                ops = [dict(u=L / 2, z=.05, w=3.6, h=3.6, kind='glassdoor', pane='lit', panes=(4, 2)), dict(u=2.6, z=1.4, w=1.0, h=2.6, trim=.14), dict(u=L - 2.6, z=1.4, w=1.0, h=2.6, trim=.14), dict(u=2.6, z=6.0, w=.9, h=2.0, trim=.12), dict(u=L - 2.6, z=6, w=.9, h=2.0, trim=.12)]
            elif L > 6:
                ops = [dict(u=L / 2, z=1.4, w=1.2, h=2.8, trim=.16), dict(u=L / 2, z=6, w=1.0, h=2.0, trim=.14)]
            k.facade(L, 0, zt, ops, 'plaster', C)
            k.rustic(L, 0, zt - .8, ops + ([dict(u=L / 2, z=0, w=9.6, h=11)] if L > 16 else []), 'plaster', C)
            if L > 16:       # great arched gable with the lunette and the sign
                c = L / 2
                hub = 5.6
                for r0, r1, y, col in ((3.0, 3.6, -.5, C), (4.3, 5.0, -.9, C)):
                    a, b = arc(c, hub, r0, 0, 180, 18), arc(c, hub, r1, 0, 180, 18)
                    for t in range(18):
                        k.quad('plaster', col, (a[t][0], y, a[t][1]), (b[t][0], y, b[t][1]), (b[t + 1][0], y, b[t + 1][1]), (a[t + 1][0], y, a[t + 1][1]))
                        k.quad('plaster', shade(col, .9), (b[t][0], y, b[t][1]), (b[t][0], 1.5, b[t][1]), (b[t + 1][0], 1.5, b[t + 1][1]), (b[t + 1][0], y, b[t + 1][1]))
                        k.quad('plaster', shade(col, .8), (a[t][0], y, a[t][1]), (a[t + 1][0], y, a[t + 1][1]), (a[t + 1][0], 0, a[t + 1][1]), (a[t][0], 0, a[t][1]))
                f = arc(c, hub, 4.4, 0, 180, 18)
                k.emit('plaster', C, [(p, -.12, q) for p, q in f], (tuple(range(19)),))
                g = arc(c, hub, 3.0, 0, 180, 18)
                k.emit('lit', '31414a', [(p, -.2, q) for p, q in g], (tuple(range(19)),))
                for x in (-2, -1, 0, 1, 2):
                    k.box('metal', 'd9d3c2', c + x - .04, c + x + .04, -.26, -.2, hub, hub + math.sqrt(9 - x * x))
                for h in (1.0, 2.0):
                    w = math.sqrt(9 - h * h)
                    k.box('metal', 'd9d3c2', c - w, c + w, -.26, -.2, hub + h - .04, hub + h + .04)
                for x in (-4.65, 4.65):
                    k.box('plaster', C, c + x - .45, c + x + .45, -.9, 0, 0, hub)
                    k.urn(c + x * 1.2, 0, zt + .7, 1.8, 'plaster', C)
                k.text('TERMINAL DE OMNIBUS', c, 4.75, .46, 'bronze', '4a4032', .06, y=-.12, width=6.2)
                k.text('MARIANO MORENO', c, 4.1, .34, 'bronze', '4a4032', .05, y=-.12, width=4.4)
        k.cornice(H, zt, .8, .8, 'plaster', C)
        k.flat_roof(H, zt, 1.4, 'plaster', C)
        k.solid(H, 0, zt + 1)
        dome = offset(H, -3.2)
        k.prism('plaster', C, dome, zt, zt + 1.8)
        k.loft('slate', R, dome, zt + 1.8, offset(dome, -1.6), zt + 4.6)
        k.loft('slate', R, offset(dome, -1.6), zt + 4.6, offset(dome, -4.6), zt + 6.4)
        k.poly('slate', R, offset(dome, -4.6), zt + 6.4)
        k.lathe('metal', R, [(1.6, 0), (1.4, .9), (.6, 1.6), (.1, 2), (0, 3)], *(sum(p[j] for p in H) / 8 for j in (0, 1)), zt + 6.4, 12)
        # clock tower on the corner
        with k.at(1.2, 1.0, 0, 0):
            q = rect(-4, -3.6, 4, 3.6)
            k.solid(q, 0, 34)
            for i, L in k.sides(q):
                k.facade(L, 0, 13, [dict(u=L / 2, z=.1, w=2.3, h=5.4, kind='door', trim=.3, tint='4a3324')] if i in (1, 2) else [], 'plaster', C)
                k.rustic(L, 0, 12, [dict(u=L / 2, z=0, w=4.6, h=8.4)] if i in (1, 2) else [], 'plaster', C)
                if i in (1, 2):
                    for x in (-1.9, 1.9):
                        k.box('plaster', C, L / 2 + x - .3, L / 2 + x + .3, -.9, 0, 5.2, 6.8)
                    k.pediment(L / 2 - 2.4, L / 2 + 2.4, 6.8, 1.3, .9, 'plaster', C)
            k.cornice(q, 12.4, .8, .7, 'plaster', C)
            t = rect(-3.0, -2.8, 3.0, 2.8)
            for i, L in k.sides(t, 13):
                k.facade(L, 0, 17.5, [dict(u=L / 2 + d, z=2 + 3.0 * j, w=.55, h=1.7, kind='win') for j in range(5) for d in (-.6, .6)], 'plaster', C)
                for u in (.45, L - .45):
                    k.box('plaster', D, u - .45, u + .45, -.22, 0, 0, 17.4)
                    k.lathe('plaster', C, [(.5, 0), (.6, 1.2), (.35, 2.4), (.1, 3)], u, -.6, 0, 8)
                k.box('plaster', D, L / 2 - 1.2, L / 2 + 1.2, -.12, 0, 16.2, 16.8)
            k.cornice(t, 30.3, .7, .7, 'plaster', C)
            b = ngon(8, 3.3, 0, 0, math.pi / 8)
            for i, L in k.sides(b, 31):
                k.facade(L, 0, 4.4, [], 'plaster', C)
                if i % 2:
                    clock(k, L / 2, 2.4, -.1, 1.05)
                else:
                    k.box('plaster', D, L / 2 - .4, L / 2 + .4, -.25, 0, .3, 4)
            k.cornice(b, 35.3, .7, .8, 'plaster', C)
            o = ngon(8, 2.5, 0, 0, math.pi / 8)
            for i, L in k.sides(o, 36):
                k.facade(L, 0, 2.6, [dict(u=L / 2, z=.5, w=.9, h=1.8, arch=1, pane='lit')], 'plaster', C)
            k.cornice(o, 38.5, .5, .5, 'plaster', C, dentils=False)
            k.dome(0, 0, 39, 2.6, 3.4, 'slate', '3a3330', 16, 8)
            k.lathe('metal', '3a3d40', [(.6, 0), (.5, .8), (.15, 1.2), (.06, 2), (.03, 6.5)], 0, 0, 42.2, 8)
        # office wing along the north side and the platform halls behind it
        W = [(-85.3, -14), (-22, -14), (-22.4, 0), (-117, 0), (-117, -9.4), (-85.3, -9.4)]
        W = ccw(W)
        for i, L in k.sides(W):
            n = max(1, int(L / 4))
            k.facade(L, 0, 6.2, [dict(u=L * (j + .5) / n, z=1.0, w=1.8, h=2.9, arch=.6, trim=.16) for j in range(n)] if L > 8 else [], 'plaster', C)
        k.cornice(W, 6.0, .6, .5, 'plaster', C)
        k.hip([(-117, -9.4), (-24, -9.4), (-24, 0), (-117, 0)], 6.6, 3.0, 'zinc', '59636b', .1)
        k.solid(W, 0, 7)
        S = (-279.4, -31.3)
        for a, b, z, rise, col in ((-24, -14, 6.4, 1.2, 'c9ccca'), (-36, -24, 6.4, 1.4, 'dfe1de'), (-50.2, -36, 5.6, .9, '9a9f9f')):
            k.gable(S[0], S[1], a, b, z, rise, 'zinc', col, None, eave=.1)
        k.gable(-279, -117, -14, -3, 6.4, 1.2, 'zinc', 'c9ccca', eave=.1)
        k.box('concrete', 'b3aca0', S[0], S[1], -50.4, -50.0, 5.0, 5.7)
        k.box('concrete', 'b3aca0', S[0], -117, -3.2, -2.8, 5.4, 6.4)
        k.box('paving', 'a9a59c', S[0], S[1], -46, -14, 0, .12, False)
        for i in range(25):
            x = S[0] + 5 + i * 10
            for y in (-49, -36, -24):
                k.box('concrete', 'c9c3b4', x - .25, x + .25, y - .25, y + .25, 0, 6)
                k.solid_box(x - .25, x + .25, y - .25, y + .25, 0, 6)
            k.box('concrete', 'b9b3a5', x - .2, x + .2, -50, -14, 5.2, 5.7)
            if i % 2 == 0:
                k.box('metal', '3f5f8a', x + 1, x + 3.4, -42.2, -41.7, .45, .55)
                k.box('metal', '3f5f8a', x + 1, x + 3.4, -41.75, -41.7, .55, 1.0)
                k.box('lit', 'f2f4f4', x + 1, x + 4, -30.2, -29.8, 5.3, 5.4)
            k.box('paint', '1f4e8c', x + 4, x + 6, -47.1, -47, 3.6, 4.3)
            k.text(str(25 - i), x + 5, 3.75, .4, 'paint', 'f4f4f4', .02, y=-47.1, flat=True)
        for i in range(8):      # ticket halls and shops between the platforms
            x = -270 + i * 29
            k.box('plaster', 'd8d0bd', x, x + 18, -34, -26, 0, 4)
            k.box('lit', '2f4048', x + .5, x + 17.5, -34.04, -34, .8, 3, False)
            k.box('lit', '2f4048', x + .5, x + 17.5, -26, -25.96, .8, 3, False)
            k.solid_box(x, x + 18, -34, -26, 0, 4)
        for r in ([(-306, -52), (6, -52), (6, 7), (-306, 7)],):
            k.clear(r)
        k.poly('concrete', '7d7a74', rect(-306, -52, 4, 1), .035)
        for x, y in ((14, -12), (14, 2), (-10, 14), (-30, 14), (-60, 12)):
            k.lamp(x, y, 0, 6, 3)
    k.views += [((55, 42, 8), (-6, -4, 17)), ((60, -110, 70), (-90, -20, 0))]


def patio(k, s):
    N, W = '3b4754', 'e6e7e4'
    def shed(ring, openings=5.2):
        """Long gabled goods shed; ring = its four corners, first side the outer one."""
        a, b, c, d = ring
        L, B = math.dist(a, b), math.dist(b, c)
        with k.wall(a, b):
            n = max(1, round(L / openings))
            for y, flip in ((0, 0), (B, 180)):
                with k.at(L if flip else 0, y, 0, flip):
                    k.facade(L, 0, 4.4, [dict(u=L * (j + .5) / n, z=.1, w=2.6, h=3.2, kind='shop', arch=.35, trim=.16, trimmat='brick', trimcol='a65a42', frame='2b3743') for j in range(n)], 'brick', '9c5a45')
                    k.box('wood', N, 0, L, -.9, -.8, 3.95, 4.4)
                    with k.detail():      # fretwork valance
                        for j in range(int(L / .3)):
                            k.emit('wood', N, [(j * .3, -.86, 3.95), (j * .3 + .3, -.86, 3.95), (j * .3 + .15, -.86, 3.7)], ((0, 2, 1), (0, 1, 2)))
            k.gable(0, L, 0, B, 4.4, 2.6, 'zinc', N, 'wood', N, .95)
            for x, dd in ((0, -90), (L, 90)):
                with k.at(x, B if dd < 0 else 0, 0, dd):
                    k.facade(B, 0, 4.4, [dict(u=B / 2, z=.05, w=3.4, h=3.3, kind='glassdoor', pane='lit', panes=(4, 2), frame='2b3743')], 'brick', '9c5a45')
            k.solid_box(0, L, 0, B, 0, 5)
    shed([(17.6, 4.6), (75.0, -7.6), (77.9, 5.0), (20.4, 17.2)][::1])
    shed([(-85, 25.0), (0, 8.6), (3, 20.6), (-83, 38.4)])
    shed([(10.8, -22.0), (76, -36.2), (78.9, -23.5), (13.6, -9.9)])
    # the south-west half mirrors the north-west one
    shed([(-72, -5.6), (3.5, -21), (6, -9.0), (-69.5, 6.4)])
    # white roof over the central hall, open at the ends
    with k.at(0, 0, 0, -12.1):
        x0, x1, y0, y1 = -64, 74, -6.9, 8.2
        k.gable(x0, x1, y0, y1, 6.2, 1.5, 'zinc', W, eave=.3)
        k.poly('paving', '9b958a', rect(x0 - 6, y0, x1 + 4, y1), .05)
        for i in range(15):
            x = x0 + 2 + i * 9.6
            for y in (y0 + .3, y1 - .3):
                k.box('metal', '2b3743', x - .12, x + .12, y - .12, y + .12, 0, 6.2)
            k.tube('metal', '2b3743', (x, y0 + .3, 6.1), (x, y1 - .3, 6.1), .07)
            k.tube('metal', '2b3743', (x, y0 + .3, 6.1), (x, .6, 7.6), .06)
            k.tube('metal', '2b3743', (x, y1 - .3, 6.1), (x, .6, 7.6), .06)
            if 0 < i < 14:       # stalls and tables
                c = ('a63b2f', 'c98a2e', '3f6f55', '2f5f86')[i % 4]
                k.box('wood', '8a6a48', x + 2, x + 6, -1.0, 2.2, 0, 1.05)
                k.solid_box(x + 2, x + 6, -1.0, 2.2, 0, 1.05)
                k.box('cloth', c, x + 1.7, x + 6.3, -1.4, 2.6, 2.7, 2.78)
                for a in (1.9, 6.1):
                    for b in (-1.2, 2.4):
                        k.box('metal', '2b3743', x + a - .04, x + a + .04, b - .04, b + .04, 0, 2.7)
                k.lathe('lampglass', 'fff0cf', [(.1, 0), (.22, .3), (0, .4)], x + 4, .6, 4.6, 8)
        for x, dd in ((x0 - .3, -90), (x1 + .3, 90)):
            with k.at(x, y1 if dd < 0 else y0, 0, dd):
                L = y1 - y0
                k.box('metal', '2b3743', 0, L, -.15, 0, 4.6, 6.0)
                k.text('MERCADO DEL PATIO', L / 2, 5.0, .72, 'lit', 'f2efe4', .05, y=-.15, width=10)
                k.emit('glass', '9fb2ba', [(0, -.05, 6.2), (L, -.05, 6.2), (L / 2, -.05, 7.7)], ((0, 1, 2),))
                for j in range(5):
                    k.box('metal', '2b3743', L * j / 4 - .08, L * j / 4 + .08, -.1, .06, 0, 4.6)
        k.clear(rect(-86, -34, 80, 26))
        for x in (-78, -40, 0, 40, 84):
            k.lamp(x, 31, 0, 4.6)
    k.views += [((-120, -12, 9), (-40, 5, 3)), ((-60, -110, 60), (0, 0, 0))]


def norte(k, s):
    C, D, R = 'e3dcc9', 'cfc6b0', '4d5862'
    with k.at(0, 0, 0, 1.25):
        def block(x0, x1, y0, y1, h, n, sides, z2=False):
            r = rect(x0, y0, x1, y1)
            for i, L in k.sides(r):
                m = n if i in (0, 2) else max(1, int(L / 4.4))
                ops = [dict(u=L * (j + .5) / m, z=.9, w=1.25, h=2.7, arch=.35, trim=.18, sill=True, kind='win' if j % 3 else 'shutter', tint='2c3a41' if j % 3 else '4d6a5a') for j in range(m)]
                if z2:
                    ops += [dict(u=L * (j + .5) / m, z=5.6, w=1.2, h=2.2, arch=.35, trim=.18, sill=True) for j in range(m)]
                k.facade(L, 0, h, ops, 'plaster', C)
                k.box('granite', '8d8578', 0, L, -.06, 0, 0, .7)
            k.cornice(r, h - .1, .6, .55, 'plaster', C)
            k.solid(r, 0, h)
            return r
        a = block(-55.3, -27.3, -3.4, 8.2, 5.2, 7, 0)
        k.hip(a, 5.7, 3.0, 'slate', R, .4)
        b = block(-27.3, 5.0, -5.6, 8.4, 9.4, 8, 0, True)
        k.hip(b, 9.9, 3.8, 'slate', R, .4)
        c = block(5.0, 40.6, -1.8, 8.8, 5.2, 9, 0)
        k.hip(c, 5.7, 3.0, 'slate', R, .4)
        d = block(40.6, 55.6, -10, 9.4, 5.4, 4, 0)
        k.hip(d, 5.9, 3.6, 'slate', R, .4)
        # pedimented centre with clock and porch
        with k.wall((-18.2, -5.6), (-3.3, -5.6)):
            L = 14.9
            c = L / 2
            k.box('plaster', C, 1.6, L - 1.6, -.6, 2, 0, 10.4)
            for j in (-3.6, 0, 3.6):
                k.box('glass', '2c3a41', c + j - .65, c + j + .65, -.64, -.6, 5.6, 7.8, False)
                for sx in (-.75, .75):
                    k.box('plaster', D, c + j + sx - .1, c + j + sx + .1, -.72, -.6, 5.4, 8)
                k.box('plaster', D, c + j - .95, c + j + .95, -.8, -.6, 7.8, 8.05)
            k.pediment(1.6, L - 1.6, 10.4, 2.6, .8, 'plaster', C, 2)
            clock(k, c, 11.35, -.72, .85)
            k.flag(c, 0, 13, 7, 2)
            for x in (2.2, 5.7, L - 5.7, L - 2.2):
                k.box('plaster', C, x - .35, x + .35, -4.4, -3.7, 0, 4.1)
                k.solid_box(x - .35, x + .35, -4.4, -3.7, 0, 4.1)
            k.box('plaster', C, 1.4, L - 1.4, -4.9, -.6, 4.1, 5.0)
            k.cornice([(1.4, -.6), (1.4, -4.9), (L - 1.4, -4.9), (L - 1.4, -.6)], 4.9, .35, .3, 'plaster', C, False)
            k.text('ESTACION ROSARIO NORTE', c, 4.35, .46, 'bronze', '3d4650', .05, y=-4.9, width=9.5)
            for j in (-3.6, 0, 3.6):
                k.box('wood', '5b4630', c + j - .8, c + j + .8, -.66, -.6, .1, 3.2)
            k.box('granite', 'a49c8e', 1, L - 1, -5.4, 0, 0, .16)
        # platform side: canopy on blue iron columns, tracks
        k.gable(-72, 62, 9.2, 16.5, 5.0, .9, 'zinc', '8b8a84', eave=.3)
        k.gable(-58, 22, 17, 38, 7.4, 2.0, 'zinc', '8d8a82', eave=.3)
        for i in range(14):
            for y in (9.8, 15.8):
                k.lathe('metal', '2f5f9a', [(.13, 0), (.1, .6), (.08, 4.8)], -70 + i * 10, y, 0, 8)
                k.solid(ngon(5, .14, -70 + i * 10, y), 0, 3)
            if i < 9:
                for y in (17.4, 37.6):
                    k.lathe('metal', '2f5f9a', [(.16, 0), (.12, .8), (.1, 7.3)], -57 + i * 9.7, y, 0, 8)
                    k.solid(ngon(5, .16, -57 + i * 9.7, y), 0, 3)
        k.box('paving', 'a19a8d', -75, 66, 9.4, 17, 0, .28)
        k.solid_box(-75, 66, 9.4, 17, 0, .28)
        k.box('paving', 'a19a8d', -75, 66, 26, 30, 0, .28)
        k.solid_box(-75, 66, 26, 30, 0, .28)
        for y in (19.5, 23, 33):
            for d in (-.8, .8):
                k.box('metal', '6e6259', -140, 120, y + d - .04, y + d + .04, .06, .2, False)
            with k.detail():
                for i in range(240):
                    k.box('wood', '4d4036', -140 + i * 1.08, -139.75 + i * 1.08, y - 1.25, y + 1.25, .02, .08, False)
        k.clear(rect(-76, -11, 67, 39))
    k.views += [((-10, -55, 7), (-8, 0, 6)), ((60, -60, 34), (0, 5, 0))]


def central(k, s):
    B, D = '8f4b38', '6d3a2c'
    with k.at(0, 0, 0, -34.8):
        # head building in dark red brick with a crenellated parapet
        r = rect(35, -19.1, 64, 20)
        for i, L in k.sides(r):
            n = max(1, round(L / 4.4))
            k.facade(L, 0, 9.4, [dict(u=L * (j + .5) / n, z=.8, w=1.7, h=3.4, arch=1, trim=.28, trimmat='brick', trimcol='b06a50') for j in range(n)] + [dict(u=L * (j + .5) / n, z=5.6, w=1.3, h=2.4, arch=.5, trim=.22, trimmat='brick', trimcol='b06a50') for j in range(n)], 'brick', B)
            k.box('granite', '7a7268', 0, L, -.1, 0, 0, .7)
            for j in range(int(L / 1.5)):
                k.box('brick', B, j * 1.5 + .2, j * 1.5 + 1.0, 0, .35, 10.6, 11.4)
            k.box('brick', D, 0, L, -.25, .35, 9.4, 9.8)
            k.box('brick', B, 0, L, 0, .35, 9.8, 10.6)
        k.poly('concrete', '8b8478', r, 9.6)
        k.solid(r, 0, 11)
        with k.at(67, 1.6, 0):       # clock tower
            q = rect(-3.6, -3.6, 3.6, 3.6)
            k.solid(q, 0, 27)
            for i, L in k.sides(q):
                k.facade(L, 0, 20, [dict(u=L / 2, z=1 + 5 * j, w=1.1, h=2.6, arch=1, trim=.22, trimmat='brick', trimcol='b06a50') for j in range(1, 4)] + ([dict(u=L / 2, z=.1, w=1.8, h=3.6, arch=1, kind='door', trim=.3, trimmat='brick', trimcol='b06a50')] if i == 1 else []), 'brick', B)
                for u in (.5, L - .5):
                    k.box('brick', B, u - .5, u + .5, -.18, 0, 0, 20)
                clock(k, L / 2, 18.2, -.2, 1.15)
            k.sweep('brick', D, q, [(0, 0), (.35, .3), (.35, .6), (0, .6)], 20)
            for i, L in k.sides(q, 20.6):      # arcaded belfry
                k.facade(L, 0, 4.4, [dict(u=L * (j + .5) / 3, z=.7, w=1.3, h=3.0, arch=1, kind='void', reveal=.5) for j in range(3)], 'brick', B)
            k.poly('concrete', '6b6259', q, 20.7)
            k.poly('wood', '4d3c2e', q, 24.9, up=False)
            for i in range(8):
                a = TAU * i / 8
                k.box('wood', '4d3c2e', 4.3 * math.cos(a) - .1, 4.3 * math.cos(a) + .1, 4.3 * math.sin(a) - .1, 4.3 * math.sin(a) + .1, 24.6, 25.2)
            k.hip(offset(q, .3), 25.0, 3.4, 'tile', '7c4a3a', 1.2)
            k.lathe('metal', '3a3d40', [(.1, 0), (.03, 3)], 0, 0, 28, 6)
        # triple train shed
        w = 37.1 / 3
        for i in range(3):
            y0 = -19.1 + i * w
            k.gable(-67, 35, y0, y0 + w, 7.4, 2.4, 'zinc', ('8a837a', '7d776f', '4c6a4e')[i], eave=.1)
        for x0 in range(-66, 36, 10):
            for i in range(4):
                y = -19 + i * w
                k.lathe('metal', '4b5a52', [(.2, 0), (.16, .8), (.12, 7.4)], x0, y, 0, 8)
                k.solid(ngon(5, .2, x0, y), 0, 3)
            for i in range(3):
                y = -19 + i * w
                k.tube('metal', '4b5a52', (x0, y, 7.3), (x0, y + w, 7.3), .07)
                k.tube('metal', '4b5a52', (x0, y + w / 2, 7.3), (x0, y + w / 2, 9.7), .05)
        for i, L in k.sides(rect(-67, 17.9, 35, 18.3), 0, (0,)):
            pass
        k.box('brick', B, -67, 35, 17.8, 18.2, 0, 7.4)
        k.solid_box(-67, 35, 17.8, 18.2, 0, 7.4)
        with k.at(35, 18.2, 0, 180):
            for j in range(16):
                k.box('glass', '2c3a41', 3 + j * 6.2, 5.4 + j * 6.2, -.05, 0, 1.2, 4.6, False)
                k.box('brick', D, 2.7 + j * 6.2, 5.7 + j * 6.2, -.1, 0, 4.6, 5.0)
        k.box('paving', '9c968a', -67, 35, -8, 6, 0, .3)
        k.solid_box(-67, 35, -8, 6, 0, .3)
        k.poly('paving', '8f897d', rect(-67, -19, 35, 18), .04)
        for y in (-13, 11):
            for d in (-.8, .8):
                k.box('metal', '6e6259', -90, 32, y + d - .04, y + d + .04, .06, .18, False)
        k.clear(rect(-68, -20, 74, 21))
        with k.wall((64, -19.1), (64, 20)):
            k.text('ROSARIO CENTRAL', 7.5, 8.45, .7, 'bronze', 'd8c9a8', .06, y=-.02, width=9)
    k.views += [((95, -95, 9), (45, -35, 12)), ((40, -140, 50), (0, 0, 4))]


def macro(k, s):
    pal = dict(r='b3282d', w='dcdcd6', g='3a9a3c', p='5b3f8f', a='8b97a1', d='6f7b86', y='d8b437', b='2f6aa8')
    bands = [('rrwwr', 'awwgg', 'wwdda', 'aawpp'), ('wwaar', 'rrwwd', 'ggaww', 'ppwwa')]
    with k.at(-3.3, -1.2, 0, -11.2):
        R, n = 3.62, 4
        for row in range(2):
            for j in range(n):
                x, y = (-1 if row == 0 else 1) * R, -13.0 + j * 2 * R
                b = bands[row][j]
                for q, c in enumerate(b):       # painted rings with a slanted edge between colours
                    m = 28
                    z = lambda i, t: 24 * t if t in (0, 1) else 24 * t + 1.5 * math.sin(TAU * i / m + row * 2 + j + q)
                    va = [(x + R * math.cos(TAU * i / m), y + R * math.sin(TAU * i / m), z(i, q / 5)) for i in range(m)]
                    vb = [(x + R * math.cos(TAU * i / m), y + R * math.sin(TAU * i / m), (24 * (q + 1) / 5 if q == 4 else 24 * (q + 1) / 5 + 1.5 * math.sin(TAU * i / m + row * 2 + j + q + 1))) for i in range(m)]
                    k.emit('concrete', pal[c], va + vb, [(i, (i + 1) % m, m + (i + 1) % m, m + i) for i in range(m)], True)
                k.solid(ngon(10, R, x, y), 0, 25)
        cap = rect(-7.4, -16.8, 7.4, 12.6)
        k.prism('metal', '2a2e31', cap, 24, 24.5, bottom=True)
        k.gable(-7.4, 7.4, -16.8, 12.6, 24.5, 1.2, 'zinc', '3a4045', 'metal', '3a4045') if False else k.prism('zinc', '41484d', rect(-4, -15.5, 4, 12.6), 24.5, 27.2)
        k.box('glass', '26343c', -7.2, 7.2, -16.6, 12.2, .1, 3.0) if False else None
        # elevator tower at the river end
        C = 'cdbb8c'
        t = rect(-7.6, 12.6, 7.6, 20.2)
        for i, L in k.sides(t):
            k.facade(L, 0, 36, [dict(u=L / 2 + d, z=5 + 4.6 * j, w=.8, h=2.6) for j in range(6 if L > 10 else 5) for d in ((-2, 0, 2) if L > 10 else (0,))] + ([dict(u=L / 2, z=.1, w=3, h=3.2, kind='glassdoor', pane='lit')] if i == 1 else []), 'plaster', C)
            for j in range(5):
                k.box('plaster', shade(C, .85), L * (j + .5) / 5 - .5, L * (j + .5) / 5 + .5, -.1, 0, 33, 34.6)
            k.box('plaster', C, -.2, L + .2, -.3, 0, 35.3, 36.2)
        k.flat_roof(t, 36, .9, 'plaster', C)
        k.solid(t, 0, 36)
        k.box('metal', '3a4045', 7.6, 10.4, 14, 19, 26.5, 26.8)
        k.railing([(7.6, 14), (10.3, 14), (10.3, 19), (7.6, 19)], 26.8)
        with k.wall((7.6, 12.6), (7.6, 20.2)):
            k.text('MACRO', 3.8, 29.5, 1.5, 'metal', '2b2b2b', .08, width=5.6, bold=True)
        k.poly('paving', '9d978b', rect(-13, -22, 14, 25), .04)
        k.clear(rect(-13, -22, 14, 25))
    k.views += [((-55, -48, 6), (0, 0, 15)), ((62, 30, 12), (0, 0, 16))]


def espana(k, s):
    B, D, P = 'a3583f', '8a4632', 'b2654a'
    with k.at(0, 0, 0, -48.2):
        H, h = 13.6, 4.4
        # river building: four floors of brick whose roof is the terrace reached by the great stairs
        u0, u1, v0, v1 = -18, 40, 8, 26
        for a, b, front in (((u0, v1), (u1, v1), False), ((u0, v0), (u1, v0), True), ((u1, v1), (u0, v1), True)):
            if not front:
                continue
            L = math.dist(a, b)
            with k.wall(a, b):
                n = round(L / 3.2)
                k.facade(L, 0, H, [dict(u=L * (j + .5) / n, z=1.0 + 3.2 * f, w=1.1, h=1.7, frame='24282a', reveal=.35) for f in range(4) for j in range(n) if not (f == 0 and j in (n // 2, n // 2 - 1))] + [dict(u=L / 2, z=.05, w=4.2, h=3.0, kind='glassdoor', panes=(4, 2), pane='lit', reveal=.8)], 'brick', B)
                k.box('brick', D, 0, L, -.12, 0, H - .5, H)
                for j in range(n // 3):
                    k.box('paint', 'e8e5da', L * (j * 3 + 1.5) / n - .7, L * (j * 3 + 1.5) / n + .7, -.8, 0, 9.4, 9.46)
        k.quad('brick', B, (u0, v1, 0), (u0, v0, 0), (u0, v0, H), (u0, v1, H))
        k.poly('brick', P, rect(u0, v0, u1, v1), H)
        k.solid_box(u0, u1, v0, v1, 0, H)
        for v in (v0 + .3, v1 - .3):
            k.box('brick', D, u0, u1, v - .3, v + .3, H, H + .95)
            k.solid_box(u0, u1, v - .3, v + .3, H, H + 1)
        # two terracotta columns at the head of the stairs
        for v in (13.5, 20.5):
            k.lathe('brick', B, [(1.15, 0), (1.15, .5), (.95, .6), (.9, 7.2)], u1 - 3, v, H, 14)
            k.box('brick', D, u1 - 4.4, u1 - 1.6, v - 1.4, v + 1.4, H + 7.2, H + 7.9)
            k.box('brick', B, u1 - 4.1, u1 - 1.9, v - 1.1, v + 1.1, H + 7.9, H + 8.5)
            k.solid(ngon(6, 1, u1 - 3, v), H, H + 8)
        # 82 steps in three flights between stepped brick walls
        x, z = u1, H
        with k.at(0, 0, 0, -90):      # local x = -v, local y = u
            for f in range(3):
                run, drop = 7.6, H / 3
                k.steps(-v1 + 1, -v0 - 1, x + run, x, z - drop, z, 'brick', P, n=27)
                x, z = x + run, z - drop
                if f < 2:
                    k.box('brick', P, -v1 + 1, -v0 - 1, x, x + 1.8, 0, z)
                    k.solid_box(-v1 + 1, -v0 - 1, x, x + 1.8, 0, z)
                    x += 1.8
        for v in (v0, v1 - 1):
            pts = [(u1, 0), (x, 0), (x, .9), (u1 + 19, 5.4), (u1 + 16.6, 5.9), (u1 + 9.4, 10.2), (u1 + 7.6, 10.2), (u1, H + .95)]
            k.emit('brick', B, [(a, v, c) for a, c in pts], (tuple(range(8)),))
            k.emit('brick', B, [(a, v + 1, c) for a, c in pts], (tuple(range(7, -1, -1)),))
            for a, b in zip(pts[1:], pts[2:]):
                k.quad('brick', D, (a[0], v, a[1]), (a[0], v + 1, a[1]), (b[0], v + 1, b[1]), (b[0], v, b[1]))
            k.solid_box(u1, u1 + 8, v, v + 1, 0, 10.2)
            k.solid_box(u1 + 8, x, v, v + 1, 0, 4)
        # paved quay between the building and the river
        q = rect(-34, 26.4, 92, 56)
        k.poly('paving', 'a39e95', q, .06)
        k.box('granite', '8f8a80', -34, 92, 55.4, 56, 0, .4)
        k.solid_box(-34, 92, 55.4, 56, 0, .4)
        for i in range(9):
            k.lamp(-26 + i * 14, 53.5, .05, 5.5)
            if i % 2:
                k.box('concrete', 'c9bfae', -22 + i * 14, -19 + i * 14, 51.5, 52.1, .05, .5)
        k.clear(q)
        # canyon with cypresses behind the building, crossed by a truss footbridge
        k.poly('paving', 'a89a88', rect(-40, -4, 40, 8), .05)
        for i in range(9):
            k.tree(-30 + i * 7.5, 5.2, 'alamo', 11 + i % 3)
        for a in (-14, 8, 30):
            k.box('metal', '34383b', a - 1.2, a + 1.2, -4, 8, h, h + .15)
            k.solid_box(a - 1.2, a + 1.2, -4, 8, h - .1, h + .15)
            for e in (-1.2, 1.2):
                k.box('metal', '34383b', a + e - .05, a + e + .05, -4, 8, h + 1.05, h + 1.15)
                for j in range(6):
                    k.tube('metal', '34383b', (a + e, -4 + 2 * j, h + .1), (a + e, -3 + 2 * j, h + 1.1), .04, 4)
                    k.tube('metal', '34383b', (a + e, -3 + 2 * j, h + 1.1), (a + e, -2 + 2 * j, h + .1), .04, 4)
            k.box('glass', '20282c', a - 1, a + 1, v0 - .03, v0, h, h + 2.3, False)
        # upper promenade on brick vaults with buttresses
        a, b = -74, 46
        k.box('brick', P, a, b, -16.5, -4, 0, h, False)
        k.solid_box(a, b, -16.5, -4, 0, h)
        with k.wall((b, -4), (a, -4)):
            L = b - a
            for j in range(15):
                u = 4 + j * 8
                pts = [(u - 1.7, 0), (u + 1.7, 0)] + arc(u, 1.7, 1.7, 0, 180, 10)
                k.emit('glass', '1d2326', [(p, -.04, q) for p, q in pts], (tuple(range(len(pts))),))
                q0, q1 = arc(u, 1.7, 1.7, 0, 180, 10), arc(u, 1.7, 2.1, 0, 180, 10)
                for t in range(10):
                    k.quad('brick', D, (q0[t][0], -.1, q0[t][1]), (q1[t][0], -.1, q1[t][1]), (q1[t + 1][0], -.1, q1[t + 1][1]), (q0[t + 1][0], -.1, q0[t + 1][1]))
                k.emit('brick', B, [(u + 3.6, -1.2, 0), (u + 4.4, -1.2, 0), (u + 4.4, 0, h - .3), (u + 3.6, 0, h - .3), (u + 3.6, 0, 0), (u + 4.4, 0, 0)], ((0, 1, 2, 3), (4, 0, 3), (1, 5, 2)))
            k.railing([(0, .2), (L, .2)], h, 1.05, 'c9ccce')
        with k.at(0, 0, 0, 0):
            for i in range(8):        # benches, lamps and the ramps up from the park
                k.box('concrete', 'c9bfae', -66 + i * 15, -63 + i * 15, -13.6, -13, h, h + .45)
                k.lamp(-58 + i * 15, -5.2, h, 4.2)
            for u in (-50, -5, 34):
                k.steps(u - 5, u + 5, -24, -16.5, .03, h, 'brick', P)
                for e in (-5.3, 5.3):
                    k.emit('brick', B, [(u + e - .3, -24, 0), (u + e + .3, -24, 0), (u + e + .3, -16.5, h + .5), (u + e - .3, -16.5, h + .5), (u + e - .3, -16.5, 0), (u + e + .3, -16.5, 0)], ((0, 1, 2, 3), (4, 0, 3), (1, 5, 2)))
            k.railing([(a, -16.3), (-55.5, -16.3)], h, 1.0, 'c9ccce')
            k.railing([(-44.5, -16.3), (-10.5, -16.3)], h, 1.0, 'c9ccce')
            k.railing([(.5, -16.3), (28.5, -16.3)], h, 1.0, 'c9ccce')
        k.quad('brick', B, (a, -4, 0), (a, -16.5, 0), (a, -16.5, h), (a, -4, h)) if False else None
        k.clear([(-76, -26), (66, -26), (68, 28), (-20, 28), (-76, -2)])
    # amphitheatre towards the river
    c = (-22, 60)
    for i in range(9):
        r0, r1, z = 13 + i * 1.15, 13 + (i + 1) * 1.15, .45 * (i + 1)
        A, Bk = arc(*c, r0, 118, 262, 26), arc(*c, r1, 118, 262, 26)
        for t in range(26):
            k.quad('concrete', '9fb0a4' if i % 2 else 'a8b5aa', (*A[t], z), (*Bk[t], z), (*Bk[t + 1], z), (*A[t + 1], z))
            k.quad('brick', B, (*A[t + 1], z - .45), (*A[t], z - .45), (*A[t], z), (*A[t + 1], z))
            k.solid([A[t], Bk[t], Bk[t + 1], A[t + 1]], 0, z)
        if i == 8:
            for t in range(26):
                k.quad('brick', B, (*Bk[t], 0), (*Bk[t + 1], 0), (*Bk[t + 1], z + 1), (*Bk[t], z + 1))
                k.quad('brick', B, (*Bk[t + 1], z), (*Bk[t], z), (*Bk[t], z + 1), (*Bk[t + 1], z + 1))
    k.poly('brick', P, [(-41.5, 42.4), (-3, 36), (-12.5, 48.9), (-17.8, 79.6), (-33.7, 76.2)], .06)
    k.clear([(-56, 48), (-41, 40), (0, 32), (-1, 40), (-11, 50), (-16, 82), (-46, 92), (-56, 80)])
    k.views += [((85, -5, 9), (15, 5, 8)), ((110, 60, 60), (-10, 10, 0)), ((-70, -60, 40), (-20, 20, 0))]


def castagnino(k, s):
    C, D = 'dbd8ce', 'c4beb0'
    with k.at(-1, 0, 0, 31.9):
        O = [(-18.9, -18), (18.7, -18), (19.2, 18.6), (-18.9, 18.6)]
        for i, L in k.sides(O):
            n = round(L / 5.4)
            us = [L * (j + .5) / n for j in range(n)] if i != 0 else [4.0, L - 4.0]
            # two rows of long low windows between plain white walls
            k.facade(L, 0, 9.4, [dict(u=u, z=z, w=3.4, h=1.3, frame='3c4242', reveal=.35, panes=(4, 1)) for u in us for z in (2.6, 6.2)], 'plaster', C)
            k.box('granite', '8f887c', 0, L, -.08, 0, 0, .9)
            k.box('plaster', C, -.12, L + .12, -.2, 0, 8.9, 9.4)
        k.flat_roof(O, 9.4, .7, 'plaster', C)
        k.solid(O, 0, 10)
        for u in (-9.5, 5.5):       # skylights and the light wells between the galleries
            k.box('glass', '9fb0b4', u, u + 4, -8, 13, 9.4, 10.5)
        k.box('zinc', 'aab4b8', -4, 4, -12, 15, 9.4, 10.2)
        with k.wall((-10.9, -21), (9.8, -21)):       # portico: battered pylons, four square pillars, deep porch
            L, H, m = 20.7, 12.4, 10.35
            k.box('granite', '9b9486', 0, L, 0, 3.4, 0, 1.0)
            k.solid_box(0, L, 0, 3.4, 0, 1.0)
            k.steps(2, L - 2, -2.6, 0, .03, 1.0, 'granite', 'b9b3a5')
            for e, f in ((0, 4.9), (L, L - 4.9)):
                lo, hi = (e, f) if e < f else (f, e)
                t = .7 if e < f else -.7
                x0, x1 = (e, f), (e + t, f)
                front = [(e, -.5, 1), (f, -.5, 1), (f, -.1, H), (e + t, -.1, H)]
                back = [(e, 4.6, 1), (f, 4.6, 1), (f, 4.6, H), (e + t, 4.6, H)]
                P = front + back
                F = ((0, 1, 2, 3), (1, 5, 6, 2), (4, 0, 3, 7), (3, 2, 6, 7))
                k.emit('plaster', C, P, F if e < f else tuple(tuple(reversed(q)) for q in F))
                k.solid_box(lo, hi, -.4, 4.6, 0, H)
                k.box('bronze', '4b4034', (lo + hi) / 2 - .15, (lo + hi) / 2 + .15, -.62, -.44, 4.2, 5.0)
            for j in range(4):
                x = m - 4.4 + j * 2.93
                k.box('marble', C, x - .42, x + .42, .3, 1.2, 1, 10.6)
                k.solid_box(x - .42, x + .42, .3, 1.2, 1, 10)
            k.box('plaster', C, 4.9, L - 4.9, 0, 4.6, 10.6, H)
            k.box('plaster', D, 4.6, L - 4.6, -.35, .1, 10.5, 10.9)
            k.box('plaster', C, .6, L - .6, -.15, 4.7, H, H + .45)
            k.box('plaster', shade(C, .92), 4.9, L - 4.9, 2.9, 2.96, 1, 10.6, False)
            for j in range(3):
                x = m - 2.93 + j * 2.93
                k.box('glass', '27333a', x - .95, x + .95, 2.84, 2.9, 7.4, 10, False)
                for t in range(5):
                    k.box('metal', '3b403f', x - .95 + t * .475 - .03, x - .95 + t * .475 + .03, 2.78, 2.86, 7.4, 10)
                k.box('metal', '3b403f', x - .95, x + .95, 2.78, 2.86, 8.66, 8.74)
            k.text('MUSEO MUNICIPAL DE BELLAS ARTES', m, 6.75, .42, 'bronze', '3f3b32', .06, y=2.88, width=8.6)
            k.text('JUAN B. CASTAGNINO', m, 6.1, .42, 'bronze', '3f3b32', .06, y=2.88, width=5.4)
            k.box('trav', D, m - 1.5, m + 1.5, 2.7, 2.9, 1, 5.6)
            k.box('glass', '1f262a', m - 1.1, m + 1.1, 2.64, 2.7, 1.05, 5.1, False)
            for x in (m - 3.2, m + 3.2):
                k.box('glass', '27333a', x - .8, x + .8, 2.84, 2.9, 2.4, 4.2, False)
        k.flag(0, -19, 12.4, 7, 2)
        # stone esplanade down to the avenue
        E = [(-10, -23.7), (9.5, -23.7), (11, -40), (16, -62), (-20, -62), (-12, -40)]
        k.poly('paving', 'b9ab97', E, .06)
        k.floor(E)
        for x, y in ((-11.5, -28), (10.8, -28), (-13, -44), (13, -44)):
            k.lamp(x, y, .05, 4.6, 3)
        for x in (-9.2, 8.8):
            bench(k, x, -34, 90 if x < 0 else -90)
        near = []
        park = [(-59, -28), (-54, -1), (-41, 64), (58, 43), (41, -27), (20, -45), (8, -49), (-54, -35)]
        for i in range(140):        # groves on three sides; the lawn to the north-east stays open
            x, y = -75 + 150 * k.rng.random(), -75 + 150 * k.rng.random()
            if not inside(park, k.pt((x, y, 0))[:2]) or abs(x) < 26 and abs(y) < 26 or -22 < x < 19 and y < -20 or 19 < x < 42 and -14 < y < 24:
                continue
            if any(math.hypot(x - q[0], y - q[1]) < 7.5 for q in near):
                continue
            near.append((x, y))
            k.tree(x, y, ('tipa', 'platano', 'tipa', 'jacaranda')[i % 4], 11 + 5 * k.rng.random())
    k.views += [((35, -55, 7), (4, -14, 6)), ((-60, -50, 30), (0, 0, 3))]


def marc(k, s):
    C, D = 'b7ae9c', 'a89a80'
    with k.at(0, 0, 0, -11.3):
        O = [(-29.5, .5), (-26.4, .5), (-26.4, -32.3), (-12.7, -32.3), (-12.7, -26.4), (26, -26.4), (26, -17), (32.7, -17), (32.7, 5.2), (25.4, 5.2), (25.4, 15.1), (21.6, 15.1), (21.6, 19.3), (-29.5, 19.3)]
        for i, L in k.sides(O):
            n = int(L / 4.5)
            k.facade(L, 0, 6.8, [dict(u=L * (j + .5) / n, z=2.4, w=1.5, h=2.8, frame='3b3a36') for j in range(n)] if n else [], 'plaster', C)
            k.box('plaster', C, -.1, L + .1, -.2, 0, 6.3, 6.8)
        k.flat_roof(O, 6.8, .6, 'plaster', C)
        k.solid(O, 0, 7.4)
        with k.wall((7, 26.9), (-19, 26.9)):      # ten-pillar portico over a full-width stair
            L = 26
            k.box('granite', 'a39b8b', -.5, L + .5, 0, 7.6, 0, 1.3)
            k.solid_box(-.5, L + .5, 0, 7.6, 0, 1.3)
            k.steps(1, L - 1, -3.4, 0, .03, 1.3, 'granite', 'aea594', n=8)
            for x in (0, L):
                k.box('plaster', C, x - 1.4, x + 1.4, 0, 7.6, 1.3, 9.6)
                k.solid_box(x - 1.4, x + 1.4, 0, 7.6, 0, 9.6)
            for j in range(10):
                x = 2.6 + j * (L - 5.2) / 9
                k.box('trav', 'c1b49b', x - .38, x + .38, .3, 1.3, 1.3, 9.6)
                k.solid_box(x - .38, x + .38, .3, 1.3, 1.3, 9.6)
            k.box('plaster', C, -1.4, L + 1.4, 0, 7.6, 9.6, 12.2)
            k.box('plaster', shade(C, 1.05), -1.6, L + 1.6, -.25, 7.6, 12.2, 12.6)
            k.box('plaster', shade(C, .9), 1, L - 1, 5.4, 5.6, 1.3, 9.6, False)
            for j in range(5):
                x = L / 2 + (j - 2) * 4.4
                k.box('metal', '28261f', x - .9, x + .9, 5.32, 5.4, 1.3, 5.6)
            k.text('MUSEO HISTORICO PROVINCIAL', L / 2, 10.45, .95, 'plaster', '7d7564', .12, width=20, bold=True)
            for x in (-4, L + 4):
                k.lamp(x, -3.5, 0, 4.4)
    k.views += [((6, 75, 6), (-1, 15, 5)), ((55, 60, 26), (0, 0, 2))]


def planetario(k, s):
    C = 'e2e0d8'
    n = 24
    R = 20.6
    k.lathe('concrete', 'b9b3a6', [(R + 2.4, 0), (R + 2.4, .25)], 0, 0, 0, 48)
    k.poly('paving', 'aaa396', ngon(48, R + 2.4), .25)
    k.solid(ngon(20, R + 2.4), 0, .25)
    wall = ngon(n, R - 2.4)
    for i, L in k.sides(wall, .25):
        k.facade(L, 0, 4.4, [dict(u=L / 2, z=.2, w=L - .9, h=2.6, kind='shop', pane='lit' if i % 3 == 0 else 'glass', panes=(3, 2))] if i % 6 else [dict(u=L / 2, z=.05, w=2.4, h=2.8, kind='glassdoor', pane='lit')], 'plaster', C)
    k.solid(wall, 0, 6)
    for i in range(n):          # ribs that land as arches around the dome
        a = TAU * i / n
        with k.at(0, 0, .25, math.degrees(a)):
            k.emit('plaster', C, [(R + .6, -.35, 0), (R + .6, .35, 0), (R - .4, .35, 4.6), (R - .4, -.35, 4.6), (R - .3, -.35, 0), (R - .3, .35, 0), (R - 1.6, .35, 4.6), (R - 1.6, -.35, 4.6)], ((0, 1, 2, 3), (5, 4, 7, 6), (4, 0, 3, 7), (1, 5, 6, 2)))
            k.tube('plaster', C, (R - 1, 0, 4.7), (10.2, 0, 9.4), .16, 5)
    k.lathe('plaster', C, [(R - 2.4, 4.4), (R + .3, 4.5), (R + .3, 5.3), (R - 1.4, 5.5)], 0, 0, .25, 48)
    k.lathe('plaster', C, [((R - .8) * math.cos(t * math.pi / 18), 5.4 + 7.4 * math.sin(t * math.pi / 18)) for t in range(10)], 0, 0, .25, 48, 80)
    for i in range(-1, 2):
        with k.at(0, 0, .25, 90 * i):
            k.text('PLANETARIO CIUDAD DE ROSARIO', 0, 4.68, .42, 'metal', '3d4448', .04, y=-R - .3, width=11, flat=True) if i == 0 else None
    # observatory wing to the south-east with its small dome
    k.box('plaster', C, 13, 21.5, -20, -8, 0, 5)
    k.solid_box(13, 21.5, -20, -8, 0, 5)
    k.box('glass', '26343c', 21.5, 21.54, -18.5, -9.5, 1.2, 3.6, False)
    k.lathe('plaster', C, [(3, 0), (3, 2)], 17, -15, 5, 20)
    k.dome(17, -15, 7, 3, 3, 'metal', 'c9cccd', 20)
    k.clear(ngon(16, 25))
    for i in range(10):
        a = TAU * i / 10 + .2
        for d in (0, 2.2):
            if not 5.2 < a < 6.0:
                k.tree(27.5 * math.cos(a + d * .05), 27.5 * math.sin(a + d * .05), 'alamo', 9 + d)
    k.views += [((5, -62, 7), (0, 0, 5)), ((50, 40, 28), (0, 0, 3))]


def anfiteatro(k, s):
    c = (13, 20)
    a0, a1 = 190, 278
    rows = 23
    for i in range(rows):
        r0, r1, z = 19 + i * 1.6, 19 + (i + 1) * 1.6, .3 * (i + 1)
        A, B = arc(*c, r0, a0, a1, 22), arc(*c, r1, a0, a1, 22)
        for t in range(22):
            aisle = t in (7, 14)
            k.quad('concrete', '8f9697' if not aisle else 'b2ab9e', (*A[t], z), (*B[t], z), (*B[t + 1], z), (*A[t + 1], z))
            k.quad('concrete', '7b8284', (*A[t + 1], z - .3), (*A[t], z - .3), (*A[t], z), (*A[t + 1], z))
    A, B = arc(*c, 19, a0, a1, 22), arc(*c, 19 + rows * 1.6, a0, a1, 22)
    H = .3 * rows
    V, Fc = k.hit
    for t in range(22):
        o = len(V)
        V.extend(k.pt(p) for p in ((*A[t], 0), (*B[t], H), (*B[t + 1], H), (*A[t + 1], 0), (*B[t], 0), (*B[t + 1], 0)))
        Fc += [(o, o + 1, o + 2), (o, o + 2, o + 3), (o + 4, o + 2, o + 1), (o + 4, o + 5, o + 2)]
        k.quad('concrete', 'b3ada0', (*B[t], 0), (*B[t + 1], 0), (*B[t + 1], H + 1), (*B[t], H + 1))
        k.quad('concrete', 'b3ada0', (*B[t + 1], H), (*B[t], H), (*B[t], H + 1), (*B[t + 1], H + 1))
    for e, flip in ((0, 1), (22, 0)):
        p = [(*A[e], 0), (*B[e], 0), (*B[e], H + 1), (*A[e], .4)]
        k.emit('concrete', 'b3ada0', p, ((0, 1, 2, 3), (3, 2, 1, 0)))
    k.poly('paving', 'a49d90', ngon(24, 19.3, *c), .05)
    with k.at(18, 27, 0, 234 - 90 - 180):       # stage with the dark steel roof
        k.box('concrete', '9b958a', -11, 11, -8, 8, 0, 1.2)
        k.solid_box(-11, 11, -8, 8, 0, 1.2)
        k.box('concrete', '6d6a64', -11, 11, 7.6, 8, 1.2, 10)
        k.solid_box(-11, 11, 7.6, 8, 1.2, 10)
        for x in (-10.6, 10.6):
            for y in (-7.4, 7.2):
                k.box('metal', '2e3338', x - .3, x + .3, y - .3, y + .3, 1.2, 11)
        k.box('zinc', '39414a', -13, 13, -10, 9, 11, 12.4)
        for i in range(7):
            k.box('metal', '2e3338', -11, 11, -9 + i * 2.6, -8.8 + i * 2.6, 10.6, 11, False)
            k.box('lit', 'fff2d8', -11 + i * 3.6, -10.4 + i * 3.6, -9.2, -8.7, 10.2, 10.6)
    k.clear([(34, -45), (40, -8), (45, 36), (18, 45), (0, 26), (-38, 12), (-42, -10), (-22, -36), (6, -46)])
    k.views += [((60, 70, 30), (5, 0, 3)), ((-30, 60, 40), (10, 5, 2))]


def aduana(k, s):
    C = 'c8bca2'
    O, I1, I2 = s.ring('r2637809.0'), s.ring('r2637809.1'), s.ring('r2637809.2')
    bays = {i: (0 if math.dist(O[i], O[(i + 1) % len(O)]) < 6 else max(1, round(math.dist(O[i], O[(i + 1) % len(O)]) / 4.0))) for i in range(len(O))}
    zt = k.palace(O, [F(5.6, 1.7, 3.9, .6, arch=1, rust=True, trim=.2), F(4.8, 1.5, 3.1, .7, trim=.2, hood='flat', sill=True, pil='ionic', pilw=.5), F(4.4, 1.4, 2.6, .8, trim=.18, arch=.5, sill=True)], bays, col=C, roof='none', crownh=1.1, crownout=1.0, solid=False)
    courts(k, O, [I1, I2], zt, 5.5, 3.4, 'slate', '5b636b', shade(C, .95))
    for i, L in k.sides(O, zt):        # dormers
        if L > 9:
            for j in range(int(L / 5)):
                u = 5 * j + 3.5
                if u < L - 1.5:
                    k.box('plaster', C, u - .7, u + .7, .9, 2.6, 0, 2.2)
                    k.box('glass', '2a343a', u - .45, u + .45, .86, .9, .5, 1.8, False)
                    k.pediment(u - .7, u + .7, 2.2, .6, -.9, 'plaster', C, 2.6, 0)
    a = math.degrees(math.atan2(O[13][1] - O[12][1], O[13][0] - O[12][0]))
    for q in ((37, -29.5), (-31, 9.5), (-13.5, 36.5), (31, -14)):
        pass
    corners = [mid(O[i], O[(i + 1) % len(O)]) for i in range(len(O)) if 9 < math.dist(O[i], O[(i + 1) % len(O)]) < 13.2]
    for m in corners:
        d = math.hypot(*m) or 1
        with k.at(m[0] * (1 - 5.6 / d), m[1] * (1 - 5.6 / d), zt, 41.5):
            r = rect(-4.6, -4.6, 4.6, 4.6)
            k.prism('plaster', C, r, -.4, 1.2)
            k.mansard(r, 1.2, 5.2, 2.8, 'slate', '565e66')
    k.solid(O, 0, zt)
    k.views += [((-60, 85, 8), (-20, 30, 9)), ((90, 60, 50), (0, 0, 5))]


def fluvial(k, s):
    C = 'd9d5c9'
    with k.at(0, 0, 0, -61.3):
        u0, u1, v0, v1 = -22.1, 42.3, -8.9, 9.6
        for a, b in (((u0, v0), (u1, v0)), ((u1, v1), (u0, v1))):
            L = math.dist(a, b)
            with k.wall(a, b):
                n = round(L / 4)
                k.facade(L, 0, 5, [dict(u=L * (j + .5) / n, z=.3, w=3.2, h=3.8, kind='shop', pane='lit' if j % 2 else 'glass', panes=(3, 2)) for j in range(n)], 'plaster', C)
                for j in range(n + 1):
                    k.box('plaster', C, L * j / n - .25, L * j / n + .25, -.5, 0, 0, 5)
        m = (v0 + v1) / 2
        half = (v1 - v0) / 2 + .7
        P = [(m - half * math.cos(math.pi * i / 16), 5 + 5.4 * math.sin(math.pi * i / 16)) for i in range(17)]
        for (a, z0), (b, z1) in zip(P, P[1:]):
            k.quad('zinc', 'dcdedb', (u0 - 1, a, z0), (u1 + 1, a, z0), (u1 + 1, b, z1), (u0 - 1, b, z1))
            k.quad('zinc', '9b9d9a', (u1 + 1, a, z0 - .1), (u0 - 1, a, z0 - .1), (u0 - 1, b, z1 - .1), (u1 + 1, b, z1 - .1))
        for x, sgn in ((u0, -1), (u1, 1)):
            pts = [(x, a, z) for a, z in P]
            k.emit('lit', '4c6470', pts, (tuple(range(17)) if sgn < 0 else tuple(range(16, -1, -1)),))
            for i in range(1, 8):
                a = m - half + 2 * half * i / 8
                k.box('metal', 'd9d9d4', x + sgn * .1 - .05, x + sgn * .1 + .05, a - .05, a + .05, 5, 5 + 5.4 * math.sqrt(max(0, 1 - ((a - m) / half) ** 2)))
        for x0, x1, y0, y1 in ((-49.5, u0, -11, 10.3), (u1, 49.2, -11.3, 11.8)):
            r = rect(x0, y0, x1, y1)
            for i, L in k.sides(r):
                n = max(1, round(L / 4.5))
                k.facade(L, 0, 5.4, [dict(u=L * (j + .5) / n, z=.6, w=2.4, h=3.2, kind='shop') for j in range(n)], 'plaster', C)
            k.flat_roof(r, 5.4, .8, 'plaster', C)
            k.solid(r, 0, 6)
        k.solid_box(u0, u1, v0, v1, 0, 9)
        with k.wall((-49.5, 10.3), (-49.5, -11)):
            k.text('ESTACION FLUVIAL', 10.6, 4.6, .6, 'metal', '2f4a66', .06, width=9)
        for i in range(6):
            k.lamp(-44 + i * 17, 16, 0, 4.6, 3)
    k.views += [((-60, -20, 9), (0, 0, 4)), ((80, 50, 36), (10, -10, 0))]


def tower(k, ring, z0, z1, floor=3.1, col='e2e2de', glass='3a4c56', step=2.9, fill=.66, slab='d4d4cf', balconies=(), out=1.3, sill=.8, cap=True, blank=(), lit=.16, mat='plaster'):
    """High-rise: one wall per side with a pane per room, slabs and glass-fronted balconies."""
    ring = ccw(ring)
    n = int((z1 - z0) / floor)
    for i, L in k.sides(ring, z0):
        k.quad(mat, col, (0, 0, 0), (L, 0, 0), (L, 0, z1 - z0), (0, 0, z1 - z0))
        if i in blank or L < 1.6:
            continue
        m = max(1, round(L / step))
        p = L / m
        for f in range(n):
            z = f * floor
            for j in range(m):
                a, b = p * j + p * (1 - fill) / 2, p * (j + 1) - p * (1 - fill) / 2
                pane = 'lit' if k.rng.random() < lit else 'glass'
                k.quad(pane, glass, (a, -.03, z + sill), (b, -.03, z + sill), (b, -.03, z + floor - .4), (a, -.03, z + floor - .4))
            if i in balconies and f > 0:
                k.box('plaster', slab, .5, L - .5, -out, 0, z - .16, z)
                k.quad('glass', '9fb4bd', (.5, -out, z), (L - .5, -out, z), (L - .5, -out, z + 1), (.5, -out, z + 1))
                k.quad('glass', '9fb4bd', (L - .5, -out + .02, z), (.5, -out + .02, z), (.5, -out + .02, z + 1), (L - .5, -out + .02, z + 1))
            else:
                k.quad('plaster', slab, (0, -.05, z - .12), (L, -.05, z - .12), (L, -.05, z + .12), (0, -.05, z + .12))
    if cap:
        k.flat_roof(ring, z1, 1.4, 'plaster', col)
    k.solid(ring, z0, z1)


def puertonorte(k, s):
    W = 'e4e4e0'
    # Dolfines Guarani: slab and rounded prow each, capped by a drum and a shallow dome
    for u, sl, h in (('w477326295', 'w477326297', 136.5), ('w240023970', 'w186906018', 100)):
        R, S = s.ring(u), s.ring(sl)
        tower(k, R, 0, h, 3.05, W, step=3.0, balconies=tuple(i for i in range(len(R)) if 2.5 < math.dist(R[i], R[(i + 1) % len(R)]) < 5.5), out=1.0, cap=True)
        tower(k, S, 0, h - 21, 3.05, W, step=3.2, balconies=(0, 2), out=1.2)
        cx, cy = (sum(p[j] for p in R) / len(R) for j in (0, 1))
        k.lathe('plaster', W, [(8.4, 0), (8.4, 3.2), (9.0, 3.4), (9.0, 4.0), (8.2, 4.1)], cx, cy, h, 32)
        k.dome(cx, cy, h + 4, 8.2, 3.4, 'plaster', 'cfd3d3', 32, 16, 'b9bdbd')
        k.lathe('metal', '9a9ea0', [(.2, 0), (.04, 7)], cx, cy, h + 7.3, 6)
        k.box('lit', 'ff4030', cx - .15, cx + .15, cy - .15, cy + .15, h + 14.3, h + 14.6)
    # Maui I and II, 140 m
    for w in ('w352343450', 'w472442457'):
        R = s.ring(w)
        tower(k, R, 0, 137, 3.05, 'dcdedd', step=3.3, balconies=(0, 2), out=1.3, lit=.14)
        q = offset(R, -4)
        k.prism('plaster', 'cfd1d0', q, 137, 141)
        for i, L in k.sides(R):
            for j in range(4):
                x = L * j / 3
                k.box('plaster', 'cfd1d0', x - .45, x + .45, -.4, 0, 0, 138.6)
    # Nordlink: dark tower and the green glass wedge with its raised blue roof edge
    T = s.ring('w273336011')
    tower(k, T, 0, 86, 3.7, '2b3134', '33434a', step=2.4, fill=.88, slab='4a4f50', sill=.35, lit=.2, mat='metal')
    k.prism('plaster', '4a4f50', offset(T, -8), 86, 91)
    N = s.ring('w273336010')
    k.prism('brick', '8c6a55', N, 0, 5, top=False)
    for i, L in k.sides(N):
        k.box('lit', '3b4a50', .8, L - .8, -.05, 0, .6, 4.2, False)
    for f in range(8):
        r = offset(N, .35 * (f % 2))
        k.prism('glass', '3f6a5e', offset(N, -.3), 5 + f * 3.7, 8.4 + f * 3.7, top=False)
        k.sweep('metal', '5b4038', N, [(-.3, 0), (.9, 0), (.9, .3), (-.3, .3)], 8.4 + f * 3.7)
        for i, L in k.sides(N, 5 + f * 3.7):
            for j in range(int(L / 7)):
                if k.rng.random() < .45:
                    k.quad('lit', '4b7a6c', (j * 7 + 1, .26, .6), (j * 7 + 5, .26, .6), (j * 7 + 5, .26, 3), (j * 7 + 1, .26, 3))
    k.solid(N, 0, 35)
    top = [35 + (4.5 if p[0] > -160 else 0) + (3 if p[1] > 60 else 0) for p in N]
    k.emit('metal', 'b8bcbf', [(*p, z) for p, z in zip(offset(N, 1.2), top)], (tuple(range(len(N))),))
    k.emit('metal', '3f5fd0', [(*p, z - .5) for p, z in zip(offset(N, 1.2), top)], (tuple(range(len(N) - 1, -1, -1)),))
    # Embarcadero, 112 m
    E = s.ring('w273336045')
    tower(k, E, 0, 106, 3.05, 'cfc3b2', step=2.8, slab='bfb2a0', balconies=(1, 3), out=1.1)
    k.prism('plaster', 'cfc3b2', offset(E, -1.5), 106, 112)
    for i, L in k.sides(offset(E, -1.5), 0):
        k.box('lit', 'f4efe2', 1.5, L - 1.5, -.04, 0, 109, 110, False)
    # gardens of the Dolfines with their pools, brick forecourts, and the wooded field to the south
    k.poly('grass', '6f8242', [(-70, -150), (0, -166), (70, -165), (130, -118), (230, -164), (262, -140), (190, -58), (124, -17), (86, 12), (20, 50), (-50, 92), (-70, 92)], .05)
    for w in ('w477326295', 'w477326297', 'w240023970', 'w186906018', 'w352343450', 'w472442457', 'w273336045', 'w273336011', 'w273336010'):
        k.poly('paving', 'a8705a', offset(ccw(s.ring(w)), 5), .07)
    for x, y, a in ((-24, 22, -37), (72, -19, -30)):
        with k.at(x, y, 0, a):
            k.poly('granite', 'd8d2c4', rect(-9, -5.5, 9, 5.5), .08)
            k.poly('water', '4fa3c7', rect(-7, -3.5, 7, 3.5), .13)
            k.sweep('granite', 'd8d2c4', rect(-7, -3.5, 7, 3.5), [(0, 0), (.4, 0), (.4, .12), (0, .12)], .09)
    for i in range(34):
        x, y = -56 + k.rng.random() * 126, -136 + k.rng.random() * 74
        k.tree(x, y, ('tipa', 'platano', 'alamo', 'tipa')[i % 4], 9 + k.rng.random() * 6)
    # podiums, palms and lamps along the waterfront
    for i in range(16):
        k.tree(-66 + i * 9.5 * .93, -24 - i * 1.4 if i < 9 else -46, 'palm', 8.5)
    k.views += [((60, -190, 40), (-20, 0, 65)), ((-260, -110, 30), (-190, 50, 45)), ((330, -260, 60), (180, -90, 65))]


def aqualina(k, s):
    R = s.ring('w188671790')
    tower(k, R, 6, 119, 2.95, 'd9d7d0', '465a66', step=2.6, fill=.8, balconies=(0, 2, 3), out=1.5, lit=.2)
    k.prism('granite', '6c665d', offset(ccw(R), .4), 0, 6)
    for i, L in k.sides(offset(ccw(R), .4)):
        k.box('lit', '2f3d44', .8, L - .8, -.05, 0, .3, 4.6, False)
    k.solid(R, 0, 6)
    k.prism('glass', '4d626e', offset(ccw(R), -2.5), 119, 124)
    k.prism('plaster', 'd9d7d0', offset(ccw(R), -2.2), 124, 125.4)
    k.lathe('metal', '9a9ea0', [(.15, 0), (.03, 6)], 0, 0, 125, 6)
    look(k, R, 3, 110, 130)


def vasallo(k, s):
    C, G = 'd8cfbb', '4f7a68'
    R = s.ring('w1420012213')
    zt = k.palace(R, [F(1.2, .4, .3, .4, col='a39a88'), F(4.8, 1.4, 3.2, .6, arch=1, trim=.2, rust=True, sill=True), F(4.6, 1.4, 3.0, .5, trim=.2, hood='seg', balc=('iron', 2, .8))], 4.4, col=C, roof='none', crownh=.9, crownout=.9)
    k.balustrade(offset(R, -.2), zt + .02, .9, 'plaster', C, closed=True)
    k.mansard(offset(R, -1.2), zt, 4.2, 2.2, 'slate', '4e565d')
    # modern chamber behind the mansion
    M = s.ring('w1420012214')
    for i, L in k.sides(M):
        k.facade(L, 0, 8.4, [dict(u=L / 2, z=.4, w=L - 2, h=6.6, kind='shop', panes=(8, 4))] if L > 16 else [], 'plaster', 'd9d5cc')
    k.poly('tile', 'a24a34', M, 8.4)
    k.solid(M, 0, 8.4)
    c = (9.5, 11.8)
    T = ngon(12, 2.7, *c)
    z = k.palace(T, [F(1.2, .1, .1, .4), F(4.8, .8, 3.0, .6, arch=1, trim=.12), F(4.6, .8, 2.8, .5, arch=1, trim=.12), F(3.4, .7, 2.1, .6, arch=1, trim=.1)], {'step': 1.3}, col=C, crownh=.6, crownout=.6, parapet=.1)
    k.dome(*c, z, 2.7, 3.0, 'metal', G, 20, 10, '3f6555')
    k.lathe('metal', G, [(.5, 0), (.4, .9), (.6, 1.0), (.2, 1.6), (0, 3)], *c, z + 2.9, 10)
    look(k, R, 2, 14, 32)


def beds(k, s, ring, stone, stone2=None):
    """Paved square with its surveyed lawns."""
    k.poly('paving', stone, ring, .05)
    k.floor(ring)
    for b in s.data['beds']:
        r = ccw([tuple(p) for p in b['ring']])
        c = (sum(p[0] for p in r) / len(r), sum(p[1] for p in r) / len(r))
        if b['kind'] in ('grass', 'wood') and inside(ring, c):
            k.poly('grass', '5f7f3c', r, .09)
            if b['kind'] == 'grass':
                k.sweep('granite', 'a49c8d', r, [(-.02, 0), (.14, 0), (.14, .16), (-.02, .16)], .03)


def inside(r, p):
    c = False
    for i in range(len(r)):
        (a, b), (d, e) = r[i], r[i - 1]
        if (b > p[1]) != (e > p[1]) and p[0] < (d - a) * (p[1] - b) / (e - b) + a:
            c = not c
    return c


def bench(k, x, y, yaw):
    with k.at(x, y, .05, yaw):
        for z, y0 in ((.42, -.22), (.42, 0), (.62, .22), (.82, .25)):
            k.box('wood', '6b4a2e', -.9, .9, y0 - .08, y0 + .08 if z < .5 else y0 - .03, z - .03 if z < .5 else z - .08, z + .02 if z < .5 else z + .08)
        for x0 in (-.75, .75):
            k.box('metal', '1d2422', x0 - .04, x0 + .04, -.28, .28, 0, .4)
            k.box('metal', '1d2422', x0 - .04, x0 + .04, .24, .3, .4, .95)


def plaza25(k, s):
    """Monument to Independence (column with Liberty) at the centre, planes around, two round fountains."""
    O = [(42.4, 26.05), (24.4, -48.7), (-31.4, -36.7), (-80.5, -26.2), (-55.3, 52.8), (-41.4, 48.8)]
    O = [(-80.0, -25.6), (24.0, -48.2), (32.3, -11.5), (41.5, 26), (-41.4, 48.6), (-55, 52.4)]
    ring = ccw(O)
    beds(k, s, ring, 'b9ad97')
    cx, cy = -20, 2
    M, G = 'e0dace', '9b948a'
    for i, r in enumerate((6.4, 5.8, 5.2)):
        k.prism('granite', shade(G, 1 + .05 * i), ngon(32, r, cx, cy), .05, .25 + i * .18)
        k.solid(ngon(16, r, cx, cy), 0, .25 + i * .18)
    k.prism('marble', M, ngon(4, 3.6, cx, cy, math.pi / 4), .6, 3.6)
    k.solid(ngon(4, 3.6, cx, cy, math.pi / 4), 0, 4)
    k.sweep('marble', M, ngon(4, 3.6, cx, cy, math.pi / 4), [(0, 0), (.3, .1), (.3, .4), (0, .5)], 3.3)
    k.prism('marble', M, ngon(4, 2.4, cx, cy, math.pi / 4), 3.8, 5.6)
    for i in range(4):          # Belgrano, San Martin, Rivadavia and Moreno on the corners
        a = TAU * i / 4 + math.pi / 4
        x, y = cx + 4.4 * math.cos(a), cy + 4.4 * math.sin(a)
        k.box('marble', M, x - .7, x + .7, y - .7, y + .7, .6, 2.2)
        k.person(x, y, 2.2, 2.4, math.degrees(a) + 90, 'stand', 'marble', 'e9e5da')
    k.column(cx, cy, 5.6, 9.6, .75, 'corinth', 'marble', M, 24)
    k.lathe('marble', M, [(.7, 0), (.8, .5), (.4, .7)], cx, cy, 15.2, 14)
    k.person(cx, cy, 15.8, 3.6, -90, 'raise', 'marble', 'e9e5da')
    for b in s.data['beds']:
        if b['kind'] == 'water':
            r = ccw([tuple(p) for p in b['ring']])
            x, y = (sum(p[j] for p in r) / len(r) for j in (0, 1))
            if inside(ring, (x, y)) and math.hypot(x - cx, y - cy) > 8:
                fountain(k, x, y, 3.2)
    n = len(ring)
    for i in range(n):           # planes in a double row along the edge
        a, b = ring[i], ring[(i + 1) % n]
        L = math.dist(a, b)
        for j in range(int(L / 8.5)):
            p = mid(a, b, (j + .5) / int(L / 8.5))
            d = math.hypot(cx - p[0], cy - p[1])
            t = 4.2 / d
            k.tree(p[0] + (cx - p[0]) * t, p[1] + (cy - p[1]) * t, 'platano', 14 + (i * 3 + j) % 4)
    for i in range(12):
        a = TAU * i / 12
        k.lamp(cx + 13.5 * math.cos(a), cy + 13.5 * math.sin(a), .05, 4.6, 1 if i % 3 else 3)
        if i % 2:
            bench(k, cx + 11.4 * math.cos(a + .2), cy + 11.4 * math.sin(a + .2), math.degrees(a + .2) - 90)
    for p in ((-52, 20), (-60, -14), (6, 22), (2, -30)):
        k.tree(*p, 'palm', 13)
    k.views += [((-20, -34, 5), (-20, 2, 8)), ((30, -70, 45), (-20, 2, 0))]


def fountain(k, x, y, r, statue=True):
    k.lathe('granite', 'a59d8e', [(r + .3, 0), (r + .3, .5), (r, .55), (r, .1)], x, y, .05, 28)
    k.solid(ngon(12, r + .3, x, y), 0, .6)
    k.poly('water', '3f5a58', ngon(28, r, x, y), .42)
    k.lathe('marble', 'd9d2c2', [(.6, 0), (.35, .5), (.3, 1.2), (1.3, 1.6), (1.35, 1.72), (.2, 1.65), (.18, 2.3)], x, y, .3, 16)
    if statue:
        k.person(x, y, 2.5, 1.5, 0, 'robe', 'bronze', '4d5f52')
    for i in range(6):
        a = TAU * i / 6
        k.tube('foam', 'f2f7f8', (x + 1.3 * math.cos(a), y + 1.3 * math.sin(a), 1.95), (x + 1.9 * math.cos(a), y + 1.9 * math.sin(a), .45), .05, 4)


def pringles(k, s):
    O = ccw([(63.5, -7.0), (0, 7.8), (-61.0, 22.2), (-51.7, 67.4), (9.7, 54.6), (73.6, 41.4)])
    beds(k, s, O, 'b5aa96')
    c = (6, 31)
    fountain(k, *c, 4.4)
    for u in range(-52, 66, 8):
        for v, sp in ((14.5, 'platano'), (47, 'platano')):
            x = u + (v - 14) * -.0 + 4
            y = v + (6 - u) * .235 - 6
            if inside(offset(O, -1.5), (x, y)) and math.dist((x, y), c) > 9:
                k.tree(x, y, sp, 14 + u % 3)
    for d in (-34, -22, 26, 38, 50):
        p = (c[0] + d, c[1] - d * .235)
        k.tree(p[0], p[1] + 3, 'palm', 13.5 + d % 3)
    k.box('granite', 'a49c8d', -28, -25.6, 36.4, 38.8, .05, 2.2)
    k.person(-26.8, 37.6, 2.2, 2.6, 0, 'stand', 'bronze', '4d5f52')
    k.solid_box(-28, -25.6, 36.4, 38.8, 0, 4)
    for i in range(10):
        a = TAU * i / 10
        p = (c[0] + 9 * math.cos(a), c[1] + 8 * math.sin(a))
        k.lamp(*p, .05, 4.4) if i % 2 else bench(k, *p, math.degrees(a) - 90)
    k.views += [((6, -26, 6), (6, 31, 3)), ((-60, -30, 40), (6, 31, 0))]


def plazasanmartin(k, s):
    O = offset(s.ring('w456875615'), -.6)
    beds(k, s, O, 'b3a998')
    c = (-1.4, -1.1)
    k.prism('paving', '9d5a44', ngon(32, 11.6, *c), .05, .08)
    k.prism('grass', '5f7f3c', ngon(32, 10.6, *c), .05, .1)
    k.railing(ngon(32, 10.6, *c), .08, 1.1, closed=True, step=.2)
    for i, r in enumerate((4.6, 4.0, 3.4)):
        k.prism('granite', 'a7a097', ngon(4, r * 1.35, *c, math.pi / 4), .05, .5 + i * .35)
    G = 'aaa49b'
    with k.at(*c, 0, 0):
        k.box('granite', G, -1.9, 1.9, -2.7, 2.7, 1.2, 3.0)
        k.loft('granite', G, rect(-1.5, -2.3, 1.5, 2.3), 3.0, rect(-1.2, -2.0, 1.2, 2.0), 6.0)
        k.box('granite', G, -1.5, 1.5, -2.3, 2.3, 6.0, 6.5)
        k.box('bronze', '4d6a5b', -1.55, 1.55, -1.2, 1.2, 3.6, 5.2)
        k.solid_box(-3.2, 3.2, -3.4, 3.4, 0, 6.5)
        k.horseman(0, 0, 6.5, 4.6, 0, 'bronze', '4d6a5b')
        k.tube('bronze', '4d6a5b', (-.4, -1.6, 9), (-1.8, -3.0, 13), .05)
    r = offset(O, -5)
    for i in range(len(r)):
        a, b = r[i], r[(i + 1) % len(r)]
        L = math.dist(a, b)
        m = int(L / 9)
        for j in range(m):
            k.tree(*mid(a, b, (j + .5) / m), 'platano', 14.5 + (i + j) % 4)
    for i in range(12):
        a = TAU * i / 12 + .13
        k.lamp(c[0] + 17.5 * math.cos(a), c[1] + 17.5 * math.sin(a), .05, 4.8, 3 if i % 3 == 0 else 1)
        if i % 2:
            bench(k, c[0] + 15 * math.cos(a), c[1] + 15 * math.sin(a), math.degrees(a) - 90)
            k.tree(c[0] + 28 * math.cos(a), c[1] + 28 * math.sin(a), 'palm', 12.5 + i % 3)
    for b in s.data['beds']:
        q = ccw([tuple(p) for p in b['ring']])
        x, y = (sum(p[j] for p in q) / len(q) for j in (0, 1))
        if b['kind'] == 'grass' and area(q) > 300 and inside(q, (x, y)):
            k.tree(x, y, 'jacaranda' if x > 0 else 'tipa', 11)
    k.views += [((-1, -42, 5), (-1, -1, 5)), ((70, -90, 60), (0, 0, 0))]


def ribbon(k, mat, col, line, a, b, z, close=False):
    A, B = offset(line, a, False), offset(line, b, False)
    for i in range(len(line) - 1):
        k.quad(mat, col, (*A[i], z), (*A[i + 1], z), (*B[i + 1], z), (*B[i], z))


def walk(line, step, start):
    """Points every `step` metres along a line, with the heading."""
    out, left = [], start
    for a, b in zip(line, line[1:]):
        L = math.dist(a, b)
        while left < L:
            out.append((*mid(a, b, left / L), math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))))
            left += step
        left -= L
    return out


def orono(k, s):
    """Central promenade: tiled walk between lawns with two rows of Phoenix palms, lanterns and benches."""
    W = 4.7
    for line in s.data['strips']:
        line = [tuple(p) for p in line]
        edge = offset(line, W, False) + offset(line, -W, False)[::-1]
        k.floor(edge)
        z = .15
        for a, b in ((W, 1.75), (-1.75, -W)):
            ribbon(k, 'grass', '5f7f3c', line, a, b, z + .02)
        ribbon(k, 'paving', 'b9b7b2', line, 1.75, -1.75, z + .03)
        for a, b in ((1.75, 1.35), (-1.35, -1.75)):
            ribbon(k, 'paving', '5d5f61', line, a, b, z + .036)
        o = edge if area(edge) > 0 else edge[::-1]
        k.sweep('concrete', 'b3aca0', o, [(.0, -.15), (.12, -.15), (.12, .02), (-.12, .02)], z)
        with k.detail():       # stepped dark lozenges of the tiled walk
            for x, y, h in walk(line, 2.4, 1.2):
                with k.at(x, y, z + .038, h):
                    for q, w in ((-2, .2), (-1, .6), (0, 1.0), (1, .6), (2, .2)):
                        k.box('paving', '6a6c6e', q * .2 - .1, q * .2 + .1, -w, w, 0, .002, False)
        for i, (x, y, h) in enumerate(walk(line, 9.5, 4)):
            a = math.radians(h + 90)
            for sgn in (-1, 1):
                k.tree(x + math.cos(a) * 3.2 * sgn, y + math.sin(a) * 3.2 * sgn, 'palm', 12.5 + (i * 5 + sgn) % 4)
        for i, (x, y, h) in enumerate(walk(line, 19, 8.7)):
            a = math.radians(h + 90)
            sgn = 1 if i % 2 else -1
            k.lamp(x + math.cos(a) * 2.3 * sgn, y + math.sin(a) * 2.3 * sgn, z, 4.6)
            bench(k, x - math.cos(a) * 2.3 * sgn, y - math.sin(a) * 2.3 * sgn, h + (0 if sgn > 0 else 180))
    n = s.data['strips'][0]
    m = n[len(n) // 2]
    for line in s.data['strips']:       # plane trees along both sidewalks
        line = [tuple(p) for p in line]
        for i, (x, y, h) in enumerate(walk(line, 10, 4)):
            a = math.radians(h + 90)
            for sgn in (-1, 1):
                k.tree(x + math.cos(a) * 16.6 * sgn, y + math.sin(a) * 16.6 * sgn, 'platano', 11 + (i * 7 + sgn) % 4)
    k.views += [((n[0][0] * 1.02, n[0][1] * 1.02, 2.4), (m[0], m[1], 2)), ((m[0] - 40, m[1] - 40, 34), (m[0], m[1], 0))]


def cordoba(k, s):
    """Pedestrian street from wall to wall: grey slabs, two dark bands, double lanterns, benches and young trees."""
    W = 5.6
    for line in s.data['strips']:
        line = [tuple(p) for p in line]
        k.floor(offset(line, W, False) + offset(line, -W, False)[::-1])
        ribbon(k, 'paving', 'a8a49c', line, W + 1.6, -W - 1.6, .1)
        for a in (2.9, -2.4):
            ribbon(k, 'paving', '55565a', line, a, a - .5, .104)
        with k.detail():
            for x, y, h in walk(line, 6, 3):
                with k.at(x, y, .104, h):
                    k.box('paving', '6c6c6e', -.2, .2, -2.4, 2.4, 0, .002, False)
        for i, (x, y, h) in enumerate(walk(line, 14, 6)):
            a = math.radians(h + 90)
            sgn = 1 if i % 2 else -1
            p = lambda d: (x + math.cos(a) * d, y + math.sin(a) * d)
            k.lamp(*p(2.65 * sgn), .1, 4.6, 2)
            q = p(-2.65 * sgn)
            if i % 3:
                k.lathe('granite', '8f887c', [(.7, 0), (.75, .45), (.6, .5), (.55, .4), (0, .4)], *q, .1, 12)
                k.solid(ngon(6, .7, *q), 0, .6)
                k.tree(*q, 'jacaranda' if i % 2 else 'platano', 6.5 + i % 2)
            else:
                bench(k, *q, h)
    n = s.data['strips'][0]
    m = n[len(n) // 2]
    k.views += [((n[0][0], n[0][1], 2), (m[0], m[1], 2)), ((m[0] - 20, m[1] - 25, 18), (m[0], m[1], 0))]


MODELS = {f.__name__: f for f in (derecho, gobernacion, terminal, patio, norte, central, macro, espana, castagnino, marc, planetario, anfiteatro, aduana, fluvial, puertonorte, aqualina, vasallo, plaza25, pringles, plazasanmartin, orono, cordoba)}
MODELS['sanmartinpeatonal'] = cordoba
