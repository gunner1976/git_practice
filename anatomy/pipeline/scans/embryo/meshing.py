"""Mesh helpers shared by the two builds: weld, decimate, smooth, label mask -> surface."""
import numpy as np
from scipy import ndimage
from skimage import measure
import fast_simplification, trimesh

def weld(tri_soup, decimals=4):
    """Triangle soup (n, 3, 3) -> welded (vertices, faces): round and unique, drop degenerate faces."""
    p = tri_soup.reshape(-1, 3)
    v, inv = np.unique(np.round(p, decimals), axis=0, return_inverse=True)
    f = inv.reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return v.astype(np.float64), f.astype(np.int64)

def decimate(v, f, target):
    if len(f) <= target: return v.astype(np.float32), f.astype(np.uint32)
    v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(target))
    return v2.astype(np.float32), f2.astype(np.uint32)

def taubin(v, f, iterations=10, lamb=0.5, nu=0.53):
    """Taubin smoothing (does not shrink): takes the voxel staircase off without moving the surface inward."""
    m = trimesh.Trimesh(v, f, process=False)
    trimesh.smoothing.filter_taubin(m, lamb=lamb, nu=nu, iterations=iterations)
    return np.asarray(m.vertices), np.asarray(m.faces)

def mask_mesh(mask, spacing, origin=(0, 0, 0), sigma=0.6, pad=2, smooth=10, level=0.5):
    """Surface of a binary mask (x, y, z array): slight Gaussian blur (sigma in voxels), marching cubes at 0.5 with the
    true voxel spacing, Taubin smoothing. Returns vertices in the units of `spacing`, faces outward-facing."""
    if not mask.any(): return np.zeros((0, 3)), np.zeros((0, 3), int)
    sl = ndimage.find_objects(mask.astype(np.uint8))[0]
    lo = np.array([max(s.start - pad, 0) for s in sl]); hi = np.array([min(s.stop + pad, n) for s, n in zip(sl, mask.shape)])
    sub = np.zeros(tuple(hi - lo + 2), np.float32)                       # one empty voxel all round so surfaces close at the volume edge
    sub[1:-1, 1:-1, 1:-1] = mask[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]
    if sigma: sub = ndimage.gaussian_filter(sub, sigma, mode='constant')
    v, f, _, _ = measure.marching_cubes(sub, level, spacing=tuple(float(s) for s in spacing))
    v = v + (lo - 1) * np.array(spacing, float) + np.array(origin, float)
    if smooth: v, f = taubin(v, f, smooth)
    m = trimesh.Trimesh(v, f, process=False)
    if m.volume < 0: f = f[:, ::-1]
    return np.asarray(v, np.float64), np.asarray(f, np.int64)

def components(v, f):
    """Connected pieces of a mesh, as a list of face-index arrays, largest first."""
    m = trimesh.Trimesh(v, f, process=False)
    cc = trimesh.graph.connected_components(m.face_adjacency, nodes=np.arange(len(f)), min_len=1)
    return sorted(cc, key=len, reverse=True)

def drop_small(v, f, min_faces=30):
    keep = np.concatenate([c for c in components(v, f) if len(c) >= min_faces] or [np.arange(0)])
    f2 = f[np.sort(keep)]; used = np.unique(f2); re = -np.ones(len(v), int); re[used] = np.arange(len(used))
    return v[used], re[f2]

def merge(parts):
    vs, fs, n = [], [], 0
    for v, f in parts:
        vs.append(v); fs.append(f + n); n += len(v)
    return np.vstack(vs), np.vstack(fs)
