"""Paints the textures of one character: uv run --python 3.13 --with numpy --with pillow python textures.py <name>

Every texel of the MakeHuman atlas knows its place on the body, so beard, tattoos and shirt colours are painted in 3D
and never break at a UV seam. Output: tools/worldgen/cache/people/out/<name>/.
"""
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

import ink
from cast import CAST
from mhuman import CACHE, SYS, Body, Garment

LUM = np.array([0.3, 0.59, 0.11])


def raster(uv, faces, attr, size):
    """Interpolates per-vertex attributes over the UV layout. Returns (size, size, channels) and the covered mask."""
    out = np.zeros((size, size, attr.shape[1]), dtype=np.float32)
    seen = np.zeros((size, size), dtype=bool)
    px = np.stack([uv[:, 0] * size, (1 - uv[:, 1]) * size], 1)
    for f in faces:
        for k in range(1, len(f) - 1):
            tri = (f[0], f[k], f[k + 1])
            p = px[[t[1] for t in tri]]
            x0, y0 = np.maximum(np.floor(p.min(0)).astype(int) - 1, 0)
            x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + 2, size)
            if x1 <= x0 or y1 <= y0:
                continue
            d = (p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0]) + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1])
            if abs(d) < 1e-9:
                continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + 0.5, np.arange(y0, y1) + 0.5)
            a = ((p[1, 1] - p[2, 1]) * (gx - p[2, 0]) + (p[2, 0] - p[1, 0]) * (gy - p[2, 1])) / d
            b = ((p[2, 1] - p[0, 1]) * (gx - p[2, 0]) + (p[0, 0] - p[2, 0]) * (gy - p[2, 1])) / d
            hit = (a > -0.08) & (b > -0.08) & (a + b < 1.08)
            if hit.any():
                w = np.stack([a[hit], b[hit], 1 - a[hit] - b[hit]], 1)
                out[y0:y1, x0:x1][hit] = w @ attr[[t[0] for t in tri]]
                seen[y0:y1, x0:x1][hit] = True
    return out, seen


def normals(co, faces):
    n = np.zeros_like(co)
    for f in faces:
        ids = [i for i, _ in f]
        n[ids] += np.cross(co[ids[1]] - co[ids[0]], co[ids[2]] - co[ids[0]])
    return n / np.maximum(1e-12, np.linalg.norm(n, axis=1, keepdims=True))


def load(path, size):
    return np.asarray(Image.open(path).convert('RGBA').resize((size, size), Image.LANCZOS), dtype=np.float32) / 255


def save(path, rgb, **k):
    Image.fromarray((np.clip(rgb, 0, 1) * 255 + 0.5).astype('uint8')).save(path, **k)


def sample(art, u, v):
    h, w = art.shape
    x, y = np.clip(u * (w - 1), 0, w - 1.001), np.clip(v * (h - 1), 0, h - 1.001)
    i, j = x.astype(int), y.astype(int)
    fx, fy = x - i, y - j
    s = (art[j, i] * (1 - fx) + art[j, i + 1] * fx) * (1 - fy) + (art[j + 1, i] * (1 - fx) + art[j + 1, i + 1] * fx) * fy
    return np.where((u >= 0) & (u <= 1) & (v >= 0) & (v <= 1), s, 0)


def arm_coords(body, co, side):
    """Along the arm (0 shoulder, 1 elbow, 2 wrist) and around it (0.5 faces outwards and forwards, seam inside)."""
    s, e, h = (body.joint(f'{side}-{j}') for j in ('shoulder', 'elbow', 'hand'))
    sign = 1 if side == 'l' else -1

    def cyl(a, b):
        axis = (b - a) / np.linalg.norm(b - a)
        t = (co - a) @ axis
        ref = np.array([sign * 0.8, -0.6, 0.35])
        ref -= axis * (ref @ axis)
        ref /= np.linalg.norm(ref)
        side_dir = np.cross(axis, ref)
        r = co - a - t[..., None] * axis
        return t / np.linalg.norm(b - a), np.arctan2(r @ side_dir, r @ ref) / (2 * np.pi) + 0.5

    t1, a1 = cyl(s, e)
    t2, a2 = cyl(e, h)
    lower = np.clip((t1 - 0.93) / 0.14, 0, 1)
    along = np.where(t1 < 1, t1, 1 + np.maximum(t2, 0))
    around = np.where(lower < 0.5, a1, a2)
    return along, around


def paint_skin(name, c, body, out, size):
    folder = SYS / 'skins' / c['skin']
    img = load(next(folder.glob('*.png')), size)[..., :3]
    skin = body.w[:13380]
    co = body.co
    n = normals(co, body.faces)
    wl = sum(body.w[:, body.bones.index(b + '_l')] for b in ('upperarm', 'lowerarm', 'hand'))
    wr = sum(body.w[:, body.bones.index(b + '_r')] for b in ('upperarm', 'lowerarm', 'hand'))
    head = body.w[:, body.bones.index('head')]
    m, seen = raster(body.uv, body.faces, np.concatenate([co, n, wl[:, None], wr[:, None], head[:, None]], 1), size)
    p, nrm, wl, wr, head = m[..., :3], m[..., 3:6], m[..., 6], m[..., 7], m[..., 8]
    grain = ink.fbm(size, size, 260, 3, 2)
    img = img * np.array(c['tone'])
    img *= (0.97 + 0.06 * ink.fbm(size, size, 24, 5))[..., None]

    # Shaved scalp of the skin photo takes the hair colour.
    eye, mouth = body.joint('l-eye'), body.joint('mouth')
    mouth[2] = body.lips()[2]
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    hairline = eye[2] + 0.055 - 0.6 * np.maximum(0, y - eye[1] - 0.02)
    scalp = np.clip((z - np.maximum(hairline, eye[2] - 0.035)) / 0.018, 0, 1) * (head > 0.6)
    scalp *= np.clip((np.abs(x) * 2.2 + (y - eye[1]) * 3 + (z - eye[2] - 0.04) * 3), 0, 1)
    k = (scalp * (0.55 + 0.35 * grain))[..., None]
    img = img * (1 - k) + np.array(c['scalp']) * k

    # Beard: strands of noise in the areas where it grows.
    b = c['beard']
    dz, ax = z - mouth[2], np.abs(x)
    front = np.clip(-(y - mouth[1] - 0.05) / 0.03, 0, 1)
    lips = np.clip(1.25 - np.hypot(ax / 0.03, (dz - 0.001) / 0.0125), 0, 0.25) * 4
    tash = np.exp(-(((dz - 0.0175 + ax * 0.22) / 0.0065) ** 2)) * np.clip((0.037 - ax) / 0.01, 0, 1) * front * b['moustache']
    goatee = np.clip((0.034 - ax) / 0.012, 0, 1) * np.clip((-dz - 0.012) / 0.008, 0, 1) * np.clip((dz + 0.085) / 0.02, 0, 1) * front
    corner = np.exp(-(((ax - 0.034) / 0.007) ** 2)) * np.clip((0.02 - dz) / 0.01, 0, 1) * np.clip((dz + 0.05) / 0.02, 0, 1) * front
    jaw_line = -0.028 + 0.55 * np.maximum(0, y - mouth[1] - 0.035)
    jaw = np.clip((jaw_line - dz) / 0.016, 0, 1) * np.clip((dz + 0.1) / 0.03, 0, 1) * np.clip((0.098 - (y - mouth[1])) / 0.02, 0, 1) * (head > 0.35) * 0.72
    burns = np.clip((0.014 - np.abs(y - eye[1] - 0.072)) / 0.01, 0, 1) * np.clip((eye[2] + 0.02 - z) / 0.02, 0, 1) * np.clip((z - mouth[2]) / 0.02, 0, 1) * (ax > 0.05) * (head > 0.5) * 0.6
    area = np.clip(np.maximum.reduce([tash, goatee, corner, jaw, burns]), 0, 1) * (1 - np.clip(lips, 0, 1))
    strands = np.clip((ink.fbm(size, size, 420, 7, 1) - 0.32) * 3.2, 0, 1)
    k = (area * b['ink'] * (0.55 + 0.45 * strands))[..., None]
    hair = np.array(b['colour'])[None, None] + (b['grey'] * (goatee > 0.25) * (grain > 0.52))[..., None] * 0.5
    img = img * (1 - k) + hair * k

    # Tattoos: dark blue-black ink that keeps the shading of the skin.
    density = np.zeros((size, size), dtype=np.float32)
    for place, art, length in c['ink']:
        art = getattr(ink, art)()
        if place.endswith('arm'):
            side, w = ('l', wl) if place.startswith('left') else ('r', wr)
            along, around = arm_coords(body, p, side)
            d = sample(art, around, (along + 0.12) / (length + 0.12)) * np.clip((w - 0.35) / 0.25, 0, 1)
        else:
            hi, lo = body.joint('l-clavicle')[2] - 0.005, body.joint('pelvis')[2] + 0.05
            u = (x + 0.012) / 0.185
            d = sample(art, u, (hi + 0.02 - z) / (hi + 0.02 - lo)) * np.clip((-nrm[..., 1] - 0.05) / 0.3, 0, 1) * np.clip((0.62 - wl) / 0.2, 0, 1) * (head < 0.1)
        density = np.maximum(density, d * seen)
    if c.get('necklace') and c.get('small'):  # neck ink of the thug
        d = sample(ink.smoke(400, 400, 5, 1.0), (x + 0.09) / 0.18, (body.joint('head')[2] + 0.01 - z) / 0.1) * (head < 0.9) * (np.abs(z - body.joint('neck')[2] - 0.045) < 0.045)
        density = np.maximum(density, 0.8 * d * (y < 0.03))
    lum = (img @ LUM)[..., None]
    img = img * (1 - 0.93 * density[..., None]) + np.array([0.07, 0.085, 0.1]) * (0.35 + lum) * 0.93 * density[..., None]

    img = np.where(seen[..., None], img, np.array(c['tone']) * np.array([0.93, 0.74, 0.61]))
    save(out / 'skin.jpg', img, quality=90)


KITS = {'red': (0.66, 0.02, 0.035), 'black': (0.022, 0.022, 0.026), 'blue': (0.015, 0.075, 0.3), 'yellow': (0.93, 0.68, 0.03), 'white': (0.9, 0.9, 0.88)}


def paint_shirt(c, body, out, size=1024):
    g = Garment(body, 'clothes/male_casualsuit06')
    folder = SYS / 'clothes/male_casualsuit06'
    wl = body.bones.index('upperarm_l'), body.bones.index('upperarm_r')
    m, seen = raster(g.uv, g.faces, np.concatenate([g.co, normals(g.co, g.faces), g.w[:, wl]], 1), size)
    p, front = m[..., :3], m[..., 4] < 0
    x, z = p[..., 0], p[..., 2]
    neck = body.joint('neck')
    collar = np.hypot(x / 0.074, (p[..., 1] - neck[1] - 0.012) / 0.086) < 1.0 + (z - neck[2]) * 2.0
    collar &= z > neck[2] - 0.12
    al, _ = arm_coords(body, p, 'l')
    ar, _ = arm_coords(body, p, 'r')
    along = np.where(x > 0, al, ar)
    sleeve = (np.maximum(m[..., 6], m[..., 7]) > 0.55)
    cuff = sleeve & (along > 0.5)
    pick = lambda name: np.array(KITS[name])
    rgb = np.zeros((size, size, 3)) + pick('black')
    if c['shirt'] == 'halves':
        # The wearer's right half is red (left as seen from the front), the other one black.
        rgb = np.where((x < 0)[..., None], pick('red'), pick('black'))
        rgb = np.where(cuff[..., None], np.where((x < 0)[..., None], pick('black'), pick('red')), rgb)
        rgb = np.where(collar[..., None], pick('black'), rgb)
    elif c['shirt'] == 'stripes':
        _, tl = arm_coords(body, p, 'l')
        _, tr = arm_coords(body, p, 'r')
        turn = np.where(x > 0, tl, tr) * 5
        lane = np.where(sleeve, turn, x / 0.106 + 0.25)
        rgb = np.where(((lane % 1) < 0.5)[..., None], pick('yellow'), pick('blue'))
        rgb = np.where((collar | cuff)[..., None], pick('blue'), rgb)
    elif c['shirt'] == 'sport':
        # White sports shirt: dark collar and cuffs, a band over the shoulders and coloured side panels.
        navy, white = np.array((0.02, 0.035, 0.1)), np.array((0.82, 0.83, 0.84))
        rgb = np.zeros((size, size, 3)) + white
        yoke = (z > neck[2] - 0.088 - 0.25 * np.abs(x)) & (z < neck[2] - 0.07 - 0.25 * np.abs(x))
        rgb = np.where((yoke & ~sleeve)[..., None], navy, rgb)
        flank = ~sleeve & (np.abs(m[..., 3]) > 0.9)
        rgb = np.where((collar | cuff | flank)[..., None], navy, rgb)
    elif c['shirt'] == 'uniform':
        # Navy shirt under a black ballistic vest with straps, pockets and a badge.
        navy, black = np.array((0.012, 0.022, 0.065)), np.array((0.012, 0.012, 0.014))
        waist = body.joint('pelvis')[2] + 0.07
        rgb = np.zeros((size, size, 3)) + navy
        vest = ~sleeve & (np.abs(x) < 0.158 + 0.02 * front) & (z < neck[2] - 0.045 - 0.1 * np.clip(0.09 - np.abs(x), 0, 1)) & (z > waist)
        rgb = np.where(vest[..., None], black, rgb)
        seam = vest & ((np.abs((z - waist) % 0.052) < 0.0022) & (z < neck[2] - 0.24))
        pocket = vest & front & (np.abs(np.abs(x) - 0.085) < 0.045) & (np.abs(z - neck[2] + 0.3) < 0.05)
        rgb = np.where(seam[..., None], black * 2.6, rgb)
        rgb = np.where(pocket[..., None], black * 2.0, rgb)
        badge = front & (np.hypot((x - 0.085) / 0.016, (z - neck[2] + 0.135) / 0.02) < 1)
        rgb = np.where(badge[..., None], np.array((0.62, 0.45, 0.12)), rgb)
        patch = sleeve & (np.hypot((along - 0.3) * 13, (np.where(x > 0, arm_coords(body, p, 'l')[1], arm_coords(body, p, 'r')[1]) - 0.5) * 13) < 1)
        rgb = np.where(patch[..., None], np.array((0.45, 0.33, 0.1)), rgb)
        word = Image.new('L', (512, 128))
        # The built-in font has no accented capitals: the accent is drawn by hand.
        d, font = ImageDraw.Draw(word), ImageFont.load_default(100)
        d.text((256, 72), 'POLICIA', fill=255, font=font, anchor='mm', stroke_width=5)
        at = 256 - font.getlength('POLICIA') / 2 + font.getlength('POLIC') + font.getlength('I') / 2
        d.line([(at - 4, 24), (at + 12, 6)], fill=255, width=10)
        glyph = np.asarray(word, dtype=float) / 255
        for side, wide, at in ((~front, 0.25, 0.17), (front, 0.13, 0.2)):
            u, v = 0.5 + np.where(front, 1, -1) * x / wide, (neck[2] - at + wide / 8 - z) / (wide / 4)
            rgb = np.where((side * ~sleeve * sample(glyph, u, v) > 0.5)[..., None], np.array((0.88, 0.88, 0.86)), rgb)
    if c.get('number'):
        big = Image.new('L', (512, 512))
        font = ImageFont.load_default(400)
        d = ImageDraw.Draw(big)
        d.text((256, 256), c['number'], fill=255, font=font, anchor='mm', stroke_width=10)
        glyph = np.asarray(big, dtype=float) / 255
        edge = np.asarray(big.filter(ImageFilter.MaxFilter(25)), dtype=float) / 255
        u, v = 0.5 - x / 0.27, (neck[2] - 0.1 - z) / 0.27
        on = (~front) & ~sleeve
        rgb = np.where((on * sample(edge, u, v) > 0.5)[..., None], pick('black' if c['shirt'] == 'halves' else 'blue'), rgb)
        rgb = np.where((on * sample(glyph, u, v) > 0.5)[..., None], pick('white'), rgb)
    ao = load(folder / 'male_casualsuit06_ao.png', size)[..., :3] @ LUM
    knit = 0.96 + 0.05 * np.sin(np.arange(size) * 1.9)[None] + 0.04 * (ink.fbm(size, size, 60, 2, 3) - 0.5)
    rgb = rgb * (0.45 + 0.55 * ao[..., None]) * knit[..., None]
    rgb = np.where(seen[..., None], rgb, rgb[seen].mean(0))
    save(out / 'shirt.jpg', rgb ** (1 / 2.2), quality=92)
    save(out / 'shirt_n.jpg', load(folder / 'male_casualsuit06_normal.png', size)[..., :3], quality=90)


def paint_legs(c, out, size=1024):
    folder = SYS / 'clothes/male_casualsuit06'
    normal = load(folder / 'male_casualsuit06_normal.png', size)[..., :3]
    ao = (load(folder / 'male_casualsuit06_ao.png', size)[..., :3] @ LUM)[..., None]
    if c.get('jogging'):
        # Tracksuit trousers with a white line down the outside of each leg.
        g = Garment(Body(c['shape']), 'clothes/male_casualsuit06')
        m, _ = raster(g.uv, g.faces, np.concatenate([g.co, normals(g.co, g.faces)], 1), size)
        weave = 0.92 + 0.14 * ink.fbm(size, size, 200, 4, 2)[..., None]
        line = np.sign(m[..., 0]) * m[..., 3] > 0.94
        rgb = np.where(line[..., None], 0.72, np.array(c['jogging'])) * weave * (0.5 + 0.5 * ao)
        rgb = np.clip(rgb, 0, 1) ** (1 / 2.2)
    elif c['shorts'] is None:
        rgb = load(folder / 'male_casualsuit06_diffuse.png', size)[..., :3] * [0.5, 0.52, 0.6]
        if c.get('jeans'):
            rgb = (rgb @ LUM)[..., None] * np.array(c['jeans']) * 1.9
    else:
        weave = 0.94 + 0.1 * ink.fbm(size, size, 200, 4, 2)[..., None]
        rgb = np.array(c['shorts']) ** (1 / 1.0) * weave * (0.62 + 0.38 * np.maximum(ao, 0.35))
    save(out / 'legs.jpg', np.broadcast_to(rgb, (size, size, 3)), quality=90)
    save(out / 'legs_n.jpg', normal, quality=88)


def paint_hair(c, out, size=1024):
    folder = SYS / c['hair']
    img = load(next(folder.glob('*_diffuse.png')), size)
    lum = img[..., :3] @ LUM
    solid = img[..., 3] > 0.5
    lo, hi = np.percentile(lum[solid], [4, 97])
    t = np.clip((lum - lo) / (hi - lo), 0, 1)
    if c.get('wavy'):  # ash blond: contrast in the strands, dark roots, lighter lengths
        v = np.linspace(0, 1, size)[:, None]
        streak = ink.fbm(size, size, 90, 12, 2).mean(0)[None]
        t = np.clip(0.18 + 0.7 * t + 0.1 * (streak - streak.mean()) / streak.std() + 0.25 * np.clip(v / 0.4, 0, 1) - 0.1, 0, 1)
        root = np.clip(1 - v / 0.2, 0, 1)
        t *= 1 - 0.75 * root
    dark, light = np.array(c['hair_dark']), np.array(c['hair_light'])
    rgb = dark + (light - dark) * t[..., None]
    # Bleed the colour under the cut-out edge so it does not fringe.
    fill = np.asarray(Image.fromarray((np.where(solid[..., None], rgb, 0) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(10)), dtype=float)
    cover = np.asarray(Image.fromarray((solid * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(10)), dtype=float)[..., None]
    rgb = np.where(solid[..., None], rgb, np.clip(fill / np.maximum(cover, 1), 0, 1))
    save(out / 'hair.png', np.concatenate([rgb, img[..., 3:]], 2), optimize=True)


def main(name):
    c = CAST[name]
    out = CACHE / 'out' / name
    out.mkdir(parents=True, exist_ok=True)
    body = Body(c['shape'])
    paint_skin(name, c, body, out, 1024 if c.get('small') else 2048)
    paint_shirt(c, body, out)
    paint_legs(c, out)
    if c['hair']:
        paint_hair(c, out)
    shoes = load(SYS / 'clothes/shoes02/shoes02_diffuse.png', 512)[..., :3]
    grey = np.clip((shoes @ LUM)[..., None] * 1.1, 0, 1) ** 0.75
    save(out / 'shoes.jpg', grey * c.get('shoes', 0.45 if c.get('small') else 1.25) * np.array([1, 0.99, 0.96]), quality=88)
    save(out / 'eyes.jpg', load(next((SYS / 'eyes/materials').glob(c['eyes'] + '_eye.png')), 256)[..., :3], quality=92)
    brow = load(SYS / 'eyebrows/eyebrow001/eyebrow001.png', 256)
    save(out / 'brows.png', np.concatenate([np.zeros((256, 256, 3)) + np.array(c['brows']), brow[..., 3:]], 2), optimize=True)


if __name__ == '__main__':
    main(sys.argv[1])
