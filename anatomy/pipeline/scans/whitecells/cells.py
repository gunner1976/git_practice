"""Which voxels belong to the one cell that is shown from each data set.

jrc_jurkat-1 and jrc_macrophage-2 have no whole-cell label. Their plasma membrane is a label too thin to survive at 64 nm,
but the networks' own prediction for it (labels/pm_pred, a ridge about two voxels wide at 64 nm) and for the space outside
the cells (labels/ecs_pred) are continuous there. The cell is the region enclosed by that ridge round the chosen nucleus:
  free  = pm_pred < PM_T and ecs_pred < 127, with the faces of the block closed;
  core  = the connected piece of `free` eroded by ERODE voxels that holds the nucleus (the erosion stops the leaks through
          gaps in the ridge and through thin bridges to neighbours);
  cell  = `core` grown back REGROW voxels inside `free`, plus the ridge voxels that touch it, holes filled.
The prediction volumes are stored upside down in y relative to the segmentations and the images (found by overlap of
nucleus_pred with nucleus_seg: 0.95 and 0.98 after the flip, 0.12 and 0.20 before), so they are flipped here.
jrc_ctl-id8-2 has a whole-cell label (labels/ariadne/cell_seg); the nucleus label there is only the envelope, so the
nucleus is that envelope with its inside filled.
"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, n5
from scipy import ndimage as ndi

PM_T, ERODE, REGROW = 30, 2, 3
CHOSEN = {'jrc_jurkat-1': 10, 'jrc_macrophage-2': 2}          # the id of the chosen cell's nucleus in labels/nucleus_seg
CTL, TARGET = 2, 1                                             # ids in jrc_ctl-id8-2 labels/ariadne/cell_seg


def pred(dl, ds, name, s, shape, lo=None, hi=None):
    """A prediction volume at level s, flipped in y so that it lies on the segmentations (shape `shape`)."""
    a = n5.attrs(dl, ds, 'labels/' + name, f's{s}'); ny = a['dimensions'][1]
    if lo is None:
        v = n5.read(dl, ds, 'labels/' + name, f's{s}')
        return np.flip(v, 1)[:shape[0], :shape[1], :shape[2]]
    v = n5.read(dl, ds, 'labels/' + name, f's{s}', [lo[0], ny - hi[1], lo[2]], [hi[0], ny - lo[1], hi[2]])
    return np.flip(v, 1)


def cosem_cell(dl, ds):
    """(cell mask, nucleus mask, voxel size nm) over the whole field at 64 nm (level s4)."""
    p = os.path.join(dl, f'cellmask_{ds}.npz')
    r = n5.res(dl, ds, 'labels/nucleus_seg', 's4')
    nuc = n5.read(dl, ds, 'labels/nucleus_seg', 's4') == CHOSEN[ds]
    if os.path.exists(p): return np.load(p)['cell'], nuc, r
    pm, ecs = pred(dl, ds, 'pm_pred', 4, nuc.shape), pred(dl, ds, 'ecs_pred', 4, nuc.shape)
    free = (pm < PM_T) & (ecs < 127)
    free[0] = free[-1] = False; free[:, 0] = free[:, -1] = False; free[:, :, 0] = free[:, :, -1] = False
    lab, _ = ndi.label(ndi.binary_erosion(free, iterations=ERODE))
    cnt = np.bincount(lab[nuc].ravel()); core = lab == (cnt[1:].argmax() + 1)
    cell = ndi.binary_dilation(core, iterations=REGROW, mask=free)
    cell |= ndi.binary_dilation(cell) & (pm >= PM_T)
    cell = ndi.binary_fill_holes(cell | nuc)
    np.savez_compressed(p, cell=cell)
    return cell, nuc, r


def bbox(mask, margin=0):
    p = np.argwhere(mask); lo = np.maximum(p.min(0) - margin, 0); hi = np.minimum(p.max(0) + 1 + margin, mask.shape)
    return lo, hi


def enclosed(env, inside, reach):
    """For each voxel of `inside`, in how many of the 26 grid directions a ray meets the label `env` within `reach` steps."""
    votes = np.zeros(env.shape, np.uint8)
    for d in [(i, j, k) for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1) if (i, j, k) != (0, 0, 0)]:
        hit = np.zeros(env.shape, bool); cur = env
        for _ in range(reach):
            nxt = np.zeros_like(cur)
            src = tuple(slice(max(-s, 0), cur.shape[a] - max(s, 0)) for a, s in enumerate(d)); dst = tuple(slice(max(s, 0), cur.shape[a] - max(-s, 0)) for a, s in enumerate(d))
            nxt[dst] = cur[src]; cur = nxt; hit |= cur
            if not cur.any(): break
        votes += hit & inside
    return votes


def ctl_nucleus(env, ctl, need=18, reach=110):
    """The nucleus of the killer T cell from its envelope label, which has holes: a voxel of the cell is inside the nucleus when
    rays from it meet the envelope in at least `need` of the 26 grid directions; the largest such piece, holes filled, lightly
    closed (three voxels) and opened (one voxel), and never outside the cell."""
    v = enclosed(env, ctl & ~env, reach)
    f = (v >= need) | (env & ndi.binary_dilation(v >= need))
    lab, n = ndi.label(f); f = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
    f = np.pad(f, 4); f = ndi.binary_fill_holes(ndi.binary_closing(f, iterations=3))[4:-4, 4:-4, 4:-4]; f = ndi.binary_opening(f, iterations=1)
    return f & ctl, v
