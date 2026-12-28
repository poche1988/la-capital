"""Builds the neighbours of citizens.py on the skeleton of the playable characters.

blender --background --factory-startup --python tools/assets/people/citizen_build.py -- <name>... [look]
Run citizen_atlas.py first; compress with gltfpack afterwards (docs/CHARACTER_SYSTEM.md).

Each file holds the same person three times, `Near`, `Far` and `Tiny`, in one material. COLOR_0 says how the game may paint a vertex:
red dyes the top, green the trousers, blue the hair; alpha is the roughness.
"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from citizens import ATLAS, CITIZENS, HEAD, RECTS  # noqa: E402
from mhuman import CACHE, RETARGET, Body, Garment, retarget, to_rest  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:]
LOWER = 0.052  # the shoulders hang this much lower than on the mannequin of the clips (see build.py)


def skeleton():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(CACHE.parent / 'park/ual.glb'))
    arm = next(o for o in bpy.context.scene.objects if o.type == 'ARMATURE')
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)
    arm.animation_data.action = None
    for b in arm.pose.bones:
        b.matrix_basis.identity()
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
    return arm


def in_atlas(uv, title, crop=(0, 1, 0, 1)):
    """Texture coordinates of a source picture (or of a crop of it) -> those of the atlas."""
    x, y, w, h = RECTS[title]
    u = (uv[:, 0] - crop[0]) / (crop[1] - crop[0])
    v = (1 - uv[:, 1] - crop[2]) / (crop[3] - crop[2])
    return np.stack([(x + u * w) / ATLAS[0], 1 - (y + v * h) / ATLAS[1]], 1)


def atlas_material(name):
    m = bpy.data.materials.new('Citizen')
    m.use_nodes = True
    t = m.node_tree
    s = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    s.inputs['Roughness'].default_value = 0.75
    i = t.nodes.new('ShaderNodeTexImage')
    i.image = bpy.data.images.load(str(CACHE / 'out' / name / 'atlas.png'))
    t.links.new(i.outputs['Color'], s.inputs['Base Color'])
    t.links.new(i.outputs['Alpha'], s.inputs['Alpha'])
    k = t.nodes.new('ShaderNodeTexImage')
    k.image = bpy.data.images.load(str(CACHE / 'out' / name / 'relief.png'))
    k.image.colorspace_settings.name = 'Non-Color'
    f = t.nodes.new('ShaderNodeNormalMap')
    t.links.new(k.outputs['Color'], f.inputs['Color'])
    t.links.new(f.outputs['Normal'], s.inputs['Normal'])
    return m


def build(name):
    c = CITIZENS[name]
    arm = skeleton()
    rest = {b.name: (tuple(arm.matrix_world @ b.head_local), tuple(arm.matrix_world @ b.tail_local)) for b in arm.data.bones}
    body = Body(c['shape'])
    maps, size = retarget(body, rest)
    bone = body.bones.index
    mat = atlas_material(name)
    pieces = []

    def add(title, co, uv, faces, w, paint, near, far):
        """`uv` per corner list (already in the atlas), `paint` RGBA per face or for all; near/far: decimation ratios."""
        used = np.unique([i for f in faces for i, _ in f])
        index = {int(o): n for n, o in enumerate(used)}
        me = bpy.data.meshes.new(title)
        me.from_pydata(to_rest(co[used], w[used], maps, size).tolist(), [], [[index[i] for i, _ in f] for f in faces])
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', np.array([uv[t] for f in faces for _, t in f], np.float32).ravel())
        paint = np.broadcast_to(np.asarray(paint, np.float32), (len(faces), 4))
        layer = me.color_attributes.new('Paint', 'BYTE_COLOR', 'CORNER')
        layer.data.foreach_set('color', np.concatenate([np.repeat(p[None], len(f), 0) for p, f in zip(paint, faces)]).ravel())
        me.color_attributes.active_color = layer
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
        pieces.append((ob, near, far))
        return ob

    suit = Garment(body, 'clothes/' + c['suit'])
    shoes = Garment(body, 'clothes/' + c['shoes'])
    label = suit.islands()
    span = {k: (suit.co[label == k][:, 2].min(), suit.co[label == k][:, 2].max()) for k in set(label)}
    hip, chest = body.joint('pelvis')[2], body.joint('spine-2')[2]
    top = [not (span[label[f[0][0]]][0] < hip - 0.12 and span[label[f[0][0]]][1] < chest) for f in suit.faces]
    dye = c.get('dye', (1, 1))
    # A hair of air between cloth and skin, so the skin never shows through while walking.
    n = np.zeros_like(suit.co)
    for f in suit.faces:
        ids = [i for i, _ in f]
        n[ids] += np.cross(suit.co[ids[1]] - suit.co[ids[0]], suit.co[ids[2]] - suit.co[ids[0]])
    n /= np.maximum(1e-12, np.linalg.norm(n, axis=1, keepdims=True))
    suit.co += n * 0.003
    paint = [(dye[0], 0, 0, 0.86) if t else (0, dye[1], 0, 0.84) for t in top]
    count = sum(len(f) - 2 for f in suit.faces)
    add('Suit', suit.co, in_atlas(suit.uv, 'suit'), suit.faces, suit.w, paint, min(1, 4600 / count), min(1, 1050 / count))

    ankle = body.joint('l-ankle')[2]
    hidden = suit.hidden | shoes.hidden
    z = body.co[:, 2]
    seen = [f for f in body.faces if not all(i in hidden for i, _ in f) and max(z[i] for i, _ in f) > ankle - 0.02]
    face_uv = lambda f: body.uv[[t for _, t in f]]
    inside = lambda p: p[:, 0].min() > HEAD[0] and p[:, 0].max() < HEAD[1] and (1 - p[:, 1]).min() > HEAD[2] and (1 - p[:, 1]).max() < HEAD[3]
    is_head = [inside(face_uv(f)) and body.w[f[0][0], bone('head')] + body.w[f[0][0], bone('neck_01')] > 0.3 for f in seen]
    skin = (0, 0, 0, 0.55)
    head = [f for f, h in zip(seen, is_head) if h]
    rest_of = [f for f, h in zip(seen, is_head) if not h]
    add('Head', body.co, in_atlas(body.uv, 'head', HEAD), head, body.w, skin, min(1, 3000 / (2 * len(head))), 430 / (2 * len(head)))
    if rest_of:
        add('Limbs', body.co, in_atlas(body.uv, 'body'), rest_of, body.w, skin, min(1, 2600 / (2 * len(rest_of))), 300 / (2 * len(rest_of)))

    high = body.joint('l-ankle')[2] + (0.1 if c['suit'] in ('female_elegantsuit01', 'female_casualsuit02') else 0.035)
    sock = [f for f in shoes.faces if all(shoes.co[i][2] < high for i, _ in f)]
    tris = sum(len(f) - 2 for f in sock)
    add('Shoes', shoes.co, in_atlas(shoes.uv, 'shoes'), sock, shoes.w, (0, 0, 0, 0.6), min(1, 900 / tris), 170 / tris)
    eyes = Garment(body, 'eyes/low-poly')
    add('Eyes', eyes.co, in_atlas(eyes.uv, 'eyes'), eyes.faces, eyes.w, (0, 0, 0, 0.1), 1, 0.5)
    brows = Garment(body, 'eyebrows/eyebrow' + c['brow'])
    add('Brows', brows.co, in_atlas(brows.uv, 'brow'), brows.faces, brows.w, (0, 0, 0, 0.9), 1, 0)
    lashes = Garment(body, 'eyelashes/eyelashes02')
    add('Lashes', lashes.co, in_atlas(lashes.uv, 'lash'), lashes.faces, lashes.w, (0, 0, 0, 0.9), 1, 0)

    hair = Garment(body, 'hair/' + c['hair'])
    w = np.zeros_like(hair.w)
    w[:, bone('head')] = 1
    neck = body.joint('neck')
    if c['hair'] == 'long01':  # to the shoulder blades instead of the waist
        low = hair.co[:, 2] < neck[2] - 0.04
        hair.co[low, 2] = neck[2] - 0.04 - (neck[2] - 0.04 - hair.co[low, 2]) * 0.45
    k = np.clip((neck[2] + 0.01 - hair.co[:, 2]) / 0.1, 0, 1)  # lengths rest on the back
    w[:, bone('head')], w[:, bone('spine_03')] = 1 - 0.7 * k, 0.7 * k
    tris = sum(len(f) - 2 for f in hair.faces)
    add('Hair', hair.co, in_atlas(hair.uv, 'hair'), hair.faces, w, (0, 0, 1, 0.6), min(1, 3000 / tris), min(1, 950 / tris))

    result = []
    for lod in ('Near', 'Far', 'Tiny'):
        copies = []
        for ob, near, far in pieces:
            ratio = {'Near': near, 'Far': far, 'Tiny': far * (0.12 if ob.name.startswith('Hair') else 0.26)}[lod]
            if not ratio or (lod == 'Tiny' and ob.name.startswith('Eyes')):
                continue
            copy = ob.copy()
            copy.data = ob.data.copy()
            bpy.context.scene.collection.objects.link(copy)
            if ratio < 1:
                d = copy.modifiers.new('LOD', 'DECIMATE')
                d.ratio = ratio
                bpy.context.view_layer.objects.active = copy
                bpy.ops.object.modifier_apply(modifier=d.name)
            copies.append(copy)
        bpy.ops.object.select_all(action='DESELECT')
        for o in copies:
            o.select_set(True)
        bpy.context.view_layer.objects.active = copies[0]
        bpy.ops.object.join()
        one = bpy.context.view_layer.objects.active
        one.name = one.data.name = lod
        one.parent = arm
        one.modifiers.new('Rig', 'ARMATURE').object = arm
        result.append(one)
    for ob, _, _ in pieces:
        bpy.data.objects.remove(ob, do_unlink=True)
    tris = [sum(len(p.vertices) - 2 for p in o.data.polygons) for o in result]
    ztop = max((o.matrix_world @ v.co).z for o in result for v in o.data.vertices)
    print('BUILT', name, 'triangles', tris, 'height', round(ztop, 3), flush=True)
    bpy.ops.export_scene.gltf(filepath=str(CACHE / f'{name}.glb'), export_format='GLB', export_animations=False, export_rest_position_armature=True,
                              export_vertex_color='ACTIVE', export_image_format='WEBP', export_image_quality=84)
    return arm, result


def look(name, arm, bodies):
    """Two pictures to judge the result by: the whole figure mid-step, near and far, and the face."""
    scene = bpy.context.scene
    arm.animation_data.action = bpy.data.actions['Walk_Loop']
    if bpy.data.actions['Walk_Loop'].slots:
        arm.animation_data.action_slot = bpy.data.actions['Walk_Loop'].slots[0]
    scene.frame_set(6)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 380, 620
    scene.view_settings.view_transform = 'Standard'
    # The dyes, as the game puts them.
    t = bodies[0].data.materials[0].node_tree
    s = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = s.inputs['Base Color'].links[0].from_node
    att = t.nodes.new('ShaderNodeVertexColor')
    att.layer_name = 'Paint'
    sep = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(att.outputs['Color'], sep.inputs['Color'])
    last = tex.outputs['Color']
    for ch, colour in zip(('Red', 'Green', 'Blue'), ((0.32, 0.45, 0.62), (0.1, 0.14, 0.24), CITIZENS[name]['hair_colour'])):
        mix = t.nodes.new('ShaderNodeMix')
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        sockets = [i for i in mix.inputs if i.type == 'RGBA']
        t.links.new(sep.outputs[ch], mix.inputs[0])
        t.links.new(last, sockets[0])
        sockets[1].default_value = (*(x ** (2.2 if ch == 'Blue' else 1) for x in colour), 1)
        last = next(o for o in mix.outputs if o.type == 'RGBA')
    t.links.new(last, s.inputs['Base Color'])
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0.42, 0.46, 0.52, 1)
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy, sun.angle = 3, 0.05
    so = bpy.data.objects.new('sun', sun)
    so.rotation_euler = (0.8, 0.1, -0.6)
    scene.collection.objects.link(so)
    cam = bpy.data.cameras.new('c')
    co = bpy.data.objects.new('c', cam)
    scene.collection.objects.link(co)
    scene.camera = co
    for tag, at, aim, lens, lod in (('full', (-1.3, -4.4, 1.5), (0, 0, 0.92), 62, 0), ('face', (-0.45, -1.25, 1.68), (0, 0, 1.6), 75, 0), ('far', (-1.3, -4.4, 1.5), (0, 0, 0.92), 62, 1), ('back', (1.6, 4.2, 1.5), (0, 0, 0.92), 62, 0)):
        for i, o in enumerate(bodies):
            o.hide_render = i != lod
        co.location, cam.lens = at, lens
        co.rotation_euler = (Vector(aim) - co.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(CACHE / 'out' / name / f'look-{tag}.png')
        bpy.ops.render.render(write_still=True)


for title in [a for a in args if a != 'look']:
    made = build(title)
    if 'look' in args:
        look(title, *made)
