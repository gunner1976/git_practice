"""The perineum on the skin: the anus on both bodies, and the vulva on the female.

MakeHuman's body is smooth and closed between the legs. No open-licensed model of the external genitalia or the anus
was found that could be fitted to it, so they are modelled here, in-house, on landmarks measured in this body: the
Visible Human Female's own vagina, rectum and skin (registered with her pelvis, vhf.py), the in-house clitoris, labia
minora and urethra (female_parts.py), and the atlas's external anal sphincter (male).

Checked and not used: MakeHuman's asset mirror (an empty genitals folder); Z-Anatomy and BodyParts3D (a male body,
no anus or vulva on the skin); and "Pelvic Organs from MRI" (audreybyrd on Sketchfab, CC BY 4.0, from a high-resolution
MRI of a 25-year-old woman, 2022). That model was downloaded, welded and fitted to this body's scanned organs (bladder,
rectum, uterus with cervix and vagina; one scale, 0.89 of its millimetres, a 10 degree turn; 4 to 8 mm median off).
Its "vulva" is a smooth convex pad, 75 x 40 x 27 mm at that scale, its top cut flat, with three round tunnels through
it (urethra, vagina, anus): no labia majora or minora, no cleft, clitoris or prepuce, no vestibule. Nothing of its
surface is better than what is drawn here, so none of it is used. Its openings agree with the sizes drawn here
(vaginal 11 x 14 mm there, 11 x 13 mm here).

How the skin is changed, without a seam in its photograph:
  1. The quads of MakeHuman's mesh around the perineum are divided into a fine grid (each into REFINE x REFINE). The
     texture coordinates are divided with them, so the photograph runs on exactly as before; the coarse neighbours
     take the new points on their shared edges (no T-junctions).
  2. Female only: the floor of the perineum is lifted to where the Visible Human Female's own skin is, measured
     against her own organs (MakeHuman's female is about 3 cm lower there than the scanned body whose pelvis she
     carries, which left the anus 7 cm below the rectum). The lift is one smooth field over the ground plan applied
     as a vertical shear, which cannot fold the skin (lift_floor), and the grid is then smoothed where it lies
     (Topo.fair_grid, a thin-plate fit held at the coarse mesh). The photograph is then spread evenly over the grid
     again (Topo.relax_uv): divided with the base quads, it had been drawn out in streaks along the lift.
  3. Openings are cut in that grid and their rims stitched to the canals: the anal canal (modelled), the urethra
     (in-house) and the vagina (scanned). The female's pudendal cleft is cut out and rebuilt as one smooth surface per
     cross-section: the rounded labia majora, their medial faces, the interlabial sulci and the floor of the
     vestibule, recessed, with the vaginal and urethral openings in it; the labia minora and the glans of the clitoris
     (in-house, in female.glb) rise from that floor. Every new polygon takes its photograph from one island of the
     image (class Photo): on the back the image is cut down the midline, and a polygon across that cut smears the
     whole image over itself (which is what had made the anus look spiky and streaked).
  4. Female only: the skin of the vulva and round it is smoothed once more as one surface, everything joined
     (fair_vulva), the drawn profiles kept closely, the band from the cut and the grid loosely; the seams to the coarse
     mesh, the mucosa and the anus's drawn margin are held, so they stay closed and share their normals.
  (Round 9: before, the patches had stair-steps along the labia majora and over the mons, 12 % of neighbouring
  triangles of each labium majus meeting at more than 20 degrees. Their causes were the lift, which pressed all the
  skin under her scanned skin at one (x, z) onto one height and folded the grid; the cut for the cleft, which
  meandered up the steep wall beside it and left tongues of skin; the fold beside the thigh, taken from the cut's
  steps station by station; and profiles that kept nearly full width to the very ends of the cleft, ending in caps.)
Everything chosen rather than measured is named ..._DRAWN.
"""
import numpy as np, trimesh
from scipy.interpolate import PchipInterpolator

# ---- published dimensions (cited) and drawn choices
# Anal canal, from the anal verge to the anorectal ring ("surgical" canal): 4.4 cm in men, 4.0 cm in women
# (Nivatvongs S, Stern HS, Fryd DS. The length of the anal canal. Dis Colon Rectum 1981;24:600-601).
ANAL_CANAL_M = 0.044
ANAL_CANAL_F = 0.040
ANUS_OPEN_DRAWN = 0.0018          # radius of the opening as drawn: a living anus is closed and puckered; drawn just open
ANUS_RINGS_DRAWN = ((0.0047, 0.0006, 0.00015), (0.0036, 0.0015, 0.00035), (0.0027, 0.0027, 0.0005), (0.0020, 0.0040, 0.0005))
                                  # the skin turning in from the margin: rings of (radius, depth up the canal, depth of the folds);
                                  # the folds fade out at the margin and are deepest where the skin turns into the canal
ANUS_OPEN_DEPTH_DRAWN = 0.0058    # how far up the canal the skin ends and the mucosa of the near-closed opening begins
ANUS_POINTS_DRAWN = 72            # points round each ring (8 to a fold: the folds are drawn as smooth waves, not spikes)
ANUS_MARGIN_DRAWN = 0.0060        # radius of the anal margin, where the puckered skin turns in
ANAL_LUMEN_TOP_DRAWN = 0.0065     # the canal widens towards the rectum (the male's: no rectum in the atlas to meet)
ANORECTAL_BACK_DRAWN = 0.003      # the canal runs down and back from the anorectal junction (anorectal angle): the anus lies this far behind
PUCKER_DRAWN = (9,)              # radial folds of the anal margin (corrugator cutis ani): count (their depth: ANUS_RINGS_DRAWN)
REFINE = 5                        # each quad of the base mesh around the perineum becomes REFINE x REFINE (about 4 mm)
REFINE_M = 5
# the female's perineal floor, lifted to the Visible Human Female's skin (lift_floor)
LIFT_SIDE_DRAWN = (0.014, 0.026)  # the lift fades out between these distances from the midline: the arch between the thighs, not the thighs
LIFT_FRONT_DRAWN = (0.004, 0.024) # and between these distances in front of the anterior commissure
LIFT_GRID_DRAWN = 0.001           # the female's lift of the perineal floor is measured on a grid of the ground plan this fine (m)
LIFT_SMOOTH_DRAWN = 0.003         # and smoothed over this distance (m, a Gaussian's sigma): the scanned skin's own facets and the masks' edges go
GRID_FAIR_DRAWN = 0.03            # the fine grid is then smoothed (Topo.fair_grid), keeping to where it is with this weight per point against the
                                  # thin-plate energy (about 2 grid steps of smoothing; points move 0.5 mm at the median, 2 mm at the 95th percentile)
CLEFT_OPEN_DRAWN = 0.0065         # half the gap between the labia majora at their lips: drawn a little parted, to show the vestibule
CLEFT_FLOOR_DRAWN = 0.0118       # half the width of the floor of the cleft, from interlabial sulcus to sulcus (the labia minora stand at +-8 mm)
CLEFT_DEPTH_DRAWN = 0.016         # the lips of the labia majora this far below (out of the body from) the edges of the floor of the vestibule
LABIUM_MAJUS_DRAWN = (0.0080, 0.0040)  # each labium majus: from its lip to the fold beside the thigh (as wide as the arch between the
                                  # thighs allows: the Visible Human Female's measured skin), and how far its rounded face stands out
                                  # of the straight line from fold to lip
VESTIBULE_DRAWN = (0.0085, 0.0025)  # the vestibule proper, inside Hart's line (the base of the labia minora): half its width, and how far
                                  # its middle is recessed into the body; outside the line, to the sulcus, the floor is skin
# the pudendal cleft (vulva) and the last pass over it (fair_vulva)
STATION_EVEN_DRAWN = 1.0          # stations along the cleft: evenly spaced in z (1) or at even angles round an ellipse (0, as before)
PROFILE_RINGS_DRAWN = (12, 14, 4) # points across each station's profile: the convex face of the labium majus, its medial face, the skin of the sulcus (were 8, 9, 3)
PROFILE_ROUND_DRAWN = 3           # rounds of 1-2-1 smoothing along each profile, rounding its turns at the lip and the interlabial sulcus
END_TAPER_DRAWN = 0.6             # the cleft's sizes run out smoothly to nothing where the half-ellipse of the cleft falls below this (taper): the last 8 mm
CUT_LEAN_DRAWN = 0.5              # the cut for the cleft leans out this much in width per height above the fold beside the thigh (and in below it)
OUT_SMOOTH_DRAWN = 12             # rounds of 1-2-1 smoothing of the fold beside the thigh, station to station
FAIR_KEEP_DRAWN = (1.0, 0.1, 0.005)  # fair_vulva: how closely the smoothed skin keeps to what was built (weight per point against the thin-plate
                                  # energy): the labia's medial faces; their convex faces and the sulci; the band from the cut and the grid
FAIR_ENDS_DRAWN = 0.25            # ... less towards the commissures, over this share of the cleft's half-length
FAIR_UNFOLD_ROUNDS = 6            # at most this many passes of fair_vulva, each letting the fit go round folds left by the one before
OUT_IN_DRAWN = 0.12               # the fold beside the thigh starts this share of the way in from the cut towards the lip
HYMENAL_RING_DRAWN = (0.0010, 0.0016)    # the low rim round the vaginal opening (the hymen or its remnants): height, width
URETHRAL_PAPILLA_DRAWN = (0.0008, 0.0022)  # the urethral opening stands on a slight mound: height, radius
COMMISSURE_DRAWN = (0.016, 0.018) # posterior commissure this far behind the end of the labia minora, anterior commissure this far in front of the glans:
                                  # the cleft comes out 81 mm long; labia majora 93 mm (SD 13, range 70-120 mm) in the 50 women measured by
                                  # Lloyd et al. 2005 (BJOG 112:643)
GLANS_SHOWS_DRAWN = 0.0005        # the floor meets the glans this far below its centre: about half of it shows below the prepuce
VAGINAL_ORIFICE_DRAWN = (0.0055, 0.0065)   # half-width, half-length of the vaginal opening in the floor of the vestibule
URETHRAL_ORIFICE_DRAWN = 0.0032   # radius of the cut around the urethra's end (the urethra itself is 3 mm in radius, in-house)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def fair(X, edges, free, w=None, x0=None):
    """the smoothest field over a mesh: minimise the sum of the squared umbrella Laplacians (each point's offset from the
    mean of its neighbours; a thin-plate energy) plus, where w > 0, w * the squared distance to x0. Only the `free`
    points move; the others are held, and because the energy counts their Laplacians too, the surface meets them with
    its slope as well as its position (no crease where the free part ends). X: (n,) or (n, d)."""
    import scipy.sparse as sp, scipy.sparse.linalg as sla
    X = np.array(X, float); one = X.ndim == 1; X = X[:, None] if one else X
    n = len(X); e = np.asarray(edges)
    A = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr()
    deg = np.asarray(A.sum(1)).ravel(); used = deg > 0
    L = (sp.identity(n) - sp.diags(1 / np.maximum(deg, 1)) @ A).tocsr()[used]
    Q = (L.T @ L).tocsr()
    if w is not None: Q = Q + sp.diags(np.asarray(w, float))
    fi = np.nonzero(np.asarray(free) & used)[0]; xi = np.setdiff1d(np.arange(n), fi)
    rhs = -(Q[fi][:, xi] @ X[xi])
    if w is not None: rhs = rhs + np.asarray(w, float)[fi, None] * np.asarray(x0 if x0 is not None else X, float).reshape(n, -1)[fi]
    lu = sla.splu(Q[fi][:, fi].tocsc())
    X[fi] = np.stack([lu.solve(rhs[:, k]) for k in range(X.shape[1])], 1)
    return X[:, 0] if one else X


def normals(v, f):
    n = np.zeros_like(v); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3): np.add.at(n, f[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


class Topo:
    """The skin's polygons ([(vertex, uv), ...] each), positions, texture coordinates, region per polygon and inner-wall
    depth per vertex, for one body; refined, cut and added to here. `extra`: per region, mucosa surfaces (v, f)."""

    def __init__(self, polys, V, VT, region, thick):
        self.polys = [[tuple(c) for c in p] for p in polys]
        self.V, self.VT = np.array(V, float), np.array(VT, float)
        self.region, self.thick = list(region), np.array(thick, float)
        self.fine = np.zeros(len(self.polys), bool)
        self.extra = {}

    def addv(self, p, th=0.0003):
        p = np.atleast_2d(p); i = len(self.V); self.V = np.concatenate([self.V, p]); self.thick = np.concatenate([self.thick, np.full(len(p), th)]); return np.arange(i, i + len(p))

    def addt(self, t):
        t = np.atleast_2d(t); i = len(self.VT); self.VT = np.concatenate([self.VT, t]); return np.arange(i, i + len(t))

    def tris(self, which=None):
        out = []
        for i, p in enumerate(self.polys):
            if which is not None and not which[i]: continue
            ids = [c[0] for c in p]
            out.append(ids[:3])
            if len(ids) == 4: out.append([ids[0], ids[2], ids[3]])      # (as build.py's own `tris`: the normals stay as they were)
        return np.array(out, int).reshape(-1, 3)

    def edges(self):
        """every edge of the skin's polygons, once"""
        e = np.array([(p[k][0], p[(k + 1) % len(p)][0]) for p in self.polys for k in range(len(p))])
        return np.unique(np.sort(e, 1), axis=0)

    def centroids(self):
        return np.array([self.V[[c[0] for c in p]].mean(0) for p in self.polys])

    def refine(self, pick, n):
        """divide the picked quads into n x n; neighbours take the new points on shared edges"""
        pick = set(int(i) for i in pick)
        ev, et = {}, {}
        newV, newT = [], []
        nV, nT = len(self.V), len(self.VT)

        def pts(store, arr, new, base, a, b):
            key = (a, b) if a < b else (b, a)
            if key not in store:
                pa, pb = arr[key[0]], arr[key[1]]
                store[key] = [base + len(new) + k for k in range(n - 1)]
                new += [pa + (pb - pa) * (k + 1) / n for k in range(n - 1)]
            return store[key] if a < b else store[key][::-1]
        out, fine, region = [], [], []
        for pi, p in enumerate(self.polys):
            if pi not in pick or len(p) != 4: continue
            (v0, t0), (v1, t1), (v2, t2), (v3, t3) = p
            G = [[None] * (n + 1) for _ in range(n + 1)]; T = [[None] * (n + 1) for _ in range(n + 1)]
            G[0][0], G[n][0], G[n][n], G[0][n] = v0, v1, v2, v3; T[0][0], T[n][0], T[n][n], T[0][n] = t0, t1, t2, t3
            for (va, vb, ta, tb, at) in ((v0, v1, t0, t1, lambda k: (k, 0)), (v1, v2, t1, t2, lambda k: (n, k)), (v3, v2, t3, t2, lambda k: (k, n)), (v0, v3, t0, t3, lambda k: (0, k))):
                P_, Q_ = pts(ev, self.V, newV, nV, va, vb), pts(et, self.VT, newT, nT, ta, tb)
                for k in range(1, n):
                    i, j = at(k); G[i][j], T[i][j] = P_[k - 1], Q_[k - 1]
            P = [self.V[x] for x in (v0, v1, v2, v3)]; Q = [self.VT[x] for x in (t0, t1, t2, t3)]
            for i in range(1, n):
                for j in range(1, n):
                    u, w = i / n, j / n
                    G[i][j] = nV + len(newV); newV.append((1 - u) * (1 - w) * P[0] + u * (1 - w) * P[1] + u * w * P[2] + (1 - u) * w * P[3])
                    T[i][j] = nT + len(newT); newT.append((1 - u) * (1 - w) * Q[0] + u * (1 - w) * Q[1] + u * w * Q[2] + (1 - u) * w * Q[3])
            for i in range(n):
                for j in range(n):
                    out.append([(G[i][j], T[i][j]), (G[i + 1][j], T[i + 1][j]), (G[i + 1][j + 1], T[i + 1][j + 1]), (G[i][j + 1], T[i][j + 1])]); fine.append(True); region.append(self.region[pi])
        # the rest: a polygon with new points on an edge becomes a fan round its centre
        fanned = 0
        for pi, p in enumerate(self.polys):
            if pi in pick and len(p) == 4: continue
            ring = []
            for k in range(len(p)):
                (va, ta), (vb, tb) = p[k], p[(k + 1) % len(p)]
                ring.append((va, ta))
                key = (va, vb) if va < vb else (vb, va)
                if key in ev:
                    P_, Q_ = pts(ev, self.V, newV, nV, va, vb), pts(et, self.VT, newT, nT, ta, tb)
                    ring += list(zip(P_, Q_))
            if len(ring) == len(p):
                out.append(p); fine.append(bool(self.fine[pi])); region.append(self.region[pi]); continue
            fanned += 1
            cv = nV + len(newV); newV.append(np.mean([self.V[c[0]] for c in p], 0))
            ct = nT + len(newT); newT.append(np.mean([self.VT[c[1]] for c in p], 0))
            for k in range(len(ring)):
                out.append([ring[k], ring[(k + 1) % len(ring)], (cv, ct)]); fine.append(False); region.append(self.region[pi])
        th_new = np.full(len(newV), 0.0003)
        # (a point on a coarse neighbour's edge, or at its centre, keeps the neighbour's depth of skin)
        for key, ids in ev.items():
            for k, i in enumerate(ids): th_new[i - nV] = self.thick[key[0]] + (self.thick[key[1]] - self.thick[key[0]]) * (k + 1) / n
        self.V = np.concatenate([self.V, np.array(newV).reshape(-1, 3)]); self.VT = np.concatenate([self.VT, np.array(newT).reshape(-1, 2)])
        self.thick = np.concatenate([self.thick, th_new])
        self.polys, self.fine, self.region = out, np.array(fine), region
        # no inner wall under the fine grid (as at the lips and eyelids: its folds are thinner than the wall's depth)
        coarse = np.zeros(len(self.V), bool); fine_v = np.zeros(len(self.V), bool)
        for p, f in zip(self.polys, self.fine): (fine_v if f else coarse)[[c[0] for c in p]] = True
        self.thick[fine_v & ~coarse] = 0.0003
        return fanned

    def fair_grid(self, w):
        """smooth the fine grid where it is (thin-plate, `fair`), keeping close to it with weight w per point: what
        is left of the coarse mesh's facets and the steps of the lift go; the coarse mesh and the ring of the grid
        next to it are held, so the grid still meets the skin round it with its slope. -> how far the points moved"""
        hops = self.hops_from_coarse(); fine_v, _ = _fine_graph(self)
        before = self.V.copy()
        self.V = fair(self.V, self.edges(), fine_v & (hops > 1), w=np.where(fine_v, w, 0.0), x0=before)
        return np.linalg.norm(self.V - before, axis=1)[fine_v & (hops > 1)]

    def hops_from_coarse(self, limit=40):
        """for each vertex of the fine grid, how many edges it is from a vertex of the coarse mesh"""
        fine_v = np.zeros(len(self.V), bool); coarse_v = np.zeros(len(self.V), bool)
        for p, f in zip(self.polys, self.fine):
            (fine_v if f else coarse_v)[[c[0] for c in p]] = True
        edges = np.array([(p[k][0], p[(k + 1) % len(p)][0]) for p, f in zip(self.polys, self.fine) if f for k in range(len(p))])
        hops = np.where(coarse_v, 0, limit)
        for k in range(1, limit):
            nb = np.zeros(len(hops), bool); nb[edges[hops[edges[:, 1]] == k - 1, 0]] = True; nb[edges[hops[edges[:, 0]] == k - 1, 1]] = True
            hops[nb & (hops == limit)] = k
        return hops

    def stretch(self, which=None):
        """the photograph's stretch on the fine grid: per triangle, millimetres of skin per texel along its most and
        least stretched directions (2048-texel photograph)"""
        out = []
        for i, p in enumerate(self.polys):
            if not self.fine[i] or (which is not None and not which[i]): continue
            for a, b, c in ([(0, 1, 2), (0, 2, 3)] if len(p) == 4 else [(0, 1, 2)]):
                P = self.V[[p[a][0], p[b][0], p[c][0]]]; T = self.VT[[p[a][1], p[b][1], p[c][1]]]
                E = np.array([T[1] - T[0], T[2] - T[0]]).T
                if abs(np.linalg.det(E)) < 1e-14: continue
                s = np.linalg.svd(np.array([P[1] - P[0], P[2] - P[0]]).T @ np.linalg.inv(E), compute_uv=False)
                out.append(s / 2048 * 1000)
        return np.array(out)

    def relax_uv(self, rounds=400):
        """spread the photograph evenly over the fine grid. The grid's texture coordinates were divided with the base
        quads, so where the skin was then moved (the floor of the perineum, lifted up to 3 cm), the photograph is drawn
        out in streaks along the lift. Here each inner texture coordinate of the grid is put where its neighbours
        pull it, weighted by how near they are on the body (a harmonic map, 1/edge length): the photograph then runs
        evenly over the skin as it now is. Held: every coordinate on the coarse mesh's edge of the grid, and on a seam
        of the photograph (a point with two coordinates), so it still meets its neighbours exactly."""
        import scipy.sparse as sp, scipy.sparse.linalg as sla
        on_coarse, uses = set(), {}
        for p, f in zip(self.polys, self.fine):
            for v, t in p:
                if not f: on_coarse.add(t)
                uses.setdefault(v, set()).add(t)
        seam = {t for ts in uses.values() if len(ts) > 1 for t in ts}
        edges = set()
        for p, f in zip(self.polys, self.fine):
            if not f: continue
            for k in range(len(p)):
                (va, ta), (vb, tb) = p[k], p[(k + 1) % len(p)]
                edges.add((min(ta, tb), max(ta, tb), va, vb))
        ids = sorted({t for p, f in zip(self.polys, self.fine) if f for _, t in p})
        free = [t for t in ids if t not in on_coarse and t not in seam]
        if not free: return 0
        col = {t: i for i, t in enumerate(free)}
        rows, cols, vals = [], [], []
        rhs = np.zeros((len(free), 2)); diag = np.zeros(len(free))
        for ta, tb, va, vb in edges:
            w = 1.0 / max(np.linalg.norm(self.V[va] - self.V[vb]), 1e-5)
            for a, b in ((ta, tb), (tb, ta)):
                if a not in col: continue
                diag[col[a]] += w
                if b in col: rows.append(col[a]); cols.append(col[b]); vals.append(-w)
                else: rhs[col[a]] += w * self.VT[b]
        A = sp.csr_matrix((np.r_[vals, diag], (np.r_[rows, np.arange(len(free))], np.r_[cols, np.arange(len(free))])), shape=(len(free),) * 2)
        sol = np.stack([sla.spsolve(A.tocsc(), rhs[:, k]) for k in range(2)], 1)
        self.VT[free] = sol
        return len(free)

    def height_now(self):
        """the skin's height as it is now, kept for after a cut: (x, z) -> y"""
        m = trimesh.Trimesh(self.V.copy(), self.tris(self.fine), process=False)

        def h(x, z, start=0.4):
            o = np.stack([x, np.full_like(x, start), z], 1)
            loc, ri, _ = m.ray.intersects_location(o, np.tile([0, 1.0, 0], (len(o), 1)), multiple_hits=True)
            out = np.full(len(o), np.nan)
            for r in np.unique(ri): out[r] = loc[ri == r, 1].min()
            return out
        return h

    def height(self, x, z, start=0.4):
        """the skin's height (y) at (x, z), from below: the first surface met going up (on the fine grid)"""
        m = trimesh.Trimesh(self.V, self.tris(self.fine), process=False)
        o = np.stack([x, np.full_like(x, start), z], 1)
        loc, ri, _ = m.ray.intersects_location(o, np.tile([0, 1.0, 0], (len(o), 1)), multiple_hits=True)
        out = np.full(len(o), np.nan)
        for r in np.unique(ri):
            out[r] = loc[ri == r, 1].min()
        return out

    def cut(self, inside, near, radius, regular=False):
        """remove the polygons whose centre is inside; return the rim left behind as one loop of (vertex, uv), ordered
        as the remaining skin runs along it, with the region of the polygon on its other side"""
        c = self.centroids()
        cand = np.array([bool(inside(q)) for q in c]) & self.fine          # (only the fine grid is ever cut)
        # only the piece of skin around `near` (where the skin folds, a cut through its projection would take another layer too)
        owner = {}
        for i, p in enumerate(self.polys):
            for k in range(len(p)):
                a, b = p[k][0], p[(k + 1) % len(p)][0]; owner.setdefault((min(a, b), max(a, b)), []).append(i)
        nb = [[] for _ in self.polys]
        for l in owner.values():
            for i in l: nb[i] += [j for j in l if j != i]
        idx = np.nonzero(cand)[0]; seed = idx[np.argmin(np.linalg.norm(c[idx] - near, axis=1))]
        gone = np.zeros(len(self.polys), bool); gone[seed] = True; todo = [seed]
        while todo:
            i = todo.pop()
            for j in nb[i]:
                if cand[j] and not gone[j]: gone[j] = True; todo.append(j)
        # and what that leaves enclosed (islands of skin inside the opening)
        reach = np.zeros(len(self.polys), bool); start = int(np.nonzero(~gone & ~self.fine)[0][0]); reach[start] = True; todo = [start]
        while todo:
            i = todo.pop()
            for j in nb[i]:
                if not gone[j] and not reach[j]: reach[j] = True; todo.append(j)
        gone |= ~reach
        if regular:
            # a cut along the grid leaves notches (a kept polygon with most of its edges on the hole) and pinches (two
            # removed polygons that meet only at a corner); both make the rim zigzag and the band joined to it fold.
            # They are taken out too, until none is left, so the rim is one simple loop that turns at most once per polygon.
            pv = [[c_[0] for c_ in p] for p in self.polys]
            for _ in range(40):
                bnd = {}
                for i, p in enumerate(pv):
                    if not gone[i]: continue
                    for k in range(len(p)):
                        for j in owner[(min(p[k], p[(k + 1) % len(p)]), max(p[k], p[(k + 1) % len(p)]))]:
                            if not gone[j]: bnd[j] = bnd.get(j, 0) + 1
                add = [j for j, k in bnd.items() if self.fine[j] and k >= 3]
                deg = np.zeros(len(self.V), int)                     # boundary edges at each vertex: 2 on a simple loop
                for key, l in owner.items():
                    if len(l) == 2 and gone[l[0]] != gone[l[1]]: deg[list(key)] += 1
                pinch = np.nonzero(deg > 2)[0]
                if len(pinch):
                    ps = set(pinch.tolist())
                    add += [i for i, p in enumerate(pv) if not gone[i] and self.fine[i] and ps.intersection(p)]
                if not add: break
                gone[add] = True
            reach = np.zeros(len(self.polys), bool); reach[start] = True; todo = [start]
            while todo:
                i = todo.pop()
                for j in nb[i]:
                    if not gone[j] and not reach[j]: reach[j] = True; todo.append(j)
            gone |= ~reach
        lost_regions = [r for r, g in zip(self.region, gone) if g]
        around = np.zeros(len(self.V), bool)
        for p, g in zip(self.polys, gone):
            if g: around[[c[0] for c in p]] = True
        keep = ~gone
        self.polys = [p for p, k in zip(self.polys, keep) if k]; self.region = [r for r, k in zip(self.region, keep) if k]; self.fine = self.fine[keep]
        count = {}
        for p in self.polys:
            for k in range(len(p)):
                a, b = p[k][0], p[(k + 1) % len(p)][0]; key = (min(a, b), max(a, b)); count[key] = count.get(key, 0) + 1
        nxt = {}
        for i, p in enumerate(self.polys):
            for k in range(len(p)):
                (a, ta), (b, tb) = p[k], p[(k + 1) % len(p)]
                if count[(min(a, b), max(a, b))] == 1 and around[a] and around[b] and np.linalg.norm(self.V[a] - near) < radius and np.linalg.norm(self.V[b] - near) < radius:
                    nxt[b] = (a, tb, ta, self.region[i])          # walk the rim against the polygon's own order: the hole is on its left
        loops, seen = [], set()
        for start in nxt:
            if start in seen: continue
            loop = []; x = start
            while True:
                if x not in nxt: raise AssertionError('the rim of the cut breaks at %s' % self.V[x].round(4))
                a, tb, ta, r = nxt[x]; loop.append((x, tb, r)); seen.add(x); x = a
                if x == start: break
                assert len(loop) <= len(nxt), 'the rim of the cut is not a loop'
            loops.append(loop)
        if len(loops) > 1:
            sizes = sorted(len(l) for l in loops)
            raise AssertionError(f'the cut left {len(loops)} loops ({sizes}) at ' + str([self.V[l[0][0]].round(4).tolist() for l in loops]))
        return loops[0], lost_regions

    def smooth_loop(self, loop, rounds=6):
        """straighten the steps the cut left along the grid: each rim point towards the middle of its two neighbours"""
        ids = np.array([x for x, _, _ in loop])
        for _ in range(rounds):
            P = self.V[ids]; self.V[ids] = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))

    def strip(self, A, B, zid, uvA=None, uvB=None, closed=True, flip=False, angle=None):
        """join two loops of vertex ids (same direction) by a band of triangles; with uvs (ids): skin, else mucosa.
        angle: a function of points giving each its angle round the loops' common centre: the two loops are then
        merged in order of angle (no triangle crosses the band), else the nearer diagonal is taken at each step"""
        tri, uvt = [], []
        m, k = len(A), len(B)
        PA, PB = self.V[A], self.V[B]
        if angle is not None:
            ta = np.unwrap(angle(PA)); sgn = 1.0 if ta[-1] > ta[0] else -1.0; ta = ta * sgn      # increasing along A
            tb0 = (angle(PB) * sgn - ta[0]) % (2 * np.pi)
            s = int(np.argmin(tb0)); B = list(B[s:]) + list(B[:s])                             # B from the point just after A's start
            if uvB is not None: uvB = list(uvB[s:]) + list(uvB[:s])
            tb = np.unwrap(angle(self.V[B]) * sgn); tb = tb - 2 * np.pi * np.floor((tb[0] - ta[0]) / (2 * np.pi))
            ta_n = lambda i: ta[i] if i < m else ta[0] + 2 * np.pi
            tb_n = lambda j: tb[j] if j < k else tb[0] + 2 * np.pi
        elif closed:
            s = int(np.argmin(np.linalg.norm(PB - PA[0], axis=1))); B = list(B[s:]) + list(B[:s]); PB = self.V[B]
            if uvB is not None: uvB = list(uvB[s:]) + list(uvB[:s])
        i = j = 0; mA, mB = (m, k) if closed else (m - 1, k - 1)
        while i < mA or j < mB:
            a0, a1, b0, b1 = A[i % m], A[(i + 1) % m], B[j % k], B[(j + 1) % k]
            if angle is not None: advA = j >= mB or (i < mA and ta_n(i + 1) <= tb_n(j + 1))
            else: advA = j >= mB or (i < mA and np.linalg.norm(self.V[a1] - self.V[b0]) < np.linalg.norm(self.V[a0] - self.V[b1]))
            if advA:
                tri.append((a0, a1, b0)); uvt.append(None if uvA is None else (uvA[i % m], uvA[(i + 1) % m], uvB[j % k])); i += 1
            else:
                tri.append((a0, b1, b0)); uvt.append(None if uvA is None else (uvA[i % m], uvB[(j + 1) % k], uvB[j % k])); j += 1
        if flip: tri = [t[::-1] for t in tri]; uvt = [None if u is None else u[::-1] for u in uvt]
        if uvA is None:
            self.extra.setdefault(zid, []).append(np.array(tri))
        else:
            for t, u in zip(tri, uvt):
                self.polys.append([(t[0], u[0]), (t[1], u[1]), (t[2], u[2])]); self.region.append(zid); self.fine = np.append(self.fine, True)

    def cap(self, ring, centre, zid, flip=False):
        c = self.addv(centre)[0]
        tri = [(ring[k], ring[(k + 1) % len(ring)], c) for k in range(len(ring))]
        self.extra.setdefault(zid, []).append(np.array([t[::-1] for t in tri] if flip else tri))


class Photo:
    """the skin's photograph on the fine grid as it is now (before a cut), in its islands: the pieces of the
    photograph that run on without a seam. A new polygon takes its texture coordinates from ONE island, the one
    under its middle, so no polygon spans a seam (on the back, the photograph is cut down the midline and its two
    halves lie at opposite edges of the image: a polygon across that seam smears the whole image over itself)."""

    def __init__(self, topo):
        tri, tuv = [], []
        for i, poly in enumerate(topo.polys):
            if not topo.fine[i] or topo.region[i] in ('wall', 'floor', 'lip', 'band', 'sulcus'): continue
            for a, b, c in ([(0, 1, 2), (0, 2, 3)] if len(poly) == 4 else [(0, 1, 2)]):
                tri.append([poly[a][0], poly[b][0], poly[c][0]]); tuv.append([poly[a][1], poly[b][1], poly[c][1]])
        tri, tuv = np.array(tri), np.array(tuv)
        parent = list(range(len(tri)))
        def root(x):
            while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
            return x
        seen = {}
        for i in range(len(tri)):
            for a, b in ((0, 1), (1, 2), (2, 0)):
                key = (min(tri[i, a], tri[i, b]), max(tri[i, a], tri[i, b]), min(tuv[i, a], tuv[i, b]), max(tuv[i, a], tuv[i, b]))
                if key in seen: parent[root(i)] = root(seen[key])
                else: seen[key] = i
        self.island = np.array([root(i) for i in range(len(tri))])
        self.P, self.T = topo.V[tri].copy(), topo.VT[tuv].copy()
        self.c = self.P.mean(1)
        self.topo = topo

    def island_at(self, q):
        return self.island[np.argmin(np.linalg.norm(self.c - q, axis=1))]

    def uv(self, p, island):
        m = self.island == island
        mesh = trimesh.Trimesh(self.P[m].reshape(-1, 3), np.arange(m.sum() * 3).reshape(-1, 3), process=False)
        cp, _, ti = trimesh.proximity.closest_point(mesh, np.atleast_2d(p))
        bc = trimesh.triangles.points_to_barycentric(self.P[m][ti], cp)
        return np.einsum('ij,ijk->ik', bc, self.T[m][ti])

    def mend(self, first, where=None, skip=()):
        """give each polygon from `first` on (skin, not in `skip`) texture coordinates from the one island under its
        middle; where: vertex -> the point of the skin whose photograph it shows (default: itself)"""
        topo, where = self.topo, where or {}
        jobs = {}
        for i in range(first, len(topo.polys)):
            if topo.region[i] in skip: continue
            poly = topo.polys[i]
            q = np.mean([where.get(v, topo.V[v]) for v, _ in poly], 0)
            jobs.setdefault(self.island_at(q), []).append(i)
        moved = 0
        for isl, idx in jobs.items():
            vs = sorted({v for i in idx for v, _ in topo.polys[i]})
            uv = self.uv(np.array([where.get(v, topo.V[v]) for v in vs]), isl)
            tid = dict(zip(vs, topo.addt(uv)))
            for i in idx: topo.polys[i] = [(v, tid[v]) for v, _ in topo.polys[i]]; moved += 1
        return moved, len(jobs)


def own_angle(axis=(0, 1.0, 0)):
    """angle of points round their own centre, seen along axis"""
    axis = np.asarray(axis, float) / np.linalg.norm(axis); a = np.cross(axis, [0, 0, 1.0])
    if np.linalg.norm(a) < 1e-3: a = np.cross(axis, [1.0, 0, 0])
    a /= np.linalg.norm(a); b = np.cross(axis, a)
    return lambda P: np.arctan2((P - P.mean(0)) @ b, (P - P.mean(0)) @ a)


def ring_around(centre, axis, radius, k, ref=(1.0, 0, 0), phase=0.0):
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    a = np.asarray(ref, float) - axis * (np.asarray(ref) @ axis); a /= np.linalg.norm(a); b = np.cross(axis, a)
    t = phase + 2 * np.pi * np.arange(k) / k
    r = np.broadcast_to(radius, (k,))
    return centre + (np.cos(t)[:, None] * a + np.sin(t)[:, None] * b) * r[:, None]


def section_ring(v, y, k, band=0.0012):
    """a loop of k points round the outside of a mesh at the height y (each the farthest vertex out in its direction)"""
    s = v[np.abs(v[:, 1] - y) < band]
    c = s.mean(0)
    ang = np.arctan2(s[:, 2] - c[2], s[:, 0] - c[0]); r = np.hypot(s[:, 2] - c[2], s[:, 0] - c[0])
    out = []
    for t in 2 * np.pi * np.arange(k) / k - np.pi:
        d = np.abs((ang - t + np.pi) % (2 * np.pi) - np.pi); w = d < np.pi / k * 1.5
        if not w.any(): w = d <= d.min() + 1e-9
        i = np.nonzero(w)[0][np.argmax(r[w])]; out.append([c[0] + np.cos(t) * r[i], y, c[2] + np.sin(t) * r[i]])
    return np.array(out), c


def canal(bottom, path, radii, top=None, sides=None):
    """a tube that starts exactly on the loop `bottom` and follows `path` (bottom's centre first); its last loop is
    `top` if given. Ends closed. -> (v, f, index of the first vertex of the last loop)"""
    bottom = np.asarray(bottom); k = len(bottom); path = np.asarray(path, float); c0 = path[0]
    off0 = bottom - c0
    t0 = path[1] - path[0]; t0 /= np.linalg.norm(t0)
    rings = [bottom]
    for j in range(1, len(path)):
        t = path[min(j + 1, len(path) - 1)] - path[j - 1]; t /= np.linalg.norm(t)
        v_ = np.cross(t0, t); c_ = float(t0 @ t)
        K = np.array([[0, -v_[2], v_[1]], [v_[2], 0, -v_[0]], [-v_[1], v_[0], 0]]); R = np.eye(3) + K + K @ K / (1 + c_)
        ring = path[j] + (off0 @ R.T) * (radii[j] / radii[0])
        if top is not None:
            f = smooth(0.5, 1.0, j / (len(path) - 1)); s = int(np.argmin(np.linalg.norm(top - ring[0], axis=1))); tt = np.roll(top, -s, axis=0)
            ring = ring * (1 - f) + tt * f
        rings.append(ring)
    v = np.concatenate(rings); f = []
    for j in range(len(rings) - 1):
        for i in range(k):
            a, b = j * k + i, j * k + (i + 1) % k
            f += [[a, b, b + k], [a, b + k, a + k]]
    s, e = len(v), len(v) + 1
    v = np.concatenate([v, [path[0], path[-1]]])
    for i in range(k):
        f += [[s, (i + 1) % k, i], [e, (len(rings) - 1) * k + i, (len(rings) - 1) * k + (i + 1) % k]]
    f = np.array(f)
    # outwards: away from the path
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); out = v[f].mean(1) - path.mean(0)
    if (np.einsum('ij,ij->i', fn, out) < 0).mean() > 0.5: f = f[:, ::-1]
    return v, f


def check(topo, report, name):
    """edges used twice the same way round (a polygon turned over) and edges used by more than two polygons"""
    seen = {}
    for p in topo.polys:
        for k in range(len(p)):
            e = (p[k][0], p[(k + 1) % len(p)][0]); seen[e] = seen.get(e, 0) + 1
    twice = sum(1 for e, c in seen.items() if c > 1)
    und = {}
    for e in list(seen) + [(t_[k], t_[(k + 1) % 3]) for fs in topo.extra.values() for f_ in fs for t_ in f_ for k in range(3)]:
        key = (min(e), max(e)); und[key] = und.get(key, 0) + 1
    open_ = [e for e, c in und.items() if c == 1 and topo.V[e[0], 1] < 0.8 and abs(topo.V[e[0], 0]) < 0.06 and topo.V[e[0], 1] > 0.6]
    report('  %s: %d edges run the same way in two polygons; %d open edges in the perineum (skin and mucosa together)%s' % (name, twice, len(open_), '' if not open_ else ' at ' + str(np.round(topo.V[[e[0] for e in open_[:6]]], 3).tolist())))
    return twice


def propagate(topo, first_poly):
    """turn the polygons from first_poly so that each shares its edges with its neighbours the way a closed surface
    does (an edge runs one way in one polygon and the other way in the next), starting from the mesh as it was"""
    own = {}
    for i, p in enumerate(topo.polys):
        for k in range(len(p)):
            a, b = p[k][0], p[(k + 1) % len(p)][0]; own.setdefault((min(a, b), max(a, b)), []).append(i)
    done = np.zeros(len(topo.polys), bool); done[:first_poly] = True
    todo = [i for i in range(first_poly) if any(j >= first_poly for k in range(len(topo.polys[i])) for j in own[tuple(sorted((topo.polys[i][k][0], topo.polys[i][(k + 1) % len(topo.polys[i])][0])))])]
    flipped = 0
    while todo:
        i = todo.pop(); p = topo.polys[i]
        for k in range(len(p)):
            a, b = p[k][0], p[(k + 1) % len(p)][0]
            for j in own[(min(a, b), max(a, b))]:
                if done[j]: continue
                q = topo.polys[j]; same = any(q[m][0] == a and q[(m + 1) % len(q)][0] == b for m in range(len(q)))
                if same: topo.polys[j] = q[::-1]; flipped += 1
                done[j] = True; todo.append(j)
    return flipped, int((~done).sum())


def anus(topo, A, axis, zid, report):
    """cut the anal opening at A (on the skin), its margin puckered; axis: up the canal. -> the loop where the canal starts.
    The margin is a loop on the skin; inside it the skin turns in, in rings, to a near-closed opening, its radial folds
    (corrugator cutis ani) deepening towards the middle as smooth waves, then mucosa. Each skin polygon takes its
    texture coordinates from one island of the photograph (it is cut down the midline behind: see Photo)."""
    axis = np.asarray(axis, float) / np.linalg.norm(axis)
    k = ANUS_POINTS_DRAWN
    n_f = PUCKER_DRAWN[0]
    ang = 2 * np.pi * np.arange(k) / k
    lip = ring_around(A, axis, ANUS_MARGIN_DRAWN, k, ref=(1.0, 0, 0))
    hy = topo.height(lip[:, 0], lip[:, 2])
    lip[:, 1] = np.where(np.isnan(hy), lip[:, 1], hy)
    photo = Photo(topo)
    luv0 = topo.addt(photo.uv(lip, photo.island_at(lip.mean(0))))
    loop, _ = topo.cut(lambda q: np.hypot(q[0] - A[0], q[2] - A[2]) < ANUS_MARGIN_DRAWN + 0.0016, A, 0.02)
    topo.smooth_loop(loop, 3)
    first = len(topo.polys)
    lid = topo.addv(lip)
    L = [x for x, _, _ in loop]; LT = [t for _, t, _ in loop]
    P = topo.V[L] - A; turn = np.cross(P[:-1], P[1:]).sum(0) @ axis
    Q = lip - A; turn2 = np.cross(Q[:-1], Q[1:]).sum(0) @ axis
    rev = np.sign(turn) != np.sign(turn2)
    order = np.arange(k)[::-1] if rev else np.arange(k)
    lid = lid[order]; where = {}
    topo.drawn = np.r_[getattr(topo, 'drawn', np.zeros(0, int)), lid]
    topo.strip(L, list(lid), zid, LT, [luv0[i] for i in order], angle=own_angle(axis))
    # the rings inside the margin: (radius, depth along the canal, fold amplitude), the folds as cos waves round the ring
    prev = lid
    for r_, deep, amp in ANUS_RINGS_DRAWN:
        # (each ring is the margin drawn in towards the middle, so it keeps the slope of the skin there, then sunk)
        q = A + (lip - A) * (r_ / ANUS_MARGIN_DRAWN) + axis * (deep + amp * np.cos(n_f * ang))[:, None]
        q = q[order]
        nid = topo.addv(q)
        for v, i in zip(nid, order): where[v] = lip[i]          # (the skin turning in shows the photograph of the margin)
        topo.strip(list(prev), list(nid), zid, [luv0[i] for i in order], [luv0[i] for i in order], angle=own_angle(axis))
        prev = nid
        topo.drawn = np.r_[getattr(topo, 'drawn', np.zeros(0, int)), nid]       # (the drawn rings of the margin: fair_vulva keeps them)
    photo.mend(first, where)                                         # each polygon from one island of the photograph
    flipped, loose = propagate(topo, first)
    # the opening: mucosa from the last ring of skin to a near-closed loop, then the canal
    mid_ = topo.addv(ring_around(A + axis * ANUS_OPEN_DEPTH_DRAWN, axis, ANUS_OPEN_DRAWN * (1 + 0.25 * np.cos(n_f * ang)), k, ref=(1.0, 0, 0))[order])
    topo.strip(list(prev), list(mid_), zid)
    tri = topo.extra[zid][-1]; q = topo.V[tri]; n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    if (np.einsum('ij,ij->i', n, (A + axis * 0.005) - q.mean(1)) < 0).mean() > 0.5: topo.extra[zid][-1] = tri[:, ::-1]   # facing into the opening
    topo.cap(list(mid_), A + axis * (ANUS_OPEN_DEPTH_DRAWN + 0.001), zid, flip=False)
    tri = topo.extra[zid][-1]; q = topo.V[tri]; n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    if (n @ -axis < 0).mean() > 0.5: topo.extra[zid][-1] = tri[:, ::-1]
    report('  anus: margin %.0f mm across, %d radial folds as smooth waves on %d points a ring, %d rings of skin turning in, opening %.0f mm (drawn), %d points on the cut' % (ANUS_MARGIN_DRAWN * 2000, n_f, k, len(ANUS_RINGS_DRAWN), ANUS_OPEN_DRAWN * 2000, len(L)))
    return topo.V[mid_].copy()


def _fine_graph(topo):
    fine_v = np.zeros(len(topo.V), bool)
    for p, f in zip(topo.polys, topo.fine):
        if f: fine_v[[c[0] for c in p]] = True
    e = np.array([(p[k][0], p[(k + 1) % len(p)][0]) for p, f in zip(topo.polys, topo.fine) if f for k in range(len(p))])
    return fine_v, np.unique(np.sort(e, 1), axis=0)


def lift_floor(topo, vh_height, zA, z_pc, z_ac, report):
    """female: lift the floor of the perineum to the Visible Human Female's own skin (her organs are where they are).

    The lift is one smooth field over the ground plan, L(x, z): how far her scanned skin lies above MakeHuman's floor
    (the first skin met going up from below, on the fine grid), inside the arch between the thighs and fading out in
    front of the vulva and towards the anus (masks drawn), smoothed (LIFT_SMOOTH_DRAWN). Every point of the fine grid
    is moved up by L at its own (x, z): a shear of space, which cannot fold a surface. (Before, each point was lifted to
    her skin from its own height, so all the skin under hers at one (x, z), the walls of the thighs and of the mons
    with the floor, was pressed onto one height: that folded the grid in rows, the steps along the labia majora and
    over the mons, and relaxing the lift afterwards could not undo it.)"""
    from scipy.ndimage import gaussian_filter
    from scipy.interpolate import RegularGridInterpolator
    hops = topo.hops_from_coarse()
    fine_v, edges = _fine_graph(topo)
    P = topo.V[fine_v]
    st = LIFT_GRID_DRAWN
    gx = np.arange(P[:, 0].min() - 2 * st, P[:, 0].max() + 2 * st, st); gz = np.arange(P[:, 2].min() - 2 * st, P[:, 2].max() + 2 * st, st)
    X, Z = np.meshgrid(gx, gz, indexing='ij')
    vh = vh_height(X.ravel(), Z.ravel()).reshape(X.shape)
    mh = topo.height(X.ravel(), Z.ravel()).reshape(X.shape)
    raw = np.maximum(np.nan_to_num(vh - mh, nan=0.0), 0)
    raw *= 1 - smooth(*LIFT_SIDE_DRAWN, np.abs(X))                          # the arch between the thighs, not the thighs
    raw *= smooth(-0.13, zA - 0.005, Z) * (1 - smooth(z_ac + LIFT_FRONT_DRAWN[0], z_ac + LIFT_FRONT_DRAWN[1], Z))
    L = gaussian_filter(raw, LIFT_SMOOTH_DRAWN / st, mode='nearest')
    at = RegularGridInterpolator((gx, gz), L, bounds_error=False, fill_value=0.0)
    w = smooth(0, REFINE, hops)                                             # nothing moves where the fine grid meets the coarse mesh
    lift = at(topo.V[:, [0, 2]]) * w * fine_v
    topo.V[:, 1] += lift
    floor = (raw > 0.001)
    off = np.abs(L - raw)[floor]
    report('  floor of the perineum lifted to the Visible Human Female\'s skin: by up to %.0f mm (median %.0f mm where lifted); the smoothed lift is %.1f mm off the measured one at the median, %.1f mm at the 95th percentile' % (
        lift.max() * 1000, np.median(lift[lift > 0.001]) * 1000, np.median(off) * 1000, np.percentile(off, 95) * 1000))


def taper(e, p):
    """how the cleft's sizes narrow towards the commissures: e ** p (e: the half-ellipse of the cleft, 1 in the middle,
    0 at its ends), and over the last of it (e < END_TAPER_DRAWN, the last 8 mm or so at either end) a smooth run-out to
    nothing. With e ** p alone (p < 1) the profiles stayed nearly full width to within a millimetre of each end: the
    labia majora ended in a flat cap, a shelf across the cleft, in front and behind."""
    e = np.asarray(e, float); return e ** p * smooth(0, END_TAPER_DRAWN, e)


def _bezier(P0, P1, P2, P3, t):
    t = np.asarray(t, float)[:, None, None]
    return (1 - t) ** 3 * P0 + 3 * (1 - t) ** 2 * t * P1 + 3 * (1 - t) * t * t * P2 + t ** 3 * P3


def _arc(pts):
    """cumulative length along each column of points (n, K, 2)"""
    d = np.linalg.norm(np.diff(pts, axis=0), axis=2)
    return np.concatenate([np.zeros((1, pts.shape[1])), np.cumsum(d, 0)])


def vulva(topo, LM, vag, report):
    """female: the pudendal cleft between the labia majora, down to the floor of the vestibule, with the vaginal and
    urethral openings in it. LM: landmarks of the in-house parts; vag: the scanned vagina's vertices.

    Each cross-section of the cleft (one per station along it, both sides) is one smooth curve: from the fold beside
    the thigh (`out`, on the skin) round the convex labium majus to its lip, up its medial face to the interlabial
    sulcus, then across the floor of the vestibule, recessed in the middle, to the midline. Skin as far as the base of
    the labia minora (Hart's line); mucosa inside it. The opening of the vagina has a low rim (the hymen or its
    remnants), the urethral opening a slight mound. The skin takes its photograph from the skin it replaces, unrolled
    along the curve, from one island of the photograph per polygon."""
    glans, v0, ure = LM['glans'], LM['v0'], LM['ure']
    vag_low = vag[:, 1].min()
    z_pc = LM['lab_back'][2] - COMMISSURE_DRAWN[0]; z_ac = glans[2] + COMMISSURE_DRAWN[1]
    L = z_ac - z_pc; zc = (z_ac + z_pc) / 2
    K = 96                                                                    # points round the cleft (even)
    phi = 2 * np.pi * np.arange(K) / K                                         # 0 at the back, pi at the front
    # stations evenly along the cleft (they were at even angles round an ellipse, crowded at the ends, where the
    # profiles now run out smoothly: taper)
    sfrac = 1 - np.abs(1 - phi / np.pi)                                        # 0 at the back, 1 at the front, both sides
    zz = z_pc + L * (STATION_EVEN_DRAWN * sfrac + (1 - STATION_EVEN_DRAWN) * (1 - np.cos(np.pi * sfrac)) / 2)
    side = np.sin(phi)                                                         # + left, - right
    sg = np.where(side >= 0, 1.0, -1.0)
    ends = np.sqrt(np.clip(1 - ((zz - zc) / (L / 2)) ** 2, 0, 1))
    g = CLEFT_OPEN_DRAWN * taper(ends, 0.7)                                        # half the gap at the lips
    W = LABIUM_MAJUS_DRAWN[0] * taper(ends, 0.5)                                   # lip to the fold beside the thigh
    a = CLEFT_FLOOR_DRAWN * taper(ends, 0.5)                                       # half the floor, sulcus to sulcus
    h = VESTIBULE_DRAWN[0] * taper(ends, 0.5)                                      # half the vestibule proper (Hart's line)
    # the floor of the vestibule at its edges (the sulci), back to front, through the landmarks
    zs = [z_pc, LM['lab_back'][2], v0[2], ure[2], glans[2], z_ac]
    hl = topo.height(np.zeros(2), np.array([z_pc, z_ac]))
    ys = [hl[0], vag_low - 0.0045, vag_low - 0.0015, ure[1] - 0.001, glans[1] + GLANS_SHOWS_DRAWN, hl[1]]
    yF = PchipInterpolator(zs, ys)
    vo_x, vo_z = VAGINAL_ORIFICE_DRAWN

    def floor_y(x, z):
        """the floor of the vestibule: recessed in the middle, the rim of the vaginal opening and the mound of the
        urethral opening standing out of it (out of the body is down, -y)"""
        x, z = np.asarray(x, float), np.asarray(z, float)
        e = np.sqrt(np.clip(1 - ((z - zc) / (L / 2)) ** 2, 0, 1)); aa = np.maximum(CLEFT_FLOOR_DRAWN * taper(e, 0.5), 1e-6)
        y = yF(z) + VESTIBULE_DRAWN[1] * e * np.clip(1 - (x / aa) ** 2, 0, 1)
        r_el = np.sqrt((x / vo_x) ** 2 + ((z - v0[2]) / vo_z) ** 2)            # 1 on the edge of the vaginal opening
        y -= HYMENAL_RING_DRAWN[0] * np.exp(-(((r_el - 1) * min(vo_x, vo_z) - HYMENAL_RING_DRAWN[1] * 0.5) / (HYMENAL_RING_DRAWN[1] * 0.6)) ** 2)
        y -= URETHRAL_PAPILLA_DRAWN[0] * np.exp(-((x - ure[0]) ** 2 + (z - ure[2]) ** 2) / URETHRAL_PAPILLA_DRAWN[1] ** 2)
        return y

    mid_y = topo.height(np.zeros(K), zz)                                       # the top of the closed cleft (the skin as it was)
    out = np.stack([sg * (g + W), np.zeros(K), zz], 1)
    out[:, 1] = topo.height(out[:, 0], out[:, 2]); assert not np.isnan(out[:, 1]).any(), 'the labia majora are off the skin'
    height0, photo = topo.height_now(), Photo(topo)                            # (the skin and its photograph before the cut)
    margin = 0.0010

    zo = zz[:K // 2 + 1]
    out_y = {1.0: out[:K // 2 + 1, 1], -1.0: out[np.r_[0, K - 1:K // 2 - 1:-1], 1]}

    def inside(q):
        """everything out to the loop `out`. Beside the cleft the skin rises almost straight up into the arch between
        the thighs, so a cut at one width meandered up and down that wall and left tongues of it (each a step along
        the labium majus): the cut leans out (CUT_LEAN_DRAWN, width per height) above the height of `out` on its
        side, and in below it, so it crosses the wall once, along it."""
        if q[2] < z_pc - margin or q[2] > z_ac + margin: return False
        e = np.sqrt(max(0.0, 1 - ((q[2] - zc) / (L / 2 + margin)) ** 2))
        lean = CUT_LEAN_DRAWN * (q[1] - np.interp(q[2], zo, out_y[1.0 if q[0] >= 0 else -1.0]))
        return abs(q[0]) < CLEFT_OPEN_DRAWN * taper(e, 0.7) + LABIUM_MAJUS_DRAWN[0] * taper(e, 0.5) - margin + lean
    loop, lost = topo.cut(inside, np.array([0, np.nanmean(mid_y), zc]), 0.1, regular=True)
    topo.smooth_loop(loop)
    # the fold beside the thigh starts where the cut left the skin: in each station's plane, the crossing of the cut's
    # loop on that side nearest the planned point, then a little in towards the lip (so the strip that joins them
    # does not fold over itself where the cut follows the grid in steps)
    LP = topo.V[[x for x, _, _ in loop]]; LQ = np.roll(LP, -1, 0)
    for i in range(K):
        if ends[i] < 0.05: continue
        t_ = (zz[i] - LP[:, 2]) / np.where(np.abs(LQ[:, 2] - LP[:, 2]) < 1e-12, np.nan, LQ[:, 2] - LP[:, 2])
        ok = (t_ >= 0) & (t_ <= 1)
        if not ok.any(): continue
        X = LP[ok] + (LQ[ok] - LP[ok]) * t_[ok, None]
        X = X[X[:, 0] * sg[i] > 0]
        if not len(X): continue
        out[i] = X[np.argmin(np.linalg.norm(X - out[i], axis=1))]
    # the crossings follow the cut's steps along the grid: station to station they jump, and the labium majus built
    # on them showed those jumps as steps along its side. They are smoothed along each side (the ends held).
    for side in (np.arange(1, K // 2), np.arange(K // 2 + 1, K)):
        q = out[side, :2].copy()
        for _ in range(OUT_SMOOTH_DRAWN):
            q[1:-1] = 0.5 * q[1:-1] + 0.25 * (q[:-2] + q[2:])
        out[side, :2] = q
    yS = yF(zz)
    lip_y = np.minimum(yS - CLEFT_DEPTH_DRAWN * taper(ends, 1.2), mid_y)            # the lips: this far below the floor's edge
    lip_y = np.where(ends > 0, lip_y, mid_y)
    Lp0 = np.stack([sg * g, lip_y], 1)
    out[:, :2] = out[:, :2] + (Lp0 - out[:, :2]) * (OUT_IN_DRAWN * ends)[:, None]
    # ---- the profile, in (x, y) per station: band (out -> lip), wall (lip -> sulcus), sulcus skin (sulcus -> Hart)
    O = np.stack([out[:, 0], out[:, 1]], 1); Lp = Lp0; S = np.stack([sg * a, yS], 1)
    c = Lp - O
    n = np.stack([c[:, 1], -c[:, 0]], 1); n *= np.where(n[:, 1:2] > 0, -1.0, 1.0)   # across the chord, out of the body (down)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    bulge = LABIUM_MAJUS_DRAWN[1] * ends / 0.75                                # (a cubic's middle stands 0.75 of its controls' offset)
    P1 = O + c / 3 + n * bulge[:, None]; P2 = O + 2 * c / 3 + n * bulge[:, None]
    NB, NW, NS = PROFILE_RINGS_DRAWN
    band = _bezier(O, P1, P2, Lp, np.linspace(0, 1, NB + 1))                    # (NB+1, K, 2)
    tan = Lp - P2; tan /= np.maximum(np.linalg.norm(tan, axis=1, keepdims=True), 1e-9)
    reach = np.minimum(np.abs(yS - lip_y) * 0.3, np.maximum(g * 0.35, 1e-6))
    Q1 = Lp + tan * reach[:, None]                                             # the lip rounds over (its tangent carries on)
    Q2 = S - np.stack([np.zeros(K), (yS - lip_y) * 0.35], 1)                    # and the medial face runs up into the sulcus
    wall = _bezier(Lp, Q1, Q2, S, np.linspace(0, 1, NW + 1))[1:]
    sx = S[:, 0] + (sg * h - S[:, 0]) * np.linspace(0, 1, NS + 1)[1:, None]
    sul = np.stack([sx, np.stack([floor_y(sx[j], zz) for j in range(NS)])], 2)
    prof = np.concatenate([band, wall, sul])                                   # (rings, K, 2)
    # the turns of the profile at the interlabial sulcus (from the medial face of the labium majus to the floor) and
    # at the lip are rounded a little (PROFILE_ROUND_DRAWN rounds of 1-2-1 along it; its two ends held): each was
    # a corner between one ring and the next
    for _ in range(PROFILE_ROUND_DRAWN):
        prof[1:-1] = 0.5 * prof[1:-1] + 0.25 * (prof[:-2] + prof[2:])
    kinds = ['band'] * (NB + 1) + ['wall'] * NW + ['sulcus'] * NS
    rings = [np.stack([p[:, 0], p[:, 1], zz], 1) for p in prof]
    # the photograph: each point shows the skin it replaces, unrolled along the curve from `out` (0) to Hart's line
    arc = _arc(prof); frac = arc / np.maximum(arc[-1], 1e-9)
    ux = (sg * (g + W))[None] * (1 - frac)
    unrolled = [np.stack([ux[j], height0(ux[j], zz), zz], 1) for j in range(len(prof))]
    for u_ in unrolled: u_[:, 1] = np.where(np.isnan(u_[:, 1]), mid_y, u_[:, 1])
    first = len(topo.polys)
    ids = [topo.addv(r) for r in rings]
    tids = [topo.addt(np.zeros((K, 2))) for _ in rings]                        # (set below, per island)
    where = {int(v): u_[i] for r_, u_ in zip(ids, unrolled) for i, v in enumerate(r_)}
    L_ = [x for x, _, _ in loop]; LT = [t for _, t, _ in loop]
    P = topo.V[L_]; turn = np.cross(P[:-1] - P.mean(0), P[1:] - P.mean(0)).sum(0)[1]
    Q = out; turn2 = np.cross(Q[:-1] - Q.mean(0), Q[1:] - Q.mean(0)).sum(0)[1]
    order = np.arange(K) if np.sign(turn) == np.sign(turn2) else np.arange(K)[::-1]
    topo.strip(L_, list(ids[0][order]), 'lip', LT, list(tids[0][order]), angle=lambda P: np.arctan2((P[:, 2] - zc) / (L / 2), P[:, 0] / CLEFT_OPEN_DRAWN))
    H = len(rings) - 1
    for k_ in range(H):
        for i in range(K):
            j = (i + 1) % K
            topo.polys.append([(ids[k_][i], tids[k_][i]), (ids[k_][j], tids[k_][j]), (ids[k_ + 1][j], tids[k_ + 1][j]), (ids[k_ + 1][i], tids[k_ + 1][i])])
            topo.region.append(kinds[k_ + 1]); topo.fine = np.append(topo.fine, True)
    # the floor of the vestibule proper: across from Hart's line on the left to the right, recessed in the middle
    C = 10
    top, ttop = ids[H], tids[H]
    left = [i for i in range(1, K // 2)]; right = [K - i for i in range(1, K // 2)]
    cols, cuv = [], []
    for li, ri in zip(left, right):
        pl, pr = topo.V[top[li]], topo.V[top[ri]]
        inner = np.array([pl + (pr - pl) * c_ / C for c_ in range(1, C)]); inner[:, 1] = floor_y(inner[:, 0], inner[:, 2])
        cols.append([top[li]] + list(topo.addv(inner)) + [top[ri]]); cuv.append([ttop[li]] + list(topo.addt(np.zeros((C - 1, 2)))) + [ttop[ri]])
    for r in range(len(cols) - 1):
        for c_ in range(C):
            topo.polys.append([(cols[r][c_], cuv[r][c_]), (cols[r][c_ + 1], cuv[r][c_ + 1]), (cols[r + 1][c_ + 1], cuv[r + 1][c_ + 1]), (cols[r + 1][c_], cuv[r + 1][c_])])
            topo.region.append('floor'); topo.fine = np.append(topo.fine, True)
    for end, row in ((0, cols[0]), (K // 2, cols[-1])):                        # the two ends: a fan from the end point of the loop
        e = (top[end], ttop[end]); rr = list(zip(row, cuv[0] if end == 0 else cuv[-1]))
        for c_ in range(C):
            topo.polys.append([e, rr[c_ + 1], rr[c_]] if end == 0 else [e, rr[c_], rr[c_ + 1]]); topo.region.append('floor'); topo.fine = np.append(topo.fine, True)
    flipped, loose = propagate(topo, first); assert loose == 0, f'{loose} polygons of the cleft are not joined to the skin'
    photo.mend(first, where, skip=('floor',))
    # the strip from the cut to `out` keeps the photograph of the skin it lies on
    i_v0 = int(np.argmin(np.abs(zz[:K // 2 + 1] - v0[2])))
    report('  pudendal cleft: %.0f mm long (commissure to commissure), lips %.0f mm apart (drawn), each labium majus %.0f mm from lip to fold, rounded %.0f mm proud of its chord, floor %.0f mm wide sulcus to sulcus, vestibule proper %.0f mm wide and recessed %.1f mm, %.0f mm deep at the vaginal opening' % (
        L * 1000, CLEFT_OPEN_DRAWN * 2000, LABIUM_MAJUS_DRAWN[0] * 1000, LABIUM_MAJUS_DRAWN[1] * 1000, CLEFT_FLOOR_DRAWN * 2000, VESTIBULE_DRAWN[0] * 2000, VESTIBULE_DRAWN[1] * 1000, (yF(v0[2]) - lip_y[i_v0]) * 1000))
    return dict(z_pc=z_pc, z_ac=z_ac, yF=yF, floor_y=floor_y, a=lambda z: CLEFT_FLOOR_DRAWN * taper(np.sqrt(np.clip(1 - ((z - zc) / (L / 2)) ** 2, 0, 1)), 0.5),
                hart=lambda z: VESTIBULE_DRAWN[0] * taper(np.sqrt(np.clip(1 - ((z - zc) / (L / 2)) ** 2, 0, 1)), 0.5), lip_y=lambda z: np.interp(z, zz[:K // 2 + 1], lip_y[:K // 2 + 1]))


def orifice(topo, centre, half, zid, target, cap_at, report, name, beyond=None):
    """an opening in the floor of the vestibule (an ellipse, half = (x, z) half-axes) joined by a short mucosal funnel to
    the loop `target` (on the canal it opens into), closed beyond it at cap_at. beyond: (direction, length, end
    radius): the lining goes on that far into the canal, narrowing, before it is closed (so the opening reads as one)"""
    ex, ez = half
    floor = np.array([r == 'floor' for r in topo.region])
    loop, _ = topo.cut(lambda q: ((q[0] - centre[0]) / ex) ** 2 + ((q[2] - centre[2]) / ez) ** 2 < 1 and abs(q[1] - centre[1]) < 0.01, centre, max(ex, ez) * 2.5)
    L = [x for x, _, _ in loop]
    # the rim laid on the ellipse (the cut follows the grid in steps)
    d = topo.V[L][:, [0, 2]] - centre[[0, 2]]; th = np.arctan2(d[:, 1], d[:, 0])
    r = 1 / np.sqrt((np.cos(th) / ex) ** 2 + (np.sin(th) / ez) ** 2)
    topo.V[L, 0] = centre[0] + np.cos(th) * r; topo.V[L, 2] = centre[2] + np.sin(th) * r
    P = topo.V[L]; turn = np.cross(P[:-1] - P.mean(0), P[1:] - P.mean(0)).sum(0)[1]
    T = np.asarray(target); turn2 = np.cross(T[:-1] - T.mean(0), T[1:] - T.mean(0)).sum(0)[1]
    if np.sign(turn) != np.sign(turn2): T = T[::-1]
    tid = topo.addv(T)
    topo.strip(L, list(tid), zid, angle=own_angle(np.asarray(target).mean(0) - topo.V[L].mean(0)))
    tri = topo.extra[zid][-1]; q = topo.V[tri]; n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    axis = T.mean(0) - P.mean(0); axis /= np.linalg.norm(axis)
    if (np.einsum('ij,ij->i', n, (P.mean(0) + axis * 0.5 * np.linalg.norm(T.mean(0) - P.mean(0))) - q.mean(1)) < 0).mean() > 0.5: topo.extra[zid][-1] = tri[:, ::-1]
    if beyond is not None:
        d, length, r_end = beyond; d = np.asarray(d, float) / np.linalg.norm(d); c0 = T.mean(0); prev = tid
        for j in range(1, 5):
            f = j / 4; ring_ = c0 + d * length * f + (T - c0) * (1 - f + f * r_end / np.linalg.norm(T - c0, axis=1).mean())
            nid = topo.addv(ring_); topo.strip(list(prev), list(nid), zid)
            tri = topo.extra[zid][-1]; q = topo.V[tri]; n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
            if (np.einsum('ij,ij->i', n, (c0 + d * length * f) - q.mean(1)) < 0).mean() > 0.5: topo.extra[zid][-1] = tri[:, ::-1]
            prev = nid
        tid, cap_at = prev, c0 + d * (length + 0.0008)
    topo.cap(list(tid), cap_at, zid)
    tri = topo.extra[zid][-1]; q = topo.V[tri]; n = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    if (n @ -axis < 0).mean() > 0.5: topo.extra[zid][-1] = tri[:, ::-1]
    report('  %s: %.0f x %.0f mm in the floor, %d points on the cut, %.1f mm to the canal' % (name, ex * 2000, ez * 2000, len(L), np.linalg.norm(T.mean(0) - P.mean(0)) * 1000))


def fair_vulva(topo, kind, info, report):
    """female: the last pass over the skin of the vulva and the perineum round it, once everything is joined. The
    cleft's surfaces are built station by station and joined to the grid by a band of triangles from the cut, and
    what is left of the creases of the base mesh runs into them; here the skin is made the smoothest surface (`fair`)
    that keeps close to what was built: closely on the labia's medial faces and the skin of the sulci (their drawn
    profile: FAIR_KEEP_DRAWN[0]), less on the convex faces of the labia majora (FAIR_KEEP_DRAWN[1]), least on the band
    from the cut and the grid (FAIR_KEEP_DRAWN[2]). Held: the coarse mesh and the ring of the grid next to it, the
    drawn margin of the anus and its folds, and every point the mucosa uses (the floor of the vestibule, the openings), so the seams stay closed and
    the skin still meets its neighbours with its slope. -> how far the points moved"""
    hops = topo.hops_from_coarse(); fine_v, _ = _fine_graph(topo)
    held = np.zeros(len(topo.V), bool); keepw = np.zeros(len(topo.V))
    for p, r, k, f in zip(topo.polys, topo.region, kind, topo.fine):
        ids = [c[0] for c in p]
        if r in ('vestibule-of-vagina', 'prepuce-of-clitoris') or not f: held[ids] = True; continue
        wk = FAIR_KEEP_DRAWN[0] if k == 'wall' else FAIR_KEEP_DRAWN[1] if k in ('band', 'sulcus') else FAIR_KEEP_DRAWN[2]
        keepw[ids] = np.maximum(keepw[ids], wk)
    for fs in topo.extra.values():
        for f_ in fs: held[np.asarray(f_).ravel()] = True
    held[getattr(topo, 'drawn', np.zeros(0, int))] = True                   # the margin of the anus and its folds, as drawn
    # towards the commissures every profile shrinks to nothing within a few stations: there the drawn profile is
    # kept less (FAIR_ENDS_DRAWN, as a share of the cleft's half-length), so the labia majora meet in front and behind
    # in a rounded end, not a cap
    zc, hl = (info['z_pc'] + info['z_ac']) / 2, (info['z_ac'] - info['z_pc']) / 2
    endw = smooth(0, FAIR_ENDS_DRAWN, 1 - np.abs(topo.V[:, 2] - zc) / hl)
    keepw = np.where(keepw > FAIR_KEEP_DRAWN[2], FAIR_KEEP_DRAWN[2] + (keepw - FAIR_KEEP_DRAWN[2]) * endw, keepw)
    free = fine_v & ~held & (hops > 1)
    before = topo.V.copy(); E = topo.edges()
    tri = topo.tris(); w = np.where(free, keepw, 0.0)
    for k in range(FAIR_UNFOLD_ROUNDS):
        topo.V = fair(before, E, free, w=w, x0=before)
        # where a triangle is still turned against its corners' normals (a fold the fit holds on to), the fit is let
        # go there and a ring round it, and the pass is made again
        fn = np.cross(topo.V[tri[:, 1]] - topo.V[tri[:, 0]], topo.V[tri[:, 2]] - topo.V[tri[:, 0]])
        N = np.zeros_like(topo.V)
        for j in range(3): np.add.at(N, tri[:, j], fn)
        bad = (np.einsum('ij,ikj->ik', fn, N[tri]).min(1) < 0) & free[tri].any(1)
        loose = np.zeros(len(topo.V), bool); loose[tri[bad].ravel()] = True; loose &= free
        if not loose.any(): break
        for _ in range(2): loose[E[loose[E[:, 0]], 1]] = True; loose[E[loose[E[:, 1]], 0]] = True
        w = np.where(loose, 0.0, w)
    folds = int(bad.sum())
    mv = np.linalg.norm(topo.V - before, axis=1)[free]
    report('  the skin of the vulva and round it smoothed as one surface: %d points, moved by %.1f mm at the median, %.1f mm at the 95th percentile; %d triangles still turned against their neighbours (%d passes)' % (free.sum(), np.median(mv) * 1000, np.percentile(mv, 95) * 1000, folds, k + 1))
    return mv


def _wind(r, axis):
    c = r.mean(0); return np.sign(np.cross(r - c, np.roll(r, -1, axis=0) - c).sum(0) @ axis)


def _vh_height(vh):
    """the Visible Human Female's own skin between the legs, in our space: its height (y) at (x, z), from below"""
    v, f = vh.get(['VH_F_skin'])
    c = v[f].mean(1); f = f[(np.abs(c[:, 0]) < 0.08) & (c[:, 1] > 0.55) & (c[:, 1] < 0.9) & (np.abs(c[:, 2]) < 0.2)]
    used = np.unique(f); remap = -np.ones(len(v), int); remap[used] = np.arange(len(used))
    m = trimesh.Trimesh(v[used], remap[f], process=False)

    def h(x, z):
        o = np.stack([x, np.full(len(x), 0.4), z], 1)
        loc, ri, _ = m.ray.intersects_location(o, np.tile([0, 1.0, 0], (len(o), 1)), multiple_hits=True)
        out = np.full(len(o), np.nan)
        for r in np.unique(ri): out[r] = loc[ri == r, 1].min()
        return out
    return h


def female(polys, V, VT, region0, thick, vh, LM, urethra, report=print):
    """the female's skin between the legs: lifted to her scanned skin, with the anus and the vulva. -> (topo, the anal
    canal (v, f), numbers for the report)"""
    t = Topo(polys, V, VT, region0, thick)
    c = t.centroids()
    pick = np.nonzero((np.abs(c[:, 0]) < 0.03) & (c[:, 1] > 0.6) & (c[:, 1] < 0.765) & (c[:, 2] > -0.135) & (c[:, 2] < 0.07))[0]
    report('  perineum: %d quads of the skin made fine (%d x %d), %d neighbours take the new points' % (len(pick), REFINE, REFINE, t.refine(pick, REFINE)))
    rect = vh.get(['VH_F_rectum'])[0]; vag = vh.get(['VH_F_vagina'])[0]
    rb = rect[rect[:, 1] < rect[:, 1].min() + 0.004].mean(0)                 # the lowest point of the scanned rectum
    zA = rb[2] - ANORECTAL_BACK_DRAWN
    lift_floor(t, _vh_height(vh), zA, LM['lab_back'][2] - COMMISSURE_DRAWN[0], LM['glans'][2] + COMMISSURE_DRAWN[1], report)
    mv = t.fair_grid(GRID_FAIR_DRAWN)
    report('  the fine grid smoothed (thin-plate, held at the coarse mesh): points moved by %.1f mm at the median, %.1f mm at the 95th percentile' % (np.median(mv) * 1000, np.percentile(mv, 95) * 1000))
    s0 = t.stretch(); n_ = t.relax_uv(); s1 = t.stretch()
    report('  the photograph spread evenly over the fine grid (%d coordinates moved): mm of skin per texel, worst direction, 95th percentile %.1f -> %.1f; stretched more than 2:1 %.0f%% -> %.0f%% of triangles' % (n_, np.percentile(s0[:, 0], 95), np.percentile(s1[:, 0], 95), (s0[:, 0] > 2 * s0[:, 1]).mean() * 100, (s1[:, 0] > 2 * s1[:, 1]).mean() * 100))
    A = np.array([0.0, t.height(np.array([0.0]), np.array([zA]))[0], zA])
    top, top_c = section_ring(rect, rb[1] + 0.006, ANUS_POINTS_DRAWN)
    axis = top_c - A
    mouth = anus(t, A, axis, 'anus', report)
    if _wind(top, axis) != _wind(mouth, axis): top = top[::-1]
    path = np.array([mouth.mean(0) + (top_c - mouth.mean(0)) * s for s in np.linspace(0, 1, 12)])
    r_top = np.linalg.norm(top - top_c, axis=1).mean()
    cv, cf = canal(mouth, path, np.linspace(ANUS_OPEN_DRAWN, r_top, 12), top=top)
    report('  anal canal: %.0f mm from the anal verge to the scanned rectum (published: about %.0f mm in women)' % (np.linalg.norm(top_c - A) * 1000, ANAL_CANAL_F * 1000))
    # the vulva
    info = vulva(t, LM, vag, report)
    vag_low = vag[:, 1].min()
    vring, vc = section_ring(vag, vag_low + 0.003, 20)
    v0 = LM['v0']
    up_c = section_ring(vag, vag_low + 0.02, 20)[1]
    orifice(t, np.array([0.0, float(info['floor_y'](0.0, v0[2])), v0[2]]), VAGINAL_ORIFICE_DRAWN, 'vaginal-orifice', vring, None, report, 'vaginal opening', beyond=(up_c - vc, 0.014, 0.0015))
    uv_, _ = urethra
    ring = uv_[-12:-2]; prev = uv_[-22:-12].mean(0); tan = ring.mean(0) - prev; tan /= np.linalg.norm(tan)
    ure = LM['ure']
    orifice(t, np.array([ure[0], float(info['floor_y'](ure[0], ure[2])), ure[2]]), (URETHRAL_ORIFICE_DRAWN, URETHRAL_ORIFICE_DRAWN), 'external-urethral-orifice', ring, None, report, 'urethral opening', beyond=(-tan, 0.006, 0.0008))
    # the patches
    glans = LM['glans']; sym = LM['sym']
    c = t.centroids()
    kind_of = list(t.region)                                                # (what each polygon was built as, for fair_vulva)
    for i, r in enumerate(t.region):
        q = c[i]
        if r == 'floor': t.region[i] = 'prepuce-of-clitoris' if q[2] > glans[2] - 0.0045 else 'vestibule-of-vagina'
        elif r in ('wall', 'lip', 'band', 'sulcus'): t.region[i] = 'labium-majus-' + ('l' if q[0] > 0 else 'r')
        elif r == 'anus': pass
        elif t.fine[i] and np.hypot(q[0] - A[0], q[2] - A[2]) < 0.011: t.region[i] = 'anus'
        elif t.fine[i] and info['z_pc'] - 0.004 < q[2] < info['z_ac'] + 0.004 and abs(q[0]) < 0.017: t.region[i] = 'labium-majus-' + ('l' if q[0] > 0 else 'r')
        elif q[2] > info['z_ac'] - 0.002 and abs(q[0]) < 0.045 and q[1] < sym[1] + 0.045 and q[2] > sym[2] - 0.01 and t.region[i] in ('urogenital-region-l', 'urogenital-region-r', 'hypogastric-region-l', 'hypogastric-region-r', 'inguinal-region-l', 'inguinal-region-r'):
            t.region[i] = 'mons-pubis'
    mv = fair_vulva(t, kind_of, info, report)
    # the floor of the vestibule is mucosa (non-keratinised, moist), not skin, and so is the inner face of the prepuce
    # here: off the photograph
    keep = []
    for p, r, f in zip(t.polys, t.region, t.fine):
        if r in ('vestibule-of-vagina', 'prepuce-of-clitoris'):
            ids = [c_[0] for c_ in p]; t.extra.setdefault(r, []).append(np.array([ids[:3]] + ([[ids[0], ids[2], ids[3]]] if len(ids) == 4 else [])))
        else: keep.append((p, r, f))
    pc = np.array([0.0, float(info['lip_y'](info['z_pc'])), info['z_pc']])
    # (Lloyd et al. 2005 measured from the posterior fourchette to the anterior anal margin: other landmarks than these, so the
    # two are not compared here; on Lloyd's landmarks the built skin measures 31 mm against their 31, range 15-55: README)
    report('  perineum (posterior commissure to the centre of the anus): %.0f mm; not Lloyd\'s landmarks (fourchette to anterior anal margin)' % (np.linalg.norm(pc - A) * 1000))
    check(t, report, 'female skin')
    t.polys, t.region, t.fine = [k_[0] for k_ in keep], [k_[1] for k_ in keep], np.array([k_[2] for k_ in keep])
    return t, (cv, cf), dict(A=A, rb=rb, **info)


def male(polys, V, VT, region0, thick, sphincter, report=print):
    """the male's anus: below the centre of the atlas's external anal sphincter (sphincter: its box, app frame).
    -> (topo, the anal canal (v, f))"""
    t = Topo(polys, V, VT, region0, thick)
    S_c = (np.array(sphincter[0]) + np.array(sphincter[1])) / 2; S_c[0] = 0
    c = t.centroids()
    pick = np.nonzero((np.hypot(c[:, 0], c[:, 2] - S_c[2]) < 0.022) & (c[:, 1] < S_c[1]) & (c[:, 1] > S_c[1] - 0.1))[0]
    report('  perineum (male): %d quads of the skin made fine (%d x %d), %d neighbours take the new points' % (len(pick), REFINE_M, REFINE_M, t.refine(pick, REFINE_M)))
    A = np.array([0.0, t.height(np.array([0.0]), np.array([S_c[2]]))[0], S_c[2]])
    axis = S_c - A; axis /= np.linalg.norm(axis)
    mouth = anus(t, A, axis, 'anus', report)
    end = A + axis * ANAL_CANAL_M
    path = np.array([mouth.mean(0) + (end - mouth.mean(0)) * s for s in np.linspace(0, 1, 12)])
    cv, cf = canal(mouth, path, np.linspace(ANUS_OPEN_DRAWN, ANAL_LUMEN_TOP_DRAWN, 12))
    report('  anal canal (male, modelled): %.0f mm long, up through the centre of the external anal sphincter (whose lower edge is %.0f mm above the skin)' % (ANAL_CANAL_M * 1000, (sphincter[0][1] - A[1]) * 1000))
    c = t.centroids()
    for i, r in enumerate(t.region):
        if t.fine[i] and r != 'anus' and np.hypot(c[i][0] - A[0], c[i][2] - A[2]) < 0.011: t.region[i] = 'anus'
    check(t, report, 'male skin')
    return t, (cv, cf)


VULVA = ['Regions of perineum.g']
OWN_SKIN = ' Modelled, not scanned: drawn in-house on this body, its place set by the scanned organs under it.'
# the moist lining of the vestibule, the openings in it and the labia minora, a little redder than the app's general mucosa
# (which is drawn for the gut): drawn, linear RGB
VESTIBULE_COLOUR_DRAWN = [0.82, 0.34, 0.36]
MRI_NOTE = (' An open model of a living woman\'s pelvis made from MRI ("Pelvic Organs from MRI", audreybyrd, CC BY 4.0) was checked'
            ' first: its vulva is a smooth pad with three openings and no labia, so its surface is not used.')
PARTS = {   # zid: (name, side, tissue, parents, sex, text)
    'mons-pubis': ('Mons pubis', None, 'skin', VULVA, 'f', 'The rounded pad of fat over the pubic symphysis, in front of the vulva; after puberty it carries the pubic hair. Below, it divides into the two labia majora.'),
    'labium-majus-l': ('Labium majus', 'l', 'skin', VULVA, 'f', 'One of the two outer folds of the vulva: skin over fat, hair-bearing on its outer face, smooth on its inner face. They meet in front (anterior commissure) and behind (posterior commissure); the pudendal cleft between them leads to the vestibule, and the interlabial sulcus separates each from the labium minus. Drawn here a little parted, to show the vestibule; standing, they usually meet. It corresponds to the scrotum of the male; the round ligament of the uterus ends in it.'),
    'labium-majus-r': ('Labium majus', 'r', 'skin', VULVA, 'f', 'One of the two outer folds of the vulva: skin over fat, hair-bearing on its outer face, smooth on its inner face. They meet in front (anterior commissure) and behind (posterior commissure); the pudendal cleft between them leads to the vestibule, and the interlabial sulcus separates each from the labium minus. Drawn here a little parted, to show the vestibule; standing, they usually meet. It corresponds to the scrotum of the male; the round ligament of the uterus ends in it.'),
    'vestibule-of-vagina': ('Vestibule of vagina', None, 'mucosa', VULVA, 'f', 'The space between the labia minora into which the urethra (in front) and the vagina (behind) open; the greater vestibular glands open into it beside the vaginal orifice. Its lining is moist mucosa as far as Hart\'s line on the inner face of each labium minus, skin beyond it. Drawn here as a shallow recess, the urethral opening on a slight mound and the vaginal opening ringed by the low rim of the hymen or its remnants.'),
    'prepuce-of-clitoris': ('Prepuce of clitoris', None, 'mucosa', VULVA, 'f', 'The hood over the glans of the clitoris, formed where the labia minora meet in front of it; it corresponds to the foreskin of the penis.'),
    'vaginal-orifice': ('Vaginal orifice', None, 'mucosa', VULVA, 'f', 'The opening of the vagina into the back of the vestibule, behind the urethral opening. Its rim is the hymen or its remnants. Here it leads into the scanned vagina of the Visible Human Female; drawn a little open (in life its walls touch). Its size, 11 x 13 mm, is drawn; the opening in the MRI model checked measures about 11 x 14 mm.'),
    'external-urethral-orifice': ('External urethral orifice', None, 'mucosa', VULVA, 'f', 'The opening of the urethra in the vestibule, about 2.5 to 3 cm behind the clitoris (mean 28.5 mm, range 16 to 45; Lloyd et al. 2005) and just in front of the vaginal orifice, on a slight mound. The female urethra is short (about 4 cm), which is why bladder infections are commoner in women.'),
    'anus': ('Anus', None, 'skin', ['Regions of perineum.g'], None, 'The opening of the anal canal at the end of the digestive tract, in the anal region of the perineum. Closed at rest by the internal (smooth, involuntary) and external (skeletal, voluntary) anal sphincters; the skin around it is drawn into radial folds by the corrugator cutis ani. Drawn a little open here.'),
}
CANAL_TEXT = ('The last part of the digestive tract, about 4 cm long (4.4 cm on average in men, 4.0 cm in women; Nivatvongs et al. 1981), from the rectum through the pelvic floor to the anus. The internal anal sphincter (smooth muscle, involuntary) and the external anal sphincter (skeletal muscle, voluntary) close it; in the defecation reflex the internal one relaxes and the external one is opened at will. ')
CANAL_F = CANAL_TEXT + 'Modelled in-house: a tube from the skin to the scanned rectum, its length set by them.'
CANAL_M = CANAL_TEXT + 'Modelled in-house, 4.4 cm long (the published mean for men): it runs from the skin up through the atlas\'s external anal sphincter towards the rectum.'
