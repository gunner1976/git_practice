"""Helpers shared by build.py and the exploration scripts: load a painted PLY, split it by vertex colour, weld,
connected components, crop, decimate, closed-mesh volume/area."""
import numpy as np
from scipy import sparse
from scipy.sparse.csgraph import connected_components
from plyio import read_ply


def load(path):
    """-> xyz float64 Nx3 (micrometres, as stored), faces int64 Mx3 (exact duplicates removed), rgb uint8 Nx3."""
    m = read_ply(path)
    v = m['vertex']
    xyz = np.stack([v['x'], v['y'], v['z']], 1).astype(np.float64)
    rgb = np.stack([v['red'], v['green'], v['blue']], 1)
    f = m['face']
    n_raw = len(f)
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    # the viewer files often store every triangle several times: keep one copy (same vertex set)
    key = np.sort(f, 1)
    _, first = np.unique(key, axis=0, return_index=True)
    f = f[np.sort(first)]
    return xyz, f, rgb, n_raw


def colour_faces(f, rgb, palette, tol=3):
    """Label every face with the index of the palette colour its vertices carry (majority vote; -1 = none).
    palette: list of (r, g, b). A vertex matches a colour if every channel is within `tol` (the painted files
    contain a handful of off-by-one colours such as 254,0,0)."""
    vlab = np.full(len(rgb), -1, np.int64)
    c = rgb.astype(np.int64)
    for i, p in enumerate(palette):
        hit = (np.abs(c - np.array(p)[None, :]) <= tol).all(1)
        vlab[hit & (vlab < 0)] = i
    fl = vlab[f]
    lab = fl[:, 0].copy()
    two = fl[:, 1] == fl[:, 2]
    lab[two] = fl[two, 1]
    return lab, vlab


def compact(xyz, f):
    used = np.unique(f)
    remap = np.full(len(xyz), -1, np.int64)
    remap[used] = np.arange(len(used))
    return xyz[used], remap[f]


def weld(v, f, decimals=3):
    q = np.round(v, decimals)
    u, inv = np.unique(q, axis=0, return_inverse=True)
    f2 = inv.reshape(-1)[f]
    f2 = f2[(f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])]
    return u, f2


def components(nv, f):
    """Connected components over shared vertices -> (n, label per vertex, label per face)."""
    a = sparse.coo_matrix((np.ones(len(f) * 2, np.int8), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(nv, nv))
    n, lab = connected_components(a, directed=False)
    return n, lab, lab[f[:, 0]]


def face_area(v, f):
    return 0.5 * np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1)


def signed_volume_terms(v, f):
    return np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])) / 6.0


def decimate(v, f, target):
    import fast_simplification
    if len(f) <= target:
        return v.astype(np.float32), f.astype(np.uint32)
    v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.uint32), target_count=int(target))
    f2 = f2[(f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])]
    v2, f2 = compact(v2, f2)
    return v2.astype(np.float32), f2.astype(np.uint32)


def in_box(c, lo, hi):
    return ((c >= np.array(lo)[None, :]) & (c <= np.array(hi)[None, :])).all(1)


def centroids(v, f):
    return (v[f[:, 0]] + v[f[:, 1]] + v[f[:, 2]]) / 3.0
