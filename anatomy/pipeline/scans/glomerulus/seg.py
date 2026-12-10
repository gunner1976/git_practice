"""Tissue against empty space, by one brightness threshold, in the FIB-SEM volume jrc_mus-kidney-glomerulus-2.

The kidney was fixed by perfusion, so the capillaries and the urinary space hold no blood and no filtrate: after
embedding they are plain resin, uniformly bright (grey 136-156 of 255), and everything stained (cells, basement
membrane) is darker (grey 60-120). The histogram has two peaks with a valley at 128. Nothing else is separable by
brightness: endothelium, basement membrane and podocyte have the same greys.
"""
import numpy as np
from scipy import ndimage as ndi

THRESHOLD = 128          # grey value between the tissue peak (about 96) and the resin peak (about 146)


def ball(r):
    k = int(np.ceil(r)); z, y, x = np.mgrid[-k:k + 1, -k:k + 1, -k:k + 1]
    return (z * z + y * y + x * x) <= r * r + 1e-6


def nblur(a, mask, sigma, slab=96):
    """Gaussian blur of `a` that does not mix in what lies outside `mask` (normalised convolution), done in slabs
    along the first axis to keep memory low."""
    out = np.empty(a.shape, np.float32); m = int(np.ceil(4 * sigma)) + 1
    for z0 in range(0, a.shape[0], slab):
        lo, hi = max(0, z0 - m), min(a.shape[0], z0 + slab + m)
        mk = mask[lo:hi]
        num = ndi.gaussian_filter(np.where(mk, a[lo:hi], 0).astype(np.float32), sigma)
        den = ndi.gaussian_filter(mk.astype(np.float32), sigma)
        out[z0:z0 + slab] = (num / np.maximum(den, 1e-3))[z0 - lo:z0 - lo + min(slab, a.shape[0] - z0)]
    return out


def largest(mask):
    lab, n = ndi.label(mask)
    if n == 0: return mask
    sz = np.bincount(lab.ravel()); sz[0] = 0
    return lab == np.argmax(sz)


def tissue_mask(raw, erode=2, open_r=2):
    """raw: uint8 [z, y, x], 0 = outside the imaged block. Returns (block, tissue):
    block  = the imaged block less `erode` voxels at its faces (the outermost voxels are darkened by resampling);
    tissue = blurred grey (sigma 1 voxel) at or under THRESHOLD, cleaned of what floats or dangles in the spaces:
             the mask is 'opened' (eroded by a ball of `open_r` voxels, the largest connected piece kept and grown back),
             and each piece that the opening took away is dropped ONLY IF it has the same space on all its sides (a
             speck of precipitate, a strand, a membrane bleb, a hair-thin process: anything thinner than about
             2 * open_r + 1 voxels that sticks into one space). A thin piece with two different spaces on its sides is
             a wall and is kept, so no capillary wall is ever opened by the cleaning."""
    valid = raw > 0
    block = ndi.binary_erosion(valid, iterations=erode)
    g = nblur(raw, valid, 1.0)
    t0 = (g <= THRESHOLD) & block; del g
    core = largest(ndi.binary_erosion(t0, ball(open_r)))
    t = ndi.binary_dilation(core, ball(open_r + 1)) & t0
    t = ndi.binary_propagation(core, mask=t); del core
    gone = t0 & ~t
    sp0, _ = ndi.label(block & ~t0)                          # the spaces before cleaning
    pieces, n = ndi.label(gone, np.ones((3, 3, 3), bool))
    lo = np.full(n + 1, np.iinfo(np.int32).max, np.int64); hi = np.zeros(n + 1, np.int64)
    for ax in range(3):
        for sh in (1, -1):
            a = [slice(None)] * 3; b = [slice(None)] * 3
            a[ax] = slice(1, None) if sh == 1 else slice(None, -1); b[ax] = slice(None, -1) if sh == 1 else slice(1, None)
            p = pieces[tuple(a)]; q = sp0[tuple(b)]; m = (p > 0) & (q > 0)
            pi, qi = p[m], q[m]
            np.minimum.at(lo, pi, qi); np.maximum.at(hi, pi, qi)
    wall = (hi > 0) & (lo < hi)                                # touches two different spaces
    t |= wall[pieces] & gone
    return block, largest(t)


def spaces(block, tissue, voxel_um3, keep_um3=2.0):
    """Label the empty space: 1 = the largest connected space; 2 = every other space of at least `keep_um3`;
    smaller enclosed holes (vacuoles, clefts between cells) are returned as a third mask, to be filled into the tissue."""
    s = block & ~tissue
    lab, n = ndi.label(s); sz = np.bincount(lab.ravel()); sz[0] = 0
    big = np.argmax(sz)
    out = np.zeros(block.shape, np.uint8)
    keep = sz * voxel_um3 >= keep_um3
    out[keep[lab] & s] = 2; out[lab == big] = 1
    holes = s & (out == 0)
    vols = np.sort(sz[keep] * voxel_um3)[::-1]
    return out, holes, vols
