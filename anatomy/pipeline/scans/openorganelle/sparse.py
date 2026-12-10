"""Sparse reading of a label dataset over the block: the coordinates (nm) and ids of every labelled voxel, slab by slab."""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, n5
from blockdef import *


def sparse_points(dl, name, s, lo_nm=BLOCK_LO_NM, hi_nm=BLOCK_HI_NM, step=256):
    """(ids, xyz_nm) of all labelled voxels of labels/<name> at level s inside lo..hi; cached as .npz."""
    tag = f'sparse_{name}_s{s}_' + '_'.join(str(int(v)) for v in list(lo_nm) + list(hi_nm)) + '.npz'
    p = os.path.join(dl, tag)
    if os.path.exists(p):
        z = np.load(p); return z['ids'], z['xyz']
    lo, hi = vox_range(s, lo_nm, hi_nm); sc, of = scale_nm(s), offset_nm(s)
    ids, pts = [], []
    for x0 in range(lo[0], hi[0], step):
        a = n5.read(dl, 'labels/' + name, f's{s}', [x0, lo[1], lo[2]], [min(x0 + step, hi[0]), hi[1], hi[2]])
        nz = np.nonzero(a)
        ids.append(a[nz]); pts.append(((np.stack(nz, 1) + [x0, lo[1], lo[2]]) * sc + of).astype(np.float32))
    ids = np.concatenate(ids); pts = np.concatenate(pts)
    np.savez_compressed(p, ids=ids, xyz=pts)
    return ids, pts


if __name__ == '__main__':
    dl, name, s = sys.argv[1], sys.argv[2], int(sys.argv[3])
    ids, xyz = sparse_points(dl, name, s)
    u, c = np.unique(ids, return_counts=True)
    print(name, 's', s, 'voxels', len(ids), 'objects', len(u), 'voxel counts 5/50/95/max', np.percentile(c, [5, 50, 95, 100]))
