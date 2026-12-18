"""Filters done slab by slab along the first axis, so that no stage holds more than a few hundred MB."""
import numpy as np, scipy.ndimage as ndi


def edt(mask, cap, step=64):
    """Distance (voxels, float32) from each True voxel of `mask` to the nearest False one, exact up to `cap`.
    Done in tiles along the first two axes, each padded by the cap."""
    out = np.empty(mask.shape, np.float32); pad = int(cap) + 1
    for a in range(0, mask.shape[0], step):
        lo, hi = max(0, a - pad), min(mask.shape[0], a + step + pad)
        for b in range(0, mask.shape[1], 2 * step):
            l1, h1 = max(0, b - pad), min(mask.shape[1], b + 2 * step + pad)
            d = ndi.distance_transform_edt(mask[lo:hi, l1:h1]).astype(np.float32)
            out[a:a + step, b:b + 2 * step] = np.minimum(d[a - lo:a - lo + step, b - l1:b - l1 + 2 * step], cap); del d
    return out


def gauss(a, sigma, step=64, dtype=np.float32):
    """Gaussian blur of `a` as float32 (or the given type), slab by slab."""
    out = np.empty(a.shape, dtype); pad = int(4 * sigma) + 1
    for s in range(0, a.shape[0], step):
        lo, hi = max(0, s - pad), min(a.shape[0], s + step + pad)
        g = ndi.gaussian_filter(a[lo:hi].astype(np.float32), sigma)
        out[s:s + step] = g[s - lo:s - lo + step]; del g
    return out
