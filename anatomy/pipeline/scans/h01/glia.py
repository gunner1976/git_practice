"""Cells of the automatic segmentation (c3) taken straight from its label volume: voxels of one id -> surface."""
import os
import numpy as np
from scipy import ndimage
from skimage import measure
import h01


def fetch_labels(dl, layer, segid, lo, hi, mip, pad=3.0):
    """Mask (bool) of one id in the label volume inside the box lo..hi (dataset um), at scale `mip`.
    Returns (mask, origin um, voxel size um). Cached in <dl>/labels/<layer>/<id>_mip<k>.npz."""
    d = os.path.join(dl, 'labels', layer)
    os.makedirs(d, exist_ok=True)
    f = os.path.join(d, '%d_mip%d.npz' % (segid, mip))
    if os.path.exists(f):
        z = np.load(f)
        return z['mask'], z['origin'], z['res']
    cv = h01.volume(layer, mip=mip, fill_missing=True)
    res = np.array(cv.resolution, dtype=np.float64) / 1000.0
    size = np.array(cv.shape[:3])
    a = np.maximum(np.floor((np.asarray(lo) - pad) / res).astype(int), 0)
    b = np.minimum(np.ceil((np.asarray(hi) + pad) / res).astype(int), size)
    vol = np.asarray(cv[a[0]:b[0], a[1]:b[1], a[2]:b[2]])[..., 0]
    mask = vol == np.uint64(segid)
    origin = a * res
    np.savez_compressed(f, mask=mask, origin=origin, res=res)
    return mask, origin, res


def envelope(mask, origin, res, block=2, sigma=0.6, level=0.25, min_voxels=30):
    """Surface of the cell seen at a coarser resolution: the fraction of each block of block^3 voxels that belongs to
    the cell, blurred by `sigma` blocks, cut at `level`. Pieces not connected to the largest one and smaller than
    min_voxels blocks are dropped. Returns (vertices um in the dataset frame, triangles, volume of the mask um^3)."""
    n = (np.array(mask.shape) // block) * block
    m = mask[:n[0], :n[1], :n[2]].astype(np.float32)
    dens = m.reshape(n[0] // block, block, n[1] // block, block, n[2] // block, block).mean(axis=(1, 3, 5))
    dens = np.pad(dens, 2)
    dens = ndimage.gaussian_filter(dens, sigma)
    lab, k = ndimage.label(dens > level)
    if k > 1:
        cnt = np.bincount(lab.ravel())
        cnt[0] = 0
        small = np.where(cnt < min_voxels)[0]
        dens[np.isin(lab, small) & (lab != cnt.argmax())] = 0
    v, f, _, _ = measure.marching_cubes(dens, level)
    sp = res * block
    v = (v - 2 + 0.5) * sp + origin                      # index -> block centre; the padding of 2 removed
    f = f[:, ::-1]                                       # outward-facing for a density that is high inside
    return v.astype(np.float32), f.astype(np.uint32), float(mask.sum() * res.prod())
