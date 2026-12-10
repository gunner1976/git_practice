"""Helpers for build_lcn.py: mesh bookkeeping, the centreline of a mask as a graph, and tubes swept along it."""
import numpy as np
from scipy import ndimage as ndi
from skimage import measure, morphology


def stats(x):
    x = np.asarray(x, np.float64); q = np.percentile(x, [5, 25, 50, 75, 95])
    return dict(n=int(x.size), mean=float(x.mean()), sd=float(x.std()), p5=float(q[0]), p25=float(q[1]), median=float(q[2]), p75=float(q[3]), p95=float(q[4]), max=float(x.max()))


def weld(v, f, nd=4):
    """Merge vertices that coincide (rounded to `nd` decimals) and drop triangles that collapse."""
    u, inv = np.unique(np.round(v.astype(np.float64), nd), axis=0, return_inverse=True)
    f = inv.reshape(-1)[f.astype(np.int64)]
    ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    return u.astype(np.float32), f[ok]


def signed_volume(v, f):
    a, b, c = (v[f[:, k]].astype(np.float64) for k in range(3))
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6.0)


def open_edges(f):
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1)
    return int((np.unique(e, axis=0, return_counts=True)[1] == 1).sum())


def surface(mask, vox, sigma=0.6, pad=2):
    """Marching cubes at one half of a mask padded with empty voxels (so cut faces are closed) and smoothed by a Gaussian
    of `sigma` voxels. Vertices in micrometres, in the index order of the mask (axis 0, 1, 2), origin at voxel 0."""
    m = ndi.gaussian_filter(np.pad(mask, pad).astype(np.float32), sigma)
    v, f, _, _ = measure.marching_cubes(m, 0.5, spacing=tuple(vox))
    return v - pad * np.asarray(vox), f


def graph(sk):
    """Centreline voxels of a thinned mask and the 26-neighbour links between them."""
    pts = np.argwhere(sk); idx = -np.ones(sk.shape, np.int64); idx[tuple(pts.T)] = np.arange(len(pts))
    P = np.pad(idx, 1, constant_values=-1); links = []
    for o in [(a, b, c) for a in (-1, 0, 1) for b in (-1, 0, 1) for c in (-1, 0, 1) if (a, b, c) > (0, 0, 0)]:
        nb = P[1 + o[0]:P.shape[0] - 1 + o[0], 1 + o[1]:P.shape[1] - 1 + o[1], 1 + o[2]:P.shape[2] - 1 + o[2]]
        sel = (idx >= 0) & (nb >= 0); links.append(np.stack([idx[sel], nb[sel]], 1))
    return pts, np.concatenate(links)


def adjacency(n, links):
    adj = [[] for _ in range(n)]
    for a, b in links: adj[a].append(b); adj[b].append(a)
    return adj


def prune(pts, links, radius, vox, factor=1.5, min_len=1.0, rounds=4):
    """Remove the side spurs that thinning leaves: an end branch is dropped if it is shorter than `min_len` (um) or than
    `factor` times the radius (um) of the place where it joins; loose pieces shorter than `min_len` go too.
    Returns which centreline voxels are kept."""
    n = len(pts); keep = np.ones(n, bool); xyz = pts * np.asarray(vox)
    for _ in range(rounds):
        L = links[keep[links[:, 0]] & keep[links[:, 1]]]; adj = adjacency(n, L); deg = np.array([len(a) for a in adj]); removed = 0
        for e in np.nonzero(keep & (deg <= 1))[0]:
            if not keep[e]: continue
            path = [e]; length = 0.0; prev = -1; cur = e; end = None
            while len(path) < 5000:
                if deg[cur] >= 3 and cur != e: end = cur; break
                nxt = [q for q in adj[cur] if q != prev and keep[q]]
                if not nxt: break
                prev, cur = cur, nxt[0]; length += float(np.linalg.norm(xyz[cur] - xyz[prev])); path.append(cur)
            if end is not None:
                if length < max(min_len, factor * radius[end]): keep[path[:-1]] = False; removed += 1
            elif length < min_len: keep[path] = False; removed += 1
        if not removed: break
    return keep


def branches(n, links):
    """Cut a centreline graph into its branches: runs of voxels between ends and junctions (and closed loops)."""
    adj = adjacency(n, links); deg = np.array([len(a) for a in adj]); seen = set(); out = []

    def walk(a, b):
        path = [a, b]; seen.add((min(a, b), max(a, b)))
        while deg[b] == 2:
            c = adj[b][0] if adj[b][0] != path[-2] else adj[b][1]
            k = (min(b, c), max(b, c))
            if k in seen: break
            seen.add(k); path.append(c); b = c
        return path
    for a in np.nonzero((deg != 2) & (deg > 0))[0]:
        for b in adj[a]:
            if (min(a, b), max(a, b)) not in seen: out.append(walk(a, b))
    for a in np.nonzero(deg == 2)[0]:                                   # what is left are closed loops
        for b in adj[a]:
            if (min(a, b), max(a, b)) not in seen: out.append(walk(a, b))
    return out, deg


def tube(P, r, sides=6):
    """A closed tube along the polyline P (m x 3) with radius r (m) at each point: rings of `sides` vertices carried
    along without twist, joined by triangles, each end closed by a fan."""
    m = len(P); T = np.gradient(P, axis=0); nr = np.linalg.norm(T, axis=1)
    if (nr < 1e-9).any():                                               # a hairpin: take the direction to the next point
        fwd = np.diff(P, axis=0); fwd = np.concatenate([fwd, fwd[-1:]]); T[nr < 1e-9] = fwd[nr < 1e-9]; nr = np.linalg.norm(T, axis=1)
        T[nr < 1e-9] = (0, 0, 1.0); nr = np.linalg.norm(T, axis=1)
    T /= nr[:, None]
    a = np.array([1.0, 0, 0]) if abs(T[0, 0]) < 0.9 else np.array([0, 1.0, 0])
    N = np.cross(T[0], a); N /= np.linalg.norm(N); ang = np.arange(sides) * 2 * np.pi / sides; V = []
    for i in range(m):
        if i:
            N = N - T[i] * (N @ T[i]); N /= max(np.linalg.norm(N), 1e-9)
        B = np.cross(T[i], N)
        V.append(P[i] + r[i] * (np.cos(ang)[:, None] * N + np.sin(ang)[:, None] * B))
    V = np.concatenate(V + [P[:1], P[-1:]]); F = []
    j = np.arange(sides); j1 = (j + 1) % sides
    for i in range(m - 1):
        a0, b0 = i * sides, (i + 1) * sides
        F.append(np.stack([a0 + j, a0 + j1, b0 + j1], 1)); F.append(np.stack([a0 + j, b0 + j1, b0 + j], 1))
    c0, c1 = m * sides, m * sides + 1; e = (m - 1) * sides
    F.append(np.stack([np.full(sides, c0), j1, j], 1)); F.append(np.stack([np.full(sides, c1), e + j, e + j1], 1))
    F = np.concatenate(F)
    if signed_volume(V, F) < 0: F = F[:, ::-1]
    return V, F
