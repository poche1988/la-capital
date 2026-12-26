"""Service pistol, generic. Same frame as the revolver: grip at the origin, barrel along +z, muzzle near (0, 0.062, 0.2).

blender --background --factory-startup --python tools/assets/pistol.py
npx -y gltfpack@1.3.0 -i tools/worldgen/cache/park/pistol.glb -o client/public/models/pistol.glb -c -kn -km
"""
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from solids import box, cyl, join, prism, tube  # noqa: E402

CACHE = Path(__file__).resolve().parents[1] / 'worldgen/cache/park'
bpy.ops.wm.read_factory_settings(use_empty=True)
SLIDE, FRAME, DARK, WHITE = (0.045, 0.047, 0.052), (0.02, 0.02, 0.022), (0.006, 0.006, 0.007), (0.7, 0.7, 0.68)

G = 'Gun'
prism(G, [(-0.022, 0.044), (0.186, 0.044), (0.186, 0.07), (0.18, 0.077), (-0.018, 0.077), (-0.022, 0.07)], -0.0125, 0.0125, SLIDE, 0.003)
cyl(G, (0, 0.063, 0.187), (0, 0, 1), 0.0072, 0.006, FRAME, 14)
cyl(G, (0, 0.063, 0.1905), (0, 0, 1), 0.005, 0.001, DARK, 12)
for i in range(6):  # grip serrations
    for s in (1, -1):
        box(G, s * 0.0126, 0.061, -0.013 + i * 0.006, 0.0012, 0.026, 0.0026, DARK, 0)
box(G, 0.0126, 0.066, 0.07, 0.0012, 0.013, 0.036, DARK, 0)  # ejection port
prism(G, [(-0.014, 0.024), (0.176, 0.03), (0.176, 0.044), (-0.022, 0.044)], -0.0115, 0.0115, FRAME, 0.002)
prism(G, [(0.0, 0.032), (-0.026, 0.044), (-0.032, 0.026), (-0.056, -0.056), (-0.052, -0.064), (-0.008, -0.064), (-0.008, -0.052), (0.012, 0.02)], -0.0135, 0.0135, FRAME, 0.005)
tube(G, [(0, 0.03, 0.062), (0, 0.002, 0.056), (0, -0.002, 0.028), (0, 0.008, 0.008)], 0.003, FRAME, 8)
tube(G, [(0, 0.03, 0.03), (0, 0.014, 0.034), (0, 0.005, 0.028)], 0.0026, DARK, 6)
box(G, 0, 0.0795, 0.176, 0.004, 0.006, 0.007, DARK, 0.0008)
for s in (1, -1):
    box(G, s * 0.0058, 0.0795, -0.012, 0.005, 0.006, 0.007, DARK, 0.0008)
    cyl(G, (s * 0.0058, 0.0798, -0.0157), (0, 0, 1), 0.0011, 0.0006, WHITE, 8)
join({}, CACHE / 'pistol.glb')
