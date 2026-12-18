"""Mesh helpers: label volume -> surface (marching cubes), weld, decimate, split into objects, areas and volumes."""
import numpy as np
from scipy import ndimage as ndi, sparse
from scipy.sparse.csgraph import connected_components
from skimage import measure
import fast_simplification


def weld(v, f, tol=0.5):
    """Merge vertices closer than `tol` (same units as v), drop collapsed triangles and unused vertices."""
    q = np.round(np.asarray(v, np.float64) / tol).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    f = inv.reshape(-1)[np.asarray(f, np.int64)]; v = np.asarray(v)[first]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    used = np.unique(f); remap = np.full(len(v), -1, np.int64); remap[used] = np.arange(len(used))
    return v[used].astype(np.float32), remap[f]


def signed_volume(v, f):
    a, b, c = v[f[:, 0]].astype(np.float64), v[f[:, 1]].astype(np.float64), v[f[:, 2]].astype(np.float64)
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6.0)


def area(v, f):
    a, b, c = v[f[:, 0]].astype(np.float64), v[f[:, 1]].astype(np.float64), v[f[:, 2]].astype(np.float64)
    return float(np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2.0)


def surface(field, spacing, origin, level=0.5, cap=True):
    """Marching cubes of a 3-D field indexed [x, y, z]; voxel centre i sits at origin + i * spacing. With cap=True the field
    is treated as empty outside the array (objects cut by the array faces are closed there). Faces wind outward."""
    f = np.asarray(field, np.float32); origin = np.asarray(origin, np.float64).copy()
    if cap: f = np.pad(f, 1); origin = origin - spacing
    if f.max() <= level: return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.int64)
    v, t, _, _ = measure.marching_cubes(f, level, spacing=tuple(spacing))
    return (v + origin).astype(np.float32), t[:, ::-1].astype(np.int64)


def _simplify(v, f, target):
    """Quadric edge collapse down to `target` triangles; fast_simplification can stop early on big reductions, so repeat
    (more aggressively) until the target is met or nothing more collapses."""
    v = np.ascontiguousarray(v, np.float32); f = np.ascontiguousarray(f, np.int32)
    for agg in (7, 7, 8, 9, 10, 10):
        if len(f) <= target * 1.02: break
        n0 = len(f)
        v, f = fast_simplification.simplify(v, f, target_count=int(target), agg=agg)
        v = np.ascontiguousarray(v, np.float32); f = np.ascontiguousarray(f, np.int32)
        if len(f) > 0.97 * n0 and agg == 10: break
    return v, f.astype(np.int64)


def decimate(v, f, target, tol=0.5):
    if len(f) <= target: return v.astype(np.float32), f
    v2, f2 = _simplify(v, f, target)
    return weld(v2, f2, tol)


def components(v, f):
    """Label of the connected piece each triangle belongs to."""
    n = len(v); g = sparse.coo_matrix((np.ones(len(f) * 2, bool), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(n, n))
    k, lab = connected_components(g, directed=False)
    return k, lab[f[:, 0]]


def drop_small(v, f, min_tris=0, min_area=0.0):
    k, lab = components(v, f)
    a, b, c = v[f[:, 0]].astype(np.float64), v[f[:, 1]].astype(np.float64), v[f[:, 2]].astype(np.float64)
    ar = np.bincount(lab, np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2, k); cnt = np.bincount(lab, minlength=k)
    keep = (cnt >= min_tris) & (ar >= min_area)
    return weld(v, f[keep[lab]], 1e-3)


def decimate_objects(v, f, budget, min_tris=8, tol=0.5):
    """Thin a mesh made of many separate small objects: each object gets a share of the budget in proportion to its area
    (at least `min_tris`), and is simplified on its own so that small objects are not swallowed by large ones."""
    k, lab = components(v, f)
    a, b, c = v[f[:, 0]].astype(np.float64), v[f[:, 1]].astype(np.float64), v[f[:, 2]].astype(np.float64)
    ar = np.bincount(lab, np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2, k)
    spare = max(budget - k * min_tris, 0)
    tgt = (min_tris + spare * ar / ar.sum()).astype(int)
    order = np.argsort(lab, kind='stable'); bounds = np.searchsorted(lab[order], np.arange(k + 1))
    vs, fs, off = [], [], 0
    for i in range(k):
        fi = f[order[bounds[i]:bounds[i + 1]]]
        used, inv = np.unique(fi, return_inverse=True); vi = v[used]; fi = inv.reshape(-1, 3)
        if len(fi) > tgt[i]:
            v2, f2 = _simplify(vi, fi, int(tgt[i]))
            if len(f2) >= 4: vi, fi = v2, f2
        vs.append(vi); fs.append(fi + off); off += len(vi)
    return np.concatenate(vs).astype(np.float32), np.concatenate(fs)


def merge(parts):
    vs, fs, off = [], [], 0
    for v, f in parts:
        if len(f) == 0: continue
        vs.append(v); fs.append(np.asarray(f, np.int64) + off); off += len(v)
    if not vs: return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.int64)
    return np.concatenate(vs).astype(np.float32), np.concatenate(fs)


def tube(points, radius, sides=4):
    """A closed tube of constant radius along a polyline (parallel-transported frame), with flat end caps."""
    p = np.asarray(points, np.float64)
    d = np.gradient(p, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-9)
    ref = np.array([0.0, 1.0, 0.0]) if abs(d[0][1]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = np.cross(d[0], ref); u /= np.linalg.norm(u)
    ang = 2 * np.pi * np.arange(sides) / sides; v = []
    for i in range(len(p)):
        u = u - d[i] * (u @ d[i]); u /= max(np.linalg.norm(u), 1e-9); w = np.cross(d[i], u)
        v.append(p[i] + radius * (np.outer(np.cos(ang), u) + np.outer(np.sin(ang), w)))
    v = np.concatenate(v); f = []
    for i in range(len(p) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            f += [[a, b, a + sides], [b, b + sides, a + sides]]
    last = (len(p) - 1) * sides
    for k in range(1, sides - 1): f += [[0, k + 1, k], [last, last + k, last + k + 1]]
    return v.astype(np.float32), np.array(f, np.int64)


def balls(centres, radius, kind='octa'):
    """A small polyhedron (octahedron: 8 triangles, or tetrahedron: 4) of circumradius `radius` at each centre."""
    if kind == 'octa':
        bv = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], np.float64)
        bf = np.array([[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]])
    else:
        bv = np.array([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]], np.float64) / np.sqrt(3)
        bf = np.array([[0, 1, 2], [0, 3, 1], [0, 2, 3], [1, 3, 2]])
    c = np.asarray(centres, np.float64).reshape(-1, 3); r = np.broadcast_to(np.asarray(radius, np.float64), (len(c),))
    v = (bv[None] * r[:, None, None] + c[:, None]).reshape(-1, 3)
    f = (bf[None] + (np.arange(len(c)) * len(bv))[:, None, None]).reshape(-1, 3)
    return v.astype(np.float32), f.astype(np.int64)

