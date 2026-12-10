"""Centre lines of tubes in a binary volume: thinning (skimage.morphology.skeletonize), then a graph of the thinned voxels
(26-neighbours), short side spurs pruned, and the graph cut at its branch points into paths. Lengths in the unit of `vox`."""
import numpy as np
import networkx as nx
from scipy import ndimage as ndi
from skimage.morphology import skeletonize

OFF = [(dx, dy, dz) for dx in (-1, 0, 1) for dy in (-1, 0, 1) for dz in (-1, 0, 1) if (dx, dy, dz) > (0, 0, 0)]


def graph(mask, vox):
    """The thinned mask as a graph: nodes are voxel indices (tuples), edges join 26-neighbours and carry their length."""
    sk = skeletonize(mask)
    pts = np.argwhere(sk); idx = -np.ones(mask.shape, np.int32); idx[tuple(pts.T)] = np.arange(len(pts))
    G = nx.Graph(); G.add_nodes_from(range(len(pts)))
    n = np.array(mask.shape)
    for o in OFF:
        q = pts + o; ok = np.all((q >= 0) & (q < n), 1); j = idx[tuple(q[ok].T)]; i = np.nonzero(ok)[0][j >= 0]; j = j[j >= 0]
        w = float(np.linalg.norm(o)) * vox
        G.add_edges_from(zip(i.tolist(), j.tolist()), w=w)
    return G, pts


def prune(G, spur):
    """Remove end branches shorter than `spur` that hang off a branch point (side spurs of the thinning), repeatedly."""
    removed = 0
    while True:
        kill = []
        for leaf in [v for v, d in G.degree() if d == 1]:
            path = [leaf]; length = 0.0; prev = None; cur = leaf
            while True:
                nb = [u for u in G[cur] if u != prev]
                if len(nb) != 1: break
                length += G[cur][nb[0]]['w']; prev, cur = cur, nb[0]
                if G.degree(cur) >= 3: break
                path.append(cur)
                if length >= spur: break
            if G.degree(cur) >= 3 and length < spur: kill.append(path)
        if not kill: return removed
        for p in kill: G.remove_nodes_from(p)
        removed += len(kill)
        G.remove_nodes_from([v for v, d in G.degree() if d == 0])


def paths(G, pts):
    """Cut the graph at its branch points (nodes with three or more neighbours): the list of paths (ordered arrays of voxel
    coordinates), and the number of branch points (touching branch nodes count once)."""
    junc = [v for v, d in G.degree() if d >= 3]
    nj = nx.number_connected_components(G.subgraph(junc)) if junc else 0
    H = G.copy(); H.remove_nodes_from(junc); out = []
    for comp in nx.connected_components(H):
        S = H.subgraph(comp); ends = [v for v, d in S.degree() if d <= 1]
        if len(comp) < 2: continue
        start = ends[0] if ends else next(iter(comp))
        order = list(nx.dfs_preorder_nodes(S, start))
        out.append(pts[order])
    return out, nj


def smooth(p, vox, sigma, step=None):
    """A path (voxel coordinates) as a smooth curve in real units: resampled at even steps, Gaussian-smoothed along its length
    (sigma in real units; the ends are held)."""
    p = p.astype(np.float64) * vox
    if len(p) < 3: return p
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    step = step or vox
    s = np.arange(0, d[-1] + 1e-9, step)
    if len(s) < 3: return p
    q = np.c_[[np.interp(s, d, p[:, k]) for k in range(3)]].T
    q = ndi.gaussian_filter1d(q, sigma / step, axis=0, mode='nearest')
    return q


def length(q): return float(np.linalg.norm(np.diff(q, axis=0), axis=1).sum()) if len(q) > 1 else 0.0


def curvature_radius(q):
    """Radius of curvature at each inner point of an evenly sampled smooth curve."""
    if len(q) < 5: return np.zeros(0)
    d1 = np.gradient(q, axis=0); d2 = np.gradient(d1, axis=0)
    k = np.linalg.norm(np.cross(d1, d2), axis=1) / np.maximum(np.linalg.norm(d1, axis=1) ** 3, 1e-12)
    return 1.0 / np.maximum(k[2:-2], 1e-9)
