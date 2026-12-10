"""Small mesh helpers: marching cubes of a field (closed by padding), welding, Taubin smoothing, thinning, volume."""
import numpy as np
from skimage import measure
import fast_simplification


def weld(v, f, decimals=3):
    """Merge coincident vertices (round, unique) and drop degenerate triangles."""
    u, inv = np.unique(np.round(np.asarray(v, np.float64), decimals), axis=0, return_inverse=True)
    f = inv.reshape(-1)[np.asarray(f, np.int64)]
    ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    return u.astype(np.float32), f[ok]


def volume(v, f):
    v = np.asarray(v, np.float64); f = np.asarray(f, np.int64)
    return float(np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum() / 6.0)


def surface(field, spacing, level=0.5, origin=(0, 0, 0)):
    """Marching cubes at `level` after a rim of zeros is added (so the surface is closed at the edge of the array).
    Vertices = (index + origin) * spacing; triangles wound for outward normals (positive volume)."""
    v, f, _, _ = measure.marching_cubes(np.pad(field, 1), level)
    v = (v - 1.0 + np.asarray(origin, float)) * np.asarray(spacing, float)
    if volume(v, f) < 0: f = f[:, ::-1]
    return v.astype(np.float32), f.astype(np.int64)


def taubin(v, f, passes=20, lam=0.5, mu=-0.53):
    """Taubin smoothing with uniform weights: takes off the voxel staircase without the shrinkage of plain smoothing."""
    v = np.asarray(v, np.float64).copy(); f = np.asarray(f, np.int64)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.unique(np.sort(e, 1), axis=0)
    deg = np.bincount(e.ravel(), minlength=len(v)).astype(float)[:, None]
    def lap(p):
        s = np.zeros_like(p); np.add.at(s, e[:, 0], p[e[:, 1]]); np.add.at(s, e[:, 1], p[e[:, 0]])
        return s / np.maximum(deg, 1) - p
    for _ in range(passes):
        v += lam * lap(v); v += mu * lap(v)
    return v


def thin(v, f, target):
    """Weld, then reduce to about `target` triangles (quadric edge collapse); keeps outward winding."""
    v, f = weld(v, f)
    if len(f) > target:
        v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(target))
    v, f = np.asarray(v, np.float32), np.asarray(f, np.int64)
    if volume(v, f) < 0: f = f[:, ::-1]
    return v, f.astype(np.uint32)
