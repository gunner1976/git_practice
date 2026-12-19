"""Check an open MRI-derived model of the female pelvis against this body (not used in the app; see perineum.py).

    python3 -I mri_check.py <scene.gltf> <scene.bin> <work dir>

The model: "Pelvic Organs from MRI" by audreybyrd (Sketchfab 2610b30793ed47a5baa18b2994bdee6b), CC BY 4.0 per its
API record (license.label "CC Attribution", license.url http://creativecommons.org/licenses/by/4.0/), downloaded as
glTF. The files are read as numbers only (no code in them is run). It reports:
  - each group's size in the model's own units (millimetres), and its triangle soup welded;
  - a similarity fit (rotation, ONE scale, translation) of its bladder, rectum and uterus+cervix+vagina onto the
    Visible Human Female organs placed in this body (<work>/female.glb), with the distances left;
  - its "vulva": size at the fitted scale, the openings through it, and how its lower surface is shaped.
"""
import json, os, sys
import numpy as np, trimesh
from scipy.spatial import cKDTree
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from common import read_glb

gltf, binp, work = sys.argv[1:4]
g = json.load(open(gltf)); blob = open(binp, 'rb').read()
CT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def acc(i):
    a = g['accessors'][i]; bv = g['bufferViews'][a['bufferView']]; dt = np.dtype(CT[a['componentType']]); n = NC[a['type']]
    assert bv.get('byteStride', dt.itemsize * n) == dt.itemsize * n
    return np.frombuffer(blob, dt, a['count'] * n, bv.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, n)


mat = lambda n: np.array(n['matrix'], float).reshape(4, 4).T if 'matrix' in n else np.eye(4)


def weld(v, f, tol=1e-4):
    _, first, inv = np.unique(np.round(v / tol).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    f2 = inv.reshape(-1)[f]; return v[first], f2[(f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])]


# the groups, in the model's own frame (millimetres; y down the body, -z forward), without Sketchfab's display scale
root = g['nodes'][2]; scan = {}
for gi in root['children']:
    grp = g['nodes'][gi]; M = mat(root) @ mat(grp); vs, fs, n0 = [], [], 0
    for ci in grp['children']:
        node = g['nodes'][ci]
        for p in g['meshes'][node['mesh']]['primitives']:
            v = acc(p['attributes']['POSITION']).astype(float); f = acc(p['indices']).reshape(-1, 3).astype(np.int64)
            vs.append((np.c_[v, np.ones(len(v))] @ (M @ mat(node)).T)[:, :3]); fs.append(f + n0); n0 += len(v)
    v, f = weld(np.concatenate(vs), np.concatenate(fs)); name = grp['name'].rsplit('_', 1)[0]
    scan[name] = (v * np.array([1, -1, -1]) / 1000.0, f)                    # -> metres, y up, +z forward (this body's axes)
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1); _, c = np.unique(e, axis=0, return_counts=True)
    print('%-17s %6d triangles welded, %5.0f x %5.0f x %5.0f mm, %d open edges' % (name, len(f), *np.ptp(v, 0), (c == 1).sum()))
# fit onto the Visible Human Female organs as placed in this body
_, parts = read_glb(os.path.join(work, 'female.glb')); P = {p['zid']: p for p in parts}


def sample(v, f, n, seed):
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; ar = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    rg = np.random.default_rng(seed); i = rg.choice(len(f), n, p=ar / ar.sum()); r1, r2 = rg.random((2, n)); s = np.sqrt(r1)
    return a[i] * (1 - s)[:, None] + b[i] * (s * (1 - r2))[:, None] + c[i] * (s * r2)[:, None]


pairs = [('bladder', ['urinary-bladder-f']), ('rectum', ['rectum-f']), ('uterus-and-tubes', ['uterus-f', 'cervix-of-uterus-f', 'vagina-f'])]
src, dst = [], []
for s_, ds in pairs:
    v, f = scan[s_]
    if s_ == 'uterus-and-tubes': c = v[f].mean(1); f = f[np.abs(c[:, 0] - np.median(v[:, 0])) < 0.03]     # the midline column, not the tubes
    src.append(sample(v, f, 6000, 0))
    dv, df, n0 = [], [], 0
    for d in ds: dv.append(P[d]['v']); df.append(P[d]['f'] + n0); n0 += len(P[d]['v'])
    dst.append(sample(np.concatenate(dv), np.concatenate(df), 6000, 1))


def umeyama(a, b):
    ma, mb = a.mean(0), b.mean(0); A, B = a - ma, b - mb
    U, sig, Vt = np.linalg.svd(B.T @ A / len(a)); D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    R = U @ D @ Vt; return (sig * np.diag(D)).sum() / (A ** 2).sum() * len(a), R, mb - (sig * np.diag(D)).sum() / (A ** 2).sum() * len(a) * R @ ma


s, R, t = 1.0, np.eye(3), np.concatenate(dst).mean(0) - np.concatenate(src).mean(0)
trees = [cKDTree(d) for d in dst]
for _ in range(80):                                  # trimmed, two-way nearest points, organ to organ
    a_, b_ = [], []
    for k in range(len(src)):
        X = s * src[k] @ R.T + t; d_, j = trees[k].query(X); keep = d_ < np.percentile(d_, 80); a_.append(src[k][keep]); b_.append(dst[k][j[keep]])
        d2, j2 = cKDTree(X).query(dst[k]); keep2 = d2 < np.percentile(d2, 80); a_.append(src[k][j2[keep2]]); b_.append(dst[k][keep2])
    s, R, t = umeyama(np.concatenate(a_), np.concatenate(b_))
for k, (n_, _) in enumerate(pairs):
    d_, _ = trees[k].query(s * src[k] @ R.T + t); print('fit %-17s median %.1f mm, mean %.1f mm' % (n_, np.median(d_) * 1000, d_.mean() * 1000))
print('one scale %.3f (of the model\'s millimetres), turned %.1f degrees' % (s, np.degrees(np.arccos((np.trace(R) - 1) / 2))))
# its vulva: openings straight through it, along its own axis
v, f = scan['vulva']; st = 0.0003; m = trimesh.Trimesh(v, f, process=False)
xs = np.arange(v[:, 0].min() - st, v[:, 0].max() + st, st); zs = np.arange(v[:, 2].min() - st, v[:, 2].max() + st, st)
X, Z = np.meshgrid(xs, zs); o = np.stack([X.ravel(), np.full(X.size, v[:, 1].min() - 0.05), Z.ravel()], 1)
loc, ri, _ = m.ray.intersects_location(o, np.tile([0, 1.0, 0], (len(o), 1)), multiple_hits=True)
H = np.full(len(o), np.nan)
for r in np.unique(ri): H[r] = loc[ri == r, 1].min()
H = H.reshape(X.shape); lab, n = ndimage.label(np.isnan(H)); border = set(np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
print('vulva at the fitted scale: %.0f x %.0f x %.0f mm (across, deep, long)' % tuple(np.ptp(v, 0)[[0, 1, 2]] * s * 1000))
holes = sorted([(Z[lab == k].mean(), np.ptp(X[lab == k]) + st, np.ptp(Z[lab == k]) + st) for k in range(1, n + 1) if k not in border and (lab == k).sum() * st * st > 2e-6], reverse=True)
for name, (zc, w, l) in zip(('urethral', 'vaginal', 'anal'), holes):
    print('  %-8s opening %.1f x %.1f mm (across x along)' % (name, w * s * 1000, l * s * 1000))
row = H[np.argmin(np.abs(zs - np.median(v[:, 2])))]; row = row[~np.isnan(row)]
print('  lower surface across its middle, mm above its lowest point:', ' '.join('%.0f' % x for x in (row[::max(1, len(row) // 12)] - row.min()) * s * 1000))
