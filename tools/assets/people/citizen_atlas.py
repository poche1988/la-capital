"""One picture for a whole neighbour: skin, outfit, hair, shoes and eyes side by side, and the relief of the cloth and
the skin in a second one. uv run --python 3.13 --with numpy --with pillow python citizen_atlas.py <name>...

Output: tools/worldgen/cache/people/out/<name>/atlas.png and relief.png.
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

from citizens import ATLAS, CITIZENS, HEAD, RECTS
from mhuman import CACHE, SYS, Body, Garment
from textures import LUM, load, raster


def picture(folder, tail):
    return next(iter(sorted((SYS / folder).glob('*' + tail))), None)


def blur(a, r):
    return np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(r)), dtype=np.float32) / 255


def bleed(rgb, solid, r=12):
    """Carries the colour of the solid texels under the cut-out ones, so mipmaps show no dark fringe."""
    k = solid[..., None].astype(np.float32)
    near = blur(rgb * k, r) / np.maximum(blur(np.repeat(k, 3, 2), r), 0.02)
    return np.where(solid[..., None], rgb, np.where(near.sum(2, keepdims=True) > 0.01, np.clip(near, 0, 1), rgb[solid].mean(0)))


def bumps(height, strength):
    """Tangent-space normals of a height field."""
    dy, dx = np.gradient(height)
    n = np.stack([-dx * strength, dy * strength, np.ones_like(height)], 2)
    return n / np.linalg.norm(n, axis=2, keepdims=True) * 0.5 + 0.5


def islands_by_height(g):
    """Per vertex: does its piece of cloth belong to the upper half of the outfit?"""
    label = g.islands()
    return label, {k: (g.co[label == k][:, 2].min(), g.co[label == k][:, 2].max()) for k in set(label)}


def is_top(g, body):
    """Per face. Trousers and skirts hang from the waist; what reaches the chest or the arms is a top."""
    label, span = islands_by_height(g)
    hip, chest = body.joint('pelvis')[2], body.joint('spine-2')[2]
    return np.array([not (span[label[f[0][0]]][0] < hip - 0.12 and span[label[f[0][0]]][1] < chest) for f in g.faces])


def paint_suit(c, body):
    folder = 'clothes/' + c['suit']
    g = Garment(body, folder)
    size = 1024
    raw = load(picture(folder, '_diffuse.png'), size)
    rgb = raw[..., :3]
    ao_file = picture(folder, '_ao.png')
    ao = load(ao_file, size)[..., :3] @ LUM if ao_file else np.ones((size, size), np.float32)
    top = is_top(g, body)
    dye = c.get('dye', (1, 1))
    masks = []
    for want in (True, False):
        faces = [f for f, t in zip(g.faces, top) if t == want]
        masks.append(raster(g.uv, faces, np.ones((len(g.co), 1), np.float32), size)[1] if faces else np.zeros((size, size), bool))
    grain = np.random.default_rng(5).normal(0, 0.018, (size, size))
    for seen, amount, print_out in ((masks[0], dye[0], c['plain']), (masks[1], dye[1], False)):
        if not amount or not seen.any():
            continue
        if print_out:
            cloth = 0.86 * (0.42 + 0.58 * ao) + grain
        else:
            # A dyeable cloth is grey, as light as it can be: what the photograph has of folds, seams and wear stays.
            lum = rgb @ LUM
            lo, hi = np.percentile(lum[seen], [2, 97])
            cloth = (0.36 + 0.54 * np.clip((lum - lo) / max(hi - lo, 0.05), 0, 1)) * (0.55 + 0.45 * ao) + grain
        rgb = np.where(seen[..., None], cloth[..., None], rgb)
    if not any(dye):
        rgb = np.clip(rgb * 1.5 + 0.015, 0, 1)
    rgb = bleed(rgb, masks[0] | masks[1], 6)
    nor = picture(folder, '_normal.png')
    relief = load(nor, size)[..., :3] if nor else bumps(blur(np.repeat((raw[..., :3] @ LUM)[..., None], 3, 2), 1.2)[..., 0], 7)
    return rgb, relief


def paint_skin(c, body, size=2048):
    img = load(picture('skins/' + c['skin'], '.png'), size)[..., :3] * np.array(c['tone'], np.float32) * c.get('bright', 1) ** 0.4
    lum = img @ LUM
    co = body.co
    head_w = body.w[:, body.bones.index('head')]
    m, seen = raster(body.uv, body.faces, np.concatenate([co, head_w[:, None]], 1), size)
    x, y, z, head = (m[..., i] for i in range(4))
    eye, mouth = body.joint('l-eye'), body.joint('mouth')
    mouth[2] = body.lips()[2]
    rng = np.random.default_rng(3)
    strands = blur(np.repeat(rng.random((size, size, 1)).astype(np.float32), 3, 2), 0.8)[..., 0]
    strands = np.clip((strands - strands.mean()) / strands.std() * 0.28 + 0.6, 0, 1)
    # The scalp under the hair takes its colour.
    line = eye[2] + 0.055 - 0.6 * np.maximum(0, y - eye[1] - 0.02)
    scalp = np.clip((z - np.maximum(line, eye[2] - 0.03)) / 0.02, 0, 1) * (head > 0.6)
    scalp *= np.clip(np.abs(x) * 2.2 + (y - eye[1]) * 3 + (z - eye[2] - 0.04) * 3, 0, 1)
    k = (scalp * 0.8)[..., None]
    img = img * (1 - k) + np.array(c['hair_colour']) * 0.75 * k
    b = c.get('beard')
    if b:
        dz, ax = z - mouth[2], np.abs(x)
        front = np.clip(-(y - mouth[1] - 0.05) / 0.03, 0, 1)
        lips = np.clip(1.25 - np.hypot(ax / 0.03, (dz - 0.001) / 0.0125), 0, 0.25) * 4
        tash = np.exp(-(((dz - 0.0175 + ax * 0.22) / 0.0065) ** 2)) * np.clip((0.037 - ax) / 0.01, 0, 1) * front * b['moustache']
        chin = np.clip((0.034 - ax) / 0.012, 0, 1) * np.clip((-dz - 0.012) / 0.008, 0, 1) * np.clip((dz + 0.085) / 0.02, 0, 1) * front
        edge = -0.028 + 0.55 * np.maximum(0, y - mouth[1] - 0.035)
        jaw = np.clip((edge - dz) / 0.016, 0, 1) * np.clip((dz + 0.1) / 0.03, 0, 1) * np.clip((0.098 - (y - mouth[1])) / 0.02, 0, 1) * (head > 0.35) * 0.7
        k = (np.clip(np.maximum.reduce([tash, chin, jaw]), 0, 1) * (1 - np.clip(lips, 0, 1)) * b['ink'] * (0.4 + 0.6 * strands))[..., None]
        img = img * (1 - k) + (np.array(c['hair_colour']) * (0.6 + b['grey'])) * k
    img = np.where(seen[..., None], img, np.median(img[seen], 0))
    # Pores and wrinkles: the small light and dark marks of the photograph read as relief.
    fine = lum - blur(np.repeat(lum[..., None], 3, 2), 5)[..., 0]
    return img, bumps(np.clip(fine, -0.06, 0.06), 9)


def paint_hair(c):
    size = 1024
    raw = load(picture('hair/' + c['hair'], '_diffuse.png'), size)
    solid = raw[..., 3] > 0.45
    lum = raw[..., :3] @ LUM
    lo, hi = np.percentile(lum[solid], [3, 98])
    # As light as it goes: the game multiplies it by the colour of the hair.
    t = 0.34 + 0.66 * np.clip((lum - lo) / max(hi - lo, 0.05), 0, 1) ** 0.9
    rgb = bleed(np.repeat(t[..., None], 3, 2), solid)
    height = blur(np.repeat(np.where(solid, t, t[solid].mean())[..., None], 3, 2), 0.8)[..., 0]
    return np.concatenate([rgb, raw[..., 3:]], 2), bumps(height, 1.6)


def place(canvas, title, img):
    x, y, w, h = RECTS[title]
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype('uint8')).resize((w, h), Image.LANCZOS)
    canvas.paste(im, (x, y))


def main(name):
    c = CITIZENS[name]
    out = CACHE / 'out' / name
    out.mkdir(parents=True, exist_ok=True)
    body = Body(c['shape'])
    atlas = Image.new('RGBA', ATLAS, (128, 128, 128, 255))
    relief = Image.new('RGB', ATLAS, (128, 128, 255))
    opaque = lambda a: np.concatenate([a, np.ones((*a.shape[:2], 1))], 2)
    suit, suit_n = paint_suit(c, body)
    place(atlas, 'suit', opaque(suit))
    place(relief, 'suit', suit_n)
    skin, skin_n = paint_skin(c, body)
    s = skin.shape[0]
    u0, u1, v0, v1 = (int(t * s) for t in HEAD)
    place(atlas, 'head', opaque(skin[v0:v1, u0:u1]))
    place(relief, 'head', skin_n[v0:v1, u0:u1])
    place(atlas, 'body', opaque(skin))
    hair, hair_n = paint_hair(c)
    place(atlas, 'hair', hair)
    place(relief, 'hair', hair_n)
    shoes = load(picture('clothes/' + c['shoes'], '_diffuse.png'), 512)[..., :3]
    place(atlas, 'shoes', opaque(bleed(shoes, shoes.sum(2) > 0.06, 5)))
    place(atlas, 'eyes', opaque(load(next((SYS / 'eyes/materials').glob('brown_eye.png')), 256)[..., :3]))
    for title, src in (('brow', load(SYS / f'eyebrows/eyebrow{c["brow"]}/eyebrow{c["brow"]}.png', 256)), ('lash', load(SYS / 'eyelashes/eyelashes02/eyelashes02.png', 256))):
        ink = np.array(c['hair_colour']) * 0.7 if title == 'brow' else np.array((0.04, 0.03, 0.03))
        place(atlas, title, np.concatenate([np.zeros((*src.shape[:2], 3)) + ink, np.clip(src[..., 3:] * 1.5, 0, 1)], 2))
    atlas.save(out / 'atlas.png')
    relief.resize((ATLAS[0] // 2, ATLAS[1] // 2), Image.LANCZOS).save(out / 'relief.png')
    print(name, flush=True)


if __name__ == '__main__':
    for n in sys.argv[1:]:
        main(n)
