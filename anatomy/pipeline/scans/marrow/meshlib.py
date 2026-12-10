"""Helpers of build.py: read the authors' PLY, weld, connected pieces, exact clip to a box, thinning, and a solid
voxelisation of a closed mesh (ray parity along the three axes, majority). The voxelisation follows
pipeline/scans/spleen/measure.py."""
import numpy as np
from scipy import sparse
from scipy.sparse.csgraph import connected_components
from plyio import read_ply


def load(path):
    """-> xyz float32 Nx3 (micrometres, as stored), faces int32 Mx3, quality float32 N or None (the authors' shape diameter)."""
    m = read_ply(path); v = m['vertex']
    xyz = np.stack([v['x'], v['y'], v['z']], 1).astype(np.float32)
    q = v['quality'].astype(np.float32) if 'quality' in v.dtype.names else None
    f = m['face'].astype(np.int32)
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return xyz, f, q


def compact(v, f, *more):
    used = np.unique(f); remap = np.full(len(v), -1, np.int64); remap[used] = np.arange(len(used))
    return (v[used], remap[f]) + tuple(m[used] for m in more)


def weld(v, f, decimals=3):
    u, inv = np.unique(np.round(v, decimals), axis=0, return_inverse=True)
    f2 = inv.reshape(-1)[f]
    return u, f2[(f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])]


def components(nv, f):
    """Connected pieces over shared vertices -> (how many, label of every vertex, label of every face)."""
    a = sparse.coo_matrix((np.ones(len(f) * 2, np.int8), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(nv, nv))
    n, lab = connected_components(a, directed=False)
    return n, lab, lab[f[:, 0]]


def face_area(v, f):
    return 0.5 * np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1)


def volume(v, f):
    v = v.astype(np.float64)
    return float(np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum() / 6.0)


def decimate(v, f, target):
    import fast_simplification
    if len(f) <= target: return v.astype(np.float32), f.astype(np.uint32)
    v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.uint32), target_count=int(target))
    f2 = f2[(f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])]
    v2, f2 = compact(v2, f2)
    return v2.astype(np.float32), f2.astype(np.uint32)


def clip_box(v, f, lo, hi):
    """Exact clip of a surface to a box (triangles that cross a face are cut; no caps are added)."""
    import trimesh
    lo = np.asarray(lo, np.float64); hi = np.asarray(hi, np.float64)
    c_lo, c_hi = v[f].min(1), v[f].max(1)
    v, f = compact(v, f[((c_hi >= lo[None, :]) & (c_lo <= hi[None, :])).all(1)])
    v = v.astype(np.float64)
    for ax in range(3):
        for sign, val in ((1.0, lo[ax]), (-1.0, hi[ax])):
            n = np.zeros(3); n[ax] = sign; o = np.zeros(3); o[ax] = val
            res = trimesh.intersections.slice_faces_plane(v, f, n, o)
            v, f = np.asarray(res[0]), np.asarray(res[1])
            if len(f) == 0: return v, f
    return compact(v, f)


def _voxelise_z(v, f, lo, shape, h):
    """Ray parity along the third axis. Voxel (i, j, k) has its centre at lo + (i + .5, j + .5, k + .5) * h."""
    nx, ny, nz = shape
    eps = np.array([0.000314159, 0.000271828])
    p = ((v[:, :2].astype(np.float64) - np.array(lo[:2])[None, :]) / h - 0.5 - eps[None, :])
    t = p[f]; zz = v[:, 2].astype(np.float64)[f]
    i0 = np.maximum(np.ceil(t[:, :, 0].min(1)).astype(np.int64), 0); i1 = np.minimum(np.floor(t[:, :, 0].max(1)).astype(np.int64), nx - 1)
    j0 = np.maximum(np.ceil(t[:, :, 1].min(1)).astype(np.int64), 0); j1 = np.minimum(np.floor(t[:, :, 1].max(1)).astype(np.int64), ny - 1)
    ok = (i1 >= i0) & (j1 >= j0)
    t, zz, i0, i1, j0, j1 = t[ok], zz[ok], i0[ok], i1[ok], j0[ok], j1[ok]
    w = i1 - i0 + 1; hh = j1 - j0 + 1
    grid = np.zeros(nx * ny * (nz + 1), np.uint8)
    a, b, c = t[:, 0], t[:, 1], t[:, 2]
    den = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    good = np.abs(den) > 1e-12
    for di in range(int(w.max()) if len(w) else 0):
        si = good & (di < w)
        if not si.any(): break
        for dj in range(int(hh[si].max())):
            s = np.flatnonzero(si & (dj < hh))
            if not len(s): break
            px = (i0[s] + di).astype(np.float64); py = (j0[s] + dj).astype(np.float64)
            A, B, C, d = a[s], b[s], c[s], den[s]
            l1 = ((B[:, 0] - px) * (C[:, 1] - py) - (B[:, 1] - py) * (C[:, 0] - px)) / d
            l2 = ((C[:, 0] - px) * (A[:, 1] - py) - (C[:, 1] - py) * (A[:, 0] - px)) / d
            l3 = 1.0 - l1 - l2
            ins = (l1 >= 0) & (l2 >= 0) & (l3 >= 0)
            if not ins.any(): continue
            s = s[ins]
            z = l1[ins] * zz[s, 0] + l2[ins] * zz[s, 1] + l3[ins] * zz[s, 2]
            k = np.clip(np.ceil((z - lo[2]) / h - 0.5).astype(np.int64), 0, nz)
            np.bitwise_xor.at(grid, ((i0[s] + di) * ny + (j0[s] + dj)) * (nz + 1) + k, 1)
    grid = grid.reshape(nx, ny, nz + 1)
    return np.bitwise_xor.accumulate(grid, axis=2)[:, :, :nz].astype(bool)


def voxelise(v, f, lo, shape, h):
    """The inside of a closed mesh as voxels [x, y, z] of side h: ray parity along z, x and y, majority of the three
    (a small leak shows as a streak along one axis only and is out-voted)."""
    lo = np.asarray(lo, float)
    votes = _voxelise_z(v, f, lo, shape, h).astype(np.uint8)
    for perm in ((1, 2, 0), (2, 0, 1)):
        s = _voxelise_z(v[:, perm], f, lo[list(perm)], tuple(shape[p] for p in perm), h)
        votes += np.transpose(s, np.argsort(perm)).astype(np.uint8)
    return votes >= 2
