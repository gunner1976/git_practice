"""Shared pieces for the three HRA builds: reading a reference GLB by node, welding, splitting into connected pieces,
decimating, cutting by a plane, and measuring. Nothing here makes geometry; it only reads, cleans, cuts and thins it.
"""
import collections, os, sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
import fast_simplification
import importlib.util

PIPELINE = '/home/user/git_practice/anatomy/pipeline'


def _module(name, path):
    """the project has two files called common.py (skin: the GLB reader; molecules: the GLB writer); load each by path"""
    spec = importlib.util.spec_from_file_location(name, path); m = importlib.util.module_from_spec(spec)
    sys.path.insert(0, os.path.dirname(path)); spec.loader.exec_module(m); sys.path.pop(0); return m


read_glb = _module('skin_common', PIPELINE + '/skin/common.py').read_glb          # the existing reader for HRA files


def weld(v, f, tol=None):
    """Merge vertices that coincide (within `tol`, default a millionth of the mesh's size); drop collapsed and
    duplicate triangles. HRA files repeat vertices along normal seams; decimating them unwelded tears holes."""
    v = np.asarray(v, float); f = np.asarray(f, np.int64)
    q = tol if tol else max(np.ptp(v, axis=0).max() * 1e-6, 1e-30)
    _, first, inv = np.unique(np.round(v / q).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    f = inv.reshape(-1)[f]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return compact(v[first], f)


def compact(v, f):
    """drop vertices no triangle uses"""
    used = np.unique(f); remap = np.full(len(v), -1, np.int64); remap[used] = np.arange(len(used))
    return v[used], remap[f]


def merge(parts):
    vs, fs, at = [], [], 0
    for v, f in parts:
        vs.append(np.asarray(v, float)); fs.append(np.asarray(f, np.int64) + at); at += len(v)
    return np.concatenate(vs), np.concatenate(fs)


def load(path):
    """{node name: (vertices, triangles)} in the file's own space (glTF: metres), welded per node"""
    _, prims = read_glb(path); out = collections.OrderedDict()
    for p in prims: out.setdefault(p['name'], []).append((p['v'], p['f']))
    return collections.OrderedDict((n, weld(*merge(l))) for n, l in out.items())


def pieces(v, f):
    """the connected pieces of a mesh, largest first: [(vertices, triangles)]"""
    g = coo_matrix((np.ones(len(f) * 2), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(len(v), len(v)))
    n, lab = connected_components(g, directed=False); fl = lab[f[:, 0]]
    out = [compact(v, f[fl == k]) for k in range(n)]
    return sorted(out, key=lambda m: -len(m[1]))


def decimate(v, f, target):
    """thin a welded mesh to about `target` triangles (quadric edge collapse); untouched if already smaller"""
    if len(f) <= target: return np.asarray(v, float), np.asarray(f, np.int64)
    v2, f2 = fast_simplification.simplify(np.asarray(v, np.float32), np.asarray(f, np.int32), target_count=int(target))
    return weld(v2.astype(float), f2.astype(np.int64), tol=1e-12)


def area(v, f):
    return float(np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1).sum() / 2)


def volume(v, f):
    return float(np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum() / 6)


def edge_counts(f):
    """(open edges, edges shared by more than two triangles)"""
    e = np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1)
    _, c = np.unique(e, axis=0, return_counts=True)
    return int((c == 1).sum()), int((c > 2).sum())


def sample(v, f, count, seed=0):
    """points spread evenly over a surface"""
    rng = np.random.default_rng(seed); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    w = np.linalg.norm(np.cross(b - a, c - a), axis=1); pick = rng.choice(len(f), count, p=w / w.sum())
    r1, r2 = np.sqrt(rng.random(count)), rng.random(count)
    return (1 - r1)[:, None] * a[pick] + (r1 * (1 - r2))[:, None] * b[pick] + (r1 * r2)[:, None] * c[pick]


def cut(v, f, axis, at, keep_above, cap=True):
    """Keep the part of a mesh on one side of the plane (coordinate `axis` = `at`). Triangles the plane crosses are
    split along it; the opening is closed with a flat fan of triangles about its centre (a saw cut, not anatomy)."""
    v = np.asarray(v, float); f = np.asarray(f, np.int64); sgn = 1.0 if keep_above else -1.0
    s = sgn * (v[:, axis] - at); inside = s >= 0
    verts = list(v); new = {}; out = []; rim = []

    def mid(i, o):                                  # the point where edge (inside i, outside o) meets the plane
        key = (min(i, o), max(i, o))
        if key not in new:
            t = s[i] / (s[i] - s[o]); new[key] = len(verts); verts.append(v[i] + t * (v[o] - v[i]))
        return new[key]

    for tri in f:
        k = inside[tri]; n = int(k.sum())
        if n == 3: out.append(tri); continue
        if n == 0: continue
        r = int(np.argmax(k if n == 1 else ~k)); a, b, c = tri[r], tri[(r + 1) % 3], tri[(r + 2) % 3]   # a is the odd one out
        if n == 1:
            p, q = mid(a, b), mid(a, c); out.append([a, p, q]); rim.append((p, q))
        else:
            p, q = mid(b, a), mid(c, a); out += [[p, b, c], [p, c, q]]; rim.append((q, p))
    verts = np.array(verts); out = np.array(out, np.int64)
    if cap and rim:
        rim = np.array(rim); loop = np.unique(rim); centre = len(verts)
        verts = np.vstack([verts, verts[loop].mean(0)])
        # each rim edge runs with the surface's winding; the cap triangle takes it reversed so that it faces outwards
        out = np.vstack([out, np.stack([rim[:, 1], rim[:, 0], np.full(len(rim), centre)], 1)])
    return compact(verts, out)


def save(path, meshes):
    """write {name: (vertices, triangles)} with the project's helper (molecules/common.py -> save), one node per mesh"""
    writer = _module('molecules_common', PIPELINE + '/molecules/common.py').save
    writer(path, {n: (np.asarray(v, np.float32), np.asarray(f, np.uint32)) for n, (v, f) in meshes.items()})


def inscribed_diameters(v, f, count=4000, seed=1, dense=300000):
    """The local thickness of a closed shape at `count` surface points: the diameter of the largest ball that touches
    the surface there from inside (shrinking-ball construction against a dense sampling of the surface). For a tube
    this is its calibre at that point."""
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(seed); a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    n = np.cross(b - a, c - a); w = np.linalg.norm(n, axis=1); n = n / np.maximum(w[:, None], 1e-30)
    cloud = np.vstack([sample(v, f, dense, seed), v]); tree = cKDTree(cloud)
    pick = rng.choice(len(f), count, p=w / w.sum()); p = (a[pick] + b[pick] + c[pick]) / 3; nin = -n[pick]
    r = np.full(count, np.ptp(v, axis=0).max()); live = np.ones(count, bool)
    for _ in range(40):
        if not live.any(): break
        centre = p[live] + nin[live] * r[live][:, None]
        d, i = tree.query(centre); q = cloud[i]; pq = q - p[live]
        proj = np.einsum('ij,ij->i', pq, nin[live]); dist2 = np.einsum('ij,ij->i', pq, pq)
        touching = (d >= r[live] * (1 - 1e-4)) | (proj <= 1e-12)
        rn = np.where(touching, r[live], np.minimum(r[live], dist2 / np.maximum(2 * proj, 1e-30)))
        done = touching | (np.abs(rn - r[live]) < 1e-6 * r[live])
        idx = np.flatnonzero(live); r[idx] = rn; live[idx[done]] = False
    return 2 * r


def tube_outer_diameters(v, f, stations=7):
    """Outer calibre of one tube-shaped mesh (solid or a pipe with a wall) at several stations along it: the mesh is
    cut across its own centre line and the diameter is that of a circle with the area of the cut's convex outline."""
    from scipy.spatial import ConvexHull
    c0 = v.mean(0); _, _, vt = np.linalg.svd(v - c0, full_matrices=False); t = (v - c0) @ vt[0]
    edges = np.linspace(t.min(), t.max(), stations + 3); which = np.clip(np.digitize(t, edges) - 1, 0, stations + 1)
    cent = np.array([v[which == k].mean(0) if (which == k).any() else np.full(3, np.nan) for k in range(stations + 2)])
    e = np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1), axis=0); out = []
    for k in range(1, stations + 1):
        if np.isnan(cent[k - 1:k + 2]).any(): continue
        n = cent[k + 1] - cent[k - 1]; step = np.linalg.norm(n) / 2; n = n / np.linalg.norm(n)
        s = (v - cent[k]) @ n; a, b = e[:, 0], e[:, 1]; cross = (s[a] < 0) != (s[b] < 0)
        w = s[a[cross]] / (s[a[cross]] - s[b[cross]]); p = v[a[cross]] + w[:, None] * (v[b[cross]] - v[a[cross]])
        p = p[np.linalg.norm(p - cent[k], axis=1) < 3 * step]            # this limb of the tube only
        if len(p) < 6: continue
        u = np.cross(n, [1.0, 0, 0] if abs(n[0]) < 0.9 else [0, 1.0, 0]); u /= np.linalg.norm(u); w2 = np.cross(n, u)
        out.append(2 * np.sqrt(ConvexHull(np.stack([(p - cent[k]) @ u, (p - cent[k]) @ w2], 1)).volume / np.pi))
    return np.array(out)


def inside(points, v, f):
    """which points lie inside a closed surface (winding number, summed solid angles of the triangles)"""
    out = np.zeros(len(points), bool)
    for s in range(0, len(points), 200):
        p = points[s:s + 200]; a = v[f[:, 0]][None] - p[:, None]; b = v[f[:, 1]][None] - p[:, None]; c = v[f[:, 2]][None] - p[:, None]
        la, lb, lc = np.linalg.norm(a, axis=2), np.linalg.norm(b, axis=2), np.linalg.norm(c, axis=2)
        num = np.einsum('ijk,ijk->ij', a, np.cross(b, c)); den = la * lb * lc + np.einsum('ijk,ijk->ij', a, b) * lc + np.einsum('ijk,ijk->ij', b, c) * la + np.einsum('ijk,ijk->ij', c, a) * lb
        out[s:s + 200] = np.abs(2 * np.arctan2(num, den).sum(1)) > 2 * np.pi
    return out
