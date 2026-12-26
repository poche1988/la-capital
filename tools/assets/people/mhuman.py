"""MakeHuman (CC0) body shapes, clothes and weights in plain numpy, refitted to the skeleton of the Quaternius
Universal Animation Library so every clip of the game works. Shared by textures.py (uv python) and build.py (Blender).

Source space: metres, +x the figure's left, -y the front, +z up, arms hanging about 45 degrees.
"""
import gzip
import json
from pathlib import Path

import numpy as np

CACHE = Path(__file__).resolve().parents[2] / 'worldgen/cache/people'
TARGETS = CACHE / 'mpfb/targets'
SYS = CACHE / 'sys'


def read_obj(path, group=None):
    """Vertices, UVs, faces as lists of (vertex, uv) index pairs and the vertex set of every group."""
    v, vt, faces, groups, name = [], [], [], {}, ''
    for line in Path(path).read_text(encoding='utf8', errors='ignore').splitlines():
        if line.startswith('v '):
            v.append([float(t) for t in line.split()[1:4]])
        elif line.startswith('vt '):
            vt.append([float(t) for t in line.split()[1:3]])
        elif line.startswith('g '):
            name = line[2:].strip()
        elif line.startswith('f '):
            f = [tuple(int(t) - 1 if t else 0 for t in (c.split('/') + [''])[:2]) for c in line.split()[1:]]
            groups.setdefault(name, set()).update(i for i, _ in f)
            if group is None or name == group:
                faces.append(f)
    return np.array(v), np.array(vt), faces, groups


def up(v):
    """MakeHuman decimetres with y up to metres with z up."""
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1) * 0.1


class Body:
    def __init__(self, shape):
        """`shape`: target path (without extension) -> weight."""
        self.raw, self.uv, self.faces, self.groups = read_obj(CACHE / 'mpfb/3dobjs/base.obj', 'body')
        for name, weight in shape.items():
            with gzip.open(TARGETS / (name + '.target.gz'), 'rt') as f:
                rows = [r.split() for r in f if r.strip() and not r.startswith('#')]
            if not rows:
                continue
            idx = np.array([int(r[0]) for r in rows])
            self.raw[idx] += weight * np.array([[float(x) for x in r[1:4]] for r in rows])
        self.co = up(self.raw)
        rig = json.loads((CACHE / 'mpfb/rigs/standard/weights.game_engine.json').read_text())['weights']
        self.bones = [b for b in rig if b != 'Root']
        self.w = np.zeros((len(self.raw), len(self.bones)))
        for j, b in enumerate(self.bones):
            for i, x in rig[b]:
                self.w[i, j] = x
        self._fill_weights()

    def _fill_weights(self):
        """Helper vertices (hair, clothes, eyes) carry no weights of their own: take the nearest skin vertex."""
        total = self.w.sum(1)
        have = np.where(total > 1e-6)[0]
        bare = np.where(total <= 1e-6)[0]
        skin = self.co[have]
        square = (skin ** 2).sum(1)
        for part in np.array_split(bare, max(1, len(bare) // 500)):
            self.w[part] = self.w[have[np.argmin(square - 2 * self.co[part] @ skin.T, axis=1)]]
        self.w /= self.w.sum(1, keepdims=True)

    def lips(self):
        """Where the lips meet (the rig's own mouth joint is deep inside, level with the nostrils)."""
        c = self.co[:13380]
        nose = c[np.argmin(np.where(np.abs(c[:, 0]) < 0.004, c[:, 1], 9))]
        near = (np.abs(c[:, 0]) < 0.004) & (c[:, 2] < nose[2] - 0.012) & (c[:, 2] > nose[2] - 0.045)
        front = c[near & (c[:, 1] < c[near][:, 1].min() + 0.012)]
        order = front[np.argsort(-front[:, 2])]
        upper = order[np.argmin(np.where(order[:, 2] > nose[2] - 0.03, order[:, 1], 9))]
        return upper - [0, 0, 0.0075]

    def joint(self, name):
        return self.co[sorted(self.groups['joint-' + name])].mean(0)


class Garment:
    """A .mhclo item (clothes, hair, eyes, eyebrows) fitted to a body, with weights blended from the skin below."""

    def __init__(self, body, folder, name=None):
        folder = SYS / folder
        clo = next(folder.glob('*.mhclo')) if name is None else folder / name
        lines = clo.read_text(encoding='utf8', errors='ignore').splitlines()
        scale, rows, mode, self.hidden = np.ones(3), [], '', set()
        for line in lines:
            t = line.split()
            if not t or line.startswith('#'):
                continue
            if t[0] in ('x_scale', 'y_scale', 'z_scale'):
                a = 'xyz'.index(t[0][0])
                scale[a] = abs(body.raw[int(t[1]), a] - body.raw[int(t[2]), a]) / float(t[3])
            elif t[0] == 'obj_file':
                obj = t[1]
            elif t[0] == 'verts':
                mode = 'v'
            elif t[0] == 'delete_verts':
                mode = 'd'
            elif t[0][0].isdigit() and mode == 'v':
                rows.append([float(x) for x in t])
            elif t[0][0].isdigit() and mode == 'd':
                it = iter(t)
                for x in it:
                    if x == '-':
                        self.hidden.update(range(last, int(next(it)) + 1))
                    else:
                        last = int(x)
                        self.hidden.add(last)
        _, self.uv, self.faces, _ = read_obj(folder / obj)
        self.raw = np.zeros((len(rows), 3))
        self.w = np.zeros((len(rows), body.w.shape[1]))
        for i, r in enumerate(rows):
            if len(r) == 1:
                self.raw[i], self.w[i] = body.raw[int(r[0])], body.w[int(r[0])]
            else:
                ids, k = [int(x) for x in r[:3]], np.array(r[3:6])
                self.raw[i] = k @ body.raw[ids] + np.array(r[6:9]) * scale
                self.w[i] = np.clip(k, 0, 1) @ body.w[ids]
        self.w /= self.w.sum(1, keepdims=True)
        self.co = up(self.raw)

    def islands(self):
        """Connected pieces: a label per vertex."""
        parent = list(range(len(self.co)))

        def root(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i

        for f in self.faces:
            for i, _ in f[1:]:
                parent[root(i)] = root(f[0][0])
        return np.array([root(i) for i in range(len(parent))])


# game_engine bone -> UAL bone, joint at the head, joint at the tail, keep the source direction?
_FINGERS = {'thumb': 1, 'index': 2, 'middle': 3, 'ring': 4, 'pinky': 5}
RETARGET = {
    'pelvis': ('DEF-hips', 'pelvis', 'spine-4', True),
    'spine_01': ('DEF-spine.001', 'spine-4', 'spine-3', True),
    'spine_02': ('DEF-spine.002', 'spine-3', 'spine-2', True),
    'spine_03': ('DEF-spine.003', 'spine-2', 'spine-1', True),
    'neck_01': ('DEF-neck', 'neck', 'head', True),
    'head': ('DEF-head', 'head', 'head-2', True),
}
for s, S in (('l', 'L'), ('r', 'R')):
    RETARGET.update({
        f'clavicle_{s}': (f'DEF-shoulder.{S}', f'{s}-clavicle', f'{s}-shoulder', True),
        f'upperarm_{s}': (f'DEF-upper_arm.{S}', f'{s}-shoulder', f'{s}-elbow', False),
        f'lowerarm_{s}': (f'DEF-forearm.{S}', f'{s}-elbow', f'{s}-hand', False),
        f'hand_{s}': (f'DEF-hand.{S}', f'{s}-hand', f'{s}-finger-3-1', False),
        f'thigh_{s}': (f'DEF-thigh.{S}', f'{s}-upper-leg', f'{s}-knee', False),
        f'calf_{s}': (f'DEF-shin.{S}', f'{s}-knee', f'{s}-ankle', False),
        f'foot_{s}': (f'DEF-foot.{S}', f'{s}-ankle', f'{s}-foot-1', True),
        f'ball_{s}': (f'DEF-toe.{S}', f'{s}-foot-1', f'{s}-toe-2-4', True),
    })
    for f, n in _FINGERS.items():
        for k in (1, 2, 3):
            RETARGET[f'{f}_0{k}_{s}'] = (f'DEF-{"" if f == "thumb" else "f_"}{f}.0{k}.{S}', f'{s}-finger-{n}-{k}', f'{s}-finger-{n}-{k + 1}', False)


def between(a, b):
    """Smallest rotation from direction a to direction b."""
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def retarget(body, rest):
    """4x4 matrices per bone, rest pose of the game skeleton -> source pose. `rest`: UAL bone -> (head, tail)."""
    src = {n: body.joint(n) for n in {j for r in RETARGET.values() for j in r[1:3]}}
    floor = body.joint('ground')[2]
    size = rest['DEF-thigh.L'][0][2] / (src['l-upper-leg'][2] - floor)
    # The vertebrae of the two rigs sit at different heights: slide the trunk by what hips and neck ask for instead.
    hips, neck = (np.array(rest[n][0]) for n in ('DEF-hips', 'DEF-neck'))
    low, high = src['pelvis'] * size - hips, src['neck'] * size - neck
    out = []
    for b in body.bones:
        name, a, z, straight = RETARGET[b]
        h, t = (np.array(p) for p in rest[name])
        if name.startswith('DEF-hand'):
            t = np.array(rest['DEF-f_middle.01.' + name[-1]][0])
        hs, ts = src[a] * size, src[z] * size
        d_rest, d_src = t - h, ts - hs
        if straight:
            linear = np.eye(3)
        else:
            r = between(d_rest, d_src)
            u = d_rest / np.linalg.norm(d_rest)
            stretch = np.linalg.norm(d_src) / np.linalg.norm(d_rest)
            linear = r @ (np.eye(3) + (stretch - 1) * np.outer(u, u))
        m = np.eye(4)
        m[:3, :3] = linear
        m[:3, 3] = hs - linear @ h
        if name.startswith('DEF-spine'):
            k = (h[2] - hips[2]) / (neck[2] - hips[2])
            m[:3, 3] = low + (high - low) * k
        if name.startswith('DEF-shoulder'):
            m[:3, 3] = src[z] * size - np.array(rest['DEF-upper_arm.' + name[-1]][0])
            m[1, 3] = (low + high)[1] / 2 - 0.02
        if name.startswith(('DEF-foot', 'DEF-toe')):
            m[2, 3] = 0  # soles stay on the floor
            m[2, 3] += floor * size
        out.append(m)
    return np.array(out), size


def to_rest(co, w, maps, size):
    """Inverts linear blend skinning, so posing the arms back down gives exactly the modelled shape."""
    m = np.einsum('vb,bij->vij', w, maps)
    m[:, 3] = [0, 0, 0, 1]
    p = np.concatenate([co * size, np.ones((len(co), 1))], 1)
    return np.linalg.solve(m, p[..., None])[:, :3, 0]
