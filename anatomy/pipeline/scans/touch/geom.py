"""Mesh and voxel helpers for the touch end organs: weld, thin, cut, fill a closed mesh into voxels, centre lines, tubes.
weld / decimate / tube follow pipeline/scans/openorganelle/meshutil.py; clip_halfspace follows pipeline/scans/h01/h01.py."""
import numpy as np
from scipy import sparse
from scipy.sparse.csgraph import connected_components
import fast_simplification


def weld(v, f, tol=1e-3):
    """Merge vertices closer than `tol` (units of v), drop collapsed triangles and unused vertices."""
    q = np.round(np.asarray(v, np.float64) / tol).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    f = inv.reshape(-1)[np.asarray(f, np.int64)]; v = np.asarray(v)[first]
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    used = np.unique(f); remap = np.full(len(v), -1, np.int64); remap[used] = np.arange(len(used))
    return v[used], remap[f]


def signed_volume(v, f):
    a, b, c = v[f[:, 0]].astype(np.float64), v[f[:, 1]].astype(np.float64), v[f[:, 2]].astype(np.float64)
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6.0)


def area(v, f):
    a, b, c = v[f[:, 0]].astype(np.float64), v[f[:, 1]].astype(np.float64), v[f[:, 2]].astype(np.float64)
    return float(np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2.0)


def open_edges(f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.sort(e, axis=1)
    _, c = np.unique(e, axis=0, return_counts=True)
    return int((c == 1).sum()), int((c > 2).sum())


def components(v, f):
    """(number of connected pieces, the piece of each triangle)."""
    n = len(v); g = sparse.coo_matrix((np.ones(len(f) * 2, bool), (np.r_[f[:, 0], f[:, 1]], np.r_[f[:, 1], f[:, 2]])), shape=(n, n))
    k, lab = connected_components(g, directed=False)
    return k, lab[f[:, 0]]


def drop_small(v, f, min_area):
    """Remove connected pieces whose surface is under `min_area`."""
    k, lab = components(v, f)
    a, b, c = v[f[:, 0]].astype(np.float64), v[f[:, 1]].astype(np.float64), v[f[:, 2]].astype(np.float64)
    ar = np.bincount(lab, np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2, k)
    return weld(v, f[(ar >= min_area)[lab]], 1e-6), int((ar < min_area).sum())


def decimate(v, f, target):
    """Quadric edge collapse down to about `target` triangles (repeated: fast_simplification can stop early)."""
    v = np.ascontiguousarray(v, np.float32); f = np.ascontiguousarray(f, np.int32)
    for agg in (5, 6, 7, 7, 8, 9, 10, 10):
        if len(f) <= target * 1.02: break
        n0 = len(f)
        v, f = fast_simplification.simplify(v, f, target_count=int(target), agg=agg)
        v = np.ascontiguousarray(v, np.float32); f = np.ascontiguousarray(f, np.int32)
        if len(f) > 0.97 * n0 and agg == 10: break
    return weld(v, f.astype(np.int64), 1e-6)


def merge(parts):
    vs, fs, off = [], [], 0
    for v, f in parts:
        if len(f) == 0: continue
        vs.append(np.asarray(v, np.float64)); fs.append(np.asarray(f, np.int64) + off); off += len(v)
    if not vs: return np.zeros((0, 3)), np.zeros((0, 3), np.int64)
    return np.concatenate(vs), np.concatenate(fs)


def clip_halfspace(v, f, normal, limit):
    """Keep the part of a mesh with (v . normal) <= limit; triangles that cross are cut. The cut is left open."""
    v = np.asarray(v, np.float64); f = np.asarray(f, np.int64)
    d = v @ np.asarray(normal, np.float64) - limit
    inside = d <= 0; fi = inside[f]; n_in = fi.sum(1)
    out_v, out_f = [v], [f[n_in == 3]]; base = len(v); new_v, new_f = [], []
    for tri in f[(n_in == 1) | (n_in == 2)]:
        poly = []
        for a, b in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
            if inside[a]: poly.append(v[a])
            if inside[a] != inside[b]: poly.append(v[a] + d[a] / (d[a] - d[b]) * (v[b] - v[a]))
        k = base + len(new_v); new_v += poly
        for j in range(1, len(poly) - 1): new_f.append([k, k + j, k + j + 1])
    if new_v: out_v.append(np.array(new_v)); out_f.append(np.array(new_f, np.int64))
    return weld(np.vstack(out_v), np.vstack(out_f), 1e-6)


def voxelize(v, f, h, pad=2, lo=None, shape=None):
    """Fill a closed mesh into voxels of side h by the parity of crossings along x (even-odd rule).
    Returns (bool array [x, y, z], lo, rays that failed) with the centre of voxel (i, j, k) at lo + (i, j, k) * h.
    Without `lo` and `shape` the grid is the mesh's own box, aligned to multiples of h."""
    v = np.asarray(v, np.float64); f = np.asarray(f, np.int64)
    if lo is None:
        lo = np.floor(v.min(0) / h) * h - pad * h; shape = np.ceil((v.max(0) - lo) / h).astype(int) + pad + 1
    eps = np.array([0.0, 0.3713, 0.6181]) * 1e-4 * h                     # rays never pass exactly through a vertex or an edge
    p = (v - lo - eps) / h                                                # in voxel units; ray (j, k) is the line y = j, z = k
    a, b, c = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]
    j0 = np.ceil(np.minimum(np.minimum(a[:, 1], b[:, 1]), c[:, 1])).astype(int); j1 = np.floor(np.maximum(np.maximum(a[:, 1], b[:, 1]), c[:, 1])).astype(int)
    k0 = np.ceil(np.minimum(np.minimum(a[:, 2], b[:, 2]), c[:, 2])).astype(int); k1 = np.floor(np.maximum(np.maximum(a[:, 2], b[:, 2]), c[:, 2])).astype(int)
    T = np.zeros(shape, np.uint8)
    den = (b[:, 1] - c[:, 1]) * (a[:, 2] - c[:, 2]) + (c[:, 2] - b[:, 2]) * (a[:, 1] - c[:, 1])   # twice the projected area, signed
    nj, nk = j1 - j0 + 1, k1 - k0 + 1
    for dj in range(int(nj.max()) if len(nj) else 0):
        mj = (nj > dj) & (den != 0)
        if not mj.any(): break
        for dk in range(int(nk[mj].max())):
            m = mj & (nk > dk)
            if not m.any(): break
            y = (j0[m] + dj).astype(np.float64); z = (k0[m] + dk).astype(np.float64)
            # barycentric weights in the (y, z) projection
            w0 = ((b[m, 1] - c[m, 1]) * (z - c[m, 2]) + (c[m, 2] - b[m, 2]) * (y - c[m, 1])) / den[m]
            w1 = ((c[m, 1] - a[m, 1]) * (z - c[m, 2]) + (a[m, 2] - c[m, 2]) * (y - c[m, 1])) / den[m]
            w2 = 1 - w0 - w1; hit = (w0 >= 0) & (w1 >= 0) & (w2 >= 0)
            if not hit.any(): continue
            x = (w0 * a[m, 0] + w1 * b[m, 0] + w2 * c[m, 0])[hit]
            ix = np.clip(np.ceil(x).astype(int), 0, shape[0] - 1)
            np.add.at(T, (ix, (j0[m] + dj)[hit], (k0[m] + dk)[hit]), 1)
    filled = (np.cumsum(T, axis=0, dtype=np.uint8) & 1).astype(bool)
    bad = filled[-1]                                                      # a ray with an odd number of crossings: the mesh is not closed there
    if bad.any(): filled[:, bad] = False
    return filled, lo, int(bad.sum())


def centreline(v, f, step):
    """Centre lines of a tubular closed mesh, from the mesh itself: vertices are grouped into rings by their distance
    along the surface from one end (bands `step` wide), and each ring becomes a node at its centroid.
    Returns (node positions, node radii, links [n, 2], vertices in each node). The radius of a node is the root mean
    square distance of its vertices from the centroid, less the spread that the width of the band alone gives."""
    from scipy.sparse.csgraph import dijkstra
    v = np.asarray(v, np.float64); n = len(v)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.unique(np.sort(e, axis=1), axis=0)
    w = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1)
    g = sparse.coo_matrix((w, (e[:, 0], e[:, 1])), shape=(n, n)).tocsr(); g = g + g.T
    k, piece = connected_components(g, directed=False)
    dist = np.full(n, np.inf)
    for p in range(k):
        idx = np.nonzero(piece == p)[0]
        d = dijkstra(g, indices=idx[0]); far = idx[np.argmax(d[idx])]           # an end of this piece
        d = dijkstra(g, indices=far); dist[idx] = d[idx]
    band = np.floor(dist / step).astype(np.int64)
    same = (band[e[:, 0]] == band[e[:, 1]])
    gs = sparse.coo_matrix((np.ones(same.sum(), bool), (e[same, 0], e[same, 1])), shape=(n, n))
    m, node = connected_components(gs, directed=False)
    cnt = np.bincount(node, minlength=m).astype(np.float64)
    pos = np.stack([np.bincount(node, v[:, i], m) / cnt for i in range(3)], 1)
    msd = np.bincount(node, ((v - pos[node]) ** 2).sum(1), m) / cnt
    rad = np.sqrt(np.maximum(msd - step * step / 12.0, 0.0))
    links = np.unique(np.sort(np.stack([node[e[~same, 0]], node[e[~same, 1]]], 1), axis=1), axis=0)
    return pos, rad, links, cnt


def chains(npts, links):
    """Split a graph into its unbranched runs: lists of node indices from an end or a fork to the next end or fork."""
    nb = [[] for _ in range(npts)]
    for a, b in links: nb[a].append(b); nb[b].append(a)
    deg = np.array([len(x) for x in nb]); out, seen = [], set()
    for s in np.nonzero((deg != 2) & (deg > 0))[0]:
        for t in nb[s]:
            if (s, t) in seen: continue
            run, prev, cur = [s, t], s, t
            while deg[cur] == 2:
                nx = nb[cur][0] if nb[cur][1] == prev else nb[cur][1]; prev, cur = cur, nx; run.append(cur)
            seen.add((s, t)); seen.add((cur, prev)); out.append(run)
    left = np.ones(npts, bool)
    for r in out: left[r] = False
    for s in np.nonzero(left & (deg == 2))[0]:                                # closed rings without a fork
        if not left[s]: continue
        run, prev, cur = [s], s, nb[s][0]
        while cur != s and left[cur]: run.append(cur); left[cur] = False; nx = nb[cur][0] if nb[cur][1] == prev else nb[cur][1]; prev, cur = cur, nx
        left[s] = False; run.append(s); out.append(run)
    return out, deg


def prune_twigs(pos, links, min_len, rounds=6):
    """Drop side twigs (an end back to a fork) shorter than `min_len`; returns the links that remain."""
    links = np.asarray(links)
    for _ in range(rounds):
        runs, deg = chains(len(pos), links); drop = set()
        for r in runs:
            ends = (deg[r[0]] == 1) + (deg[r[-1]] == 1)
            if ends == 1 and np.linalg.norm(np.diff(pos[r], axis=0), axis=1).sum() < min_len:
                for a, b in zip(r[:-1], r[1:]): drop.add((min(a, b), max(a, b)))
        if not drop: break
        links = np.array([l for l in links if (l[0], l[1]) not in drop])
    return links


def simplify_line(p, tol):
    """Indices of a polyline's points kept by the Douglas-Peucker rule (no point further than `tol` from the result)."""
    keep = np.zeros(len(p), bool); keep[[0, -1]] = True; stack = [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1: continue
        d = p[b] - p[a]; L = np.linalg.norm(d); q = p[a + 1:b] - p[a]
        dist = np.linalg.norm(q - np.outer(q @ d / (L * L), d), axis=1) if L > 0 else np.linalg.norm(q, axis=1)
        i = int(np.argmax(dist))
        if dist[i] > tol: keep[a + 1 + i] = True; stack += [(a, a + 1 + i), (a + 1 + i, b)]
    return np.nonzero(keep)[0]


def tube(points, radii, sides=4, closed=False):
    """A tube through points with a radius at each (parallel-transported frame), closed by flat caps."""
    p = np.asarray(points, np.float64); r = np.broadcast_to(np.asarray(radii, np.float64), (len(p),))
    seg = np.diff(p, axis=0); seg /= np.maximum(np.linalg.norm(seg, axis=1, keepdims=True), 1e-9)
    d = np.vstack([seg[:1], seg[:-1] + seg[1:], seg[-1:]])           # the direction at a point: the mean of the two segments that meet there
    flat = np.linalg.norm(d, axis=1) < 1e-6; d[flat] = np.vstack([seg[:1], seg])[flat]      # a hairpin: take the segment before
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    ref = np.array([0.0, 1.0, 0.0]) if abs(d[0][1]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = np.cross(d[0], ref); u /= np.linalg.norm(u); ang = 2 * np.pi * np.arange(sides) / sides; vs = []
    for i in range(len(p)):
        u = u - d[i] * (u @ d[i]); u /= max(np.linalg.norm(u), 1e-9); w = np.cross(d[i], u)
        vs.append(p[i] + r[i] * (np.outer(np.cos(ang), u) + np.outer(np.sin(ang), w)))
    vs = np.concatenate(vs); fs = []
    for i in range(len(p) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            fs += [[a, b, a + sides], [b, b + sides, a + sides]]
    last = (len(p) - 1) * sides
    for k in range(1, sides - 1): fs += [[0, k + 1, k], [last, last + k, last + k + 1]]
    return vs, np.array(fs, np.int64)
