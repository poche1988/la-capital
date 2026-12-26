"""Open 4x4 of the player (doors and top off) and its closed version for traffic. Generic classic off-roader, no badges.

blender --background --factory-startup --python tools/assets/offroad.py -- [preview]
npx -y gltfpack@1.3.0 -i tools/worldgen/cache/park/offroad.glb -o client/public/models/offroad.glb -c -kn -km

Everything is written in the car frame of the game: x to the driver's side, y up from the ground, z towards the nose.
Meshes: Paint, Trim (vertex colours), Glass, Front, Rear, Doors, Top, TopGlass, Wheel (centred on its axle).
"""
import sys
from math import cos, pi, sin
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from solids import BLACK, both, box, cyl, hull, join, lathe, prism, put, tube  # noqa: E402

CACHE = Path(__file__).resolve().parents[1] / 'worldgen/cache/park'
bpy.ops.wm.read_factory_settings(use_empty=True)

STEEL, DARK, SEAT, STITCH, RUBBER, RED, AMBER = (
    (0.42, 0.43, 0.45), (0.008, 0.008, 0.009), (0.045, 0.043, 0.045), (0.1, 0.095, 0.09), (0.018, 0.017, 0.017), (0.45, 0.02, 0.02), (0.8, 0.25, 0.02))
AXLES, RADIUS, TRACK = (1.47, -1.47), 0.44, 0.79


# ------------------------------------------------------------------ wheel (axle on x, outer face at +x)
def wheel(mesh, move=None, blocks=26):
    move = move or Matrix()
    R, w = RADIUS, 0.15
    lathe(mesh, [(0.235, -w + 0.02), (0.33, -w - 0.008), (0.405, -w), (R - 0.018, -w + 0.035), (R - 0.018, w - 0.035), (0.405, w), (0.33, w + 0.008), (0.235, w - 0.02)], RUBBER, 40, move)
    for k in range(blocks):
        a = 2 * pi * k / blocks
        for x, turn, size, off in ((0.045, 0.35, 0.075, 0), (-0.045, -0.35, 0.075, 0.5), (0.125, 0, 0.06, 0.5), (-0.125, 0, 0.06, 0)):
            b = a + off * 2 * pi / blocks
            m = move @ Matrix.Rotation(b, 4, 'X') @ Matrix.Translation((x, R - 0.013, 0)) @ Matrix.Rotation(turn, 4, 'Y')
            ring = lambda y, s: [m @ Vector((sx * size / 2 * s, y, sz * 0.03 * s)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            put(mesh, hull([ring(-0.016, 1), ring(0.013, 0.86)]), RUBBER)
    # Rim: barrel, five double spokes, bolts and the hub.
    lathe(mesh, [(0.245, -0.12), (0.245, 0.135), (0.228, 0.14), (0.215, 0.12), (0.205, -0.12)], STEEL, 32, move)
    cyl(mesh, move @ Vector((0.0, 0, 0)), move.to_3x3() @ Vector((1, 0, 0)), 0.215, 0.05, DARK, 24)
    for k in range(5):
        a = 2 * pi * k / 5
        for side in (-0.17, 0.17):
            m = move @ Matrix.Rotation(a + side * 0.55, 4, 'X')
            ring = lambda y, x, hw: [m @ Vector((x + dx, y, dz)) for dx, dz in ((-0.02, -hw), (0.012, -hw), (0.012, hw), (-0.02, hw))]
            put(mesh, hull([ring(0.045, 0.085, 0.02), ring(0.13, 0.095, 0.021), ring(0.222, 0.115, 0.026)]), (0.2, 0.2, 0.215), 0.004, 1)
        c = move @ Matrix.Rotation(a + pi / 5, 4, 'X') @ Vector((0.1, 0.052, 0))
        cyl(mesh, c, move.to_3x3() @ Vector((1, 0, 0)), 0.01, 0.03, STEEL, 6)
    cyl(mesh, move @ Vector((0.085, 0, 0)), move.to_3x3() @ Vector((1, 0, 0)), 0.068, 0.04, (0.2, 0.2, 0.215), 20, 0.006)
    cyl(mesh, move @ Vector((0.11, 0, 0)), move.to_3x3() @ Vector((1, 0, 0)), 0.035, 0.03, DARK, 16, 0.005)


wheel('Wheel')
# Spare on the tailgate, a little off centre.
wheel('Trim', Matrix.Translation((-0.08, 1.04, -2.27)) @ Matrix.Rotation(pi / 2, 4, 'Y'), 20)

# ------------------------------------------------------------------ tub
W = 0.79


def arch(cz, r=0.53, y=0.60, cy=0.5, n=10):
    """Wheel opening, walking forwards."""
    a0 = pi - 0.19
    return [(cz + r * cos(a), cy + r * sin(a)) for a in [a0 + (0.19 - a0) * i / n for i in range(n + 1)]]


side = [(-2.06, 0.62), *arch(-1.47), (0.70, 0.60), (0.70, 1.235), (0.60, 1.235), (0.555, 1.08), (0.53, 0.87), (0.47, 0.79), (-0.30, 0.79),
        (-0.345, 0.85), (-0.355, 1.225), (-0.47, 1.225), (-0.485, 0.85), (-0.53, 0.79), (-0.93, 0.79), (-1.03, 0.87), (-1.17, 1.06), (-1.23, 1.235), (-2.06, 1.235)]
both(lambda s: prism('Paint', side, s * (W - 0.055), s * W, bevel=0.01))
box('Paint', 0, 0.93, -2.06, 2 * W - 0.01, 0.62, 0.05, bevel=0.015)  # tailgate
both(lambda s: tube('Paint', [(s * (W - 0.02), 1.24, -1.24), (s * (W - 0.02), 1.24, -2.06)], 0.026, sides=8))
box('Paint', 0, 1.242, -2.065, 2 * W - 0.02, 0.045, 0.05, bevel=0.012)
box('Trim', 0, 0.635, -0.68, 2 * W - 0.1, 0.05, 2.72, (0.03, 0.03, 0.032))  # floor mat
box('Trim', 0, 0.52, -0.1, 0.9, 0.16, 3.9, DARK)  # chassis
both(lambda s: box('Trim', s * 0.6, 0.9, -1.55, 0.3, 0.48, 0.95, (0.03, 0.03, 0.032), 0.03))  # inner wheel boxes
both(lambda s: box('Trim', s * 0.62, 0.68, 1.42, 0.12, 0.3, 1.05, DARK))
for z in AXLES:
    tube('Trim', [(-0.62, RADIUS, z), (0.62, RADIUS, z)], 0.045, DARK)
    cyl('Trim', (0.12, RADIUS, z), (0, 0, 1), 0.14, 0.22, DARK, 14, 0.02)
    both(lambda s: tube('Trim', [(s * 0.52, RADIUS, z), (s * 0.47, 0.78, z - 0.05)], 0.032, (0.35, 0.02, 0.02), 8))

# ------------------------------------------------------------------ nose: cowl, wings, bonnet, grille


def section(z, half, top, low, crown):
    """Bonnet cross-section: flat sides, rounded shoulders and a gentle crown."""
    pts = [(-half, low), (half, low), (half, top - 0.075), (half - 0.018, top - 0.03), (half - 0.07, top - 0.004)]
    pts += [(half * k, top + crown * (1 - k * k)) for k in (0.62, 0.3, 0, -0.3, -0.62)]
    pts += [(-half + 0.07, top - 0.004), (-half + 0.018, top - 0.03), (-half, top - 0.075)]
    return [Vector((x, y, z)) for x, y in pts]


put('Paint', hull([section(0.72, 0.735, 1.225, 0.82, 0.028), section(1.2, 0.695, 1.205, 0.82, 0.03), section(1.75, 0.645, 1.165, 0.8, 0.028),
                   section(1.9, 0.63, 1.135, 0.8, 0.022), section(1.945, 0.62, 1.095, 0.8, 0.012)]), bevel=0.006, segments=1)
box('Paint', 0, 1.0, 0.67, 2 * W - 0.02, 0.48, 0.12, bevel=0.012)  # firewall and cowl
box('Trim', 0, 1.243, 0.68, 1.2, 0.012, 0.07, DARK, 0.003)  # cowl vent
box('Trim', 0, 1.0, 0.722, 1.5, 0.4, 0.006, DARK, 0)  # panel gap behind the bonnet
# Bonnet scoop with a dark mouth, latches, footman loop.
put('Paint', hull([[Vector((x, y, z)) for x, y in ((-w, 1.19), (w, 1.19), (w - 0.035, t), (-w + 0.035, t))] for z, w, t in ((0.98, 0.2, 1.232), (1.08, 0.25, 1.262), (1.44, 0.235, 1.258), (1.5, 0.2, 1.215))]), bevel=0.012)
both(lambda s: box('Trim', s * 0.105, 1.268, 1.28, 0.15, 0.014, 0.17, DARK, 0.004, rx=0.02))
both(lambda s: box('Trim', s * 0.6, 1.12, 1.62, 0.03, 0.1, 0.05, BLACK, 0.006))
# Grille: painted face, seven slots, round lamps.
put('Paint', hull([[Vector((x * k, y, z)) for x, y in ((-0.63, 0.76), (0.63, 0.76), (0.64, 1.0), (0.6, 1.085), (0.5, 1.115), (-0.5, 1.115), (-0.6, 1.085), (-0.64, 1.0))] for z, k in ((1.93, 1), (1.985, 0.985))]), bevel=0.014)
for i in range(7):
    x = (i - 3) * 0.092
    box('Trim', x, 0.945, 1.986, 0.056, 0.26, 0.012, DARK, 0.005)
    box('Trim', x, 0.945, 1.99, 0.006, 0.25, 0.01, (0.05, 0.05, 0.055), 0)
both(lambda s: cyl('Trim', (s * 0.475, 0.975, 1.985), (0, 0, 1), 0.108, 0.03, BLACK, 28, 0.006))
both(lambda s: cyl('Front', (s * 0.475, 0.975, 2.0), (0, 0, 1), 0.09, 0.03, (1, 1, 1), 28, 0.01))
both(lambda s: box('Trim', s * 0.475, 0.975, 2.014, 0.17, 0.012, 0.012, (0.1, 0.1, 0.1), 0.003))
both(lambda s: box('Trim', s * 0.83, 0.93, 1.965, 0.13, 0.05, 0.05, AMBER, 0.012))

# ------------------------------------------------------------------ black flares


def flare(cz, points, x0, x1):
    ring_out, ring_in = [], []
    n = len(points)
    for i, (dz, y) in enumerate(points):
        a, b = points[max(0, i - 1)], points[min(n - 1, i + 1)]
        tz, ty = b[0] - a[0], b[1] - a[1]
        l = (tz * tz + ty * ty) ** 0.5
        ring_out.append((cz + dz - ty / l * 0.018, y + tz / l * 0.018))
        ring_in.append((cz + dz + ty / l * 0.018, y - tz / l * 0.018))
    rings = [[Vector((x0, *p[::-1])) for p in (o, i)] + [Vector((x1, *p[::-1])) for p in (i, o)] for o, i in zip(ring_out, ring_in)]
    drop = [Vector((0, -0.03, 0))] * 2
    rings = [[r[0], r[1], r[2] + drop[0], r[3] + drop[1]] for r in rings]
    put('Trim', hull(rings), BLACK, 0.007)


FRONT = [(-0.66, 0.60), (-0.60, 0.72), (-0.50, 0.93), (-0.40, 1.005), (0.34, 1.005), (0.46, 0.975), (0.53, 0.90)]
REAR = [(-0.56, 0.68), (-0.52, 0.86), (-0.43, 0.985), (-0.32, 1.025), (0.32, 1.025), (0.45, 0.965), (0.56, 0.80), (0.63, 0.64)]
both(lambda s: flare(AXLES[0], FRONT, s * 0.60, s * 0.955))
both(lambda s: flare(AXLES[1], REAR, s * 0.76, s * 0.955))
both(lambda s: box('Trim', s * 0.7, 0.84, 1.47, 0.02, 0.3, 0.85, DARK))  # inner wing

# ------------------------------------------------------------------ bumpers, winch, steps, lamps
put('Trim', hull([[Vector((x, y, z)) for y, z in ((0.60, 2.02), (0.56, 2.12), (0.60, 2.23 - abs(x) ** 3 * 0.32), (0.745, 2.23 - abs(x) ** 3 * 0.32), (0.775, 2.18 - abs(x) ** 3 * 0.3), (0.775, 2.02))] for x in (-0.86, -0.7, -0.45, 0.45, 0.7, 0.86)]), BLACK, 0.01)
box('Trim', 0, 0.83, 2.1, 0.5, 0.1, 0.13, (0.03, 0.03, 0.03), 0.02)
cyl('Trim', (0, 0.835, 2.12), (1, 0, 0), 0.048, 0.26, STEEL, 16)
both(lambda s: cyl('Trim', (s * 0.2, 0.84, 2.11), (1, 0, 0), 0.068, 0.12, BLACK, 18, 0.01))
box('Trim', 0, 0.675, 2.235, 0.27, 0.075, 0.02, STEEL, 0.008)
box('Trim', 0, 0.675, 2.247, 0.18, 0.026, 0.012, DARK, 0.003)
both(lambda s: tube('Trim', [(s * 0.33, 0.64, 2.2), (s * 0.33, 0.64, 2.285), (s * 0.33, 0.705, 2.285), (s * 0.33, 0.705, 2.2)], 0.014, RED, 8))
both(lambda s: cyl('Trim', (s * 0.56, 0.675, 2.175), (0, 0, 1), 0.058, 0.05, DARK, 20))
both(lambda s: cyl('Front', (s * 0.56, 0.675, 2.192), (0, 0, 1), 0.045, 0.03, (1, 1, 1), 20, 0.006))
tube('Trim', [(-0.4, 0.76, 2.12), (-0.32, 0.99, 2.13), (0.32, 0.99, 2.13), (0.4, 0.76, 2.12)], 0.024)
box('Trim', 0, 0.62, -2.14, 1.66, 0.15, 0.17, BLACK, 0.03)
both(lambda s: tube('Trim', [(s * 0.74, 0.55, 0.82), (s * 0.9, 0.5, 0.74), (s * 0.9, 0.5, -0.74), (s * 0.74, 0.55, -0.82)], 0.036))
both(lambda s: box('Trim', s * 0.905, 0.535, 0.1, 0.09, 0.012, 0.4, (0.05, 0.05, 0.05), 0.003))
both(lambda s: box('Trim', s * 0.905, 0.535, -0.6, 0.09, 0.012, 0.26, (0.05, 0.05, 0.05), 0.003))
both(lambda s: box('Trim', s * 0.7, 1.0, -2.085, 0.15, 0.24, 0.05, BLACK, 0.01))
both(lambda s: box('Rear', s * 0.7, 1.0, -2.11, 0.115, 0.2, 0.03, (1, 1, 1), 0.008))
for y in (0.8, 1.12):  # tailgate and door hinges
    box('Trim', 0.68 if y < 1 else 0.6, y, -2.09, 0.12, 0.05, 0.03, BLACK, 0.006)
both(lambda s: [box('Trim', s * (W + 0.006), y, z, 0.02, 0.05, 0.09, BLACK, 0.004) for z in (0.6, -0.41) for y in (0.92, 1.13)])

# ------------------------------------------------------------------ windscreen, cage, cabin
B, T = Vector((0, 1.24, 0.60)), Vector((0, 1.80, 0.33))
at = lambda x, k, out=0.0: Vector((x, *(B.lerp(T, k)).yz)) + Vector((0, 0.43, 0.9)) * out
for s in (1, -1):
    rings = [[at(s * x, k, o) for x, o in ((w - 0.055, -0.022), (w, -0.022), (w, 0.022), (w - 0.055, 0.022))] for k, w in ((0, 0.745), (1, 0.7))]
    put('Paint', hull(rings), bevel=0.008)
for k, h, w in ((0.045, 0.045, 0.74), (0.955, 0.045, 0.7)):
    rings = [[at(x, k + dk * h, o) for dk, o in ((-1, -0.022), (1, -0.022), (1, 0.022), (-1, 0.022))] for x in (-w + 0.03, w - 0.03)]
    put('Paint', hull(rings), bevel=0.008)
put('Glass', hull([[at(x, k, o) for x, o in ((-w, -0.004), (w, -0.004), (w, 0.004), (-w, 0.004))] for k, w in ((0.08, 0.69), (0.92, 0.65))]))
both(lambda s: tube('Trim', [at(s * 0.12 - 0.1, 0.02, 0.035), at(s * 0.12 + 0.28, 0.1, 0.035)], 0.007, DARK, 6))
both(lambda s: tube('Trim', [(s * 0.76, 1.23, 0.62), (s * 0.9, 1.27, 0.6)], 0.014, BLACK, 8))
both(lambda s: box('Trim', s * 0.945, 1.33, 0.6, 0.15, 0.17, 0.07, BLACK, 0.02))
both(lambda s: box('Trim', s * 0.945, 1.33, 0.562, 0.12, 0.135, 0.006, (0.35, 0.4, 0.45), 0.002))

R = 0.033
both(lambda s: tube('Trim', [(s * 0.66, 1.25, 0.52), (s * 0.63, 1.79, 0.27), (s * 0.625, 1.815, -0.42), (s * 0.625, 1.80, -1.38), (s * 0.67, 1.22, -1.98)], R))
tube('Trim', [(-0.7, 0.66, -0.42), (-0.69, 1.3, -0.42), (-0.62, 1.815, -0.42), (0.62, 1.815, -0.42), (0.69, 1.3, -0.42), (0.7, 0.66, -0.42)], R)
for y, z in ((1.80, 0.27), (1.80, -1.36)):
    tube('Trim', [(-0.63, y, z), (0.63, y, z)], R)
tube('Trim', [(0, 1.815, 0.27), (0, 1.815, -0.42)], 0.024)
box('Trim', 0, 1.755, -0.42, 0.95, 0.085, 0.13, BLACK, 0.025)  # sound bar
both(lambda s: tube('Trim', [(s * 0.625, 1.8, -1.0), (s * 0.69, 1.24, -1.3)], 0.026))


def seat(x, z, w=0.5):
    box('Trim', x, 0.83, z, w, 0.17, 0.52, SEAT, 0.045, rx=-0.09)
    box('Trim', x, 0.74, z - 0.02, w - 0.12, 0.12, 0.4, DARK)
    box('Trim', x, 1.14, z - 0.31, w - 0.02, 0.62, 0.14, SEAT, 0.05, rx=-0.24)
    both(lambda s: box('Trim', x + s * (w / 2 - 0.05), 1.12, z - 0.27, 0.08, 0.5, 0.15, STITCH, 0.03, rx=-0.24))
    both(lambda s: box('Trim', x + s * (w / 2 - 0.045), 0.875, z, 0.08, 0.12, 0.46, STITCH, 0.03, rx=-0.09))
    box('Trim', x, 1.5, z - 0.41, 0.25, 0.17, 0.1, SEAT, 0.035, rx=-0.2)
    both(lambda s: tube('Trim', [(x + s * 0.06, 1.38, z - 0.375), (x + s * 0.06, 1.46, z - 0.4)], 0.009, STEEL, 6))


seat(0.38, -0.1)
seat(-0.38, -0.1)
box('Trim', 0, 0.83, -0.98, 1.16, 0.16, 0.46, SEAT, 0.045, rx=-0.07)
box('Trim', 0, 1.1, -1.25, 1.14, 0.5, 0.13, SEAT, 0.045, rx=-0.2)
box('Trim', 0, 1.12, 0.52, 1.42, 0.2, 0.2, BLACK, 0.045)
box('Trim', 0, 0.9, 0.4, 0.26, 0.42, 0.24, BLACK, 0.03, rx=0.3)
box('Trim', 0, 0.76, -0.1, 0.24, 0.24, 0.8, BLACK, 0.03)
box('Trim', 0, 1.1, 0.415, 0.24, 0.13, 0.012, (0.02, 0.05, 0.07), 0.004)
both(lambda s: cyl('Trim', (s * 0.57, 1.14, 0.42), (0, 0, 1), 0.04, 0.02, STEEL, 14))
tube('Trim', [(0.05, 0.86, 0.12), (0.05, 1.03, 0.09)], 0.012, STEEL, 8)
cyl('Trim', (0.05, 1.04, 0.09), (0, 1, 0), 0.026, 0.045, BLACK, 12, 0.01)
centre, tilt = Vector((0.38, 1.2, 0.15)), Matrix.Rotation(-0.5, 3, 'X')
tube('Trim', [centre + tilt @ Vector((0.185 * cos(a), 0.185 * sin(a), 0)) for a in [2 * pi * i / 24 for i in range(24)]], 0.017, BLACK, 8, True)
for a in (0, pi, -pi / 2):
    tube('Trim', [centre, centre + tilt @ Vector((0.18 * cos(a), 0.18 * sin(a), 0))], 0.013, BLACK, 6)
cyl('Trim', centre, tilt @ Vector((0, 0, 1)), 0.05, 0.05, BLACK, 14, 0.01)
tube('Trim', [centre, (0.38, 1.08, 0.5)], 0.028, BLACK, 8)
box('Trim', 0, 1.7, 0.31, 0.24, 0.06, 0.03, BLACK, 0.012)
tube('Trim', [(-0.73, 1.2, 0.8), (-0.74, 1.95, 0.76)], 0.005, DARK, 5)

# ------------------------------------------------------------------ doors and hard top of the closed version
FD = [(0.52, 0.87), (0.46, 0.80), (-0.31, 0.80), (-0.35, 0.86), (-0.35, 1.235), (0.58, 1.235), (0.55, 1.08)]
RD = [(-0.49, 0.86), (-0.53, 0.80), (-0.93, 0.80), (-1.02, 0.87), (-1.16, 1.06), (-1.22, 1.235), (-0.48, 1.235)]
for d in (FD, RD):
    both(lambda s: prism('Doors', d, s * (W - 0.05), s * (W + 0.012), bevel=0.012))
both(lambda s: [box('DoorTrim', s * (W + 0.03), 1.14, z, 0.03, 0.035, 0.16, BLACK, 0.01) for z in (-0.2, -0.58)])
both(lambda s: [tube('DoorTrim', [(s * (W - 0.02), 1.24, a), (s * 0.7, 1.80, b)], 0.03, BLACK, 8) for a, b in ((-0.41, -0.42), (-1.25, -1.25), (-2.03, -1.97))])
both(lambda s: tube('DoorTrim', [(s * 0.76, 1.24, 0.57), (s * 0.7, 1.80, 0.31)], 0.026, BLACK, 8))
put('DoorTrim', hull([[Vector((x, y, z)) for x, y in ((-0.72, 1.79), (0.72, 1.79), (0.70, 1.845), (0.55, 1.875), (-0.55, 1.875), (-0.70, 1.845))] for z in (0.36, 0.3, -0.42, -1.98, -2.04)]), BLACK, 0.012)
box('DoorTrim', 0, 1.79, -2.0, 1.4, 0.07, 0.06, BLACK, 0.015)
both(lambda s: put('TopGlass', hull([[Vector((s * x, y, z)) for z, y, x in ((0.55, 1.25, 0.765), (-2.0, 1.25, 0.765), (-1.96, 1.79, 0.705), (0.33, 1.79, 0.705))], [Vector((s * x, y, z)) for z, y, x in ((0.55, 1.25, 0.757), (-2.0, 1.25, 0.757), (-1.96, 1.79, 0.697), (0.33, 1.79, 0.697))]])))
put('TopGlass', hull([[Vector((x, y, z)) for x, y, z in ((-0.74, 1.27, zz - 2.05), (0.74, 1.27, zz - 2.05), (0.69, 1.77, zz - 2.0), (-0.69, 1.77, zz - 2.0))] for zz in (0, 0.008)]))

RED_PAINT = (0.55, 0.012, 0.015)
join({'Paint': RED_PAINT, 'Doors': RED_PAINT}, CACHE / 'offroad.glb')

if 'preview' in sys.argv:
    scene = bpy.context.scene
    src = bpy.data.objects['Wheel']
    for x in (1, -1):
        for z in AXLES:
            o = bpy.data.objects.new('w', src.data)
            o.location = (x * TRACK, -z, RADIUS)
            if x < 0:
                o.rotation_euler.z = pi
            scene.collection.objects.link(o)
    src.hide_render = True
    bpy.ops.mesh.primitive_plane_add(size=60)
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 900, 560
    w = bpy.data.worlds.new('w')
    scene.world = w
    w.use_nodes = True
    next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (0.62, 0.7, 0.8, 1)
    sun = bpy.data.objects.new('s', bpy.data.lights.new('s', 'SUN'))
    sun.data.energy, sun.data.angle = 3.5, 0.05
    sun.rotation_euler = (0.8, 0.25, 0.6)
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c'))
    cam.data.lens = 48
    scene.collection.objects.link(cam)
    scene.camera = cam
    for i, (loc, closed) in enumerate((((3.9, -5.2, 1.7), False), ((-4.6, 4.6, 2.3), False), ((3.9, -5.2, 1.7), True))):
        for n in ('Doors', 'DoorTrim', 'TopGlass'):
            bpy.data.objects[n].hide_render = not closed
        cam.location = loc
        cam.rotation_euler = (Vector((0, 0, 0.92)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(CACHE / f'offroad{i}.png')
        bpy.ops.render.render(write_still=True)
