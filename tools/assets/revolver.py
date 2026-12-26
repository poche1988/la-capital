"""Six-shot revolver, generic. Grip at the origin, barrel along +z, y up. Muzzle at (0, 0.062, 0.2).

blender --background --factory-startup --python tools/assets/revolver.py -- [preview]
npx -y gltfpack@1.3.0 -i tools/worldgen/cache/park/revolver.glb -o client/public/models/revolver.glb -c -kn -km
"""
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from solids import box, cyl, join, prism, tube  # noqa: E402

CACHE = Path(__file__).resolve().parents[1] / 'worldgen/cache/park'
bpy.ops.wm.read_factory_settings(use_empty=True)
STEEL, DARK, WOOD, BRASS = (0.33, 0.34, 0.36), (0.02, 0.02, 0.022), (0.16, 0.055, 0.02), (0.6, 0.4, 0.12)

G = 'Gun'
cyl(G, (0, 0.062, 0.135), (0, 0, 1), 0.0085, 0.13, STEEL, 16, 0.001)  # barrel
cyl(G, (0, 0.062, 0.2005), (0, 0, 1), 0.0052, 0.001, DARK, 12)
prism(G, [(0.075, 0.066), (0.198, 0.066), (0.198, 0.074), (0.075, 0.076)], -0.004, 0.004, STEEL, 0.001)  # rib
prism(G, [(0.172, 0.073), (0.194, 0.073), (0.19, 0.083), (0.184, 0.083)], -0.0016, 0.0016, DARK, 0)  # front sight
prism(G, [(0.077, 0.045), (0.155, 0.047), (0.16, 0.052), (0.16, 0.058), (0.077, 0.058)], -0.0055, 0.0055, STEEL, 0.002)  # ejector shroud
cyl(G, (0, 0.05, 0.045), (0, 0, 1), 0.0205, 0.044, STEEL, 24, 0.002)  # cylinder
for k in range(6):
    a = pi / 2 + k * pi / 3
    cyl(G, (0.013 * cos(a), 0.05 + 0.013 * sin(a), 0.0673), (0, 0, 1), 0.0045, 0.001, DARK, 10)
    b = a + pi / 6
    box(G, 0.0205 * cos(b), 0.05 + 0.0205 * sin(b), 0.052, 0.006, 0.004, 0.026, DARK, 0.001, rz=b - pi / 2)
    cyl(G, (0.013 * cos(a), 0.05 + 0.013 * sin(a), 0.0222), (0, 0, 1), 0.0052, 0.0015, BRASS, 10)
# Frame: top strap, recoil shield, lower strap.
prism(G, [(0.0, 0.071), (0.08, 0.071), (0.08, 0.078), (0.0, 0.08)], -0.006, 0.006, STEEL, 0.0015)
prism(G, [(-0.024, 0.03), (0.02, 0.022), (0.02, 0.078), (0.0, 0.08), (-0.012, 0.068), (-0.026, 0.055)], -0.0085, 0.0085, STEEL, 0.002)
prism(G, [(-0.01, 0.018), (0.08, 0.026), (0.08, 0.036), (0.0, 0.032)], -0.0075, 0.0075, STEEL, 0.002)
prism(G, [(0.069, 0.028), (0.08, 0.028), (0.08, 0.078), (0.069, 0.078)], -0.0075, 0.0075, STEEL, 0.0015)
prism(G, [(-0.034, 0.062), (-0.018, 0.058), (-0.01, 0.074), (-0.02, 0.086), (-0.036, 0.087), (-0.034, 0.081), (-0.024, 0.078)], -0.0035, 0.0035, DARK, 0.001)  # hammer
prism(G, [(0.004, 0.077), (0.016, 0.077), (0.013, 0.084), (0.005, 0.084)], -0.005, 0.005, DARK, 0.0008)  # rear sight
tube(G, [(0, 0.024, 0.052), (0, 0.004, 0.046), (0, -0.004, 0.026), (0, 0.004, 0.002), (0, 0.016, -0.004)], 0.0028, STEEL, 8)  # guard
tube(G, [(0, 0.026, 0.026), (0, 0.012, 0.03), (0, 0.002, 0.026)], 0.0026, DARK, 6)  # trigger
prism(G, [(0.0, 0.03), (-0.026, 0.044), (-0.036, 0.022), (-0.052, -0.045), (-0.05, -0.054), (-0.014, -0.058), (-0.014, -0.04), (-0.006, -0.005)], -0.0135, 0.0135, WOOD, 0.006)
for s in (1, -1):
    cyl(G, (s * 0.0135, -0.012, -0.026), (1, 0, 0), 0.0035, 0.002, BRASS, 10)
join({}, CACHE / 'revolver.glb')

if 'preview' in sys.argv:
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 640, 420
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0.7, 0.75, 0.8, 1)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    cam.data.lens = 70
    cam.data.clip_start = 0.01
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.location = (0.45, -0.3, 0.16)
    cam.rotation_euler = (Vector((0, -0.075, 0.02)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.filepath = str(CACHE / 'revolver.png')
    bpy.ops.render.render(write_still=True)
