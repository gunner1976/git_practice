"""A traced skeleton (nodes, edges, recorded radii) -> tubes, plus the real surface mesh around the cell body.

The H01 release stores, for every segment, a skeleton whose nodes carry a radius (distance from the centre line to the
cell surface). The surface meshes of whole neurons are far too heavy for a phone even at their coarsest level
(80,000-150,000 triangles per cell, in hundreds of unconnected patches), and thinning them tears the thin branches into
dashes. So a cell is built here from two real things:
  * the cell body and the first few micrometres of each stem: the surface mesh itself, cut by a sphere and thinned;
  * everything beyond: the skeleton swept into tubes with the recorded radii.
Twigs shorter than `twig` (dendritic spines, skeleton whiskers) are dropped and each branch is straightened within
`eps` micrometres (Ramer-Douglas-Peucker); nothing is added.
"""
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree


def fetch_skeleton(dl, layer, segid):
    """(nodes um, edges, radii um) of one segment, cached in <dl>/skeletons/<layer>/<id>.npz."""
    import os
    import h01
    d = os.path.join(dl, 'skeletons', layer)
    os.makedirs(d, exist_ok=True)
    f = os.path.join(d, '%d.npz' % segid)
    if os.path.exists(f):
        z = np.load(f)
        return z['v'], z['e'], z['r']
    s = h01.volume(layer).skeleton.get(segid)
    v = np.asarray(s.vertices, dtype=np.float32) / 1000.0
    e = np.asarray(s.edges, dtype=np.int64)
    r = np.asarray(s.radius, dtype=np.float32) / 1000.0
    np.savez_compressed(f, v=v, e=e, r=r)
    return v, e, r


def _adj(n, e):
    a = [[] for _ in range(n)]
    for i, j in e:
        a[i].append(j); a[j].append(i)
    return a


def link_gaps(v, e, gap):
    """Join pieces of a skeleton whose nearest nodes are closer than `gap` um (breaks left by the skeletoniser)."""
    n = len(v)
    lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)[1]
    pairs = cKDTree(v).query_pairs(gap, output_type='ndarray')
    pairs = pairs[lab[pairs[:, 0]] != lab[pairs[:, 1]]]
    if not len(pairs):
        return e
    d = np.linalg.norm(v[pairs[:, 0]] - v[pairs[:, 1]], axis=1)
    parent = np.arange(lab.max() + 1)

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x
    add = []
    for k in np.argsort(d):
        a, b = find(lab[pairs[k, 0]]), find(lab[pairs[k, 1]])
        if a != b:
            parent[a] = b
            add.append(pairs[k])
    return np.vstack([e, np.array(add, dtype=np.int64)]) if add else e


def keep_nodes(v, e, r, keep):
    """Restrict the skeleton to the nodes where keep is True."""
    idx = np.full(len(v), -1, dtype=np.int64)
    idx[keep] = np.arange(int(keep.sum()))
    e2 = idx[e]
    e2 = e2[(e2 >= 0).all(1)]
    return v[keep], e2, r[keep]


def prune_twigs(v, e, r, twig, passes=2):
    """Remove end branches (leaf to the nearest fork) shorter than `twig` um."""
    for _ in range(passes):
        n = len(v)
        a = _adj(n, e)
        deg = np.array([len(x) for x in a])
        drop = np.zeros(n, dtype=bool)
        for leaf in np.where(deg == 1)[0]:
            path, length, prev, cur = [leaf], 0.0, -1, leaf
            while True:
                nxt = [x for x in a[cur] if x != prev]
                if len(nxt) != 1:
                    break
                prev, cur = cur, nxt[0]
                length += float(np.linalg.norm(v[cur] - v[prev]))
                if deg[cur] != 2 or length >= twig:
                    break
                path.append(cur)
            if deg[cur] >= 3 and length < twig:
                drop[path] = True
        if not drop.any():
            break
        v, e, r = keep_nodes(v, e, r, ~drop)
    return v, e, r


def branches(v, e):
    """Split a skeleton into unbranched paths between forks and ends: list of node index arrays, and node degrees."""
    n = len(v)
    a = _adj(n, e)
    deg = np.array([len(x) for x in a])
    out, seen = [], set()
    for s in np.where(deg != 2)[0]:
        for nb in a[s]:
            if (s, nb) in seen:
                continue
            path, prev, cur = [s, nb], s, nb
            while deg[cur] == 2:
                nxt = a[cur][0] if a[cur][0] != prev else a[cur][1]
                prev, cur = cur, nxt
                path.append(cur)
            seen.add((s, nb)); seen.add((cur, prev))
            out.append(np.array(path))
    return out, deg


def rdp(p, eps):
    """Ramer-Douglas-Peucker: indices of the points kept so that the polyline stays within eps of the original."""
    keep = np.zeros(len(p), dtype=bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(p) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        a, b = p[i], p[j]
        ab = b - a
        l2 = float(ab @ ab)
        q = p[i + 1:j] - a
        if l2 < 1e-12:
            d = np.linalg.norm(q, axis=1)
        else:
            t = np.clip(q @ ab / l2, 0, 1)
            d = np.linalg.norm(q - t[:, None] * ab, axis=1)
        k = int(d.argmax())
        if d[k] > eps:
            keep[i + 1 + k] = True
            stack.append((i, i + 1 + k)); stack.append((i + 1 + k, j))
    return np.where(keep)[0]


def sides_for(radius):
    return 3 if radius < 0.3 else (4 if radius < 1.0 else 6)


def sweep(p, rad, sides, cap_start, cap_end):
    """A tube through the polyline p with a radius at every point; rotation-minimising frames, mitred joints."""
    d = np.diff(p, axis=0)
    ln = np.linalg.norm(d, axis=1)
    ok = np.concatenate([[True], ln > 1e-6])
    p, rad = p[ok], rad[ok]
    if len(p) < 2:
        return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.uint32)
    d = np.diff(p, axis=0)
    d /= np.linalg.norm(d, axis=1)[:, None]
    tan = np.vstack([d[:1], d[:-1] + d[1:], d[-1:]])
    tl = np.linalg.norm(tan, axis=1)
    tan[tl < 1e-6] = np.vstack([d[:1], d[:-1], d[-1:]])[tl < 1e-6]
    tan /= np.linalg.norm(tan, axis=1)[:, None]
    up = np.array([0.0, 0.0, 1.0]) if abs(tan[0][2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = np.cross(tan[0], up)
    u /= np.linalg.norm(u)
    ang = 2 * np.pi * np.arange(sides) / sides
    ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
    vs = []
    for i in range(len(p)):
        u = u - tan[i] * (u @ tan[i])
        nu = np.linalg.norm(u)
        if nu < 1e-6:
            u = np.cross(tan[i], [1.0, 0.0, 0.0]); nu = np.linalg.norm(u)
        u = u / nu
        w = np.cross(tan[i], u)
        vs.append(p[i] + rad[i] * (ca * u + sa * w))
    v = np.vstack(vs)
    k = np.arange(sides)
    kn = (k + 1) % sides
    f = []
    for i in range(len(p) - 1):
        a, b = i * sides + k, i * sides + kn
        f.append(np.stack([a, a + sides, b], 1))
        f.append(np.stack([b, a + sides, b + sides], 1))
    f = np.vstack(f)
    if cap_start:
        v = np.vstack([v, p[0]]); f = np.vstack([f, np.stack([np.full(sides, len(v) - 1), k, kn], 1)])
    if cap_end:
        last = (len(p) - 1) * sides
        v = np.vstack([v, p[-1]]); f = np.vstack([f, np.stack([np.full(sides, len(v) - 1), last + kn, last + k], 1)])
    return v.astype(np.float32), f.astype(np.uint32)


def tubes(v, e, r, eps, scale=1.0, min_cable=0.0, sides_fn=None, stats=None):
    """Sweep every branch of the skeleton. Returns (vertices, triangles, cable length um). If a dict is passed as
    `stats` it receives 'straightened_um', the length of the straightened branches."""
    if len(e) == 0:
        return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.uint32), 0.0
    n = len(v)
    if min_cable > 0:           # drop skeleton pieces with less cable than this
        lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)[1]
        el = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1)
        cl = np.bincount(lab[e[:, 0]], weights=el, minlength=lab.max() + 1)
        v, e, r = keep_nodes(v, e, r, cl[lab] >= min_cable)
    paths, deg = branches(v, e)
    vs, fs, off, cable, straight = [], [], 0, 0.0, 0.0
    for path in paths:
        p = v[path].astype(np.float64)
        rr = r[path].astype(np.float64)
        s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
        cable += s[-1]
        k = rdp(p, eps)
        straight += float(np.linalg.norm(np.diff(p[k], axis=0), axis=1).sum())
        cs = np.concatenate([[0], np.cumsum(rr)])
        rad = np.empty(len(k))
        for m, i in enumerate(k):       # radius at a kept node: mean of the recorded radii half-way to its neighbours
            lo = (k[m - 1] + i) // 2 if m > 0 else i
            hi = (k[m + 1] + i) // 2 if m < len(k) - 1 else i
            rad[m] = (cs[hi + 1] - cs[lo]) / (hi + 1 - lo)
        sides = (sides_fn or sides_for)(float(np.median(rr)))
        tv, tf = sweep(p[k], rad * scale, sides, deg[path[0]] == 1, deg[path[-1]] == 1)
        if len(tf):
            vs.append(tv); fs.append(tf + off); off += len(tv)
    if stats is not None:
        stats['straightened_um'] = straight
    if not vs:
        return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.uint32), 0.0
    return np.vstack(vs), np.vstack(fs).astype(np.uint32), float(cable)


def tubes_to_budget(v, e, r, target, scale=1.0, eps0=0.4, min_cable=0.0, sides_fn=None, eps_max=6.0):
    """Raise the straightening tolerance until the tubes fit in `target` triangles."""
    eps = eps0
    while True:
        tv, tf, cable = tubes(v, e, r, eps, scale, min_cable, sides_fn)
        if len(tf) <= target or eps > eps_max:
            return tv, tf, cable, eps
        eps *= 1.25
