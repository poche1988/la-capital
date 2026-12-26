"""Generate the park's tree species with three levels of detail (Blender background only).

blender --background --factory-startup --python tools/assets/forest.py

Outputs
  tools/worldgen/cache/park/forest.glb   branch and leaf meshes (compress with gltfpack, see docs/GRAPHICS_OVERHAUL.md)
  client/public/park/foliage.png         2x3 leaf-sprig and frond atlas composed from CC0 Poly Haven leaf textures
  client/public/park/impostors.png       one side view per species, for the far level of detail
  client/public/textures/bark_diff.jpg   CC0 Poly Haven jacaranda bark
"""
import bpy
import math
import random
import numpy as np
from pathlib import Path
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / 'tools/worldgen/cache/park'
PUBLIC = ROOT / 'client/public/park'
CELL = 512
ROWS = 3  # atlas rows of two cells each

# ---------------------------------------------------------------- leaf atlas


def load(path):
    """RGBA float array with row 0 at the top."""
    im = bpy.data.images.load(str(path))
    w, h = im.size
    px = np.empty(w * h * 4, dtype=np.float32)
    im.pixels.foreach_get(px)
    bpy.data.images.remove(im)
    return px.reshape(h, w, 4)[::-1].copy()


def save(path, arr, fmt='PNG'):
    h, w, _ = arr.shape
    im = bpy.data.images.new('out', w, h, alpha=True)
    im.pixels.foreach_set(np.ascontiguousarray(arr[::-1], dtype=np.float32).ravel())
    im.filepath_raw = str(path)
    im.file_format = fmt
    im.save()
    bpy.data.images.remove(im)


def with_alpha(diff, alpha):
    out = diff.copy()
    out[..., 3] = alpha[..., 0]
    return out


def stamp(canvas, sprite, x, y, angle, scale, shade=1.0, tint=(1, 1, 1)):
    """Draw `sprite` with its left-centre (the stalk) at (x, y), rotated and scaled, over `canvas`."""
    sh, sw = sprite.shape[:2]
    ca, sa = math.cos(angle), math.sin(angle)
    corners = [(0, -sh / 2), (sw, -sh / 2), (sw, sh / 2), (0, sh / 2)]
    pts = [(x + (u * ca - v * sa) * scale, y + (u * sa + v * ca) * scale) for u, v in corners]
    x0 = max(0, int(min(p[0] for p in pts)))
    x1 = min(canvas.shape[1], int(max(p[0] for p in pts)) + 1)
    y0 = max(0, int(min(p[1] for p in pts)))
    y1 = min(canvas.shape[0], int(max(p[1] for p in pts)) + 1)
    if x1 <= x0 or y1 <= y0:
        return
    gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
    dx, dy = (gx - x) / scale, (gy - y) / scale
    u = (dx * ca + dy * sa).astype(np.int32)
    v = (-dx * sa + dy * ca + sh / 2).astype(np.int32)
    inside = (u >= 0) & (u < sw) & (v >= 0) & (v < sh)
    src = np.zeros(gx.shape + (4,), dtype=np.float32)
    src[inside] = sprite[v[inside], u[inside]]
    a = src[..., 3:4]
    dst = canvas[y0:y1, x0:x1]
    colour = src[..., :3] * shade * np.array(tint, dtype=np.float32)
    dst[..., :3] = colour * a + dst[..., :3] * (1 - a)
    dst[..., 3:4] = a + dst[..., 3:4] * (1 - a)


def bleed(cell):
    """Spread leaf colour into transparent texels so mipmaps have no dark fringe."""
    solid = cell[..., 3] > .5
    mean = cell[solid][:, :3].mean(axis=0)
    rgb = cell[..., :3].copy()
    filled = solid.copy()
    for _ in range(24):
        for axis, step in ((0, 1), (0, -1), (1, 1), (1, -1)):
            take = ~filled & np.roll(filled, step, axis)
            rgb[take] = np.roll(rgb, step, axis)[take]
            filled |= take
    rgb[~filled] = mean
    cell[..., :3] = rgb


def atlas():
    rng = random.Random(7)
    jac = CACHE / 'jacaranda/textures'
    frond = with_alpha(load(jac / 'jacaranda_tree_leaves_diff_1k.png'), load(jac / 'jacaranda_tree_leaves_alpha_1k.png'))
    # Pieces of the source sheet, turned so that every stalk is on the left.
    fronds = [frond[20:485, 165:1010], frond[330:715, 0:440], frond[600:1010, 250:1024][:, ::-1]]
    broad_dir = CACHE / 'tree_small_02/textures'
    broad = with_alpha(load(broad_dir / 'tree_small_02_leaves_diff_1k.jpg'), load(broad_dir / 'leaves_alpha.png'))
    boxes = [(62, 55, 195, 150), (30, 188, 190, 292), (60, 325, 215, 420), (62, 470, 185, 550), (45, 605, 200, 710),
             (75, 745, 240, 840), (580, 160, 700, 245), (735, 365, 870, 445), (580, 440, 705, 520), (250, 425, 420, 515)]
    leaves = []
    for x0, y0, x1, y1 in boxes:
        piece = broad[y0:y1, x0:x1].copy()
        leaves.append(piece)

    out = np.zeros((CELL * ROWS, CELL * 2, 4), dtype=np.float32)

    def cell(cx, cy):
        return out[cy * CELL:(cy + 1) * CELL, cx * CELL:(cx + 1) * CELL]

    # 0: feathery sprig (jacaranda). 1: broad-leaf clump. 2: fine dense clump (tipa). 3: sprig in bloom.
    def feathery(c, shades, tint=(1, 1, 1)):
        for i in range(17):
            a = rng.uniform(-math.pi, math.pi)
            f = fronds[i % 3]
            reach = rng.uniform(150, 235)
            stamp(c, f, CELL / 2 - math.cos(a) * 30, CELL / 2 - math.sin(a) * 30, a, reach / f.shape[1],
                  shade=shades[0] + (shades[1] - shades[0]) * i / 16, tint=tint)

    feathery(cell(0, 0), (.95, 1.7), (1.02, 1.08, .9))
    c = cell(1, 0)
    for i in range(190):
        a = rng.uniform(-math.pi, math.pi)
        r = math.sqrt(rng.random()) * 175
        piece = leaves[rng.randrange(len(leaves))]
        stamp(c, piece, CELL / 2 + math.cos(a) * r, CELL / 2 + math.sin(a) * r, a + rng.uniform(-.8, .8),
              rng.uniform(58, 90) / piece.shape[1], shade=.6 + .65 * i / 190)
    c = cell(0, 1)
    for i in range(70):
        a = rng.uniform(-math.pi, math.pi)
        r = math.sqrt(rng.random()) * 130
        f = fronds[i % 3]
        stamp(c, f, CELL / 2 + math.cos(a) * r, CELL / 2 + math.sin(a) * r, a + rng.uniform(-.7, .7),
              rng.uniform(80, 115) / f.shape[1], shade=.8 + .9 * i / 70, tint=(.92, 1, .9))
    c = cell(1, 1)
    feathery(c, (.9, 1.5))
    yy, xx = np.mgrid[0:CELL, 0:CELL]
    for k in range(85):
        a = rng.uniform(-math.pi, math.pi)
        r = math.sqrt(rng.random()) * 190
        bx, by = CELL / 2 + math.cos(a) * r, CELL / 2 + math.sin(a) * r
        for _ in range(11):
            px, py = bx + rng.uniform(-22, 22), by + rng.uniform(-22, 22)
            rad = rng.uniform(3.5, 6.5)
            disc = (xx - px) ** 2 + (yy - py) ** 2 < rad * rad
            tone = rng.uniform(.75, 1.15)
            c[disc] = (min(1, .50 * tone), min(1, .40 * tone), min(1, .66 * tone), 1)
    # 4: one palm frond, stalk at the bottom.
    c = cell(0, 2)

    def blade(x0, y0, x1, y1, width, colour):
        vx, vy = x1 - x0, y1 - y0
        t = np.clip(((xx - x0) * vx + (yy - y0) * vy) / (vx * vx + vy * vy), 0, 1)
        near = np.hypot(xx - x0 - t * vx, yy - y0 - t * vy) < width * (1 - t * .85)
        c[near] = (*colour, 1)

    for i in range(46):
        t = i / 46
        y = CELL - 14 - t * (CELL - 70)
        reach = 228 * math.sin(math.pi * (.12 + .8 * t)) ** .7
        for side in (-1, 1):
            tone = rng.uniform(.8, 1.12)
            blade(CELL / 2, y, CELL / 2 + side * reach * rng.uniform(.86, 1.0), y - reach * rng.uniform(.34, .52),
                  rng.uniform(6.5, 9), (.25 * tone, .40 * tone, .15 * tone))
    blade(CELL / 2, CELL, CELL / 2, 24, 7, (.45, .46, .22))
    for cx, cy in ((0, 0), (1, 0), (0, 1), (1, 1), (0, 2)):
            part = cell(cx, cy)
            bleed(part)
            part[..., 3] = np.clip(part[..., 3], 0, 1)
    save(PUBLIC / 'foliage.png', out)


# ---------------------------------------------------------------- trees

SPECIES = [
    # name, atlas cell, fork height, crown centre z, crown radii, primaries, card size, cards, droop
    dict(name='tipa', cell=2, fork=3.0, cz=7.2, rx=5.0, rz=2.9, limbs=5, card=1.25, cards=620, trunk=.34, lobes=9),
    dict(name='platano', cell=1, fork=2.8, cz=6.7, rx=3.9, rz=3.4, limbs=5, card=1.15, cards=560, trunk=.30, lobes=10),
    dict(name='jacaranda', cell=0, fork=2.6, cz=7.0, rx=4.3, rz=2.9, limbs=4, card=1.35, cards=430, trunk=.26, lobes=8),
    dict(name='alamo', cell=2, fork=1.2, cz=5.9, rx=1.7, rz=4.3, limbs=7, card=.95, cards=430, trunk=.24, lobes=7),
]


class Mesh:
    def __init__(self):
        self.v, self.f, self.uv, self.n, self.c = [], [], [], [], []

    def vert(self, p, uv, n, c=1.0):
        self.v.append(Vector(p))
        self.uv.append(uv)
        self.n.append(Vector(n).normalized())
        self.c.append(c)
        return len(self.v) - 1

    def obj(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(p) for p in self.v], [], self.f)
        layer = me.uv_layers.new(name='UVMap')
        col = me.color_attributes.new(name='Col', type='FLOAT_COLOR', domain='POINT')
        for poly in me.polygons:
            poly.use_smooth = True
            for li in poly.loop_indices:
                layer.data[li].uv = self.uv[me.loops[li].vertex_index]
        for i, value in enumerate(self.c):
            col.data[i].color = (value, value, value, 1)
        me.color_attributes.active_color = col
        me.normals_split_custom_set_from_vertices([tuple(n) for n in self.n])
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def tube(mesh, path, radii, sides):
    """A tapered, bent limb. UVs wrap the bark around it and follow its length."""
    rings = []
    length = 0.0
    for i, p in enumerate(path):
        d = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
        side = d.orthogonal().normalized() if not rings else (side - d * side.dot(d)).normalized()
        other = d.cross(side)
        if i:
            length += (p - path[i - 1]).length
        ring = []
        for k in range(sides + 1):
            a = k / sides * math.tau
            n = side * math.cos(a) + other * math.sin(a)
            ring.append(mesh.vert(p + n * radii[i], (k / sides * 2, length / 1.6), n, .55 + .45 * min(1, p.z / 3)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            mesh.f.append((a[k], a[k + 1], b[k + 1], b[k]))


def bend(start, end, lift, rng, steps):
    mid = start.lerp(end, .5) + Vector((rng.uniform(-.3, .3), rng.uniform(-.3, .3), lift))
    return [start.lerp(mid, t).lerp(mid.lerp(end, t), t) for t in (i / steps for i in range(steps + 1))]


def atlas_uv(cell, s, t, pad=.004):
    cx, cy = cell % 2, cell // 2
    return ((cx + pad + s * (1 - 2 * pad)) / 2, 1 - (cy + 1 - pad - t * (1 - 2 * pad)) / ROWS)


def palm(seed, lod):
    """Pindo palm: a ringed trunk under a head of arching, V-shaped fronds."""
    rng = random.Random(seed)
    bark, leaf = Mesh(), Mesh()
    crown = 8.4
    steps = 12 if lod == 0 else 3
    path = [Vector((.25 * math.sin(i / steps * 2.2), 0, crown * i / steps)) for i in range(steps + 1)]
    radii = [(.27 - .09 * i / steps) * (1.0 + (.09 if lod == 0 and i % 2 else 0)) for i in range(steps + 1)]
    radii[0] = .36
    tube(bark, path, radii, 9 if lod == 0 else 5)
    head = path[-1]
    count = 22 if lod == 0 else 11
    segments = 7 if lod == 0 else 3
    for i in range(count):
        yaw = i * 2.399 + rng.uniform(-.2, .2)
        tier = i / count
        out = Vector((math.cos(yaw), math.sin(yaw), 0))
        side = Vector((-out.y, out.x, 0))
        length = rng.uniform(3.4, 4.3)
        angle = 1.25 - 1.55 * tier + rng.uniform(-.12, .12)
        p = head + Vector((0, 0, .15))
        rows = []
        for k in range(segments + 1):
            t = k / segments
            width = (1.5 if lod == 0 else 2.0)
            row = []
            for s, u in ((-1, 0), (0, .5), (1, 1)):
                q = p + side * (s * width / 2) + Vector((0, 0, abs(s) * .22))
                n = (Vector((0, 0, 1)) + out * .45 * t + side * s * .3)
                row.append(leaf.vert(q, atlas_uv(4, u, t), n, .5 + .5 * (1 - tier * .5) * (.45 + .55 * t)))
            rows.append(row)
            a = angle - t * t * 1.9
            p = p + (out * math.cos(a) + Vector((0, 0, math.sin(a)))) * (length / segments)
        for a, b in zip(rows, rows[1:]):
            for j in range(2):
                leaf.f.append((a[j], a[j + 1], b[j + 1], b[j]))
    return bark, leaf


def bush(seed, lod):
    rng = random.Random(seed)
    bark, leaf = Mesh(), Mesh()
    for k in range(5):
        a = k * 2.399
        tube(bark, [Vector((0, 0, 0)), Vector((math.cos(a) * .25, math.sin(a) * .25, .45))], [.035, .01], 4)
    for k in range(70 if lod == 0 else 14):
        d = direction(rng)
        d.z = abs(d.z)
        reach = rng.uniform(.5, 1.0) ** .5
        at = Vector((d.x * .85 * reach, d.y * .85 * reach, .18 + d.z * .9 * reach))
        normal = (d + Vector((0, 0, .5))).normalized()
        card(leaf, at, rng.uniform(.42, .62) * (1 if lod == 0 else 2), d * .5 + direction(rng) * .7 + Vector((0, 0, .5)),
             rng.uniform(0, math.tau), 1, normal, max(.3, min(1, reach * (.45 + .7 * d.z))))
    return bark, leaf


def card(mesh, centre, size, facing, spin, cell, normal, shade):
    """One leaf sprig: a slightly folded quad pair so it never turns into a line."""
    f = facing.normalized()
    u = f.orthogonal().normalized()
    v = f.cross(u)
    u, v = u * math.cos(spin) + v * math.sin(spin), v * math.cos(spin) - u * math.sin(spin)
    ids = []
    for j, t in enumerate((0, .5, 1)):
        row = []
        for s in (0, 1):
            p = centre + u * (s - .5) * size + v * (t - .5) * size + f * (.14 * size if j == 1 else 0)
            uv = atlas_uv(cell, s, t)
            row.append(mesh.vert(p, uv, normal, shade))
        ids.append(row)
    for a, b in zip(ids, ids[1:]):
        mesh.f.append((a[0], a[1], b[1], b[0]))


def direction(rng):
    z = rng.uniform(-1, 1)
    a = rng.uniform(0, math.tau)
    r = math.sqrt(1 - z * z)
    return Vector((r * math.cos(a), r * math.sin(a), z))


def tree(spec, seed, lod):
    rng = random.Random(seed)
    bark, leaf = Mesh(), Mesh()
    centre = Vector((0, 0, spec['cz']))
    rx, rz = spec['rx'], spec['rz']
    # The crown is a cluster of lobes, which gives it gaps and an irregular outline.
    lobes = []
    for i in range(spec['lobes']):
        a = i * 2.399 + rng.uniform(-.3, .3)
        h = 1 - 2 * (i + .5) / spec['lobes']
        ring = math.sqrt(max(0, 1 - h * h))
        p = centre + Vector((math.cos(a) * ring * rx * .62, math.sin(a) * ring * rx * .62, h * rz * .62))
        lobes.append((p, rng.uniform(.34, .48) * rx, rng.uniform(.34, .46) * rz))
    lobes.append((centre + Vector((0, 0, rz * .45)), rx * .45, rz * .5))

    sides = 9 if lod == 0 else 5
    base = spec['trunk']
    fork = Vector((rng.uniform(-.15, .15), rng.uniform(-.15, .15), spec['fork']))
    trunk = [Vector((0, 0, -.1)), Vector((0, 0, .35)), fork * .55 + Vector((0, 0, .2)), fork]
    tube(bark, trunk, [base * 1.55, base * 1.05, base * .9, base * .8], sides)
    top = Vector((0, 0, spec['cz'] + rz * .35))
    tube(bark, bend(fork, top, 0, rng, 4 if lod == 0 else 2),
         [base * .72 * (1 - i / (4 if lod == 0 else 2)) + .03 for i in range((4 if lod == 0 else 2) + 1)], sides)
    for i, (p, lr, lh) in enumerate(lobes[:spec['lobes']]):
        start = fork.lerp(top, rng.uniform(0, .45))
        steps = 5 if lod == 0 else 2
        path = bend(start, p, rng.uniform(.3, .9), rng, steps)
        r0 = base * (.5 if i < spec['limbs'] else .3)
        tube(bark, path, [r0 * (1 - .85 * k / steps) for k in range(steps + 1)], 6 if lod == 0 else 4)
        if lod == 0:
            for _ in range(3):
                s = path[rng.randrange(2, steps)]
                e = p + direction(rng) * lr * .85
                tube(bark, bend(s, e, rng.uniform(0, .4), rng, 3), [r0 * .34, r0 * .24, r0 * .15, .012], 4)

    total = spec['cards'] if lod == 0 else spec['cards'] // 6
    size = spec['card'] * (1 if lod == 0 else 2.05)
    weights = [lr * lr for _, lr, _ in lobes]
    for k in range(total):
        p, lr, lh = rng.choices(lobes, weights)[0]
        d = direction(rng)
        reach = rng.uniform(.55, 1.0) ** .5
        at = p + Vector((d.x * lr * reach, d.y * lr * reach, d.z * lh * reach))
        rel = at - centre
        out = Vector((rel.x / rx ** 2, rel.y / rx ** 2, rel.z / rz ** 2)).normalized()
        normal = (out * .75 + d * .45 + Vector((0, 0, .25))).normalized()
        depth = math.sqrt((rel.x / rx) ** 2 + (rel.y / rx) ** 2 + (rel.z / rz) ** 2)
        under = .5 + .5 * max(0, min(1, (rel.z / rz + 1) / 1.5))
        shade = max(.28, min(1.0, depth ** 1.6)) * (.45 + .55 * under)
        # Cards mostly lie across the outward direction, with enough scatter to read from any side.
        facing = out * .55 + direction(rng) * .75 + Vector((0, 0, .35))
        cell = spec['cell']
        if spec['name'] == 'jacaranda' and rz and at.z > spec['cz'] + rz * .25 and rng.random() < .3:
            cell = 3
        card(leaf, at, size * rng.uniform(.75, 1.2), facing, rng.uniform(0, math.tau), cell, normal, shade)
    return bark, leaf


# ---------------------------------------------------------------- export and impostors


def material(name, image, vertex=True):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = bpy.data.images.load(str(image))
    mix = nt.nodes.new('ShaderNodeVectorMath')
    mix.operation = 'MULTIPLY'
    col = nt.nodes.new('ShaderNodeVertexColor')
    col.layer_name = 'Col'
    nt.links.new(tex.outputs['Color'], mix.inputs[0])
    nt.links.new(col.outputs['Color'], mix.inputs[1])
    # A soft fake sun baked from the smooth normals, so the far impostor keeps a lit and a shaded side.
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    dot = nt.nodes.new('ShaderNodeVectorMath')
    dot.operation = 'DOT_PRODUCT'
    nt.links.new(geo.outputs['Normal'], dot.inputs[0])
    dot.inputs[1].default_value = Vector((.45, -.5, .74)).normalized()
    light = nt.nodes.new('ShaderNodeMath')
    light.operation = 'MULTIPLY_ADD'
    light.inputs[1].default_value = .35
    light.inputs[2].default_value = 1.0
    nt.links.new(dot.outputs['Value'], light.inputs[0])
    lit = nt.nodes.new('ShaderNodeVectorMath')
    lit.operation = 'SCALE'
    nt.links.new(mix.outputs[0], lit.inputs[0])
    nt.links.new(light.outputs[0], lit.inputs['Scale'])
    emit = nt.nodes.new('ShaderNodeEmission')
    nt.links.new(lit.outputs[0], emit.inputs['Color'])
    clear = nt.nodes.new('ShaderNodeBsdfTransparent')
    cut = nt.nodes.new('ShaderNodeMath')
    cut.operation = 'GREATER_THAN'
    cut.inputs[1].default_value = .45
    nt.links.new(tex.outputs['Alpha'], cut.inputs[0])
    blend = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(cut.outputs[0], blend.inputs['Fac'])
    nt.links.new(clear.outputs[0], blend.inputs[1])
    nt.links.new(emit.outputs[0], blend.inputs[2])
    nt.links.new(blend.outputs[0], out.inputs['Surface'])
    return mat


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    atlas()
    bark_src = CACHE / 'jacaranda/textures/trunk_diff.jpg'
    im = bpy.data.images.load(str(bark_src))
    im.scale(512, 512)
    im.filepath_raw = str(ROOT / 'client/public/textures/bark_diff.jpg')
    im.file_format = 'JPEG'
    im.save()
    leaf_mat = material('leaf', PUBLIC / 'foliage.png')
    bark_mat = material('bark', bark_src)

    groups = []
    makers = [lambda lod, s=s, spec=spec: tree(spec, 1000 + s, lod) for s, spec in enumerate(SPECIES)]
    names = [spec['name'] for spec in SPECIES] + ['palm', 'bush']
    makers += [lambda lod: palm(2000, lod), lambda lod: bush(3000, lod)]
    for s, make in enumerate(makers):
        for lod in (0, 1):
            bark, leaf = make(lod)
            pair = [bark.obj(f"T{s}L{lod}Bark"), leaf.obj(f"T{s}L{lod}Leaf")]
            pair[0].data.materials.append(bark_mat)
            pair[1].data.materials.append(leaf_mat)
            groups.append((s, lod, pair))
            print(names[s], lod, 'triangles', sum(len(o.data.polygons) * 2 for o in pair))

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.transparent_max_bounces = 64
    scene.view_settings.view_transform = 'Standard'
    scene.render.film_transparent = True
    scene.render.resolution_x = scene.render.resolution_y = CELL
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    cam_data = bpy.data.cameras.new('side')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = 11.0
    cam = bpy.data.objects.new('side', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (0, -40, 5.5)
    cam.rotation_euler = (math.pi / 2, 0, 0)
    sheet = np.zeros((CELL, CELL * len(makers), 4), dtype=np.float32)
    for s in range(len(makers)):
        for gs, lod, pair in groups:
            for o in pair:
                o.hide_render = not (gs == s and lod == 0)
        scene.render.filepath = str(CACHE / f'impostor{s}.png')
        bpy.ops.render.render(write_still=True)
        view = load(CACHE / f'impostor{s}.png')
        bleed(view)
        sheet[:, s * CELL:(s + 1) * CELL] = view
    save(PUBLIC / 'impostors.png', sheet)

    for _, _, pair in groups:
        for o in pair:
            o.hide_render = False
            o.data.materials.clear()
    bpy.ops.export_scene.gltf(filepath=str(CACHE / 'forest.glb'), export_format='GLB', export_yup=True,
                              export_normals=True, export_texcoords=True, export_materials='NONE',
                              export_vertex_color='ACTIVE', export_all_vertex_colors=True,
                              export_active_vertex_color_when_no_material=True)


main()
