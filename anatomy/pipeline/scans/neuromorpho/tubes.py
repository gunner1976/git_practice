"""Turning a traced neuron (SWC) into tube meshes, using only what the tracing records.

Each SWC segment is, by the format's own definition, a truncated cone between a point and its parent, with the two
recorded radii. A branch is swept as a tube through its points with those radii; nothing is thickened.
To fit a triangle budget, points that lie within a tolerance of the straight line between their neighbours are dropped
(Ramer-Douglas-Peucker on x, y, z and radius together), thin branches first; no branch is removed.
"""
import numpy as np
import swc as S


def sections(n):
    """The unbranched runs of the tree. -> list of (type code, [point indices]); the first index is the point the run
    grows from (a branch point, or a soma point), the last is a branch point or a tip."""
    t, p = n['type'], n['parent']
    ch = S.children(n)
    out = []
    for i in range(len(t)):
        if t[i] == 1: continue
        par = p[i]
        starts = par < 0 or t[par] != t[i] or sum(1 for k in ch[par] if t[k] != 1) >= 2
        if not starts: continue
        run = [par, i] if par >= 0 else [i]
        j = i
        while True:
            nxt = [k for k in ch[j] if t[k] != 1]
            if len(nxt) != 1 or t[nxt[0]] != t[i]: break
            j = nxt[0]; run.append(j)
        out.append((int(t[i]), run))
    return out


def smooth_z(n, passes=20):
    """A copy of the points with the file's z coordinate smoothed lightly along each unbranched run (x and y untouched).

    Some tracings record z only in whole focus steps (a staircase: z stays the same for many points, then jumps by one
    step), because depth was read off the microscope's focus position. Each pass replaces the z of every interior point
    by (previous + 2 * itself + next) / 4; branch points, tips and the first point of each stem stay where they are.
    Twenty passes average over about three points either side (a few micrometres of branch)."""
    x = n['xyz'].copy(); t = n['type']
    for code, run in sections(n):
        run = np.array(run[1:] if t[run[0]] == 1 else run)
        if len(run) < 3: continue
        z = x[run, 2].copy()
        for _ in range(passes): z[1:-1] = (z[:-2] + 2 * z[1:-1] + z[2:]) / 4
        x[run, 2] = z
    return x


def rdp(q, eps):
    """Indices kept by Ramer-Douglas-Peucker on the rows of q (any dimension), end points always kept."""
    keep = np.zeros(len(q), bool); keep[0] = keep[-1] = True
    stack = [(0, len(q) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2: continue
        d = q[b] - q[a]; L2 = float(d @ d); w = q[a + 1:b] - q[a]
        if L2 < 1e-18: dist = np.linalg.norm(w, axis=1)
        else:
            s = np.clip((w @ d) / L2, 0, 1); dist = np.linalg.norm(w - s[:, None] * d, axis=1)
        k = int(dist.argmax())
        if dist[k] > eps:
            m = a + 1 + k; keep[m] = True; stack.append((a, m)); stack.append((m, b))
    return np.where(keep)[0]


def sides_for(mean_radius):
    """Sides of a tube's cross-section: more where the branch is thick enough for it to show."""
    return 8 if mean_radius >= 1.5 else 6 if mean_radius >= 0.6 else 5


def tol_factor(mean_radius):
    """Thin branches are simplified first: their tolerance is larger."""
    return 1.0 if mean_radius >= 1.5 else 1.5 if mean_radius >= 0.6 else 2.0


LINK_MAX_GAP = 20.0   # micrometres


def soma_gap(n, point):
    """How far outside the recorded soma a point lies (negative: inside), taking the soma as its recorded spheres."""
    som = np.where(n['type'] == 1)[0]
    return float((np.linalg.norm(n['xyz'][som] - point, axis=1) - n['r'][som]).min())


def prepare(n, soma_centre, xyz=None):
    """Sections as arrays ready to sweep: (type, points (k,3), radii (k,), mean radius). `xyz` replaces the file's
    points when given (the z-smoothed copy). Also returns the stems whose link to the soma was not drawn."""
    x, r, t = (n['xyz'] if xyz is None else xyz), n['r'], n['type']
    out, dropped = [], []
    for code, run in sections(n):
        first = run[0]
        if t[first] == 1 and len(run) > 1:
            gap = soma_gap(n, n['xyz'][run[1]])
            if gap > LINK_MAX_GAP:
                # The file joins every tree to the soma, but this tree's first traced point is far outside the soma:
                # the join is a straight line nobody traced. Leave it out and start the tube at the first traced point.
                dropped.append(dict(type=int(code), first_traced_point=[round(float(v), 1) for v in n['xyz'][run[1]]], gap_to_soma_surface=round(gap, 1)))
                run = run[1:]
        P = x[run].copy(); R = r[run].copy()
        first = run[0]
        if t[first] == 1 and len(run) > 1:
            # the link from the soma to the first point of a stem is a convention of the file, not a traced branch:
            # start it at the centre of the soma (hidden inside it) with the radius of the stem's first point
            P[0] = soma_centre; R[0] = R[1]
        d = np.linalg.norm(np.diff(P, axis=0), axis=1)
        ok = np.r_[True, d > 1e-6]                      # drop repeated points
        P, R = P[ok], R[ok]
        if len(P) < 2: continue
        L = np.linalg.norm(np.diff(P, axis=0), axis=1)
        mean_r = float(((R[:-1] + R[1:]) / 2 * L).sum() / L.sum())
        out.append((code, P, R, mean_r))
    return out, dropped


def simplify(secs, eps):
    out = []
    for code, P, R, mr in secs:
        k = rdp(np.c_[P, R], eps * tol_factor(mr))
        out.append((code, P[k], R[k], mr))
    return out


def count(secs):
    return sum(2 * sides_for(mr) * (len(P) - 1) + sides_for(mr) for _, P, _, mr in secs)


def fit(secs, budget, start=0.02):
    """The smallest tolerance (micrometres) at which the tubes fit the triangle budget."""
    eps = start
    while True:
        s = simplify(secs, eps)
        if count(s) <= budget or eps > 50: return s, eps
        eps *= 1.12


def tube(P, R, sides):
    """One branch: rings of `sides` vertices at each point (frame carried along without twist), joined by triangles
    that face outward, with a cap on the far end."""
    k = len(P)
    d = np.diff(P, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
    T = np.zeros((k, 3)); T[0] = d[0]; T[-1] = d[-1]
    if k > 2:
        m = d[:-1] + d[1:]; nm = np.linalg.norm(m, axis=1, keepdims=True)
        T[1:-1] = np.where(nm > 1e-6, m / np.maximum(nm, 1e-12), d[1:])
    a = np.array([1.0, 0, 0]) if abs(T[0, 0]) < 0.9 else np.array([0, 1.0, 0])
    N = np.cross(T[0], a); N /= np.linalg.norm(N)
    ang = np.arange(sides) * 2 * np.pi / sides; ca, sa = np.cos(ang), np.sin(ang)
    V = np.zeros((k * sides + 1, 3))
    for i in range(k):
        if i:
            ax = np.cross(T[i - 1], T[i]); s = np.linalg.norm(ax); c = float(T[i - 1] @ T[i])
            if s > 1e-9:                                 # rotate the frame by the turn of the tangent (Rodrigues)
                ax /= s; N = N * c + np.cross(ax, N) * s + ax * (ax @ N) * (1 - c)
            N -= T[i] * (N @ T[i]); N /= np.linalg.norm(N)
        B = np.cross(T[i], N)
        V[i * sides:(i + 1) * sides] = P[i] + R[i] * (ca[:, None] * N + sa[:, None] * B)
    V[-1] = P[-1]
    j = np.arange(sides); j1 = (j + 1) % sides
    F = []
    for i in range(k - 1):
        a0 = i * sides + j; b0 = i * sides + j1; c0 = (i + 1) * sides + j; d0 = (i + 1) * sides + j1
        F.append(np.c_[a0, b0, d0]); F.append(np.c_[a0, d0, c0])
    e = (k - 1) * sides
    F.append(np.c_[e + j, e + j1, np.full(sides, k * sides)])
    return V, np.concatenate(F)


def sweep(secs):
    """All sections of each type as one mesh. -> {type code: (vertices, triangles)}"""
    parts = {}
    for code, P, R, mr in secs:
        V, F = tube(P, R, sides_for(mr))
        vs, fs, off = parts.setdefault(code, ([], [], [0]))
        vs.append(V); fs.append(F + off[0]); off[0] += len(V)
    return {c: (np.concatenate(v).astype(np.float32), np.concatenate(f).astype(np.uint32)) for c, (v, f, _) in parts.items()}


def icosphere(centre, radius, sub=3):
    """A sphere of the recorded radius (20 * 4**sub triangles)."""
    t = (1 + 5 ** 0.5) / 2
    v = np.array([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
                  [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], float)
    f = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6],
                  [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    v /= np.linalg.norm(v, axis=1, keepdims=True)
    for _ in range(sub):
        cache = {}; v = list(v); nf = []
        def mid(a, b):
            key = (min(a, b), max(a, b))
            if key not in cache:
                m = (v[a] + v[b]) / 2; v.append(m / np.linalg.norm(m)); cache[key] = len(v) - 1
            return cache[key]
        for a, b, c in f:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
            nf += [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]
        v = np.array(v); f = np.array(nf)
    return (centre + radius * v).astype(np.float32), f.astype(np.uint32)


def smooth_stack(C, R, passes=2):
    """Light smoothing of a stack of outlines: the centre (x, y) and the radius of each interior outline are averaged
    with its two neighbours ((previous + 2 * itself + next) / 4), `passes` times. The first and last outline and every z
    stay as recorded. It takes out the slice-to-slice jitter of hand-drawn outlines."""
    C, R = C.copy(), R.copy()
    for _ in range(passes):
        C[1:-1, :2] = (C[:-2, :2] + 2 * C[1:-1, :2] + C[2:, :2]) / 4
        R[1:-1] = (R[:-2] + 2 * R[1:-1] + R[2:]) / 4
    return C, R


def contour_stack(C, R, sides=24):
    """A soma recorded as a stack of outlines, one per focal plane (each given in the file as its centre and the radius
    of the circle of equal area): a ring in each plane (planes are z = constant in the file's own axes), joined, with
    flat ends at the first and last outline."""
    order = np.argsort(-C[:, 2]); C, R = C[order], R[order]                 # from the top plane down
    ang = np.arange(sides) * 2 * np.pi / sides
    ring = np.c_[np.cos(ang), -np.sin(ang), np.zeros(sides)]                # clockwise seen from +z, so sides face out going down
    k = len(C)
    V = np.concatenate([C[i] + R[i] * ring for i in range(k)] + [C[:1], C[-1:]])
    j = np.arange(sides); j1 = (j + 1) % sides; F = []
    for i in range(k - 1):
        a0 = i * sides + j; b0 = i * sides + j1; c0 = (i + 1) * sides + j; d0 = (i + 1) * sides + j1
        F.append(np.c_[a0, b0, d0]); F.append(np.c_[a0, d0, c0])
    F.append(np.c_[j1, j, np.full(sides, k * sides)])                       # top
    e = (k - 1) * sides
    F.append(np.c_[e + j, e + j1, np.full(sides, k * sides + 1)])           # bottom
    return V.astype(np.float32), np.concatenate(F).astype(np.uint32)


def signed_volume(v, f):
    a, b, c = v[f[:, 0]].astype(float), v[f[:, 1]].astype(float), v[f[:, 2]].astype(float)
    return float((a * np.cross(b, c)).sum() / 6)
