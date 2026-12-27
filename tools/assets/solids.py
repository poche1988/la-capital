"""Solid-modelling helpers for the generated props: every part is written in game axes (x, y up, z forward)."""
from math import cos, pi, radians, sin

import bmesh
import bpy
from mathutils import Matrix, Vector

BLACK = (0.02, 0.02, 0.022)
groups = {}
# Steps of a rounded edge when the caller does not say.
SEGMENTS = 2


def put(mesh, bm, colour=BLACK, bevel=0.0, segments=None):
    bm.normal_update()
    if bevel:
        edges = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > radians(28)]
        bmesh.ops.bevel(bm, geom=edges, offset=bevel, segments=segments or SEGMENTS, profile=0.6, affect='EDGES', clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('part')
    bm.to_mesh(me)
    bm.free()
    layer = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    for d in layer.data:
        d.color = (*colour, 1)
    groups.setdefault(mesh, []).append(me)
    return me


def hull(rings, close=True):
    """Lofts closed rings of points."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in r] for r in rings]
    n = len(rings[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if close:
        bm.faces.new(vs[0][::-1])
        bm.faces.new(vs[-1])
    return bm


def box(mesh, x, y, z, w, h, d, colour=BLACK, bevel=0.008, rx=0.0, ry=0.0, rz=0.0, taper=1.0):
    """Centred box; taper shrinks its front (+z) face in x."""
    m = Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')
    ring = lambda s, k: [m @ Vector((sx * w / 2 * k, sy * h / 2, s * d / 2)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return put(mesh, hull([ring(-1, 1), ring(1, taper)]), colour, bevel)


def both(f):
    for s in (1, -1):
        f(s)


def prism(mesh, outline, x0, x1, colour=BLACK, bevel=0.008):
    """(z, y) outline extruded in x."""
    return put(mesh, hull([[Vector((x, y, z)) for z, y in outline] for x in (x0, x1)]), colour, bevel)


def tube(mesh, path, r, colour=BLACK, sides=10, closed=False):
    pts = [Vector(p) for p in path]
    # Rounded corners.
    if not closed and len(pts) > 2:
        out = [pts[0]]
        for a, b, c in zip(pts, pts[1:], pts[2:]):
            k = min(0.09, (a - b).length * 0.4, (c - b).length * 0.4)
            p, q = b + (a - b).normalized() * k, b + (c - b).normalized() * k
            out += [p.lerp(b, t).lerp(b.lerp(q, t), t) for t in (0, 0.33, 0.67, 1)]
        pts = out + [pts[-1]]
    rings, n = [], len(pts)
    up = None
    for i, p in enumerate(pts):
        t = (pts[(i + 1) % n] - pts[i - 1]) if closed or 0 < i < n - 1 else (pts[1] - pts[0] if i == 0 else pts[-1] - pts[-2])
        t.normalize()
        up = (up - t * up.dot(t)).normalized() if up else t.orthogonal().normalized()
        side = t.cross(up)
        rings.append([p + r * (cos(a) * up + sin(a) * side) for a in [2 * pi * j / sides for j in range(sides)]])
    if closed:
        rings.append(rings[0])
    return put(mesh, hull(rings, close=not closed), colour)


def cyl(mesh, at, axis, r, depth, colour=BLACK, sides=20, bevel=0.0, r2=None):
    m = Matrix.Translation(at) @ Vector(axis).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    ring = lambda z, k: [m @ Vector((k * cos(a), k * sin(a), z)) for a in [2 * pi * j / sides for j in range(sides)]]
    return put(mesh, hull([ring(-depth / 2, r), ring(depth / 2, r if r2 is None else r2)]), colour, bevel)


def lathe(mesh, profile, colour, sides=32, move=None):
    """(radius, x) profile around the x axis."""
    move = move or Matrix()
    bm = hull([[move @ Vector((x, r * cos(a), r * sin(a))) for r, x in profile] for a in [2 * pi * j / sides for j in range(sides + 1)]], close=False)
    # hull() closes each ring; the profile is a closed loop, which is what a tyre and a rim need.
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    return put(mesh, bm, colour)


def join(preview, out):
    """One mesh and material per group, baked to Blender axes and exported. `preview`: painted groups and their colour."""
    to_blender = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    for name, parts in groups.items():
        bm = bmesh.new()
        for me in parts:
            bm.from_mesh(me)
        bm.transform(to_blender)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        me.color_attributes.active_color_index = me.color_attributes.render_color_index = 0
        me.set_sharp_from_angle(angle=radians(38))
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        shader = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        shader.inputs['Roughness'].default_value = 0.25 if name in preview else 0.55
        if name in preview:
            shader.inputs['Base Color'].default_value = (*preview[name], 1)
            shader.inputs['Coat Weight'].default_value = 1
        elif 'Glass' in name:
            shader.inputs['Base Color'].default_value = (0.05, 0.1, 0.12, 1)
            shader.inputs['Alpha'].default_value = 0.35
        else:
            c = m.node_tree.nodes.new('ShaderNodeVertexColor')
            c.layer_name = 'Color'
            m.node_tree.links.new(c.outputs['Color'], shader.inputs['Base Color'])
        me.materials.append(m)
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        print('PART', name, sum(len(p.vertices) - 2 for p in me.polygons))
    bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_vertex_color='MATERIAL', export_all_vertex_colors=False, export_materials='EXPORT')
