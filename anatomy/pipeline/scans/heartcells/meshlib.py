"""Mesh helpers: a set of labelled voxels -> a closed surface (marching cubes), weld, thin."""
import numpy as np
from scipy import ndimage as ndi
from skimage import measure
import fast_simplification


def weld(v, f, tol=1e-3):
    q = np.round(np.asarray(v, np.float64) / tol).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    f = inv.reshape(-1)[np.asarray(f, np.int64)]; v = np.asarray(v)[first]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    used = np.unique(f); remap = np.full(len(v), -1, np.int64); remap[used] = np.arange(len(used))
    return v[used].astype(np.float32), remap[f]


def volume(v, f):
    a, b, c = (v[f[:, i]].astype(np.float64) for i in range(3))
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6.0)


def area(v, f):
    a, b, c = (v[f[:, i]].astype(np.float64) for i in range(3))
    return float(np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2.0)


def binned(mask, k):
    """The share of set voxels in each block of k x k x k voxels (float32): an anti-aliased copy k times coarser."""
    s = [(n // k) * k for n in mask.shape]; m = mask[:s[0], :s[1], :s[2]]
    return m.reshape(s[0] // k, k, s[1] // k, k, s[2] // k, k).mean((1, 3, 5), dtype=np.float32)


def surface(field, spacing, origin_zyx, sigma=0.0, level=0.5):
    """Closed surface of a field indexed [z, y, x] (voxel centre i at origin + i * spacing), treated as empty outside the
    array. Returns vertices as x, y, z of the stack (um) and triangles wound outward."""
    f = np.pad(np.asarray(field, np.float32), 2)
    if sigma: f = ndi.gaussian_filter(f, sigma)
    if f.max() <= level: return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.int64)
    v, t, _, _ = measure.marching_cubes(f, level)
    v = (v - 2) * spacing + np.asarray(origin_zyx, np.float64)
    v = v[:, ::-1]                                    # z y x -> x y z (a mirror: so the winding is kept as it comes)
    v, t = weld(v, t.astype(np.int64))
    if volume(v, t) < 0: t = t[:, ::-1]
    return v.astype(np.float32), t


def thin(v, f, target):
    if len(f) <= target: return v.astype(np.float32), f
    v = np.ascontiguousarray(v, np.float32); f = np.ascontiguousarray(f, np.int32)
    for agg in (7, 7, 8, 9, 10):
        if len(f) <= target * 1.02: break
        v, f = fast_simplification.simplify(v, f, target_count=int(target), agg=agg)
        v = np.ascontiguousarray(v, np.float32); f = np.ascontiguousarray(f, np.int32)
    return weld(v, f.astype(np.int64))


def join(parts):
    vs, fs, off = [], [], 0
    for v, f in parts:
        vs.append(v); fs.append(f + off); off += len(v)
    return np.concatenate(vs).astype(np.float32), np.concatenate(fs).astype(np.int64)
