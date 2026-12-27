"""Builds one character on the game skeleton, exports it and renders its portraits.

blender --background --factory-startup --python tools/assets/people/build.py -- <name> [portraits]
Run textures.py <name> first. Then compress with gltfpack (see docs/CHARACTER_SYSTEM.md).

Meshes: Skin (always visible), Torso (skin under the shirt, shown bare-chested), Shirt, Legs, Shoes, Eyes, Brows, Hair.
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cast import CAST  # noqa: E402
from mhuman import CACHE, RETARGET, SYS, Body, Garment, retarget, to_rest  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
name, c = args[0], CAST[args[0]]
small = c.get('small', False)
tex = CACHE / 'out' / name

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(CACHE.parent / 'park/ual.glb'))
arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
for o in list(bpy.context.scene.objects):
    if o.type == 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)
arm.animation_data.action = None
for b in arm.pose.bones:
    b.matrix_basis.identity()
# The shoulders of the game skeleton sit 5 cm higher than on a real neck and look shrugged. The clips only turn these
# bones, so the arms can hang lower (the client drops the constant position tracks).
LOWER = 0.052
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
arms = [b for b in arm.data.edit_bones if b.name.startswith('DEF-shoulder')]
arms += [k for b in arms for k in b.children_recursive]
drop = arm.matrix_world.inverted().to_3x3() @ Vector((0, 0, -LOWER))
for b in arms:
    b.use_connect = False
for b in arms:
    b.head, b.tail = b.head + drop, b.tail + drop
bpy.ops.object.mode_set(mode='OBJECT')
rest = {b.name: (tuple(arm.matrix_world @ b.head_local), tuple(arm.matrix_world @ b.tail_local)) for b in arm.data.bones}

body = Body(c['shape'])
maps, size = retarget(body, rest)
bone = body.bones.index


def material(title, image, rough, normal=None, metal=0.0):
    m = bpy.data.materials.new(title)
    m.use_nodes = True
    t = m.node_tree
    s = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    s.inputs['Roughness'].default_value = rough
    s.inputs['Metallic'].default_value = metal
    if isinstance(image, tuple):
        s.inputs['Base Color'].default_value = (*image, 1)
        return m
    i = t.nodes.new('ShaderNodeTexImage')
    i.image = bpy.data.images.load(str(tex / image), check_existing=True)
    t.links.new(i.outputs['Color'], s.inputs['Base Color'])
    if image.endswith('png'):
        t.links.new(i.outputs['Alpha'], s.inputs['Alpha'])
    if normal:
        k = t.nodes.new('ShaderNodeTexImage')
        k.image = bpy.data.images.load(str(tex / normal))
        k.image.colorspace_settings.name = 'Non-Color'
        f = t.nodes.new('ShaderNodeNormalMap')
        t.links.new(k.outputs['Color'], f.inputs['Color'])
        t.links.new(f.outputs['Normal'], s.inputs['Normal'])
    return m


def add(title, co, uv, faces, w, mat, ratio=1.0):
    """Mesh in the rest pose of the game skeleton, at most four weights per vertex."""
    used = np.unique([i for f in faces for i, _ in f])
    index = {int(o): n for n, o in enumerate(used)}
    pos = to_rest(co[used], w[used], maps, size)
    me = bpy.data.meshes.new(title)
    me.from_pydata(pos.tolist(), [], [[index[i] for i, _ in f] for f in faces])
    if uv is not None:
        layer = me.uv_layers.new(name='UVMap')
        layer.data.foreach_set('uv', np.array([uv[t] for f in faces for _, t in f], dtype=np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(mat)
    ob = bpy.data.objects.new(title, me)
    bpy.context.scene.collection.objects.link(ob)
    weights = w[used].copy()
    order = np.argsort(-weights, axis=1)
    for j in range(4, weights.shape[1]):
        weights[np.arange(len(weights)), order[:, j]] = 0
    weights /= weights.sum(1, keepdims=True)
    for j, b in enumerate(body.bones):
        rows = np.where(weights[:, j] > 0.002)[0]
        if len(rows):
            g = ob.vertex_groups.new(name=RETARGET[b][0])
            for r in rows:
                g.add([int(r)], float(weights[r, j]), 'REPLACE')
    if ratio < 1:
        d = ob.modifiers.new('LOD', 'DECIMATE')
        d.ratio = ratio
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=d.name)
    ob.parent = arm
    ob.modifiers.new('Rig', 'ARMATURE').object = arm
    return ob


# ---------------------------------------------------------------- clothes and skin
suit = Garment(body, 'clothes/male_casualsuit06')
label = suit.islands()
lowest = {k: suit.co[label == k][:, 2].min() for k in set(label)}
is_legs = np.array([lowest[k] < -0.2 for k in label])
arm_w = sum(suit.w[:, bone(b)] for b in ('upperarm_l', 'upperarm_r'))
shirt_faces = [f for f in suit.faces if not is_legs[f[0][0]]]
leg_faces = [f for f in suit.faces if is_legs[f[0][0]]]
if c['shirt'] == 'vest':
    shirt_faces = [f for f in shirt_faces if all(arm_w[i] < 0.42 for i, _ in f)]
    # Even out the cut around the armholes.
    edges = {}
    for f in shirt_faces:
        for (a, _), (b, _) in zip(f, f[1:] + f[:1]):
            edges[frozenset((a, b))] = edges.get(frozenset((a, b)), 0) + 1
    near = {}
    for e, count in edges.items():
        if count == 1 and all(arm_w[i] > 0.05 for i in e):
            a, b = e
            near.setdefault(a, []).append(b)
            near.setdefault(b, []).append(a)
    for _ in range(12):
        moved = {i: (suit.co[i] + suit.co[k].mean(0)) / 2 for i, k in near.items() if len(k) == 2}
        for i, at in moved.items():
            suit.co[i] = at

waist = suit.co[is_legs][:, 2].max()
knee = body.joint('l-knee')[2]
# Loose shirt: clear of the skin everywhere, and of the waistband at the hem.
n = np.zeros_like(suit.co)
for f in shirt_faces:
    ids = [i for i, _ in f]
    n[ids] += np.cross(suit.co[ids[1]] - suit.co[ids[0]], suit.co[ids[2]] - suit.co[ids[0]])
n /= np.maximum(1e-12, np.linalg.norm(n, axis=1, keepdims=True))
loose = np.clip((waist + 0.05 - suit.co[:, 2]) / 0.08, 0, 1)
suit.co += np.where(is_legs, 0, 0.003 + 0.012 * loose)[:, None] * n
hem = knee + 0.045
if c['shorts'] is not None:
    leg_faces = [f for f in leg_faces if any(suit.co[i][2] > hem for i, _ in f)]
    for side in ('l', 'r'):
        a, b = body.joint(f'{side}-upper-leg'), body.joint(f'{side}-knee')
        on = is_legs & (suit.co[:, 0] * (1 if side == 'l' else -1) > 0)
        t = np.clip((a[2] - suit.co[on][:, 2]) / (a[2] - hem), 0, 1)
        axis = a + (b - a) * np.clip((a[2] - suit.co[on][:, 2]) / (a[2] - b[2]), 0, 1)[:, None]
        out = suit.co[on] - axis
        out[:, 2] = 0
        out /= np.maximum(1e-6, np.linalg.norm(out, axis=1, keepdims=True))
        suit.co[on] += out * (0.004 + 0.016 * t)[:, None]
    low = is_legs & (suit.co[:, 2] < hem)
    suit.co[low, 2] = hem

hidden = suit.hidden
z = body.co[:, 2]
body_arm = sum(body.w[:, bone(b)] for b in ('upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'))
skin_faces, torso_faces = [], []
for f in body.faces:
    ids = [i for i, _ in f]
    if max(z[i] for i in ids) < body.joint('l-ankle')[2] + 0.03:
        continue  # inside the shoe
    if not all(i in hidden for i in ids):
        skin_faces.append(f)
        continue
    h = max(z[i] for i in ids)
    if h < waist - 0.035:
        if c['shorts'] is not None and h < hem + 0.03:
            skin_faces.append(f)
    elif c['shirt'] == 'vest':
        if max(body_arm[i] for i in ids) > 0.2:
            skin_faces.append(f)
    elif c['shirt'] not in ('uniform', 'sport'):
        torso_faces.append(f)

skin = material('Skin', 'skin.jpg', 0.52)
add('Skin', body.co, body.uv, skin_faces, body.w, skin, 0.3 if small else 0.62)
if torso_faces:
    add('Torso', body.co, body.uv, torso_faces, body.w, material('Torso', 'skin.jpg', 0.52))
add('Shirt', suit.co, suit.uv, shirt_faces, suit.w, material('Shirt', 'shirt.jpg', 0.78, 'shirt_n.jpg'), 0.5 if small else 1)
add('Legs', suit.co, suit.uv, leg_faces, suit.w, material('Legs', 'legs.jpg', 0.82, 'legs_n.jpg'), 0.6 if small else 1)

shoes = Garment(body, 'clothes/shoes02')
top = body.joint('l-ankle')[2] + 0.045
sock = [f for f in shoes.faces if all(shoes.co[i][2] < top + 0.02 for i, _ in f)]
add('Shoes', shoes.co, shoes.uv, sock, shoes.w, material('Shoes', 'shoes.jpg', 0.6), 0.4 if small else 0.8)
eyes = Garment(body, 'eyes/low-poly')
add('Eyes', eyes.co, eyes.uv, eyes.faces, eyes.w, material('Eyes', 'eyes.jpg', 0.12))
brows = Garment(body, 'eyebrows/eyebrow001')
add('Brows', brows.co, brows.uv, brows.faces, brows.w, material('Brows', 'brows.png', 0.8))

if c['hair']:
    hair = Garment(body, c['hair'])
    co, w = hair.co, np.zeros_like(hair.w)
    w[:, bone('head')] = 1
    if c.get('wavy'):
        neck, chin = body.joint('neck'), body.joint('mouth')[2] - 0.02
        tip = body.joint('l-shoulder')[2] - 0.01
        low = co[:, 2].min()
        below = np.clip(chin - co[:, 2], 0, None)
        co[:, 2] = np.where(co[:, 2] < chin, chin - below * (chin - tip) / (chin - low), co[:, 2])
        fall = np.clip((body.joint('l-eye')[2] - co[:, 2]) / 0.25, 0, 1)
        around = np.arctan2(co[:, 0], co[:, 1] - neck[1])
        radial = np.stack([np.sin(around), np.cos(around), np.zeros(len(co))], 1)
        wave = np.sin(co[:, 2] * 95 + around * 7) + 0.8 * np.sin(co[:, 2] * 58 + around * 13 + 1)
        co += radial * ((0.008 + 0.009 * wave) * fall + 0.012 * fall ** 2)[:, None]
        co[:, 0] += 0.008 * fall * np.sin(co[:, 2] * 60 + around * 7)
        # Lengths rest on the shoulders: keep them outside the back and chest.
        k = np.clip((neck[2] + 0.02 - co[:, 2]) / 0.09, 0, 1)
        w[:, bone('head')] = 1 - 0.65 * k
        w[:, bone('spine_03')] = 0.65 * k
        skin_co = body.co[:13380]
        for i in np.where(k > 0)[0]:
            near = skin_co[np.argmin(((skin_co - co[i]) ** 2).sum(1))]
            r_h, r_s = np.hypot(*(co[i, :2] - neck[:2])), np.hypot(*(near[:2] - neck[:2]))
            if r_h < r_s + 0.02:
                co[i, :2] = neck[:2] + (co[i, :2] - neck[:2]) * (r_s + 0.02) / max(r_h, 1e-3)
    else:
        centre = body.joint('head-2') - [0, 0, 0.1]
        co -= (co - centre) * 0.012
    add('Hair', co, hair.uv, hair.faces, w, material('Hair', 'hair.png', 0.68))

if c.get('cap'):
    # Service cap (or, with visor='long', a sports cap): a dome that clears the hair and a curved visor, rigid on the head.
    peak, sag = (0.088, 0.024) if c.get('visor') == 'long' else (0.068, 0.016)
    skull = body.co[:13380][body.w[:13380, bone('head')] > 0.9]
    eye, crown = body.joint('l-eye'), skull[:, 2].max()
    base = eye[2] + 0.048
    ring = skull[np.abs(skull[:, 2] - base) < 0.012]
    lo, hi = ring[:, :2].min(0), ring[:, :2].max(0)
    centre, half = (lo + hi) / 2, (hi - lo) / 2 + 0.013
    rise = crown + (0.024 if c.get('visor') == 'long' else 0.02) - base
    n, co, faces = 20, [], []
    levels = [(1.0, -0.012), (1.03, 0.25), (1.0, 0.55), (0.86, 0.8), (0.55, 0.96), (0.03, 1.0)]
    if c.get('visor') == 'long':
        levels = [(1.0, -0.04), (1.02, 0.18), (0.98, 0.4), (0.88, 0.62), (0.7, 0.81), (0.42, 0.945), (0.09, 0.995), (0.085, 1.03), (0.01, 1.04)]
    for r, h in levels:
        co += [[centre[0] + half[0] * r * np.sin(a), centre[1] - half[1] * r * np.cos(a), base + rise * h] for a in 2 * np.pi * np.arange(n) / n]
    for k in range(len(levels) - 1):
        faces += [[(k * n + j, 0), (k * n + (j + 1) % n, 0), ((k + 1) * n + (j + 1) % n, 0), ((k + 1) * n + j, 0)] for j in range(n)]
    start, m = len(co), 9
    for t, drop in ((0.0, 0.004), (0.55, -0.003), (1.0, -0.016), (1.0, -0.021), (0.0, -0.004)):
        for a in np.linspace(-1.05, 1.05, m):
            co.append([centre[0] + half[0] * (1.0 + 0.04 * t) * np.sin(a), centre[1] - half[1] * np.cos(a) - peak * t * np.cos(a * 1.2), base + drop - sag * t * abs(np.sin(a)) ** 2])
    for k in range(4):
        faces += [[(start + k * m + j, 0), (start + k * m + j + 1, 0), (start + (k + 1) * m + j + 1, 0), (start + (k + 1) * m + j, 0)] for j in range(m - 1)]
    w = np.zeros((len(co), len(body.bones)))
    w[:, bone('head')] = 1
    add('Cap', np.array(co), None, faces, w, material('Cap', c['cap'], 0.8))

if c.get('necklace'):
    # Chain: small links on a ring resting around the base of the neck.
    neck = body.joint('neck')
    skin_co = body.co[:13380]
    trunk = skin_co[(body.w[:13380, bone('head')] < 0.3) & (body.w[:13380][:, [bone('upperarm_l'), bone('upperarm_r')]].sum(1) < 0.1)]
    co, faces, links, sides = [], [], 56, 5
    ring = []
    for i in range(links):
        a = 2 * np.pi * i / links
        d = np.array([np.sin(a), -np.cos(a)])
        level = neck[2] + 0.012 - 0.042 * (0.5 + 0.5 * np.cos(a))
        band = trunk[np.abs(trunk[:, 2] - level) < 0.014]
        rel = band[:, :2] - neck[:2]
        ahead = rel @ d
        off = np.abs(rel @ [d[1], -d[0]])
        ring.append([*(neck[:2] + d * (ahead[off < 0.02].max() + 0.004)), level])
    ring = np.array(ring)
    ring = (np.roll(ring, 1, 0) + 2 * ring + np.roll(ring, -1, 0)) / 4
    for i in range(links):
        t = ring[(i + 1) % links] - ring[i - 1]
        t /= np.linalg.norm(t)
        u = np.cross(t, [0, 0, 1])
        u /= np.linalg.norm(u)
        v = np.cross(u, t)
        r = 0.0042 if i % 2 else 0.0024
        co += [ring[i] + r * (np.cos(b) * u + np.sin(b) * v) for b in np.linspace(0, 2 * np.pi, sides, endpoint=False)]
        n = (i + 1) % links
        faces += [[(i * sides + j, 0), (i * sides + (j + 1) % sides, 0), (n * sides + (j + 1) % sides, 0), (n * sides + j, 0)] for j in range(sides)]
    w = np.zeros((len(co), len(body.bones)))
    w[:, bone('spine_03')] = 0.7
    w[:, bone('neck_01')] = 0.3
    add('Chain', np.array(co), None, faces, w, material('Chain', (0.72, 0.6, 0.35) if small else (0.6, 0.6, 0.62), 0.28, metal=0.9))

meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
print('TRIS', {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes})
top = max((o.matrix_world @ v.co).z for o in meshes for v in o.data.vertices)
print('HEIGHT', round(top, 3), 'SCALE', round(size, 3))

bpy.ops.export_scene.gltf(filepath=str(CACHE / f'{name}.glb'), export_format='GLB', export_animations=False, use_selection=False, export_rest_position_armature=True, export_image_format='WEBP', export_image_quality=88)
print('EXPORTED', flush=True)

if 'portraits' in args:
    scene = bpy.context.scene
    arm.animation_data.action = bpy.data.actions['Idle_Loop']
    if hasattr(arm.animation_data, 'action_slot') and bpy.data.actions['Idle_Loop'].slots:
        arm.animation_data.action_slot = bpy.data.actions['Idle_Loop'].slots[0]
    scene.frame_set(8)
    scene.render.engine = 'CYCLES'  # EEVEE needs a window on some drivers
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = 480, 720
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0.34, 0.3, 0.33, 1)
    for loc, power, colour, r in [((-2.2, -2.6, 2.7), 150, (1, 0.82, 0.62), 1.2), ((2.6, -1.6, 1.8), 55, (0.65, 0.75, 1), 1.6), ((1.4, 2.4, 2.6), 190, (1, 0.5, 0.35), 0.8)]:
        light = bpy.data.lights.new('l', 'AREA')
        light.energy, light.color, light.size = power, colour, r
        o = bpy.data.objects.new('l', light)
        o.location = loc
        d = Vector((0, 0, 1.2)) - o.location
        o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scene.collection.objects.link(o)
    cam = bpy.data.cameras.new('c')
    cam.lens = 70
    co = bpy.data.objects.new('c', cam)
    scene.collection.objects.link(co)
    scene.camera = co
    shots = {'': ((-0.75, -4.2, 1.45), (0, 0, 1.14), 104), '-face': ((-0.4, -1.55, 1.72), (0, 0, 1.6), 70), '-back': ((1.2, 3.6, 1.6), (0, 0, 1.05), 55)}
    for bare in (False, True):
        for title in ('Torso', 'Shirt'):
            if title in bpy.data.objects:
                bpy.data.objects[title].hide_render = (title == 'Torso') != bare
        for tag, (at, look, lens) in shots.items():
            if bare and tag == '-face':
                continue
            co.location, cam.lens = at, lens
            co.rotation_euler = (Vector(look) - co.location).to_track_quat('-Z', 'Y').to_euler()
            scene.render.filepath = str(tex / f'portrait{"-bare" if bare else ""}{tag}.png')
            bpy.ops.render.render(write_still=True)
