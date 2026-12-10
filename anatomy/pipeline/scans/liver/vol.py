"""Voxel helpers that stay small in memory."""
import numpy as np
from scipy import ndimage as ndi


def edt(mask, halo=64, core=64):
    """Distance (in voxels, float32) from every True voxel to the nearest False voxel, like scipy's
    distance_transform_edt, but worked in slabs along the first axis with `halo` voxels of overlap, because scipy needs
    about 40 bytes for each voxel. Exact up to `halo` voxels; larger distances are capped at `halo`."""
    out = np.empty(mask.shape, np.float32); n = mask.shape[0]
    for a in range(0, n, core):
        lo, hi = max(a - halo, 0), min(a + core + halo, n)
        d = ndi.distance_transform_edt(mask[lo:hi])
        out[a:a + core] = d[a - lo:a - lo + min(core, n - a)]; del d
    np.minimum(out, halo, out=out)
    return out


def ball(r):
    g = np.arange(-r, r + 1); x, y, z = np.meshgrid(g, g, g, indexing='ij'); return x * x + y * y + z * z <= r * r


def largest(mask):
    l, n = ndi.label(mask)
    return l == (1 + np.argmax(np.bincount(l.ravel())[1:])) if n else mask


def crop_box(mask, pad):
    q = np.argwhere(mask); lo = np.maximum(q.min(0) - pad, 0); hi = np.minimum(q.max(0) + 1 + pad, mask.shape)
    return tuple(slice(int(a), int(b)) for a, b in zip(lo, hi))
