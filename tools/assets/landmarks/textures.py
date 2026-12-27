"""Prepares the landmark textures: neutral mean (so that vertex colours are the real colours), 1k albedo and normal, 512 roughness.

uv run --with pillow --with numpy python -I tools/assets/landmarks/textures.py <folder with the CC0 downloads> <client/public/textures>
"""
import sys
import numpy as np
from PIL import Image
src, dst = sys.argv[1:3]
MEAN = .45      # linear; the client multiplies by 1 / MEAN


def lin(im):
    a = np.asarray(im.convert('RGB'), np.float64) / 255
    return np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)


def save(a, path, q=84):
    a = np.clip(a, 0, 1)
    s = np.where(a <= .0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - .055)
    Image.fromarray((s * 255 + .5).astype(np.uint8)).save(path, quality=q, optimize=True)


def neutral(a, keep=1.0):
    a = a / a.reshape(-1, 3).mean(0)
    return (1 + (a - 1) * keep) * MEAN


def plain(name, out, contrast=1.0, size=1024):
    save(neutral(lin(Image.open(f'{src}/{name}_diff.jpg').resize((size, size), Image.LANCZOS)), contrast), f'{dst}/{out}_diff.jpg')
    Image.open(f'{src}/{name}_nor.jpg').convert('RGB').resize((size, size), Image.LANCZOS).save(f'{dst}/{out}_nor.jpg', quality=86, optimize=True)
    Image.open(f'{src}/{name}_rough.jpg').convert('L').resize((512, 512), Image.LANCZOS).save(f'{dst}/{out}_rough.jpg', quality=80, optimize=True)


def travertine():
    """Slabs of 1.6 x 0.8 m in running bond over 3.2 m, each cut from another part of the CC0 travertine, with thin joints."""
    N, f = 1024, 'T009/Travertine009_1K-JPG'
    col, nor = lin(Image.open(f'{src}/{f}_Color.jpg')), np.asarray(Image.open(f'{src}/{f}_NormalGL.jpg').convert('RGB'), np.float64)
    rough = np.asarray(Image.open(f'{src}/{f}_Roughness.jpg').convert('L'), np.float64)
    C, R, H = np.zeros((N, N, 3)), np.zeros((N, N)), np.full((N, N, 3), (128., 128., 255.))
    rnd = np.random.default_rng(7)
    for r in range(4):
        for c in range(2):
            x0, y0 = c * 512 + (256 if r % 2 else 0), r * 256
            sx, sy = rnd.integers(0, 512), rnd.integers(0, 768)
            xs = (x0 + np.arange(512)) % N
            tone = 1 + rnd.uniform(-.07, .07)
            C[np.ix_(range(y0, y0 + 256), xs)] = col[sy:sy + 256, sx:sx + 512] * tone
            H[np.ix_(range(y0, y0 + 256), xs)] = nor[sy:sy + 256, sx:sx + 512]
            R[np.ix_(range(y0, y0 + 256), xs)] = rough[sy:sy + 256, sx:sx + 512]
            for k, s in ((0, .5), (1, .62), (2, .9)):       # joint
                C[y0 + k, xs] *= s
                C[y0:y0 + 256, xs[k]] *= s
                H[y0 + k, xs] = (128, 128 - 60 * (1 - k / 3), 230)
                H[y0:y0 + 256, xs[k]] = (128 - 60 * (1 - k / 3), 128, 230)
    save(neutral(C, .95), f'{dst}/travertine_blocks_diff.jpg')
    Image.fromarray(H.astype(np.uint8)).save(f'{dst}/travertine_blocks_nor.jpg', quality=86, optimize=True)
    Image.fromarray(np.clip(R * .6 + 95, 0, 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(f'{dst}/travertine_blocks_rough.jpg', quality=80, optimize=True)


travertine()
plain('roof_slates_02', 'roof_slates_02', .9)
plain('clay_roof_tiles_02', 'clay_roof_tiles_02', .8)
plain('corrugated_iron_02', 'corrugated_iron_02', .35)
plain('large_grey_tiles', 'large_grey_tiles', .9)
for name in ('brick_wall_001', 'rough_concrete', 'beige_wall_001'):
    m = lin(Image.open(f'{dst}/{name}_diff.jpg')).reshape(-1, 3).mean(0)
    print(name, '1 / mean =', [round(1 / v, 2) for v in m])
