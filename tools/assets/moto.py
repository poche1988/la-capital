"""Two generic motorbikes as seen all over Argentina: a step-through 110 and a 150 street bike. No badges.

blender --background --factory-startup --python tools/assets/moto.py -- [preview]
npx -y gltfpack@1.3.0 -i tools/worldgen/cache/park/motos.glb -o client/public/models/motos.glb -c -kn -km
Frame: origin on the ground between the wheels, nose +z, left side +x. Meshes are `<bike>.<part>`; the Fork* parts and
the front wheel turn about the steering axis. Wheels are centred on their hub. Sizes go to motoSpecs.json.
"""
import json
import sys
from math import atan2, cos, pi, sin, tan
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from solids import both, box, cyl, hull, join, lathe, prism, put, tube  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / 'tools/worldgen/cache/park'
bpy.ops.wm.read_factory_settings(use_empty=True)
BLACK, PLASTIC, RUBBER = (0.012, 0.012, 0.014), (0.03, 0.03, 0.033), (0.014, 0.014, 0.015)
STEEL, CHROME, ALLOY = (0.24, 0.25, 0.27), (0.62, 0.64, 0.67), (0.4, 0.42, 0.44)
SEAT, LENS, AMBER, PLATE = (0.018, 0.018, 0.02), (0.13, 0.145, 0.16), (0.75, 0.2, 0.02), (0.75, 0.76, 0.78)
SPECS = {}


def loft(mesh, sections, colour=BLACK, power=2.6, sides=18):
    """Superellipse sections (centre y, z, half width, half height, tilt) along the bike."""
    rings = []
    for y, z, w, h, tilt in sections:
        ring = []
        for j in range(sides):
            a = 2 * pi * j / sides
            px = w * abs(cos(a)) ** (2 / power) * (1 if cos(a) >= 0 else -1)
            py = h * abs(sin(a)) ** (2 / power) * (1 if sin(a) >= 0 else -1)
            ring.append(Vector((px, y + py * cos(tilt), z + py * sin(tilt))))
        rings.append(ring)
    return put(mesh, hull(rings), colour)


def wheel(mesh, r, half, spokes):
    rim = r - 0.052
    lathe(mesh, [(rim, -half * 0.8), (r - 0.02, -half), (r - 0.005, -half * 0.7), (r, 0), (r - 0.005, half * 0.7), (r - 0.02, half), (rim, half * 0.8)], RUBBER, 36)
    lathe(mesh, [(rim + 0.004, -half * 0.75), (rim + 0.004, half * 0.75), (rim - 0.014, half * 0.6), (rim - 0.02, 0), (rim - 0.014, -half * 0.6)], ALLOY, 36)
    cyl(mesh, (0, 0, 0), (1, 0, 0), 0.04, 0.13, STEEL, 18, 0.004)
    cyl(mesh, (0.045, 0, 0), (1, 0, 0), 0.085, 0.006, CHROME, 24)  # disc
    if spokes == 'wire':
        for i in range(24):
            a = 2 * pi * i / 24
            b = a + (0.28 if i % 2 else -0.28)
            s = 0.045 if i % 4 < 2 else -0.045
            tube(mesh, [(s, 0.036 * cos(b), 0.036 * sin(b)), (s * 0.15, (rim - 0.01) * cos(a), (rim - 0.01) * sin(a))], 0.0022, CHROME, 4)
    else:
        for i in range(spokes):
            a = 2 * pi * i / spokes
            m = Matrix.Rotation(a, 4, 'X')
            ring = lambda y, w, d: [m @ Vector((sx * d, y, sz * w)) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            put(mesh, hull([ring(0.03, 0.022, 0.018), ring(rim - 0.012, 0.012, 0.011)]), ALLOY, 0.003, 1)


def fender(mesh, at, r, half, a0, a1, colour, thick=0.006, n=14):
    """Mudguard: an arched strip round the wheel, from angle a0 to a1 (0 up, + backwards)."""
    rings = []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        taper = 1 - 0.25 * abs(2 * i / n - 1) ** 3
        ring = []
        prof = [(-half, -0.035), (-half * 0.8, -0.006), (0, 0), (half * 0.8, -0.006), (half, -0.035)]
        for x, d in prof + [(x * 0.94, d - thick) for x, d in prof[::-1]]:
            q = r + d
            ring.append(Vector((x * taper, at[0] + q * cos(a), at[1] - q * sin(a))))
        rings.append(ring)
    put(mesh, hull(rings), colour)


def mirror(mesh, x, y, z):
    tube(mesh, [(x * 0.75, y, z), (x * 0.95, y + 0.1, z - 0.01), (x * 1.05, y + 0.17, z - 0.03)], 0.0055, BLACK, 6)
    box(mesh, x * 1.08, y + 0.2, z - 0.03, 0.12, 0.075, 0.022, BLACK, 0.012)
    box(mesh, x * 1.08, y + 0.2, z - 0.043, 0.1, 0.058, 0.003, CHROME, 0.001)


def lever(mesh, s, gx, y, z):
    tube(mesh, [(s * (gx + 0.06), y, z), (s * (gx - 0.07), y, z + 0.004)], 0.0165, RUBBER, 12)
    cyl(mesh, (s * (gx + 0.065), y, z), (1, 0, 0), 0.02, 0.014, STEEL, 12)
    box(mesh, s * (gx - 0.09), y, z + 0.012, 0.045, 0.036, 0.04, BLACK, 0.008)
    tube(mesh, [(s * (gx - 0.09), y - 0.002, z + 0.035), (s * (gx - 0.02), y - 0.006, z + 0.06), (s * (gx + 0.06), y - 0.008, z + 0.055)], 0.0045, CHROME, 6)


def running_gear(T, r, front, rear, stand):
    both(lambda s: prism(T, [(rear - 0.03, r - 0.018), (rear + 0.03, r - 0.022), (-0.08, 0.31), (-0.08, 0.37), (rear - 0.03, r + 0.024)], s * 0.062, s * 0.084, STEEL, 0.006))
    prism(T, [(rear + 0.02, r + 0.065), (-0.05, 0.42), (-0.05, 0.36), (rear + 0.02, r + 0.035)], 0.086, 0.104, BLACK, 0.006)  # chain guard
    cyl(T, (0.07, r, rear), (1, 0, 0), 0.075, 0.006, STEEL, 24)  # sprocket
    both(lambda s: cyl(T, (s * 0.095, r, rear), (1, 0, 0), 0.016, 0.03, CHROME, 6))
    tube(T, [(0.1, 0.27, -0.1), (0.19, 0.07, -0.16), (0.22, 0.012, -0.19)], 0.009, STEEL, 6)  # side stand


def shock(T, s, low, high, x=0.105):
    a, b = Vector((s * x, *low)), Vector((s * x, *high))
    cyl(T, (a + b) / 2, b - a, 0.011, (b - a).length, CHROME, 8)
    cyl(T, a.lerp(b, 0.24), b - a, 0.021, (b - a).length * 0.32, BLACK, 12)
    turns = [a.lerp(b, 0.4 + 0.5 * i / 42) + 0.022 * (Vector((1, 0, 0)) * cos(i * 0.9) + (b - a).normalized().cross(Vector((1, 0, 0))) * sin(i * 0.9)) for i in range(43)]
    tube(T, turns[::2], 0.0045, CHROME, 5)


def muffler(T, path, end, r=0.036):
    tube(T, path, 0.014, CHROME, 10)
    a, b = Vector(path[-1]), Vector(end)
    cyl(T, (a + b) / 2, b - a, r, (b - a).length, BLACK, 18, 0.008)
    cyl(T, b, b - a, r * 0.95, 0.016, CHROME, 18, 0.004)
    cyl(T, b + (b - a).normalized() * 0.009, b - a, 0.013, 0.004, BLACK, 10)
    m = (a + b) / 2 + Vector((-r - 0.004, 0.006, 0))
    box(T, *m, 0.006, r * 1.2, (b - a).length * 0.6, CHROME, 0.002, rx=-atan2((b - a).y, -(b - a).z))


def rear_end(P, T, R, r, rear, y, z):
    fender(T, (r, rear), r + 0.045, 0.062, -0.35, 1.55, BLACK)
    box(R, 0, y, z, 0.15, 0.06, 0.05, (0.4, 0.01, 0.015), 0.016)
    both(lambda s: (tube(T, [(s * 0.05, y - 0.05, z + 0.03), (s * 0.13, y - 0.055, z + 0.01)], 0.007, BLACK, 6), box(T, s * 0.15, y - 0.055, z + 0.005, 0.055, 0.032, 0.036, AMBER, 0.01)))
    box(T, 0, y - 0.19, z - 0.06, 0.17, 0.12, 0.004, PLATE, 0.001, rx=0.3)
    box(T, 0, y - 0.1, z - 0.02, 0.05, 0.12, 0.012, BLACK, 0.003, rx=0.3)


# ------------------------------------------------------------------ step-through 110
def underbone():
    name, r, front, rear = 'moto110', 0.29, 0.635, -0.6
    P, T, F, R = (f'{name}.{p}' for p in ('Paint', 'Trim', 'Front', 'Rear'))
    FP, FT, W = f'{name}.ForkPaint', f'{name}.ForkTrim', f'{name}.Wheel'
    head, rake = (0.86, 0.445), 0.323
    along = lambda y: head[1] + (head[0] - y) * tan(rake)  # z of the steering axis at height y
    wheel(W, r, 0.036, 'wire')
    # Front end: fork legs, mudguard, handlebar cowl with the headlamp.
    both(lambda s: (
        tube(FT, [(s * 0.062, r, front), (s * 0.062, 0.52, along(0.52) + 0.005)], 0.02, ALLOY, 12),
        tube(FT, [(s * 0.062, 0.5, along(0.5)), (s * 0.062, 0.8, along(0.8))], 0.015, CHROME, 12),
        cyl(FT, (s * 0.09, r, front), (1, 0, 0), 0.014, 0.03, CHROME, 8)))
    box(FT, 0, 0.72, along(0.72), 0.16, 0.05, 0.07, BLACK, 0.012, rx=rake)
    tube(FT, [(0, 0.66, along(0.66)), (0, 0.95, along(0.95))], 0.02, BLACK, 12)
    fender(FP, (r, front), r + 0.04, 0.058, -0.75, 1.35, (1, 1, 1), n=18)
    gx, gy, gz = 0.325, 0.99, 0.28
    tube(FT, [(-gx, gy, gz), (-0.13, gy + 0.01, gz + 0.05), (0.13, gy + 0.01, gz + 0.05), (gx, gy, gz)], 0.011, BLACK, 10)
    both(lambda s: (lever(FT, s, gx, gy, gz), mirror(FT, s * 0.25, gy + 0.02, gz + 0.05)))
    loft(FP, [(1.0, 0.27, 0.085, 0.03, 0), (1.005, 0.31, 0.15, 0.05, 0), (0.985, 0.38, 0.15, 0.075, 0), (0.965, 0.43, 0.115, 0.075, 0), (0.955, 0.455, 0.08, 0.055, 0)], (1, 1, 1), 2.8)
    box(FT, 0, 1.045, 0.315, 0.15, 0.012, 0.07, BLACK, 0.005, rx=0.35)
    box(FT, 0, 1.053, 0.312, 0.13, 0.004, 0.052, LENS, 0.002, rx=0.35)
    loft(F, [(0.957, 0.445, 0.088, 0.05, 0), (0.955, 0.463, 0.082, 0.045, 0), (0.953, 0.472, 0.05, 0.026, 0)], (0.9, 0.9, 0.85), 2.6)
    # Leg shield: a central spine with two swept wings, and the tunnel down to the engine.
    loft(P, [(0.87, 0.46, 0.05, 0.05, 0.3), (0.78, 0.475, 0.082, 0.075, 0.5), (0.64, 0.43, 0.1, 0.085, 0.8), (0.53, 0.3, 0.095, 0.075, 1.0), (0.5, 0.14, 0.085, 0.06, 0.2), (0.55, 0.0, 0.085, 0.06, -0.3)], (1, 1, 1), 2.8)
    for s in (1, -1):
        rows = []
        for y, x, z, w in ((0.84, 0.085, 0.42, 0.05), (0.74, 0.1, 0.42, 0.11), (0.6, 0.105, 0.37, 0.135), (0.46, 0.1, 0.3, 0.12), (0.34, 0.095, 0.24, 0.07)):
            edge = [(x, z + 0.02), (x + w * 0.55, z - 0.01), (x + w, z - 0.085), (x + w * 0.94, z - 0.092), (x + w * 0.5, z - 0.022), (x - 0.004, z + 0.004)]
            rows.append([Vector((s * px, y, pz)) for px, pz in edge])
        put(P, hull(rows), (1, 1, 1))
        # Side panels under the seat, up to the tail.
        side = []
        for z, y, h, x in ((0.06, 0.56, 0.05, 0.088), (-0.08, 0.61, 0.085, 0.11), (-0.26, 0.655, 0.09, 0.125), (-0.46, 0.7, 0.075, 0.115), (-0.64, 0.745, 0.05, 0.08), (-0.74, 0.765, 0.035, 0.05)):
            side.append([Vector((s * px, y + py, z)) for px, py in ((x * 0.5, h), (x * 0.85, h * 0.95), (x, h * 0.35), (x * 0.96, -h * 0.4), (x * 0.75, -h), (x * 0.5, -h))])
        put(P, hull(side), (1, 1, 1))
        prism(T, [(0.0, 0.6), (-0.3, 0.68), (-0.55, 0.735), (-0.5, 0.71), (-0.2, 0.635)], s * 0.118, s * 0.123, BLACK, 0.002)
    loft(P, [(0.755, -0.62, 0.085, 0.045, 0), (0.775, -0.72, 0.07, 0.036, 0), (0.785, -0.77, 0.05, 0.026, 0)], (1, 1, 1))
    # Long seat, grab rail and rack.
    loft(T, [(0.7, 0.06, 0.05, 0.02, 0.4), (0.735, -0.02, 0.1, 0.035, 0.2), (0.745, -0.14, 0.13, 0.04, 0), (0.76, -0.27, 0.13, 0.04, -0.1), (0.795, -0.38, 0.125, 0.04, -0.15), (0.81, -0.52, 0.12, 0.038, 0), (0.815, -0.65, 0.09, 0.028, 0)], SEAT, 3)
    tube(T, [(0.1, 0.77, -0.5), (0.115, 0.83, -0.68), (0.1, 0.835, -0.86), (-0.1, 0.835, -0.86), (-0.115, 0.83, -0.68), (-0.1, 0.77, -0.5)], 0.009, CHROME, 8)
    for z in (-0.72, -0.79):
        tube(T, [(-0.11, 0.833, z), (0.11, 0.833, z)], 0.006, CHROME, 6)
    # Engine: horizontal single, footrests bolted under it.
    box(T, 0, 0.35, -0.03, 0.15, 0.17, 0.26, ALLOY, 0.03)
    both(lambda s: (cyl(T, (s * 0.09, 0.35, 0.0), (1, 0, 0), 0.09, 0.05, ALLOY, 24, 0.012), cyl(T, (s * 0.118, 0.35, 0.0), (1, 0, 0), 0.05, 0.008, STEEL, 20, 0.003)))
    for i in range(6):
        box(T, 0, 0.385 + i * 0.002, 0.125 + i * 0.024, 0.125, 0.115, 0.01, STEEL, 0.002)
    box(T, 0, 0.395, 0.275, 0.11, 0.1, 0.05, ALLOY, 0.012)
    box(T, 0, 0.455, 0.07, 0.07, 0.06, 0.12, BLACK, 0.012)  # carburettor
    tube(T, [(0, 0.47, -0.2), (0, 0.6, -0.1), (0, 0.55, 0.15)], 0.028, BLACK, 10)
    tube(T, [(0, 0.6, -0.05), (0, 0.71, -0.62)], 0.026, BLACK, 10)
    peg, pillion_peg = (0.2, 0.265, 0.03), (0.2, 0.38, -0.33)
    tube(T, [(-0.24, 0.262, 0.03), (0.24, 0.262, 0.03)], 0.01, STEEL, 8)
    both(lambda s: (tube(T, [(s * 0.15, 0.265, 0.03), (s * 0.255, 0.265, 0.03)], 0.019, RUBBER, 10), tube(T, [(s * 0.09, 0.36, -0.3), (s * 0.12, 0.38, -0.33), (s * 0.235, 0.38, -0.33)], 0.014, RUBBER, 8)))
    tube(T, [(0.125, 0.3, 0.02), (0.15, 0.29, 0.13), (0.2, 0.29, 0.14)], 0.007, CHROME, 6)
    tube(T, [(-0.1, 0.24, 0.02), (-0.15, 0.25, 0.13), (-0.2, 0.25, 0.14)], 0.007, CHROME, 6)
    tube(T, [(-0.12, 0.4, -0.02), (-0.15, 0.5, -0.12), (-0.19, 0.5, -0.1)], 0.008, CHROME, 6)  # kick starter
    running_gear(T, r, front, rear, 0)
    both(lambda s: shock(T, s, (0.33, rear + 0.02), (0.66, rear + 0.17)))
    muffler(T, [(-0.03, 0.34, 0.27), (-0.08, 0.25, 0.24), (-0.12, 0.24, 0.0), (-0.135, 0.27, -0.28)], (-0.15, 0.35, -0.8))
    rear_end(P, T, R, r, rear, 0.765, -0.785)
    SPECS[name] = dict(label='Moto 110', wheelRadius=r, axleFront=front, axleRear=rear, length=1.92, head=head, rake=rake, grip=(gx, gy, gz), peg=peg, pillionPeg=pillion_peg, seat=(0, 0.365, 0.1), pillion=(0, 0.42, -0.24), lampY=0.96)


# ------------------------------------------------------------------ 150 street bike
def street():
    name, r, front, rear = 'moto150', 0.3, 0.68, -0.64
    P, T, F, R = (f'{name}.{p}' for p in ('Paint', 'Trim', 'Front', 'Rear'))
    FP, FT, W = f'{name}.ForkPaint', f'{name}.ForkTrim', f'{name}.Wheel'
    rake = 0.42
    head = (0.88, front - (0.88 - r) * tan(rake) + 0.035)
    along = lambda y: head[1] + (head[0] - y) * tan(rake)
    wheel(W, r, 0.044, 6)
    both(lambda s: (
        tube(FT, [(s * 0.075, r, front), (s * 0.075, 0.56, along(0.56))], 0.023, BLACK, 12),
        tube(FT, [(s * 0.075, 0.54, along(0.54)), (s * 0.075, 0.93, along(0.93))], 0.016, CHROME, 12),
        cyl(FT, (s * 0.1, r, front), (1, 0, 0), 0.014, 0.03, CHROME, 8)))
    for y in (0.76, 0.93):
        box(FT, 0, y, along(y), 0.2, 0.03, 0.07, BLACK, 0.01, rx=rake)
    fender(FP, (r, front), r + 0.035, 0.06, -0.55, 1.0, (1, 1, 1))
    gx, gy, gz = 0.345, 1.05, 0.285
    tube(FT, [(-gx, gy, gz), (-0.2, gy + 0.03, gz + 0.03), (-0.07, 0.965, along(0.95)), (0.07, 0.965, along(0.95)), (0.2, gy + 0.03, gz + 0.03), (gx, gy, gz)], 0.012, CHROME, 10)
    both(lambda s: (lever(FT, s, gx, gy, gz), mirror(FT, s * 0.27, gy + 0.03, gz + 0.03)))
    # Lamp with a small painted cowl, two clocks behind it.
    loft(FP, [(0.9, 0.47, 0.1, 0.1, 0), (0.9, 0.53, 0.115, 0.115, 0), (0.89, 0.575, 0.1, 0.095, 0)], (1, 1, 1), 2.6)
    loft(F, [(0.885, 0.565, 0.088, 0.078, 0), (0.885, 0.588, 0.08, 0.07, 0), (0.885, 0.598, 0.045, 0.04, 0)], (0.9, 0.9, 0.85), 2.5)
    both(lambda s: (cyl(FT, (s * 0.052, 1.0, 0.43), (0, 0.8, -0.6), 0.044, 0.05, BLACK, 20, 0.006), cyl(FT, (s * 0.052, 1.0215, 0.414), (0, 0.8, -0.6), 0.036, 0.003, LENS, 20)))
    both(lambda s: (tube(FT, [(s * 0.09, 0.86, along(0.86)), (s * 0.18, 0.86, along(0.86) + 0.02)], 0.007, BLACK, 6), box(FT, s * 0.2, 0.86, along(0.86) + 0.02, 0.055, 0.034, 0.04, AMBER, 0.012)))
    # Tank with knee cut-outs, side covers and tail.
    loft(P, [(0.8, 0.36, 0.07, 0.055, 0.2), (0.835, 0.3, 0.125, 0.095, 0.1), (0.845, 0.2, 0.145, 0.11, 0), (0.83, 0.1, 0.135, 0.105, 0), (0.79, 0.0, 0.1, 0.075, 0), (0.76, -0.05, 0.075, 0.05, 0)], (1, 1, 1), 2.7, 22)
    cyl(T, (0, 0.957, 0.2), (0, 1, -0.05), 0.034, 0.012, CHROME, 20, 0.003)
    for s in (1, -1):
        prism(P, [(0.33, 0.72), (0.38, 0.62), (0.22, 0.53), (0.12, 0.62), (0.14, 0.74)], s * 0.1, s * 0.128, (1, 1, 1), 0.01)  # radiator-style shrouds
        prism(P, [(-0.02, 0.7), (-0.3, 0.725), (-0.27, 0.56), (-0.1, 0.53)], s * 0.085, s * 0.108, (1, 1, 1), 0.012)
        prism(P, [(-0.26, 0.755), (-0.74, 0.86), (-0.78, 0.835), (-0.5, 0.735), (-0.28, 0.69)], s * 0.07, s * 0.1, (1, 1, 1), 0.012)
    loft(T, [(0.76, 0.0, 0.07, 0.022, 0.2), (0.765, -0.1, 0.115, 0.036, 0), (0.775, -0.24, 0.13, 0.038, -0.05), (0.8, -0.34, 0.125, 0.045, -0.2), (0.845, -0.42, 0.115, 0.036, -0.1), (0.86, -0.56, 0.1, 0.032, 0), (0.865, -0.68, 0.07, 0.022, 0)], SEAT, 3)
    tube(T, [(0.1, 0.8, -0.48), (0.125, 0.88, -0.64), (0.08, 0.905, -0.8), (-0.08, 0.905, -0.8), (-0.125, 0.88, -0.64), (-0.1, 0.8, -0.48)], 0.011, BLACK, 8)
    # Frame, upright engine with cooling fins.
    tube(T, [(0, 0.86, along(0.86) - 0.02), (0, 0.6, 0.36), (0, 0.32, 0.27), (0, 0.24, 0.1)], 0.021, BLACK, 10)
    tube(T, [(0, 0.8, 0.36), (0, 0.72, 0.0), (0, 0.5, -0.12), (0, 0.27, -0.12)], 0.024, BLACK, 10)
    both(lambda s: tube(T, [(s * 0.06, 0.66, -0.06), (s * 0.08, 0.79, -0.6)], 0.012, BLACK, 8))
    box(T, 0, 0.35, 0.03, 0.17, 0.2, 0.3, ALLOY, 0.03)
    both(lambda s: (cyl(T, (s * 0.1, 0.35, 0.06), (1, 0, 0), 0.095, 0.045, ALLOY, 24, 0.012), cyl(T, (s * 0.1, 0.36, -0.07), (1, 0, 0), 0.06, 0.03, STEEL, 20, 0.008)))
    for i in range(7):
        box(T, 0, 0.465 + i * 0.022, 0.115 + i * 0.004, 0.16, 0.008, 0.15, STEEL, 0.002)
    box(T, 0, 0.635, 0.145, 0.12, 0.05, 0.12, ALLOY, 0.012)
    box(T, 0, 0.56, -0.02, 0.06, 0.07, 0.1, BLACK, 0.012)
    peg, pillion_peg = (0.21, 0.32, -0.06), (0.21, 0.43, -0.42)
    both(lambda s: (tube(T, [(s * 0.08, 0.32, -0.06), (s * 0.27, 0.32, -0.06)], 0.018, RUBBER, 10), tube(T, [(s * 0.08, 0.52, -0.3), (s * 0.11, 0.43, -0.42), (s * 0.245, 0.43, -0.42)], 0.013, RUBBER, 8)))
    tube(T, [(0.13, 0.33, -0.04), (0.15, 0.31, 0.06), (0.21, 0.31, 0.07)], 0.007, CHROME, 6)
    tube(T, [(-0.12, 0.3, -0.05), (-0.15, 0.28, 0.06), (-0.21, 0.28, 0.07)], 0.007, CHROME, 6)
    running_gear(T, r, front, rear, 0)
    both(lambda s: shock(T, s, (0.34, rear + 0.02), (0.72, rear + 0.2)))
    muffler(T, [(-0.03, 0.6, 0.21), (-0.07, 0.48, 0.32), (-0.1, 0.24, 0.24), (-0.13, 0.23, 0.0), (-0.15, 0.28, -0.25)], (-0.165, 0.42, -0.78), 0.042)
    rear_end(P, T, R, r, rear, 0.845, -0.8)
    SPECS[name] = dict(label='Moto 150', wheelRadius=r, axleFront=front, axleRear=rear, length=2.02, head=head, rake=rake, grip=(gx, gy, gz), peg=peg, pillionPeg=pillion_peg, seat=(0, 0.385, 0.06), pillion=(0, 0.47, -0.27), lampY=0.89)


underbone()
street()
r3 = lambda v: [round(x, 3) for x in v] if isinstance(v, tuple) else round(v, 3) if isinstance(v, float) else v
(ROOT / 'client/src/game/vehicle/motoSpecs.json').write_text('{\n' + ',\n'.join(f'  "{k}": ' + json.dumps({a: r3(b) for a, b in s.items()}) for k, s in SPECS.items()) + '\n}\n', newline='\n')
CACHE.mkdir(parents=True, exist_ok=True)
join({'moto110.Paint': (0.02, 0.09, 0.36), 'moto110.ForkPaint': (0.02, 0.09, 0.36), 'moto150.Paint': (0.4, 0.02, 0.02), 'moto150.ForkPaint': (0.4, 0.02, 0.02)}, CACHE / 'motos.glb')

if 'preview' in sys.argv:
    scene = bpy.context.scene
    for k, (name, s) in enumerate(SPECS.items()):
        for ob in [o for o in bpy.data.objects if o.name.startswith(name + '.')]:
            if ob.name.endswith('Wheel'):
                for z in (s['axleFront'], s['axleRear']):
                    o = ob.copy()
                    scene.collection.objects.link(o)
                    o.location = (k * 1.5, -z, s['wheelRadius'])
                ob.hide_render = True
            else:
                ob.location.x = k * 1.5
    bpy.ops.mesh.primitive_plane_add(size=30)
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs['Color'].default_value = (0.75, 0.8, 0.88, 1)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 3, (0.7, 0.3, 0.5)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    for o in (sun, cam):
        scene.collection.objects.link(o)
    scene.camera, cam.data.lens = cam, 45
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 1000, 620
    for i, (at, to) in enumerate((((4.2, -2.6, 1.5), (0.7, 0, 0.55)), ((-3.2, -1.7, 1.3), (0.7, 0, 0.55)), ((3.6, 2.9, 1.7), (0.7, 0, 0.55)))):
        cam.location = at
        cam.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = str(CACHE / f'moto-{i}.png')
        bpy.ops.render.render(write_still=True)
