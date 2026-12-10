"""Body-axis tools for the mouse embryos: a centreline through the notochord, arc length, somite counting, cross-sections."""
import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra, connected_components
from scipy.spatial import cKDTree
from scipy.signal import find_peaks

def centreline(mask, pd, step=20.0, join=40.0):
    """Ordered centreline (N, 3) in um through a thin curved structure (the notochord): voxel graph (neighbours within
    `join` um so that small gaps are bridged), geodesic distance from one end, centroids of `step`-um bins, light smoothing."""
    p = np.argwhere(mask) * pd; tree = cKDTree(p)
    pairs = tree.query_pairs(join, output_type='ndarray'); d = np.linalg.norm(p[pairs[:, 0]] - p[pairs[:, 1]], axis=1)
    # short links cheap, long (bridging) links expensive, so the path follows the structure
    g = coo_matrix((d ** 2 / 8.0 + d, (pairs[:, 0], pairs[:, 1])), shape=(len(p), len(p))).tocsr(); g = g + g.T
    nc, lab = connected_components(g); big = np.bincount(lab).argmax(); keep = np.where(lab == big)[0]
    d0 = dijkstra(g, indices=keep[0]); e1 = keep[np.argmax(d0[keep])]
    d1 = dijkstra(g, indices=e1); e2 = keep[np.argmax(d1[keep])]
    # arc position of each voxel = Euclidean progress along the geodesic: redo with plain distances on short links only
    g2 = coo_matrix((d, (pairs[:, 0], pairs[:, 1])), shape=(len(p), len(p))).tocsr(); g2 = g2 + g2.T
    s = dijkstra(g2, indices=e1); ok = np.isfinite(s)
    bins = np.floor(s[ok] / step).astype(int); n = bins.max() + 1
    cen = np.array([p[ok][bins == b].mean(0) for b in range(n) if (bins == b).any()])
    for _ in range(3): cen[1:-1] = 0.25 * cen[:-2] + 0.5 * cen[1:-1] + 0.25 * cen[2:]
    # resample densely at 2 um
    seg = np.linalg.norm(np.diff(cen, axis=0), axis=1); L = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, L[-1], 2.0); dense = np.stack([np.interp(t, L, cen[:, k]) for k in range(3)], 1)
    return dense, t, len(keep) / len(p)

def arc_of(points, line, t):
    d, i = cKDTree(line).query(points); return t[i], d, i

def count_blocks(s, w, lo, hi, bin_um=7.0, smooth=1.2, prominence=0.12, min_sep_um=45.0):
    """Count the bumps of a 1-D profile (weight w at arc position s): number of maxima separated by clear dips."""
    edges = np.arange(lo, hi + bin_um, bin_um); prof = np.histogram(s, edges, weights=w)[0].astype(float)
    prof = ndimage.gaussian_filter1d(prof, smooth)
    pk, pr = find_peaks(prof, prominence=prominence * np.percentile(prof[prof > 0], 90), distance=max(1, int(min_sep_um / bin_um)))
    return pk, edges, prof
