"""Geometry of the two cell populations: connected groups of cell centres, the centre line of a row or of a canal,
the axis the spiral winds round, turns, spacing. Everything here works on cell centres in micrometres."""
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.ndimage import gaussian_filter1d
from scipy.optimize import least_squares


def graph(c, link):
    p = cKDTree(c).query_pairs(link, output_type='ndarray')
    w = np.linalg.norm(c[p[:, 0]] - c[p[:, 1]], axis=1)
    return coo_matrix((w, (p[:, 0], p[:, 1])), shape=(len(c), len(c))).tocsr()


def groups(c, link):
    """Connected groups of centres closer than `link`: the rank of each centre's group (0 = largest) and the sizes."""
    n, lab = connected_components(graph(c, link), directed=False)
    size = np.bincount(lab); o = np.argsort(-size, kind='stable'); rank = np.empty(n, int); rank[o] = np.arange(n)
    return rank[lab], size[o]


def centre_line(c, link, step, smooth):
    """The centre line of an elongated group of centres. Distance through the graph from one end orders the cells;
    their centres are averaged in slices `step` um long and the chain of averages is smoothed (Gaussian, `smooth`
    slices). Returns the line resampled every micrometre, its length, and each cell's place along it (um)."""
    g = graph(c, link)
    d0 = dijkstra(g, directed=False, indices=0); a = int(np.argmax(np.where(np.isfinite(d0), d0, -1)))
    da = dijkstra(g, directed=False, indices=a)
    k = np.floor(da / step).astype(int); n = k.max() + 1
    cnt = np.bincount(k, minlength=n); pts = np.stack([np.bincount(k, c[:, j], minlength=n) for j in range(3)], 1)[cnt > 0] / cnt[cnt > 0, None]
    ext = np.concatenate([2 * pts[:1] - pts[smooth * 3:0:-1], pts, 2 * pts[-1:] - pts[-2:-smooth * 3 - 2:-1]])   # reflect, so the ends are not pulled in
    sm = gaussian_filter1d(ext, smooth, axis=0, mode='nearest')[smooth * 3:len(ext) - smooth * 3]
    seg = np.linalg.norm(np.diff(sm, axis=0), axis=1); s = np.concatenate([[0], np.cumsum(seg)])
    t = np.arange(0, s[-1], 1.0); line = np.stack([np.interp(t, s, sm[:, j]) for j in range(3)], 1)
    _, i = cKDTree(line).query(c)
    return line, float(s[-1]), t[i]


def fit_axis(line):
    """The straight line the spiral winds round: the axis for which the distance of the centre line from it changes
    most evenly with the angle turned (a cone-shaped spiral). Returns a point on it, its direction, the angle turned
    along the line (radians, unwrapped) and the distance from the axis at each point."""
    c0 = line.mean(0); u, s, vt = np.linalg.svd(line - c0, full_matrices=False)

    def frame(d):
        d = d / np.linalg.norm(d); e1 = np.cross(d, [1.0, 0, 0]);
        if np.linalg.norm(e1) < 0.3: e1 = np.cross(d, [0, 1.0, 0])
        e1 /= np.linalg.norm(e1); return d, e1, np.cross(d, e1)

    def polar(p):
        d, e1, e2 = frame(p[3:6]); q = line - p[:3]; x, y = q @ e1, q @ e2
        return np.unwrap(np.arctan2(y, x)), np.hypot(x, y), q @ d, d

    def res(p):
        th, r, h, d = polar(p); A = np.stack([np.ones_like(th), th], 1); co, *_ = np.linalg.lstsq(A, r, rcond=None)
        return r - A @ co

    best = None
    for d0 in vt:                                           # try each principal direction as a start
        f = least_squares(res, np.concatenate([c0, d0]), x_scale=np.array([100, 100, 100, 1, 1, 1.0]))
        if best is None or f.cost < best.cost: best = f
    th, r, h, d = polar(best.x)
    p0 = best.x[:3] + d * ((c0 - best.x[:3]) @ d)
    return p0, d, th, r, h, float(np.sqrt(2 * best.cost / len(line)))
