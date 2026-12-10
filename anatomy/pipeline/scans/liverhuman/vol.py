"""Voxel helpers that stay small in memory."""
import numpy as np
from scipy import ndimage as ndi


def edt(mask, sampling=(1.0, 1.0, 1.0), halo=24, core=24):
    """Distance (float32, in the units of `sampling`) from every True voxel to the nearest False voxel, like scipy's
    distance_transform_edt, but worked in slabs along the first axis with `halo` slices of overlap, because scipy needs
    about 40 bytes for each voxel. Exact up to halo * sampling[0]; larger distances are capped there."""
    out = np.empty(mask.shape, np.float32); n = mask.shape[0]
    for a in range(0, n, core):
        lo, hi = max(a - halo, 0), min(a + core + halo, n)
        d = ndi.distance_transform_edt(mask[lo:hi], sampling=sampling)
        out[a:a + core] = d[a - lo:a - lo + min(core, n - a)]; del d
    np.minimum(out, halo * sampling[0], out=out)
    return out


def down2(a):
    """Mean over 2 x 2 in the last two axes (uint8 occupancy)."""
    return (a.reshape(a.shape[0] // 2, 2, a.shape[1] // 2, 2).astype(np.uint16).sum((1, 3)) // 4).astype(np.uint8)


def load256(red, cls, zstep=4):
    """A class reduced to 128 nm (reduce2.py) -> occupancy 0..255 at 256 nm in x, y and every `zstep`-th slice."""
    import json
    v = np.load(f'{red}/{cls}_f16.npy', mmap_mode='r'); zs = json.load(open(f'{red}/{cls}_f16.json'))['slices']
    keep = [i for i, z in enumerate(zs) if z % zstep == 0]
    return np.stack([down2(np.asarray(v[i])) for i in keep]), [zs[i] for i in keep]


def crop_box(mask, pad):
    q = np.argwhere(mask); lo = np.maximum(q.min(0) - pad, 0); hi = np.minimum(q.max(0) + 1 + pad, mask.shape)
    return tuple(slice(int(a), int(b)) for a, b in zip(lo, hi))
