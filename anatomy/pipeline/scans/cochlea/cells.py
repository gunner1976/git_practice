"""Per-object measurements and sparse voxels of a CochleaNet label volume (read through zarrzip.Level)."""
import os, numpy as np
from zarrzip import Level


def stats(path, level='s0', nmax=None):
    """For every label: voxel count, centroid (um; z, y, x), covariance of its voxels (um^2), bounding box (um)."""
    L = Level(path, level); s = float(L.scale[0])
    n = (nmax or 0) + 1
    cnt = np.zeros(n, np.int64); sm = np.zeros((n, 3)); sq = np.zeros((n, 6)); lo = np.full((n, 3), 1e9); hi = np.full((n, 3), -1e9)
    pairs = [(0, 0), (1, 1), (2, 2), (0, 1), (0, 2), (1, 2)]
    for lab, idx in L.voxels():
        m = int(lab.max())
        if m >= len(cnt):
            k = m + 1 - len(cnt)
            cnt = np.concatenate([cnt, np.zeros(k, np.int64)]); sm = np.concatenate([sm, np.zeros((k, 3))]); sq = np.concatenate([sq, np.zeros((k, 6))])
            lo = np.concatenate([lo, np.full((k, 3), 1e9)]); hi = np.concatenate([hi, np.full((k, 3), -1e9)])
        lab = lab.astype(np.int64); p = idx.astype(np.float64)
        cnt += np.bincount(lab, minlength=len(cnt))
        for a in range(3): sm[:, a] += np.bincount(lab, p[:, a], minlength=len(cnt))
        for j, (a, b) in enumerate(pairs): sq[:, j] += np.bincount(lab, p[:, a] * p[:, b], minlength=len(cnt))
        np.minimum.at(lo, lab, p); np.maximum.at(hi, lab, p)
    ids = np.nonzero(cnt)[0]; c = sm[ids] / cnt[ids, None]
    cov = np.zeros((len(ids), 3, 3))
    for j, (a, b) in enumerate(pairs):
        v = sq[ids, j] / cnt[ids] - c[:, a] * c[:, b]; cov[:, a, b] = v; cov[:, b, a] = v
    return dict(ids=ids, voxels=cnt[ids], volume=cnt[ids] * s ** 3, centre=(c + 0.5) * s, cov=cov * s * s, lo=lo[ids] * s, hi=(hi[ids] + 1) * s, voxel=s, shape=np.array(L.shape))


def sparse(path, level):
    """All labelled voxels of a level, sorted by label: (labels, zyx indices, start offsets by label id, voxel size)."""
    L = Level(path, level); labs, idxs = [], []
    for lab, idx in L.voxels(): labs.append(lab.astype(np.int32)); idxs.append(idx)
    lab = np.concatenate(labs); idx = np.concatenate(idxs); o = np.argsort(lab, kind='stable'); lab, idx = lab[o], idx[o]
    start = np.searchsorted(lab, np.arange(lab.max() + 2))
    return lab, idx, start, float(L.scale[0])


def cached(fn, cache, *a):
    if cache and os.path.exists(cache):
        z = np.load(cache); return {k: z[k] for k in z.files}
    out = fn(*a)
    if cache: np.savez(cache, **out)
    return out
