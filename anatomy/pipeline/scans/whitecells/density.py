"""Label volumes read at a fine pyramid level, slab by slab, and summed onto the 64 nm grid of the cell's crop.

The coarse pyramid levels of these data sets lose thin structures (the endoplasmic reticulum most of all), so volumes are
measured at 16 nm: for each 64 nm voxel of the crop, the share of its 4 x 4 x 4 voxels of 16 nm that carry the label.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, n5


def density(dl, cache, ds, name, level, lo, hi, k, slab=32):
    """Share (0..1, float32) of each 64 nm voxel lo..hi that is labelled `name` at `level` (k fine voxels per 64 nm voxel a side)."""
    p = os.path.join(cache, f'density_{ds}_{name.replace("/", "_")}_s{level}_' + '_'.join(str(int(x)) for x in list(lo) + list(hi)) + '.npz')
    if os.path.exists(p): return np.load(p)['d']
    lo = np.asarray(lo); hi = np.asarray(hi); out = np.zeros(hi - lo, np.float32)
    dims = np.array(n5.attrs(dl, ds, name, f's{level}')['dimensions'])
    for x0 in range(lo[0], hi[0], slab):
        x1 = min(x0 + slab, hi[0]); a, b = np.array([x0, lo[1], lo[2]]) * k, np.minimum(np.array([x1, hi[1], hi[2]]) * k, dims)
        v = n5.read(dl, ds, name, f's{level}', a, b) > 0
        full = (np.array([x1 - x0, hi[1] - lo[1], hi[2] - lo[2]]) * k)
        if v.shape != tuple(full): v = np.pad(v, [(0, n - m) for n, m in zip(full, v.shape)])
        s = v.reshape(x1 - x0, k, hi[1] - lo[1], k, hi[2] - lo[2], k).sum((1, 3, 5), dtype=np.float32) / k ** 3
        out[x0 - lo[0]:x1 - lo[0]] = s
    os.makedirs(cache, exist_ok=True); np.savez_compressed(p, d=out)
    return out
