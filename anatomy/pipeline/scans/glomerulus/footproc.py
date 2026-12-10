"""Width of the foot processes and thickness of the wall under them, measured in the window of full detail at 8 nm.

Method (the one morphometry uses on thin sections, done here on sections of the volume): in a plane cut across the
capillary wall, follow the line that runs at a fixed distance d outside the capillary lumen; along it tissue (a foot
process cut across) alternates with urinary space (the gap between two foot processes). The foot process width is
(pi / 4) x (length of line) / (number of foot process profiles): the factor pi/4 allows for processes being cut at
every angle, not only square across (Gundersen et al. 1980; it is the usual stereological correction). d is scanned,
and the level where the line crosses the most gaps is used. Only stretches of the wall where the urinary space lies
within `reach` of the lumen are measured (the filtering wall; not where a cell body sits on the capillary).
"""
import numpy as np
from scipy import ndimage as ndi
from skimage import measure


def runs(b):
    """lengths of the runs of True and of False in a 1-D boolean array, leaving out the runs that touch its ends"""
    if len(b) < 3: return [], []
    ch = np.flatnonzero(np.diff(b.astype(np.int8))) + 1
    if len(ch) < 2: return [], []
    seg = np.diff(ch); val = b[ch[:-1]]
    return list(seg[val]), list(seg[~val])


def along(tissue, dl, du, d, reach, step, planes):
    """tissue, dl (distance from the lumen), du (distance from the urinary space): 3-D arrays in voxels.
    Returns per-plane-family [(length, tissue runs, space runs)] in voxels."""
    out = []
    for ax in planes:
        L = 0.0; tr = []; sr = []
        for i in range(2, tissue.shape[ax] - 2, step):
            D = np.take(dl, i, ax); T = np.take(tissue, i, ax).astype(np.float32); U = np.take(du, i, ax)
            for c in measure.find_contours(D, d):
                if len(c) < 20: continue
                seg = np.linalg.norm(np.diff(c, axis=0), axis=1); s = np.r_[0, np.cumsum(seg)]
                n = int(s[-1] / 0.5); 
                if n < 40: continue
                q = np.stack([np.interp(np.linspace(0, s[-1], n), s, c[:, k]) for k in range(2)])
                t = ndi.map_coordinates(T, q, order=1) > 0.5; u = ndi.map_coordinates(U, q, order=1)
                ok = u < reach                                 # the urinary space is near: filtering wall
                # split into stretches where ok holds
                edges = np.flatnonzero(np.diff(np.r_[0, ok.astype(np.int8), 0]))
                for a, b in zip(edges[::2], edges[1::2]):
                    if b - a < 40: continue
                    r1, r0 = runs(t[a:b])
                    if len(r1) == 0: continue
                    # length counted from the first to the last change, so that it holds whole profiles and whole gaps
                    ch = np.flatnonzero(np.diff(t[a:b].astype(np.int8)))
                    L += (ch[-1] - ch[0]) * 0.5; tr += [x * 0.5 for x in r1]; sr += [x * 0.5 for x in r0]
        out.append((L, tr, sr))
    return out
