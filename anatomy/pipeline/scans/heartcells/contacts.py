"""Step 2. Which cells lie against which, and across what gap.

The labels of neighbouring cells never touch: the annotation leaves a band of 'not a cardiomyocyte' along every cell
outline (the stained cell surface). So every unlabelled voxel is given to its nearest cell (Euclidean distance, at the
full 0.2 um, block by block with a halo), and wherever two voxels that are neighbours along x, y or z end up with
different cells, that voxel face is a piece of the mid-surface between the two cells; the gap between the two cell
surfaces there is the sum of the two distances. For each pair of cells and each gap (in voxels) the faces are counted
by direction with sign, so that the sum is the vector area of the contact (its flat-projected area and its normal).
usage: contacts.py work 160130_2"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
from scipy import ndimage as ndi

out, stack = sys.argv[1:3]
vol = np.load(os.path.join(out, stack + '_labels.npy'), mmap_mode='r'); nz, ny, nx = vol.shape
HALO, GMAX = 16, 30                      # voxels; gaps up to GMAX voxels (6 um) are recorded
exp = np.lib.format.open_memmap(os.path.join(out, stack + '_expanded.npy'), 'w+', np.uint16, vol.shape)
dist = np.lib.format.open_memmap(os.path.join(out, stack + '_dist.npy'), 'w+', np.uint8, vol.shape)   # in tenths of a voxel, capped
BZ, BY = 96, 256
for z0 in range(0, nz, BZ):
    for y0 in range(0, ny, BY):
        for x0 in range(0, nx, BY):
            a = [max(0, z0 - HALO), max(0, y0 - HALO), max(0, x0 - HALO)]; b = [min(nz, z0 + BZ + HALO), min(ny, y0 + BY + HALO), min(nx, x0 + BY + HALO)]
            lab = np.ascontiguousarray(vol[a[0]:b[0], a[1]:b[1], a[2]:b[2]])
            d, idx = ndi.distance_transform_edt(lab == 0, return_indices=True)
            e = lab[idx[0], idx[1], idx[2]]; del idx
            e[d > HALO] = 0
            s = (slice(z0 - a[0], min(nz, z0 + BZ) - a[0]), slice(y0 - a[1], min(ny, y0 + BY) - a[1]), slice(x0 - a[2], min(nx, x0 + BY) - a[2]))
            t = (slice(z0, min(nz, z0 + BZ)), slice(y0, min(ny, y0 + BY)), slice(x0, min(nx, x0 + BY)))
            exp[t] = e[s]; dist[t] = np.minimum(np.round(d[s] * 10), 250).astype(np.uint8); del d, e, lab
exp.flush(); dist.flush()
n = int(vol.max()) + 1
acc = {}
def add(la, lb, da, db, axis):
    m = (la != lb) & (la > 0) & (lb > 0)
    if not m.any(): return
    la, lb = la[m].astype(np.int64), lb[m].astype(np.int64); g = np.minimum(np.round((da[m].astype(np.float32) + db[m]) / 10), GMAX).astype(np.int64)
    sgn = np.where(la < lb, 1, -1); lo, hi = np.minimum(la, lb), np.maximum(la, lb)
    key = (lo * n + hi) * (GMAX + 1) + g
    u, inv = np.unique(key, return_inverse=True)
    cnt = np.bincount(inv, minlength=len(u)); sg = np.bincount(inv, weights=sgn, minlength=len(u))
    for k, c, s in zip(u.tolist(), cnt.tolist(), sg.tolist()):
        r = acc.setdefault(k // (GMAX + 1), np.zeros((GMAX + 1, 6))); r[k % (GMAX + 1), axis] += c; r[k % (GMAX + 1), 3 + axis] += s
prev = None
for k in range(nz):
    e = np.asarray(exp[k]); d = np.asarray(dist[k])
    add(e[:, :-1], e[:, 1:], d[:, :-1], d[:, 1:], 0)      # faces whose normal is x
    add(e[:-1], e[1:], d[:-1], d[1:], 1)                  # y
    if prev is not None: add(prev[0], e, prev[1], d, 2)   # z
    prev = (e, d)
np.savez(os.path.join(out, stack + '_contacts.npz'), keys=np.array(sorted(acc), np.int64), table=np.array([acc[k] for k in sorted(acc)]), n=n, gmax=GMAX)
tot = np.sum([acc[k][:, :3].sum(1) for k in acc], 0)
print('pairs', len(acc)); print('faces by gap (voxels):', ' '.join('%d:%d' % (i, v) for i, v in enumerate(tot)))
print('peak MB %.0f' % lowmem.peak_mb())
