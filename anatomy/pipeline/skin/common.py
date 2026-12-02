"""Shared pieces of the skin build: a small GLB reader, MakeHuman's files, and a quick preview renderer.

Units and axes: everything here is in the app's space (metres, y up, z towards the front, the body's right at -x).
MakeHuman's own files are in decimetres in the same orientation; they are scaled on the way in.
"""
import json, os, struct
import numpy as np

COMPONENT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    """-> (json, [mesh dict per node primitive]) with world-space float positions. Plain (uncompressed) files only."""
    with open(path, 'rb') as f:
        magic, _, _ = struct.unpack('<4sII', f.read(12))
        assert magic == b'glTF'
        n, _ = struct.unpack('<I4s', f.read(8)); doc = json.loads(f.read(n))
        n, _ = struct.unpack('<I4s', f.read(8)); blob = f.read(n)
    assert not doc.get('extensionsRequired'), doc.get('extensionsRequired')

    def accessor(i):
        a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]
        dt, w = COMPONENT[a['componentType']], WIDTH[a['type']]
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = v.get('byteStride') or np.dtype(dt).itemsize * w
        if stride == np.dtype(dt).itemsize * w:
            out = np.frombuffer(blob, dt, a['count'] * w, start).reshape(a['count'], w)
        else:
            out = np.stack([np.frombuffer(blob, dt, w, start + k * stride) for k in range(a['count'])])
        if a.get('normalized'):
            out = out.astype(np.float32) / np.iinfo(dt).max
        return out

    def matrix(node):
        if 'matrix' in node: return np.array(node['matrix'], float).reshape(4, 4).T
        m = np.eye(4)
        if 'scale' in node: m = m @ np.diag(list(node['scale']) + [1.0])
        if 'rotation' in node:
            x, y, z, w = node['rotation']
            r = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
            rm = np.eye(4); rm[:3, :3] = r; m = rm @ m
        if 'translation' in node:
            tm = np.eye(4); tm[:3, 3] = node['translation']; m = tm @ m
        return m

    out = []

    def walk(i, parent):
        node = doc['nodes'][i]; world = parent @ matrix(node)
        if 'mesh' in node:
            for p in doc['meshes'][node['mesh']]['primitives']:
                pos = accessor(p['attributes']['POSITION']).astype(float)
                pos = pos @ world[:3, :3].T + world[:3, 3]
                nor = accessor(p['attributes']['NORMAL']).astype(float) @ np.linalg.inv(world[:3, :3]) if 'NORMAL' in p['attributes'] else None
                idx = accessor(p['indices']).reshape(-1, 3).astype(np.int64)
                mat = doc['materials'][p['material']]['name'] if 'material' in p else ''
                out.append({'zid': (node.get('extras') or {}).get('zid'), 'name': node.get('name'), 'material': mat, 'v': pos, 'n': nor, 'f': idx})
        for c in node.get('children', []): walk(c, world)

    for i in doc['scenes'][doc.get('scene', 0)]['nodes']: walk(i, np.eye(4))
    return doc, out


class MakeHuman:
    """The base mesh with its groups and texture coordinates, shape targets, and the default skeleton with its weights."""
    SCALE = 0.1                                   # decimetres -> metres

    def __init__(self, data):
        self.data = data
        v, vt, faces, groups, group = [], [], [], [], ''
        for line in open(os.path.join(data, '3dobjs', 'base.obj')):
            p = line.split()
            if not p: continue
            if p[0] == 'v': v.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
            elif p[0] == 'g': group = p[1]
            elif p[0] == 'f':
                faces.append([[int(c.split('/')[0]) - 1, int(c.split('/')[1]) - 1] for c in p[1:]]); groups.append(group)
        self.rest = np.array(v) * self.SCALE
        self.vt = np.array(vt)
        self.faces = faces                        # per face: [[vertex, uv], ...] (quads)
        self.groups = groups
        self.body = [i for i, g in enumerate(groups) if not g.startswith(('helper', 'joint'))]
        skel = json.load(open(os.path.join(data, 'rigs', 'default.mhskel')))
        self.bones, self.joint_verts = skel['bones'], skel['joints']
        weights = json.load(open(os.path.join(data, 'rigs', 'default_weights.mhw')))['weights']
        self.bone_names = sorted(self.bones)
        self.W = np.zeros((len(self.rest), len(self.bone_names)))
        for b, pairs in weights.items():
            if b in self.bones:
                for vi, w in pairs: self.W[vi, self.bone_names.index(b)] = w
        s = self.W.sum(1, keepdims=True); self.W = np.where(s > 0, self.W / np.maximum(s, 1e-9), 0)

    def target(self, rel):
        d = np.zeros_like(self.rest)
        for line in open(os.path.join(self.data, 'targets', rel + '.target')):
            if line.startswith('#') or not line.strip(): continue
            p = line.split(); d[int(p[0])] = [float(x) * self.SCALE for x in p[1:4]]
        return d

    def shape(self, sex, breast=None):
        """A young adult of average build: MakeHuman's macro targets at their corner values."""
        v = self.rest + self.target(f'macrodetails/universal-{sex}-young-averagemuscle-averageweight')
        for race in ('african', 'asian', 'caucasian'): v = v + self.target(f'macrodetails/{race}-{sex}-young') / 3
        if breast: v = v + self.target(f'breast/{breast}')
        return v

    def joints(self, v):
        """bone -> (head, tail) for a shaped mesh"""
        at = lambda name: v[self.joint_verts[name]].mean(0)
        return {b: (at(d['head']), at(d['tail'])) for b, d in self.bones.items()}


def merge(parts):
    """several (vertices, triangles) as one"""
    vs, fs, at = [], [], 0
    for v, f in parts:
        vs.append(v); fs.append(np.asarray(f) + at); at += len(v)
    return np.concatenate(vs), np.concatenate(fs)


def sample_surface(v, f, count, seed=0):
    """points spread evenly over a triangle mesh, with their face normals and face indices"""
    rng = np.random.default_rng(seed)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    n = np.cross(b - a, c - a); area = np.linalg.norm(n, axis=1)
    pick = rng.choice(len(f), count, p=area / area.sum())
    r1, r2 = np.sqrt(rng.random(count)), rng.random(count)
    p = (1 - r1)[:, None] * a[pick] + (r1 * (1 - r2))[:, None] * b[pick] + (r1 * r2)[:, None] * c[pick]
    return p, n[pick] / np.maximum(area[pick, None], 1e-12), pick


def preview(path, layers, views=('front', 'side'), box=None, height=900, light=(0.4, 0.5, 0.75)):
    """A quick shaded picture without a GPU: each layer is (vertices, triangles, colour), splatted as surface points
    through a depth buffer. Good enough to judge a fit; not a render."""
    from PIL import Image
    pts, nors, cols = [], [], []
    for v, f, colour in layers:
        f = np.asarray(f)
        if box is not None:                                              # only what is in the picture is sampled
            c = v[f].mean(1); f = f[np.all((c >= np.array(box[0]) - 0.02) & (c <= np.array(box[1]) + 0.02), axis=1)]
            if not len(f): continue
        tri_area = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1).sum() / 2
        p, n, _ = sample_surface(v, f, int(min(9e5, max(1.5e5, tri_area * (1.2e6 if box is None else 4e7)))))
        pts.append(p); nors.append(n); cols.append(np.tile(np.array(colour, float), (len(p), 1)))
    P, N, C = np.concatenate(pts), np.concatenate(nors), np.concatenate(cols)
    lo, hi = (P.min(0), P.max(0)) if box is None else (np.array(box[0], float), np.array(box[1], float))
    keep = np.all((P >= lo) & (P <= hi), axis=1); P, N, C = P[keep], N[keep], C[keep]
    L = np.array(light) / np.linalg.norm(light)
    tiles = []
    for view in views:
        # screen x, screen y, depth (towards the viewer)
        ax = {'front': (0, 1, 2, 1), 'back': (0, 1, 2, -1), 'side': (2, 1, 0, 1), 'left': (2, 1, 0, -1), 'top': (0, 2, 1, 1)}[view]
        sx, sy, sz, sign = ax
        x = P[:, sx] * (sign if view in ('front', 'back') else -sign if view in ('side', 'left') else 1); y = P[:, sy]; z = P[:, sz] * sign
        span = max(hi[sy] - lo[sy], 1e-6); scale = (height - 20) / span
        w = int((hi[sx] - lo[sx]) * scale) + 20
        px = ((x - x.min()) * scale + 10).astype(int).clip(0, w - 1); py = (height - 10 - (y - lo[sy]) * scale).astype(int).clip(0, height - 1)
        view_dir = np.zeros(3); view_dir[sz] = sign
        light_dir = L.copy(); light_dir[sz] = abs(L[2]) * sign; light_dir[sx] = L[0]; light_dir[sy] = L[1]
        facing = N @ view_dir
        shade = np.clip(np.abs(N @ light_dir) * 0.75 + 0.25, 0, 1)
        col = C * shade[:, None] * np.where(facing[:, None] > 0, 1.0, 0.45)
        order = np.argsort(z)                                        # far first: near points overwrite
        img = np.full((height, w, 3), 18, np.uint8)
        img[py[order], px[order]] = (col[order] * 255).astype(np.uint8)
        tiles.append(img)
    Image.fromarray(np.concatenate(tiles, axis=1)).save(path)
