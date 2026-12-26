"""Original tattoo art drawn from code: greyscale ink density, 0 = bare skin, 1 = solid black."""
import math

import numpy as np
from PIL import Image, ImageDraw, ImageFilter


def fbm(w, h, cells, seed, octaves=5):
    rng = np.random.default_rng(seed)
    out, amp, total = np.zeros((h, w)), 1.0, 0.0
    for o in range(octaves):
        n = max(2, int(cells * 2 ** o))
        grid = Image.fromarray((rng.random((max(2, int(n * h / w)), n)) * 255).astype('uint8'))
        out += amp * np.asarray(grid.resize((w, h), Image.BICUBIC), dtype=float) / 255
        total += amp
        amp *= 0.55
    out /= total
    return (out - out.min()) / (out.max() - out.min())


class Sheet:
    """Canvas in unit coordinates (x across, y down, both 0..1 of the width / height)."""

    def __init__(self, w, h, ink=0.0):
        self.w, self.h = w, h
        self.im = Image.new('L', (w, h), int(ink * 255))
        self.d = ImageDraw.Draw(self.im)

    def p(self, pts):
        return [(x * self.w, y * self.h) for x, y in pts]

    def poly(self, pts, ink):
        self.d.polygon(self.p(pts), fill=int(ink * 255))

    def line(self, pts, ink, width):
        self.d.line(self.p(pts), fill=int(ink * 255), width=max(1, int(width * self.w)), joint='curve')

    def oval(self, cx, cy, rx, ry, ink):
        """Radii in units of the width."""
        x, y = cx * self.w, cy * self.h
        self.d.ellipse([x - rx * self.w, y - ry * self.w, x + rx * self.w, y + ry * self.w], fill=int(ink * 255))

    def soft(self, r):
        self.im = self.im.filter(ImageFilter.GaussianBlur(r * self.w))
        self.d = ImageDraw.Draw(self.im)
        return self

    def array(self):
        return np.asarray(self.im, dtype=float) / 255


def curve(points, n=24):
    """Catmull-Rom through the points."""
    p = [points[0], *points, points[-1]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = (np.array(q, float) for q in p[i - 1:i + 3])
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(tuple(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)))
    return [*out, tuple(points[-1])]


def bolt(sheet, a, b, ink, width, rng, depth=5, branch=0.35):
    pts = [np.array(a, float), np.array(b, float)]
    spread = 0.16
    for _ in range(depth):
        new = [pts[0]]
        for p, q in zip(pts, pts[1:]):
            d = q - p
            new += [(p + q) / 2 + np.array([-d[1], d[0]]) * rng.normal(0, spread * 1.6), q]
        pts = new
    sheet.line([tuple(p) for p in pts], ink, width)
    if depth > 2:
        for p in pts[2:-2]:
            if rng.random() < branch * 0.35:
                end = p + (np.array(b) - np.array(a)) * rng.uniform(0.15, 0.35) + rng.normal(0, 0.09, 2)
                bolt(sheet, p, end, ink, width * 0.5, rng, depth - 2, branch)


def swirl(sheet, cx, cy, r, turns, ink, width, flip=1, start=0.0):
    k = sheet.w / sheet.h
    pts = []
    for t in np.linspace(0, 1, 60):
        a = start + flip * t * turns * 2 * math.pi
        rr = r * (1 - t * 0.88)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a) * k))
    sheet.line(pts, ink, width)


def skull(s, cx, cy, r):
    """Skull with an armoured mask under a horned samurai helmet."""
    k = s.w / s.h

    def q(pts):
        return [(cx + x * r, cy + y * r * k) for x, y in pts]

    for side in (-1, 1):  # neck guard lames
        for i in range(5):
            s.poly(q([(side * 0.75, -0.25 + i * 0.27), (side * (1.35 + i * 0.09), -0.05 + i * 0.29), (side * (1.38 + i * 0.09), 0.17 + i * 0.29), (side * 0.72, 0.0 + i * 0.27)]), 0.92 if i % 2 else 0.7)
            s.line(q([(side * 0.75, -0.25 + i * 0.27), (side * (1.35 + i * 0.09), -0.05 + i * 0.29)]), 0.25, 0.006)
    s.oval(cx, cy + 0.05 * r * k, 0.86 * r, 0.95 * r, 0.12)
    s.poly(q([(-0.6, 0.55), (0.6, 0.55), (0.46, 1.32), (0.2, 1.5), (-0.2, 1.5), (-0.46, 1.32)]), 0.18)
    for side in (-1, 1):
        s.poly(q([(side * 0.12, 0.12), (side * 0.3, -0.12), (side * 0.66, -0.06), (side * 0.7, 0.26), (side * 0.42, 0.42), (side * 0.18, 0.34)]), 1)
        s.poly(q([(side * 0.86, 0.3), (side * 0.6, 0.62), (side * 0.52, 0.98), (side * 0.72, 0.8)]), 0.75)
    s.poly(q([(0, 0.36), (-0.16, 0.68), (-0.03, 0.62), (0, 0.72), (0.03, 0.62), (0.16, 0.68)]), 1)
    s.poly(q([(-0.5, 0.84), (0.5, 0.84), (0.44, 1.18), (-0.44, 1.18)]), 0.95)
    for row, (y0, y1) in enumerate([(0.85, 0.99), (1.02, 1.16)]):
        for i in range(8):
            x = -0.43 + i * 0.123
            s.poly(q([(x + 0.012, y0), (x + 0.1, y0), (x + 0.092, y1), (x + 0.02, y1)]), 0.05)
    s.poly(q([(-1.02, -0.18), (-0.96, -0.72), (-0.6, -1.18), (0, -1.36), (0.6, -1.18), (0.96, -0.72), (1.02, -0.18), (0.55, -0.32), (0, -0.38), (-0.55, -0.32)]), 0.88)
    for i in range(-4, 5):
        s.line(q([(i * 0.2, -0.36), (i * 0.13, -1.0), (0, -1.34)]), 0.3, 0.007)
    s.poly(q([(-1.12, -0.2), (0, -0.46), (1.12, -0.2), (1.0, -0.02), (0, -0.28), (-1.0, -0.02)]), 0.62)
    s.oval(cx, cy - 0.62 * r * k, 0.2 * r, 0.2 * r, 0.1)
    s.oval(cx, cy - 0.62 * r * k, 0.12 * r, 0.12 * r, 0.9)
    for side in (-1, 1):  # horns
        outer = curve([(side * 0.25, -0.62), (side * 0.95, -1.0), (side * 1.4, -1.7), (side * 1.25, -2.35)])
        inner = curve([(side * 1.25, -2.35), (side * 1.12, -1.75), (side * 0.72, -1.25), (side * 0.2, -0.82)])
        s.poly(q(outer + inner), 0.95)
        s.line(q(curve([(side * 0.5, -0.82), (side * 1.0, -1.25), (side * 1.24, -1.8)])), 0.3, 0.008)


def dragon(s, path, width, head_scale=1.0):
    """Scaled body along a curve, spines on its outer side and a horned head at the start."""
    k = s.w / s.h
    pts = np.array(curve(path, 40))
    metric = pts * [1, 1 / k]
    tangent = np.gradient(metric, axis=0)
    tangent /= np.linalg.norm(tangent, axis=1, keepdims=True)
    normal = np.stack([-tangent[:, 1], tangent[:, 0]], 1)
    n = len(pts)
    size = np.array([width * math.sin(math.pi * min(1, 0.32 + 0.68 * (1 - i / n))) ** 0.8 * (0.25 + 0.75 * (1 - i / n)) for i in range(n)])

    def at(i, across):
        q = metric[i] + normal[i] * across
        return (q[0], q[1] * k)

    for i in range(6, n - 4, 7):  # spines
        s.poly([at(i - 4, size[i] * 0.95), at(i + 4, size[i] * 0.95), at(min(n - 1, i + 7), size[i] * 1.75)], 0.95)
    s.poly([at(i, size[i]) for i in range(n)] + [at(i, -size[i]) for i in range(n - 1, -1, -1)], 0.97)
    s.poly([at(i, size[i] * 0.88) for i in range(n)] + [at(i, -size[i] * 0.88) for i in range(n - 1, -1, -1)], 0.45)
    for i in range(0, n - 2, 4):  # scales, offset every other row
        for j, a in enumerate(np.linspace(-0.2, 0.75, 4)):
            c = at(min(n - 1, i + (2 if j % 2 else 0)), size[i] * a)
            r = size[i] * 0.21
            s.oval(c[0], c[1], r, r, 0.95)
            c = at(min(n - 1, i + 1 + (2 if j % 2 else 0)), size[i] * a)
            s.oval(c[0], c[1], r * 0.72, r * 0.72, 0.3)
        s.line([at(i, -size[i] * 0.86), at(i, -size[i] * 0.32)], 0.9, 0.008)  # belly plates
    h, f = metric[0], -tangent[0]
    g = np.array([-f[1], f[0]])
    r = width * 1.25 * head_scale

    def q(pts2):
        return [tuple((h + f * x * r + g * y * r) * [1, k]) for x, y in pts2]

    for side in (-1, 1):
        s.poly(q([(-0.4, side * 0.4), (-1.0, side * 1.0), (-1.9, side * 1.15), (-1.1, side * 0.72), (-0.1, side * 0.2)]), 0.95)
        s.line(q(curve([(1.5, side * 0.2), (2.0, side * 0.8), (1.5, side * 1.6), (2.1, side * 2.0)])), 0.9, 0.009)
        for m in range(4):  # mane
            s.poly(q([(-0.5, side * 0.3), (-0.3 - 0.2 * m, side * (0.9 + 0.12 * m)), (-1.3 - 0.25 * m, side * (0.55 + 0.3 * m))]), 0.8)
    s.poly(q([(-0.7, -0.62), (0.2, -0.72), (1.1, -0.42), (1.8, -0.36), (1.9, 0.0), (0.9, 0.12), (1.65, 0.36), (1.35, 0.6), (0.3, 0.72), (-0.7, 0.62)]), 0.97)
    s.poly(q([(-0.5, -0.5), (0.2, -0.58), (1.05, -0.3), (1.65, -0.26), (1.7, -0.08), (0.7, -0.02), (0.1, 0.15), (0.6, 0.35), (1.35, 0.42), (0.3, 0.6), (-0.5, 0.5)]), 0.3)
    s.oval(*q([(0.55, -0.3)])[0], r * 0.17, r * 0.17, 1)
    s.oval(*q([(0.58, -0.3)])[0], r * 0.07, r * 0.07, 0)
    for x in (0.9, 1.15, 1.4, 1.62):
        s.poly(q([(x, -0.06), (x + 0.12, -0.08), (x + 0.03, 0.18)]), 0.02)


def bearded_god(s, cx, cy, r):
    k = s.w / s.h

    def q(pts):
        return [(cx + x * r, cy + y * r * k) for x, y in pts]

    rng = np.random.default_rng(4)
    s.poly(q([(-0.95, -0.5), (-0.8, -1.3), (0, -1.75), (0.8, -1.3), (0.95, -0.5), (1.1, 1.0), (0.6, 2.4), (0, 2.9), (-0.6, 2.4), (-1.1, 1.0)]), 0.85)
    s.oval(cx, cy, 0.66 * r, 0.9 * r, 0.14)
    s.poly(q([(-0.8, -0.72), (-0.86, -1.5), (-0.5, -1.0), (-0.28, -1.75), (0, -1.05), (0.28, -1.75), (0.5, -1.0), (0.86, -1.5), (0.8, -0.72), (0, -0.88)]), 0.2)
    s.line(q([(-0.8, -0.74), (0, -0.9), (0.8, -0.74)]), 0.95, 0.012)
    for side in (-1, 1):
        s.poly(q([(side * 0.12, -0.24), (side * 0.52, -0.36), (side * 0.56, -0.06), (side * 0.18, -0.02)]), 0.92)
        s.line(q([(side * 0.08, -0.3), (side * 0.6, -0.46)]), 1, 0.014)
        s.poly(q([(side * 0.66, -0.4), (side * 0.6, 0.5), (side * 0.36, 0.3), (side * 0.5, 0.0)]), 0.6)
    s.poly(q([(0.02, -0.2), (0.17, 0.3), (0.02, 0.36)]), 0.72)
    s.poly(q([(-0.6, 0.35), (-0.2, 0.42), (0, 0.5), (0.2, 0.42), (0.6, 0.35), (0.72, 1.3), (0.3, 2.3), (0, 2.6), (-0.3, 2.3), (-0.72, 1.3)]), 0.62)
    for _ in range(90):  # beard and hair strands
        x = rng.uniform(-0.62, 0.62)
        y = rng.uniform(0.42, 0.8)
        s.line(q(curve([(x, y), (x * 1.15 + rng.normal(0, 0.09), y + 0.6), (x * 0.7 + rng.normal(0, 0.09), y + 1.2), (x * 0.35, min(2.55, y + 1.8))], 6)), rng.choice([0.05, 0.2, 1.0, 1.0]), 0.007)
    s.poly(q([(-0.3, 0.58), (0.3, 0.58), (0.18, 0.68), (-0.18, 0.68)]), 1)


def storm_sleeve(w=900, h=1500):
    """Half sleeve: storm clouds, lightning and a bearded sea god over breaking waves. u wraps round the arm."""
    rng = np.random.default_rng(11)
    clouds = 0.72 + 0.4 * (fbm(w, h, 4, 3) - 0.42)
    light = Sheet(w, h)
    for a, b, width in [((0.32, -0.02), (0.6, 0.5), 0.017), ((0.75, 0.0), (0.9, 0.62), 0.013), ((0.12, 0.05), (0.2, 0.6), 0.012), ((0.55, 0.62), (0.35, 1.0), 0.014), ((0.85, 0.6), (0.72, 1.0), 0.011)]:
        bolt(light, a, b, 1, width, rng)
    glow = np.asarray(light.im.filter(ImageFilter.GaussianBlur(w * 0.018)), dtype=float) / 255
    ink = clouds - 1.3 * glow
    ink = np.minimum(ink, 1 - light.array())
    # Waves along the lower third.
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(0, 1, w)[None]
    for i, base in enumerate((0.72, 0.82, 0.92)):
        crest = base + 0.022 * np.sin(x * 6 * math.pi + i * 1.7) + 0.012 * np.sin(x * 14 * math.pi + i)
        ink = np.where((y > crest) & (y < crest + 0.012), 0.06, ink)
        ink = np.where((y > crest + 0.012) & (y < crest + 0.075), 0.95 - 0.7 * np.clip((y - crest) / 0.09, 0, 1), ink)
    god = Sheet(w, h)
    mask = Sheet(w, h)
    bearded_god(god, 0.5, 0.46, 0.135)
    bearded_god(mask, 0.5, 0.46, 0.135)
    shape = np.asarray(mask.im.point(lambda v: 255 if v else 0).filter(ImageFilter.GaussianBlur(3)), dtype=float) / 255
    ink = ink * (1 - shape) + god.soft(0.0018).array() * shape
    edge = 0.955 + 0.05 * (fbm(w, h, 7, 9) - 0.5) - y
    top = y - 0.03 - 0.05 * fbm(w, h, 6, 5)
    return np.clip(ink, 0, 1) * np.clip(edge * 60, 0, 1) * np.clip(top * 40, 0, 1)


def smoke(w, h, seed, level=0.55):
    a = fbm(w, h, 5, seed)
    return np.clip((np.abs(a - 0.5) * 2) ** 0.7 * level + 0.12, 0, 1)


def warrior_chest(w=900, h=1800):
    """Half torso: a horned samurai skull on the chest and a dragon coiling down to the hip."""
    s = Sheet(w, h)
    for cx, cy, r, f in [(0.18, 0.5, 0.1, 1), (0.84, 0.47, 0.11, -1), (0.9, 0.62, 0.1, 1), (0.12, 0.7, 0.09, -1), (0.82, 0.86, 0.11, 1), (0.2, 0.93, 0.1, -1), (0.5, 0.965, 0.08, 1)]:
        for i, ink in ((0, 0.9), (1, 0.35)):
            swirl(s, cx, cy, r * (1 - 0.22 * i), 1.7, ink, 0.026 - 0.012 * i, f, 1.2 * cx * 6)
    dragon(s, [(0.42, 0.56), (0.7, 0.53), (0.83, 0.62), (0.52, 0.67), (0.24, 0.74), (0.42, 0.82), (0.72, 0.84), (0.62, 0.93), (0.4, 0.97)], 0.078, 1.15)
    skull(s, 0.52, 0.285, 0.23)
    art = s.soft(0.0016).array()
    back = smoke(w, h, 21, 0.75)
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(0, 1, w)[None]
    # Irregular outline: smoky edges instead of a rectangle.
    n = fbm(w, h, 5, 33) - 0.5
    inside = np.minimum.reduce([x - 0.05 + 0.13 * n, 0.985 - x + 0.1 * n, y - 0.045 + 0.09 * n, 0.985 - y + 0.06 * n])
    fade = np.clip(inside * 14, 0, 1)
    drawn = np.asarray(Image.fromarray(((art > 0.02) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(3)), dtype=float) / 255
    ink = back * (1 - drawn) + art * drawn
    return np.clip(ink * np.maximum(fade, drawn * np.clip(inside * 30 + 1, 0, 1)), 0, 1)


def wave_sleeve(w=900, h=2200):
    """Full sleeve: a horned mask at the shoulder, then waves, wind bars and scales down to the wrist."""
    s = Sheet(w, h)
    rng = np.random.default_rng(8)
    y = np.linspace(0, 1, h)[:, None]
    x = np.linspace(0, 1, w)[None]
    ink = smoke(w, h, 40, 0.8)
    bars = np.sin((y * 13 + 0.35 * np.sin(x * 2 * math.pi) + 0.6 * fbm(w, h, 3, 6)) * 2 * math.pi)
    ink = np.where(bars > 0.25, 0.92 - 0.25 * fbm(w, h, 9, 2), ink * 0.55)
    dragon(s, [(0.5, 0.52), (0.8, 0.58), (0.45, 0.66), (0.2, 0.74), (0.55, 0.8), (0.8, 0.88), (0.5, 0.95)], 0.12, 1.0)
    for i in range(16):
        swirl(s, rng.random(), 0.36 + 0.6 * rng.random(), rng.uniform(0.06, 0.1), 1.6, 0.95, 0.018, rng.choice([-1, 1]), rng.random() * 6)
    skull(s, 0.5, 0.2, 0.2)
    art = s.soft(0.0016).array()
    drawn = np.asarray(Image.fromarray(((art > 0.02) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(3)), dtype=float) / 255
    ink = ink * (1 - drawn) + art * drawn
    n = fbm(w, h, 6, 17) - 0.5
    return np.clip(ink, 0, 1) * np.clip((0.985 + 0.03 * n - y) * 50, 0, 1) * np.clip((y - 0.02 + 0.05 * n) * 30, 0, 1)


if __name__ == '__main__':
    import sys
    from pathlib import Path
    out = Path(sys.argv[1])
    arts = [storm_sleeve(), warrior_chest(), wave_sleeve()]
    for i, a in enumerate(arts):
        Image.fromarray((255 - a * 235).astype('uint8')).resize((450, int(450 * a.shape[0] / a.shape[1]))).save(out / f'ink{i}.png')
    sheet = Image.new('L', (1380, 1110), 255)
    for i in range(3):
        sheet.paste(Image.open(out / f'ink{i}.png'), (i * 460, 0))
    sheet.save(out / 'ink.png')
