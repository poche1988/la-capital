"""Builds the landmark models headless.

blender --background --factory-startup --python tools/assets/landmarks/build.py -- monumento leones [--preview] [--no-export]
Writes client/public/landmarks/<name>.glb (Meshopt) and tools/assets/landmarks/models.json (trees and triangle counts).
"""
import importlib, json, math, os, subprocess, sys, tempfile, time
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path[:0] = [HERE, os.path.join(HERE, 'models')]
import bpy
from mathutils import Vector
from kit import Kit, ccw

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
names = [a for a in args if not a.startswith('--')]
SURVEY = json.load(open(os.path.join(HERE, 'survey.json')))
OUT = os.path.join(ROOT, 'client', 'public', 'landmarks')
SHOTS = os.path.join(ROOT, 'tools', 'worldgen', 'cache', 'landmarks', 'shots')
MODELS = {}
for f in sorted(os.listdir(os.path.join(HERE, 'models'))):
    if f.endswith('.py') and not f.startswith('_'):
        MODELS.update(importlib.import_module(f[:-3]).MODELS)
for name in SURVEY:     # walks are split into pieces that stream on their own: orono0, orono1...
    base = name.rstrip('0123456789')
    if name not in MODELS and base in MODELS:
        MODELS[name] = MODELS[base]
for base in ('orono', 'cordoba', 'sanmartinpeatonal'):
    MODELS.pop(base, None)


class Site:
    """Survey of one landmark: rings (counter-clockwise, metres east/north of the origin) and which sides face the street."""
    def __init__(s, name):
        s.data = SURVEY.get(name, {'rings': {}, 'points': {}})

    def ring(s, i):
        return [tuple(p) for p in s.data['rings'][i]['ring']]

    def blank(s, i):
        r = s.data['rings'][i]
        return {k for k in range(len(r['ring'])) if k not in r['street']}


def preview(k, coll, name):
    sc = bpy.context.scene
    for e in ('BLENDER_WORKBENCH',):
        sc.render.engine = e
    sh = sc.display.shading
    sh.light, sh.color_type, sh.show_cavity, sh.show_shadows, sh.show_backface_culling = 'STUDIO', 'VERTEX', True, True, True
    sc.display.shadow_shift = .1
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x, sc.render.resolution_y = 1100, 750
    sc.render.film_transparent = False
    w = bpy.data.worlds.new('w'); w.color = (.35, .5, .7); sc.world = w
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens, cam.data.clip_end = 28, 3000
    for o in coll.objects:
        o.hide_render = o.name == 'hit'
    for i, (p, t) in enumerate(k.views):
        cam.location = p
        cam.rotation_euler = (Vector(t) - Vector(p)).to_track_quat('-Z', 'Y').to_euler()
        sc.render.filepath = os.path.join(SHOTS, f'm_{name}_{i}.png')
        bpy.ops.render.render(write_still=True)


info_path = os.path.join(HERE, 'models.json')
jobs = []
os.makedirs(OUT, exist_ok=True)
tmp = tempfile.mkdtemp(prefix='landmarks')
result = {}
for name in names or MODELS:
    t0 = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    k = Kit(name)
    k.views = []
    MODELS[name](k, Site(name))
    coll = bpy.context.scene.collection
    tris = k.build(coll)
    if '--preview' in args:
        preview(k, coll, name)
    if '--hits' in args:        # outline of the solids, for the overlap check
        json.dump([[[round(c, 2) for c in k.hit[0][i]] for i in f] for f in k.hit[1]], open(os.path.join(SHOTS, '..', 'hits', name + '.json'), 'w'))
    if '--no-export' not in args:
        raw = os.path.join(tmp, name + '.glb')
        for o in bpy.context.scene.objects:
            o.hide_render = False
        bpy.ops.export_scene.gltf(filepath=raw, export_format='GLB', export_yup=True, export_apply=True, export_texcoords=False, export_materials='EXPORT', export_cameras=False, export_lights=False, export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
        jobs.append((name, raw, subprocess.Popen(f'npx --yes gltfpack@1.3.0 -i "{raw}" -o "{os.path.join(OUT, name + ".glb")}" -c -kn -km -noq', shell=True)))
    radius = max((math.hypot(v[0], v[1]) for b in k.buf.values() for v in b[0]), default=0)
    result[name] = {'tris': tris, 'radius': round(radius, 1), 'trees': [[round(x, 2), round(-y, 2), s, h] for x, y, s, h in k.trees], 'clear': [[[round(x, 1), round(-y, 1)] for x, y in r] for r in k.clears], 'floors': [[[round(x, 1), round(-y, 1)] for x, y in r] for r in k.floors]}
    print('MODEL', name, tris, 'trees', len(k.trees), 'hit', len(k.hit[1]), f'{time.time() - t0:.1f}s', flush=True)
for name, raw, p in jobs:
    p.wait()
    print('GLB', name, os.path.getsize(raw) // 1024, '->', os.path.getsize(os.path.join(OUT, name + '.glb')) // 1024, 'KB')
if '--no-export' not in args:
    old = json.load(open(info_path)) if os.path.exists(info_path) else {}
    old.update(result)
    json.dump(dict(sorted(old.items())), open(info_path, 'w', newline='\n'), indent=0)
