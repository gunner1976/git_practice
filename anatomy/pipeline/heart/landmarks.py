"""The internal landmarks of the heart's chambers, modelled in-house inside the scanned heart (build.py): the scanned
Visible Human heart has the walls of its four chambers, its septum between the ventricles, valves and papillary
muscles, but no mesh for the wall between the atria, the fossa ovalis, the crista terminalis, the pectinate muscles,
the valves of the inferior vena cava and the coronary sinus, the membranous septum, the septomarginal trabecula
(moderator band), the crista supraventricularis or the trabeculae carneae.

    cd ../../web
    node scripts/export-meshes.mjs heart <work>/heart.json <every structure in heart.glb>
    node scripts/export-meshes.mjs pericardium <work>/sac.json pericardium
    node scripts/export-meshes.mjs cardiovascular <work>/vessels.json ascending-aorta pulmonary-trunk superior-vena-cava \
         inferior-vena-cava-thoracic-part right-superior-pulmonary-vein right-inferior-pulmonary-vein left-superior-pulmonary-vein left-inferior-pulmonary-vein
    (names.json: {zid: {name, parents}} of heart.glb from the manifest)
    cd ../pipeline/heart && node --experimental-strip-types fields.ts <work>/heart.json <work>/names.json <work>/sac.json <work>/fields.json
    python3 landmarks.py <work> [--install]
    cd ../../web && node scripts/optimize.mjs heart_landmarks && rm public/assets/heart_landmarks.glb

How each is placed (all in the app's frame, metres; every size is a constant below with its source, or ends in _DRAWN):
  * Each scanned chamber is a closed wall: an inner surface (the endocardium, facing the cavity) and an outer one. Its
    faces are told apart by casting a ray from each along its normal: an inner face sees the far wall of its cavity.
  * Interatrial septum: where the right atrium's wall and the left atrium's lie back to back (their outer surfaces
    within SEPT_GAP_MAX_DRAWN), the tissue from the one cavity to the other, its faces kept just inside the two
    scanned walls. The fossa ovalis is a hole through it to a thin floor on its left side; the limbus is a ridge round
    the hole on the right atrial face, missing below (Gray's).
  * Crista terminalis: a ridge on the inner surface of the right atrium's free wall, from in front of the opening of
    the superior vena cava to in front of that of the inferior vena cava (Gray's: the terminal sulcus runs between the
    same two points outside), along the shortest way over the wall through its most lateral point.
  * Pectinate muscles: parallel ridges from the crista forwards over the free wall and into the auricle, stopping
    short of the tricuspid ring (the smooth vestibule); in the left atrium, a few in the auricle only (Gray's).
  * Coronary sinus opening, Thebesian and Eustachian valves: a ring where the coronary sinus reaches the right atrium,
    and two crescentic folds, one on its rim and one on the front rim of the opening of the inferior vena cava, at the
    measured sizes.
  * Membranous septum: a thin plate from the crest of the scanned muscular septum up to the aortic valve's ring, above
    the bundle of His (which "passes forward in the lower part of the membranous septum": Gray's).
  * Septomarginal trabecula: a ridge down the right face of the septum and then the free moderator band across the
    cavity to the anterior papillary muscle, along the right bundle branch that build.py already lays across it.
  * Crista supraventricularis: a ridge over the inner surface of the right ventricle along the line halfway between
    the tricuspid and pulmonary valves: the boundary between the inflow and the outflow (conus).
  * Trabeculae carneae: ridges over the lower two thirds of both ventricles' inner surfaces, never on the conus.
  * The beat: the heartbeat moves every vertex of the heart by its two fields (heartbeat.ts), these parts included (they
    are heart, ligament or vein tissue, which its fields move). `check()` moves them and the scanned walls with the
    app's own fields (fields.ts) at every moment of every state, and measures how close each part comes to crossing the
    wall it must stay behind. `jacobian()` measures whether the beat's map folds space (its least Jacobian determinant)
    over each part, over the scanned heart's own meshes and over the stubs of its vessels.
"""
import json, os, sys, time
import numpy as np, trimesh
from scipy.spatial import cKDTree
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'skin'))
from common import merge, preview
from wrap import vertex_normals
from glbwrite import Writer
from female_parts import spline

# ---------------------------------------------------------------- sizes, each with its source (all opened)
#: Interatrial septum, thickness measured by echocardiography away from the fossa: controls 6.0 ± 1.3 mm at the end of
#: diastole (subcostal four-chamber view) and 7.4 ± 1.3 mm (apical view) (Hirakawa et al. 2025, Intern Med, "The
#: Assessment of Interatrial Septum Thickness by Echocardiography in Wild-type Transthyretin Amyloidosis", PMC13222708,
#: CC BY-NC-ND). For the card: the septum here is the scan's own two walls and the gap between them, measured
IAS_MM = (6.0, 7.4)
#: Fossa ovalis, 50 cadaveric hearts: transverse diameter 24.21 mm (range 12 to 26), vertical 26.84 mm (14 to 28);
#: limbus raised in 84 %; probe patency 24 %, patent foramen ovale 6 % (Kishve and Motwani 2021, Anat Cell Biol 54:42,
#: PMC8017463, CC BY-NC). The fossa is drawn with the measured shape (transverse : vertical) at the largest size that
#: leaves its limbus inside this scanned septum, at most the measured mean
FOSSA_MM, FOSSA_RANGE_MM = (24.21, 26.84), ((12, 26), (14, 28))
#: The fossa's floor (the septum primum): "thin" (Kishve 2021 counts thin and thick floors; no thickness given). Drawn
FLOOR_DRAWN = 0.001
#: The limbus: a ridge this wide and this high round the fossa on the right atrial face; missing over the lowest share
#: of the circle ("most distinct above and at the sides of the fossa; below, it is deficient": Gray's Anatomy, 20th ed.
#: 1918, p. 531, public domain, read in the Internet Archive's text). Drawn
LIMBUS_W_DRAWN, LIMBUS_RISE_DRAWN, LIMBUS_GAP_DRAWN = 0.003, 0.0015, 0.25
#: Patent foramen ovale: "approximately 25% of the general population" (Sgarra et al. 2026, Diagnostics, "Patent Foramen
#: Ovale and Atrial Septal Defects", PMC13803809, CC BY); "As much as 20-25 percent" (OpenStax A&P 2e, 19.1, CC BY)
PFO_SHARE = 25
#: Where the two atria count as back to back: their outer surfaces no further apart than this, and the whole septum
#: (cavity to cavity) no thicker than SEPT_TOTAL_MAX. How far inside each scanned wall the septum's faces are kept. Drawn
SEPT_GAP_MAX_DRAWN, SEPT_TOTAL_MAX_DRAWN, EMBED_DRAWN = 0.004, 0.015, 0.0003
#: Crista terminalis: "a normal adult CT has a mean length of 51 ± 9 mm and a thickness of 5.5 mm" (Racz et al. 2026,
#: Diagnostics, "When Palpitations Unmask Crista Terminalis Hypertrophy", PMC13256115, CC BY). Drawn as a ridge as wide
#: as that thickness, rising CT_RISE_DRAWN into the cavity
CT_LEN_MM, CT_THICK = (51, 9), 0.0055
CT_RISE_DRAWN = 0.0025
#: Pectinate muscles: parallel ridges "resembling the teeth of a comb" in front of the crest (Gray's 1918, p. 529); in
#: the left atrium "fewer and smaller than in the right auricula" and "confined to the inner surface of the auricula"
#: (p. 534); "The left atrium does not have pectinate muscles except in the auricle" (OpenStax A&P 2e, 19.1). Their
#: patterns vary (Siddiqui et al. 2013, ISRN Anat, PMC4392954, CC BY: counts and types only, no sizes). How many, how
#: wide, how high, how long at most, and how far they stop from the tricuspid ring (the smooth vestibule). Drawn
PECT_N_DRAWN, PECT_W_DRAWN, PECT_RISE_DRAWN, PECT_LEN_DRAWN, VESTIBULE_DRAWN = 13, 0.002, 0.0013, 0.032, 0.008
LA_PECT_N_DRAWN, LA_PECT_W_DRAWN, LA_PECT_RISE_DRAWN = 6, 0.0014, 0.0009
#: The left auricle's ridges stop this far short of its tip (its last few millimetres are too narrow for them). Drawn
LA_TIP_FREE_DRAWN = 0.006
#: Right atrium, 110 autopsy hearts (Klimek-Piotrowska et al. 2016, PeerJ 4:e1548, "Anatomical barriers in the right
#: atrium to the coronary sinus cannulation", PMC4731008, CC BY): coronary sinus ostium 9.6 ± 2.6 mm across; Thebesian
#: valve present in 88.2 %, 4.8 ± 2.9 mm high, covering 48.3 % of the ostium on average; Eustachian valve present in
#: 71.8 %, 4.9 ± 2.6 mm high, covering 22.9 % of the opening of the inferior vena cava; that opening 24.1 x 24.2 mm,
#: the superior vena cava's 20.1 x 19.2 mm
CSO_MM, THEBESIAN_MM, THEBESIAN_PCT, EUSTACHIAN_MM, EUSTACHIAN_PCT, IVC_MM = 9.6, 4.8, 88.2, 4.9, 71.8, 24.1
#: The valves are folds of the lining (Gray's: "a duplicature of the lining membrane"): drawn this thick. The ring of
#: the coronary sinus opening: drawn this thick. Over how much of their rim the folds are attached (a half circle:
#: "semilunar", "semicircular", Gray's). Drawn
FOLD_DRAWN, CSO_RING_DRAWN, FOLD_ARC_DRAWN = 0.0006, 0.0007, np.pi
#: How far the rim of the coronary sinus opening is kept from the tricuspid ring. Drawn
CSO_CLEAR_DRAWN = 0.002
#: Membranous septum: its length below the aortic annulus by CT, 6.32 ± 2.10 mm (Lemarchand et al. 2026, Cardiovasc
#: Interv Ther, PMC13279278, CC BY; patients having aortic valve implantation). Gray's: "its upper and posterior part
#: ... is thin and fibrous, and is termed the membranous ventricular septum"; on the left side it lies under the
#: interleaflet triangle between the right and non-coronary aortic cusps (Nguyen, Ho and Do 2026, JACC Asia,
#: PMC13350687, CC BY). Its width and thickness are drawn
MS_LEN, MS_W_DRAWN, MS_THICK_DRAWN = 0.00632, 0.009, 0.001
#: Moderator band: "the average thickness of the MB is around 4.5 ± 2.0 mm, and the average length around 16 ± 2 mm,
#: ranging between 11 and 25 mm"; from the septum to the base of the anterior papillary muscle (González-Casal et al.
#: 2024, JACC Case Rep, "The Right Ventricular Moderator Band", PMC11602569, CC BY-NC-ND)
MB_THICK, MB_LEN_MM = 0.0045, (16, 2, 11, 25)
#: The septal body of the septomarginal trabecula on the septum, up from the band: as wide and high as drawn here. Drawn
SMT_W_DRAWN, SMT_RISE_DRAWN, SMT_UP_DRAWN = 0.006, 0.0025, 0.022
#: Crista supraventricularis: "a smooth inner curvature that forms the supraventricular crest" between the inlet and the
#: outlet (González-Casal 2024, as above); the outflow tract is "the region between the supraventricular crest and the
#: pulmonary valve" (Brigham et al. 2026, Heart Rhythm O2, PMC12925773). Drawn as a ridge this wide and high
CSV_W_DRAWN, CSV_RISE_DRAWN = 0.006, 0.003
#: Trabeculae carneae: "rounded or irregular muscular columns which project from the whole of the inner surface of the
#: ventricle, with the exception of the conus arteriosus" (Gray's 1918, p. 532); "ridges of cardiac muscle covered by
#: endocardium" (OpenStax A&P 2e, 19.1). How many per ventricle, their widths, heights and lengths, and where they are
#: left out: within TRAB_FREE of the semilunar valves (the conus and the left ventricle's smooth outflow) and the upper
#: TRAB_TOP share of the way from apex to base. Drawn
TRAB_N_DRAWN, TRAB_W_DRAWN, TRAB_RISE_DRAWN, TRAB_LEN_DRAWN = 34, (0.0016, 0.0028), (0.0009, 0.0018), (0.008, 0.02)
TRAB_FREE_DRAWN, TRAB_TOP_DRAWN = 0.022, 0.38
#: How far a ridge's base is sunk into the scanned wall, so that it reads as part of it (never more than the wall is thick: checked). Drawn
SINK_DRAWN = 0.0004
#: A face counts as facing a cavity when the ray along its normal crosses at least this much free space. Drawn
INNER_MIN_DRAWN = 0.004
# An atrium's lining, for the crossing check (round 17): its inner faces, less those that look across the gap between
# the two atria at the other atrium's wall within this distance, or face away from the atrium's own middle. On the septum
# the outer face of each atrium's wall sees the other's wall 4 to 15 mm off (past INNER_MIN_DRAWN), so it was counted as
# lining, and the interatrial septum's landmark, which spans that gap, lay "past" it from the start (unseen only while it
# was more than the check's 3 mm from it): drawing the septum thinner brought it within 3 mm, and the check reported it
# 2.9 mm through the right atrium's lining, as it reported round 15's 0.89 mm through the left's. Metres; drawn
SEPT_GAP_DRAWN = 0.015


def lining_faces(W, other):
    """the faces of an atrium's wall `W` that line its cavity, for check(): W.inner less those that see the other
    atrium's wall `other` first within SEPT_GAP_DRAWN, and less those facing away from W's middle"""
    c, n = W.tm.triangles_center, W.tm.face_normals
    tO, _ = first_hit(other.tm, c + n * 0.0003, n)
    gap = np.isfinite(tO) & (tO <= W.run + 1e-4) & (tO < SEPT_GAP_DRAWN)
    away = np.einsum('ij,ij->i', n, W.tm.vertices.mean(0) - c) <= 0
    return W.inner & ~gap & ~away
#: A ridge drawn over the walls is dropped if any of it lies further outside the filled heart than this (the 1 mm grid's own blur). Drawn
OUTSIDE_TOL_DRAWN = -0.0002
#: How far short of a wall it must not cross a vertex is moved back, where a part was drawn past it (a thin or curved wall under a ridge). Drawn
CONFORM_DRAWN = 0.0002
#: Colours: the fossa's floor and the folds paler than muscle (they are thin fibrous tissue). Drawn
PALE_DRAWN = [0.86, 0.72, 0.66]

SRC_IN = ' Modelled in-house inside the scanned heart (pipeline/heart/landmarks.py): the scan has no mesh for it.'
unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
units = lambda V: V / np.maximum(np.linalg.norm(V, axis=-1, keepdims=True), 1e-12)
src = lambda p: [p[0], -p[2], p[1]]                                    # app space (y up) -> the manifest's (z up)
mm = lambda x: x * 1000


def load(work, name):
    return {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3)) for k, o in json.load(open(os.path.join(work, name))).items()}


def cast(tm, o, d, multiple=False, chunk=None):
    """rays against a mesh, a few hundred at a time (the pure-Python intersector needs memory in proportion)"""
    L, R, T = [], [], []
    chunk = chunk or max(40, int(1.2e7 / len(tm.faces)))
    for a in range(0, len(o), chunk):
        loc, ray, tri = tm.ray.intersects_location(o[a:a + chunk], d[a:a + chunk], multiple_hits=multiple)
        L.append(np.asarray(loc, float).reshape(-1, 3)); R.append(np.asarray(ray, int) + a); T.append(np.asarray(tri, int))
    return np.concatenate(L), np.concatenate(R).astype(int), np.concatenate(T).astype(int)


def first_hit(tm, o, d):
    loc, ray, tri = cast(tm, o, d)
    t = np.full(len(o), np.inf); t[ray] = np.einsum('ij,ij->i', loc - o[ray], d[ray]); f = np.full(len(o), -1); f[ray] = tri
    return t, f


class Wall:
    """A scanned chamber wall: a closed solid with an inner surface (facing the cavity) and an outer one, told apart by a
    ray from each face along its normal against the whole scanned heart (`whole`): an inner face sees the far side of its
    cavity (its own wall, the septum or a valve) more than INNER_MIN away; an outer face sees nothing (the epicardium)."""
    def __init__(self, v, f, name, whole=None, cache=None):
        tm = trimesh.Trimesh(v, f, process=True); tm.update_faces(tm.nondegenerate_faces()); tm.remove_unreferenced_vertices()
        if tm.volume < 0: tm.invert()
        self.tm, self.name = tm, name
        if cache and os.path.exists(cache): self.run = np.load(cache)['run']
        else:
            c, n = tm.triangles_center, tm.face_normals
            self.run, _ = first_hit(whole if whole is not None else tm, c + n * 0.0003, n)
            if cache: np.savez_compressed(cache, run=self.run)
        self.inner = np.isfinite(self.run) & (self.run > INNER_MIN_DRAWN) & (self.run < 0.09)
        self.outer = ~np.isfinite(self.run)

    def lining(self, spacing=0.0008, faces=None, seed=0):
        """points over the inner surface with their normals (into the cavity)"""
        sel = np.where(self.inner if faces is None else faces)[0]
        tri = self.tm.triangles[sel]; area = self.tm.area_faces[sel]
        n = int(area.sum() / spacing ** 2)
        rng = np.random.default_rng(seed); pick = rng.choice(len(sel), n, p=area / area.sum())
        r1, r2 = np.sqrt(rng.random(n)), rng.random(n)
        a, b, c = tri[pick, 0], tri[pick, 1], tri[pick, 2]
        p = (1 - r1)[:, None] * a + (r1 * (1 - r2))[:, None] * b + (r1 * r2)[:, None] * c
        return p, self.tm.face_normals[sel][pick]

    def thickness(self, p, n):
        """how far the wall goes on behind points on its inner surface (n: into the cavity)"""
        t, _ = first_hit(self.tm, p - n * 0.0002, -n)
        return t


class Lining:
    """an inner surface as points with normals into the cavity, with shortest ways over it"""
    def __init__(self, p, n):
        self.p, self.n, self.tree = p, n, cKDTree(p)

    def near(self, q): return self.tree.query(q)[1]

    def path(self, a, b, via=None, cost=None):
        """the shortest way over the surface from a to b (through `via`); `cost`: a weight per point"""
        from scipy.sparse import csr_matrix
        from scipy.sparse.csgraph import dijkstra
        if not hasattr(self, 'g'):
            d, i = self.tree.query(self.p, k=12); n = len(self.p)
            rows, cols, w = np.repeat(np.arange(n), 11), i[:, 1:].ravel(), d[:, 1:].ravel(); ok = w < 0.004
            self.rows, self.cols, self.w = rows[ok], cols[ok], w[ok]
        w = self.w if cost is None else self.w * (cost[self.rows] + cost[self.cols]) / 2
        g = csr_matrix((w, (self.rows, self.cols)), shape=(len(self.p),) * 2)
        stops = [a] + ([] if via is None else list(np.atleast_2d(via))) + [b]
        chain = [self.near(stops[0])]
        for s, e in zip(stops[:-1], stops[1:]):
            ia, ib = self.near(s), self.near(e)
            _, pred = dijkstra(g, directed=False, indices=ia, return_predecessors=True)
            seg = [ib]
            while seg[-1] != ia and seg[-1] >= 0: seg.append(pred[seg[-1]])
            chain += seg[::-1][1:]
        return self.resample(np.array(chain))

    def resample(self, idx, step=0.0012):
        """a chain of points as a smooth even curve on the surface, with the surface's normal along it"""
        P = self.p[idx]
        keep = [0]
        for i in range(1, len(P)):
            if np.linalg.norm(P[i] - P[keep[-1]]) >= step: keep.append(i)
        if keep[-1] != len(P) - 1: keep.append(len(P) - 1)
        P = P[keep]
        for _ in range(6): P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        P = self.snap(P)
        return P, self.normal_at(P)

    def normal_at(self, P, k=10):
        _, i = self.tree.query(P, k=k); return units(self.n[i].mean(1))

    def snap(self, P, k=6):
        """onto the surface (the mean of the nearest points, moved along the normal to the surface's level)"""
        _, i = self.tree.query(P, k=k); q, n = self.p[i].mean(1), units(self.n[i].mean(1))
        return P - n * np.einsum('ij,ij->i', P - q, n)[:, None]

    def walk(self, start, heading, length, stop, step=0.001):
        """from a point along the surface in a direction, keeping straight on it, until `stop(p)` or the length is used"""
        p = self.snap(np.atleast_2d(start))[0]; d = unit(heading); out = [p]
        for _ in range(int(length / step)):
            n = self.normal_at(p[None])[0]; d = unit(d - n * (d @ n))
            q = self.snap((p + d * step)[None])[0]
            if np.linalg.norm(q - p) < step * 0.3 or stop(q): break
            d = unit(q - p); p = q; out.append(p)
        P = np.array(out)
        return P, self.normal_at(P)


INSIDE = None  # set in main: True where points lie inside the filled heart (walls and cavities)
THICK = None   # set in main: how thick the scanned wall is behind points on its inner surface


def ridge(P, N, width, rise, sink=SINK_DRAWN, sides=10, taper=0.25):
    """a ridge along a curve on a wall: an elliptic section `width` across the wall and `rise` into the cavity, its base
    sunk `sink` into the wall; it narrows to `taper` of itself at its ends. N: the wall's normal along it (into the cavity)"""
    P, N = np.asarray(P, float), units(np.asarray(N, float)); n = len(P)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; s = s / max(s[-1], 1e-9)
    k = taper + (1 - taper) * np.sin(np.pi * np.clip(s, 0, 1)) ** 0.35
    w = np.broadcast_to(np.asarray(width, float), (n,)) * k / 2; h = np.broadcast_to(np.asarray(rise, float), (n,)) * k
    if THICK is not None:                                                # never sunk deeper than a third of the wall behind it
        t = THICK(P, N); sink = np.minimum(sink, np.where(np.isfinite(t), t / 3, sink))
    sink = np.broadcast_to(np.asarray(sink, float), (n,))
    c = P + N * (h / 2 - sink)[:, None]
    v, f = [], []
    for i in range(n):
        t = unit(P[min(i + 1, n - 1)] - P[max(i - 1, 0)]); a = unit(N[i] - t * (N[i] @ t)); b = np.cross(t, a)
        for j in range(sides):
            ang = 2 * np.pi * j / sides
            v.append(c[i] + a * np.cos(ang) * (h[i] / 2 + sink[i] / 2) + b * np.sin(ang) * w[i])
    for i in range(n - 1):
        for j in range(sides):
            p, q = i * sides + j, i * sides + (j + 1) % sides
            f += [[p, q, q + sides], [p, q + sides, p + sides]]
    s0, e0 = len(v), len(v) + 1; v += [c[0], c[-1]]
    for j in range(sides):
        f += [[s0, (j + 1) % sides, j], [e0, (n - 1) * sides + j, (n - 1) * sides + (j + 1) % sides]]
    return np.array(v), np.array(f)


def round_tube(P, r, sides=12):
    """a round tube with closed ends, its radius per point"""
    from female_parts import tube
    return tube(P, r, sides)


def heightfield(G, mask, top, bottom):
    """a closed solid from a 2D grid of cells: top and bottom surfaces given per grid node, `mask` per cell"""
    ny, nx = mask.shape; vid = -np.ones((ny + 1, nx + 1, 2), int); V, F = [], []
    used = np.zeros((ny + 1, nx + 1), bool)
    used[:-1, :-1] |= mask; used[1:, :-1] |= mask; used[:-1, 1:] |= mask; used[1:, 1:] |= mask
    for j, i in np.argwhere(used):
        vid[j, i, 0] = len(V); V.append(top[j, i]); vid[j, i, 1] = len(V); V.append(bottom[j, i])
    for j, i in np.argwhere(mask):
        a, b, c, d = (j, i), (j, i + 1), (j + 1, i + 1), (j + 1, i)
        T = [vid[x][0] for x in (a, b, c, d)]; B = [vid[x][1] for x in (a, b, c, d)]
        F += [[T[0], T[1], T[2]], [T[0], T[2], T[3]], [B[0], B[2], B[1]], [B[0], B[3], B[2]]]
        # sides where the neighbouring cell is not in
        for (dj, di), (e0, e1) in (((-1, 0), (a, b)), ((0, 1), (b, c)), ((1, 0), (c, d)), ((0, -1), (d, a))):
            jj, ii = j + dj, i + di
            if 0 <= jj < ny and 0 <= ii < nx and mask[jj, ii]: continue
            F += [[vid[e0][0], vid[e0][1], vid[e1][1]], [vid[e0][0], vid[e1][1], vid[e1][0]]]
    tm = trimesh.Trimesh(np.array(V), np.array(F), process=True)
    trimesh.repair.fix_normals(tm)
    trimesh.smoothing.filter_taubin(tm, lamb=0.5, nu=-0.53, iterations=12)   # the grid's steps at its edge rounded off
    return np.asarray(tm.vertices), np.asarray(tm.faces)


# ---------------------------------------------------------------------------------------------- the atria
def septum(RA, LA, report=print):
    """The interatrial septum, the fossa ovalis and its limbus. On a grid over the plane of the patch where the two atria
    lie back to back, a ray across the septum at each node: its right atrial inner surface, the two outer surfaces, and
    the left atrial inner surface."""
    # the patch: right atrial inner points with the left atrial cavity close behind them
    p, n = RA.lining(0.0012, seed=1)
    tA, _ = first_hit(RA.tm, p - n * 0.0002, -n)
    loc, ray, _ = cast(LA.tm, p - n * 0.0002, -n, True)
    hits = {}
    for r, q in zip(ray, loc): hits.setdefault(r, []).append(np.linalg.norm(q - p[r]))
    la1, la2 = np.full(len(p), np.inf), np.full(len(p), np.inf)
    for r, h in hits.items():
        h = sorted(h); la1[r] = h[0]; la2[r] = h[1] if len(h) > 1 else np.inf
    ok = (tA < la1) & (la1 - tA < SEPT_GAP_MAX_DRAWN) & (la2 < SEPT_TOTAL_MAX_DRAWN)
    S, SN = p[ok], n[ok]
    c = S.mean(0); ns = unit(-SN.mean(0))                                # across the septum, right to left
    e1 = unit(np.cross(ns, [0, 0, 1.0])) if abs(ns[2]) < 0.9 else unit(np.cross(ns, [1.0, 0, 0]))
    if e1[1] < 0: e1 = -e1                                               # e1 up-ish
    e2 = np.cross(ns, e1)
    uv = np.c_[(S - c) @ e1, (S - c) @ e2]
    h = 0.0006; lo, hi = uv.min(0) - 0.003, uv.max(0) + 0.003
    gu, gv = np.arange(lo[0], hi[0], h), np.arange(lo[1], hi[1], h)
    U, Vv = np.meshgrid(gu, gv, indexing='xy')                           # [j (v), i (u)]
    O = c + U[..., None] * e1 + Vv[..., None] * e2 - ns * 0.02
    O2, D = O.reshape(-1, 3), np.tile(ns, (O.size // 3, 1))
    def hitlist(tm):
        loc, ray, _ = cast(tm, O2, D, True); out = {}
        for r, q in zip(ray, loc): out.setdefault(r, []).append((q - O2[r]) @ ns)
        return {k: sorted(v) for k, v in out.items()}
    hr, hl = hitlist(RA.tm), hitlist(LA.tm)
    nn = len(O2); tRin, tRout, tLout, tLin = (np.full(nn, np.nan) for _ in range(4))
    for k in range(nn):
        L = hl.get(k, []); R = hr.get(k, [])
        if len(L) < 2 or len(R) < 2: continue
        Rb = [t for t in R if t < L[0]]
        if len(Rb) < 2: continue
        tRin[k], tRout[k], tLout[k], tLin[k] = Rb[-2], Rb[-1], L[0], L[1]
    good = np.isfinite(tRin) & (tLout - tRout < SEPT_GAP_MAX_DRAWN) & (tLin - tRin < SEPT_TOTAL_MAX_DRAWN) & (tLout > tRout)
    shape = U.shape
    good = good.reshape(shape)
    # the largest piece, its holes filled, its edge pulled in a little (the rim of the patch is where the walls part)
    lab, _ = ndimage.label(good); good = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
    good = ndimage.binary_fill_holes(good); good = ndimage.binary_opening(good, iterations=2)
    tRin, tLin, tRout, tLout = (x.reshape(shape) for x in (tRin, tLin, tRout, tLout))
    # fill the values over the holes and smooth them, then keep each face inside its scanned wall
    def smooth(t):
        m = good & np.isfinite(t); idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
        t = t[idx[0], idx[1]]; return ndimage.gaussian_filter(t, 1.5)
    a = smooth(tRin) + EMBED_DRAWN; b = smooth(tLin) - EMBED_DRAWN
    m0 = good & np.isfinite(tRin) & np.isfinite(tLin)
    a = np.where(np.isfinite(tRin), np.maximum(a, tRin + EMBED_DRAWN), a); b = np.where(np.isfinite(tLin), np.minimum(b, tLin - EMBED_DRAWN), b)
    thick = (b - a)[m0]
    area = good.sum() * h * h
    report(f'interatrial septum: the atria back to back over {area * 1e4:.1f} cm2 ({(uv.max(0) - uv.min(0))[0] * 1000:.0f} x {(uv.max(0) - uv.min(0))[1] * 1000:.0f} mm); cavity to cavity {np.nanmedian((tLin - tRin)[m0]) * 1000:.1f} mm at the median '
           f'(right atrial wall {np.nanmedian((tRout - tRin)[m0]) * 1000:.1f}, gap {np.nanmedian((tLout - tRout)[m0]) * 1000:.1f}, left atrial wall {np.nanmedian((tLin - tLout)[m0]) * 1000:.1f}); echocardiography measures {IAS_MM[0]} to {IAS_MM[1]} mm')
    # the fossa: low on the septum (Gray's: "at the lower part of the septum, above and to the left of the orifice of the
    # inferior vena cava"), the largest ellipse of the measured shape whose limbus stays inside the patch
    dist_in = ndimage.distance_transform_edt(good) * h
    rv_over_ru = FOSSA_MM[1] / FOSSA_MM[0]
    best = None
    J, I = np.nonzero(good)
    vmin = Vv[good].min(); vspan = Vv[good].max() - vmin
    for s in np.linspace(FOSSA_MM[0] / 2000, FOSSA_RANGE_MM[0][0] / 2000 * 0.6, 40):           # semi-axis across, largest first
        ru, rv = s, s * rv_over_ru
        # the lowest centre (towards the vena cava) where the ellipse and its limbus fit
        cand = good & (dist_in >= 0)
        Uc, Vc = U[cand], Vv[cand]
        order = np.argsort(Vc)
        for k in order[::7]:
            uc, vc = Uc[k], Vc[k]
            inside = ((U - uc) / (ru + LIMBUS_W_DRAWN)) ** 2 + ((Vv - vc) / (rv + LIMBUS_W_DRAWN)) ** 2 <= 1
            if (inside & ~good).sum() == 0:
                best = (uc, vc, ru, rv); break
        if best: break
    uc, vc, ru, rv = best
    ell = ((U - uc) / ru) ** 2 + ((Vv - vc) / rv) ** 2
    hole_n = ell <= 1
    # cells: a cell is in if its four corners are
    cell = lambda m: m[:-1, :-1] & m[1:, :-1] & m[:-1, 1:] & m[1:, 1:]
    X = lambda t: c + U[..., None] * e1 + Vv[..., None] * e2 + (t[..., None] - 0.02) * ns
    sep_cells = cell(good) & ~cell(ell <= 1.02) & ~cell(hole_n)
    sv, sf = heightfield(None, sep_cells, X(a), X(b))
    floor_cells = cell(ell <= 1.06)
    fv, ff = heightfield(None, floor_cells, X(b - FLOOR_DRAWN), X(b))
    report(f'fossa ovalis: {2 * ru * 1000:.1f} x {2 * rv * 1000:.1f} mm (transverse x vertical; measured mean {FOSSA_MM[0]} x {FOSSA_MM[1]}, range {FOSSA_RANGE_MM[0][0]}-{FOSSA_RANGE_MM[0][1]} x {FOSSA_RANGE_MM[1][0]}-{FOSSA_RANGE_MM[1][1]} mm), '
           f'its middle {(vc - vmin) / vspan * 100:.0f} % of the way up the septum; floor {FLOOR_DRAWN * 1000:.1f} mm, {np.nanmedian((b - a)[hole_n & m0]) * 1000 - FLOOR_DRAWN * 1000:.1f} mm below the right atrial face')
    # the limbus: a ridge round the hole on the right atrial face, open below
    ang = np.linspace(0, 2 * np.pi, 160, endpoint=False)
    keep = np.abs(((ang + np.pi / 2 + np.pi) % (2 * np.pi)) - np.pi) > LIMBUS_GAP_DRAWN * np.pi      # (angle -pi/2: straight down)
    ang = np.r_[ang[keep][np.argmax(np.diff(np.r_[ang[keep], ang[keep][0] + 2 * np.pi])) + 1:], ang[keep][:np.argmax(np.diff(np.r_[ang[keep], ang[keep][0] + 2 * np.pi])) + 1] + 2 * np.pi]
    ru2, rv2 = ru + LIMBUS_W_DRAWN * 0.55, rv + LIMBUS_W_DRAWN * 0.55
    pu, pv = uc + ru2 * np.cos(ang), vc + rv2 * np.sin(ang)
    ta = ndimage.map_coordinates(a, [(pv - gv[0]) / h, (pu - gu[0]) / h], order=1)
    Pl = c + pu[:, None] * e1 + pv[:, None] * e2 + (ta[:, None] - 0.02 - EMBED_DRAWN) * ns
    lv, lf = ridge(Pl, np.tile(-ns, (len(Pl), 1)), LIMBUS_W_DRAWN, LIMBUS_RISE_DRAWN + EMBED_DRAWN, sink=EMBED_DRAWN + 0.0002, taper=0.15)
    centre = c + uc * e1 + vc * e2 + (ndimage.map_coordinates(b, [[(vc - gv[0]) / h], [(uc - gu[0]) / h]], order=1)[0] - 0.02) * ns
    info = dict(area=area, size=(2 * ru, 2 * rv), thick=float(np.nanmedian((tLin - tRin)[m0])), ns=ns, centre=centre, up=e1)
    return (sv, sf), (fv, ff), (lv, lf), info


def ring_points(vessel, near):
    """the end of an atlas vessel nearest a point: its rim's middle, radius and axis (pointing out of the vessel)"""
    tm = trimesh.Trimesh(*vessel, process=True)
    best = None
    for e in tm.outline().entities:
        q = tm.vertices[e.points]; c = q.mean(0)
        if best is None or np.linalg.norm(c - near) < np.linalg.norm(best[0] - near): best = (c, q)
    c, q = best
    ax = unit(c - tm.vertices.mean(0))
    return c, np.linalg.norm(q - c, axis=1).mean(), ax


def atria(H, V, walls, sinfo, report=print):
    RA, LA = walls['right-atrium'], walls['left-atrium']
    ra_p, ra_n = RA.lining(0.0009, seed=2); lin = Lining(ra_p, ra_n)
    out = {}
    tv = H['tricuspid-valve'][0]; ring_tv = tv[cKDTree(RA.tm.vertices).query(tv)[0] < 0.003]          # the tricuspid ring where it meets the atrium
    tv_tree = cKDTree(ring_tv if len(ring_tv) > 20 else tv)
    raC = RA.tm.vertices.mean(0)
    svc_c, svc_r, _ = ring_points(V['superior-vena-cava'], raC)
    ivc_c, ivc_r, _ = ring_points(V['inferior-vena-cava-thoracic-part'], raC)
    report(f'openings: superior vena cava at {np.round(mm(svc_c)).tolist()} mm (radius {mm(svc_r):.0f}), inferior vena cava at {np.round(mm(ivc_c)).tolist()} (radius {mm(ivc_r):.0f}; measured {IVC_MM} mm across)')
    # ---- crista terminalis: from in front of the superior vena cava's opening, down the lateral wall, to in front of the
    # inferior's (front: +z; lateral, the body's right: -x)
    al = unit(np.array([-0.55, 0, 1.0]))
    sa = H['sinoatrial-node'][0]; a = sa[np.argmax(sa[:, 1])]            # its upper end: inside the SA node, which build.py put where the vena cava meets the atrium
    b = ivc_c + al * ivc_r
    lat = unit(np.array([-1.0, 0, 0.35])); side = (lin.p - raC) @ lat     # keep to the lateral wall (the septal side costs more)
    P, N = lin.path(a, b, cost=1 + 6 * np.clip(-side / 0.01, 0, None))
    L = np.linalg.norm(np.diff(P, axis=0), axis=1).sum()
    out['crista'] = ridge(P, N, CT_THICK, CT_RISE_DRAWN); out['_ct_len'] = mm(L)
    report(f'crista terminalis: {mm(L):.0f} mm (measured {CT_LEN_MM[0]} ± {CT_LEN_MM[1]}), {mm(CT_THICK)} mm wide, rising {mm(CT_RISE_DRAWN)} mm')
    ct_tree = cKDTree(P)
    # ---- pectinate muscles: from the crista forwards, roughly parallel, into the auricle; not onto the vestibule, the septum or back over the crista
    sep_tree = cKDTree(np.r_[sinfo['centre'][None]])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    pects, lens = [], []
    for k in range(PECT_N_DRAWN):
        at = np.searchsorted(s, s[-1] * (0.06 + 0.86 * k / (PECT_N_DRAWN - 1)))
        t = unit(P[min(at + 1, len(P) - 1)] - P[max(at - 1, 0)]); fwd = unit(np.cross(N[at], t))
        if fwd @ np.array([0.5, 0, 1.0]) < 0: fwd = -fwd                   # forwards, away from the smooth sinus venarum
        start = P[at] + fwd * CT_THICK * 0.45
        stop = lambda q, st=start: tv_tree.query(q)[0] < VESTIBULE_DRAWN or (ct_tree.query(q)[0] < CT_THICK * 0.6 and np.linalg.norm(q - st) > 0.004) or (q - sinfo['centre']) @ sinfo['ns'] > -0.012 and np.linalg.norm(q - sinfo['centre']) < 0.02
        Q, M = lin.walk(start, fwd, PECT_LEN_DRAWN, stop)
        if len(Q) < 6: continue
        lens.append(np.linalg.norm(np.diff(Q, axis=0), axis=1).sum())
        rr = ridge(Q, M, PECT_W_DRAWN, PECT_RISE_DRAWN, taper=0.3, sides=8)
        if INSIDE(rr[0]): pects.append(rr)
    out['pect_ra'] = merge(pects); out['_n_ra'] = len(pects)
    report(f'pectinate muscles (right atrium): {len(pects)} ridges from the crista, {mm(np.min(lens)):.0f} to {mm(np.max(lens)):.0f} mm long')
    # ---- the coronary sinus opening: where the atlas's coronary sinus reaches the right atrium
    cs = H['coronary-sinus']; cs_c, _, cs_ax = ring_points(cs, raC)
    i = lin.near(cs_c); o, on = lin.p[i], lin.n[i]
    # its rim kept CSO_CLEAR_DRAWN off the tricuspid ring: the opening's middle moved away from the ring along the wall
    moved = 0.0
    for _ in range(40):
        gap = tv_tree.query(o)[0] - CSO_MM / 2000
        if gap >= CSO_CLEAR_DRAWN: break
        away = unit((o - tv_tree.data[tv_tree.query(o)[1]]) - on * ((o - tv_tree.data[tv_tree.query(o)[1]]) @ on))
        o2 = lin.snap((o + away * 0.0005)[None])[0]; moved += np.linalg.norm(o2 - o); o = o2; on = lin.normal_at(o[None])[0]
    e1 = unit(np.cross(on, [0, 1.0, 0])); e2 = np.cross(on, e1)
    R = CSO_MM / 2000
    ang = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    ringP = lin.snap(o + R * (np.cos(ang)[:, None] * e1 + np.sin(ang)[:, None] * e2))
    ringN = lin.normal_at(ringP)
    ringC = ringP + ringN * (CSO_RING_DRAWN * 0.5 - SINK_DRAWN * 0.5)
    from female_parts import tube
    rv_, rf_ = tube(np.r_[ringC, ringC[:1]], CSO_RING_DRAWN, 8)
    out['cso'] = (rv_, rf_)
    report(f'coronary sinus opening: {CSO_MM} mm across, moved {mm(moved):.1f} mm from where the atlas\'s sinus ends to keep its rim off the tricuspid ring, {mm(np.linalg.norm(o - ivc_c)):.0f} mm from the middle of the opening of the inferior vena cava, {mm(tv_tree.query(o)[0]):.0f} mm from the tricuspid ring')
    # ---- Thebesian valve: a crescent on the half of the rim towards the inferior vena cava, reaching THEBESIAN_MM across the opening
    towards = unit((ivc_c - o) - on * ((ivc_c - o) @ on)); mid_ang = np.arctan2(towards @ e2, towards @ e1)
    out['thebesian'] = fold(lin, o, on, e1, e2, R, mid_ang, THEBESIAN_MM / 1000)
    # ---- Eustachian valve: a crescent on the front half of the rim of the inferior vena cava's opening, its free edge
    # towards the septum (its left horn runs on to the limbus: Gray's)
    i = lin.near(ivc_c); o2, on2 = lin.p[i], lin.n[i]
    up = unit(np.cross(on2, [1.0, 0, 0])); f1 = unit(np.cross(on2, up)); f2 = np.cross(on2, f1)
    fr = unit(np.array([0, 0, 1.0]) - on2 * on2[2]); mid2 = np.arctan2(fr @ f2, fr @ f1)
    out['eustachian'] = fold(lin, ivc_c, unit(ivc_c - (ivc_c - on2 * 0.01)), f1, f2, ivc_r, mid2, EUSTACHIAN_MM / 1000, lift_to=lin)
    report(f'Thebesian valve: {THEBESIAN_MM} mm high on half the rim; Eustachian valve: {EUSTACHIAN_MM} mm high on the front half of the opening of the inferior vena cava')
    # ---- the left auricle's pectinate muscles: the left atrium's lining in its auricle (the part of the atrium furthest
    # forwards and to the left, past its narrow neck)
    la_p, la_n = LA.lining(0.0008, seed=3); llin = Lining(la_p, la_n)
    tip = la_p[np.argmax(la_p @ unit(np.array([0.45, 0.25, 1.0])))]
    d_tip = np.linalg.norm(la_p - tip, axis=1)
    au = d_tip < 0.022
    pv = H['pulmonary-valve'][0].mean(0)
    pl = []
    base_pts = la_p[au & (d_tip > 0.014)]
    if len(base_pts) > 10:
        rng = np.random.default_rng(5)
        for k in range(LA_PECT_N_DRAWN):
            st = base_pts[rng.integers(len(base_pts))]
            Q, M = llin.walk(st, tip - st, 0.02, lambda q: np.linalg.norm(q - tip) < LA_TIP_FREE_DRAWN)
            rr = ridge(Q, M, LA_PECT_W_DRAWN, LA_PECT_RISE_DRAWN, taper=0.3, sides=8) if len(Q) >= 5 else None
            if rr is not None and INSIDE(rr[0]): pl.append(rr)
    out['pect_la'] = merge(pl); out['_n_la'] = len(pl)
    report(f'pectinate muscles (left auricle): {len(pl)} ridges over the last {mm(0.022):.0f} mm of the auricle')
    return out


def fold(lin, o, on, e1, e2, R, mid_ang, height, lift_to=None):
    """a crescentic fold of the lining on half the rim of an opening (centre o, axis on): attached along the rim, its
    free edge reaching `height` in towards the middle and a little up off the wall"""
    ang = np.linspace(mid_ang - FOLD_ARC_DRAWN / 2, mid_ang + FOLD_ARC_DRAWN / 2, 33)
    rimP = lin.snap(o + R * (np.cos(ang)[:, None] * e1 + np.sin(ang)[:, None] * e2))
    rimN = lin.normal_at(rimP)
    prof = np.sin(np.linspace(0, np.pi, len(ang))) ** 0.7                # deepest in the middle of the crescent
    rows = []
    for t in np.linspace(0, 1, 7):
        inward = units((o - rimP) - rimN * np.einsum('ij,ij->i', o - rimP, rimN)[:, None])
        rows.append(rimP + rimN * (0.0006 + 0.0012 * t * prof)[:, None] + inward * (height * t * prof)[:, None])
    rows = np.array(rows)                                                # [row, along]
    nr, na = rows.shape[:2]; up = np.cross(np.gradient(rows, axis=1), np.gradient(rows, axis=0)); up = units(up.reshape(-1, 3)).reshape(nr, na, 3)
    up = np.where(np.einsum('ijk,jk->ij', up, rimN)[..., None] < 0, -up, up)
    top, bot = rows + up * FOLD_DRAWN / 2, rows - up * FOLD_DRAWN / 2
    V = np.r_[top.reshape(-1, 3), bot.reshape(-1, 3)]; F = []; off = nr * na
    idx = lambda r, a: r * na + a
    for r in range(nr - 1):
        for a in range(na - 1):
            q = [idx(r, a), idx(r, a + 1), idx(r + 1, a + 1), idx(r + 1, a)]
            F += [[q[0], q[1], q[2]], [q[0], q[2], q[3]], [q[0] + off, q[2] + off, q[1] + off], [q[0] + off, q[3] + off, q[2] + off]]
    for r in range(nr - 1):                                              # the two horns
        for a in (0, na - 1):
            F += [[idx(r, a), idx(r + 1, a), idx(r + 1, a) + off], [idx(r, a), idx(r + 1, a) + off, idx(r, a) + off]]
    for a in range(na - 1):                                              # the free edge and the attached edge
        for r in (0, nr - 1):
            F += [[idx(r, a), idx(r, a) + off, idx(r, a + 1) + off], [idx(r, a), idx(r, a + 1) + off, idx(r, a + 1)]]
    tm = trimesh.Trimesh(V, np.array(F), process=True); trimesh.repair.fix_normals(tm)
    return np.asarray(tm.vertices), np.asarray(tm.faces)


# ---------------------------------------------------------------------------------------------- the ventricles
def ventricles(H, walls, report=print, cross=None):
    RVw, LVw, SEP = walls['right-ventricle'], walls['left-ventricle'], walls['interventricular-septum']
    # the septum's two faces: those that see the right ventricle's wall across a cavity, and those that see the left's
    c, n = SEP.tm.triangles_center, SEP.tm.face_normals
    tR, _ = first_hit(RVw.tm, c + n * 0.0003, n); tL, _ = first_hit(LVw.tm, c + n * 0.0003, n)
    toR = np.isfinite(tR) & (tR < tL) & (tR > 0.003); toL = np.isfinite(tL) & (tL < tR) & (tL > 0.003)
    sR = SEP.lining(0.0009, faces=toR, seed=4); sL = SEP.lining(0.0009, faces=toL, seed=5)
    r_p, r_n = RVw.lining(0.0009, seed=6); l_p, l_n = LVw.lining(0.0009, seed=7)
    RL = Lining(np.r_[r_p, sR[0]], np.r_[r_n, sR[1]]); RL.septal = np.r_[np.zeros(len(r_p), bool), np.ones(len(sR[0]), bool)]
    LL = Lining(np.r_[l_p, sL[0]], np.r_[l_n, sL[1]]); LL.septal = np.r_[np.zeros(len(l_p), bool), np.ones(len(sL[0]), bool)]
    out = {}
    tv, pv, mv, av = (H[k][0] for k in ('tricuspid-valve', 'pulmonary-valve', 'mitral-valve', 'aortic-valve'))
    dTV, dPV = cKDTree(tv).query(RL.p)[0], cKDTree(pv).query(RL.p)[0]
    # ---- the septomarginal trabecula: the free band along the right bundle branch's crossing to the anterior papillary
    # muscle, and its body up the septum
    rbb = H['right-bundle-branch'][0]; apm = H['anterior-papillary-muscle-of-right-ventricle']
    wallpts = np.r_[RVw.tm.vertices, SEP.tm.vertices]
    # build.py joins the branch from two tubes, down the septum and across the cavity: the second (the piece nearest the
    # anterior papillary muscle) is the crossing, and its axis is the middle of each ring of its vertices
    apm_tm = trimesh.Trimesh(*apm, process=False)
    pieces = trimesh.Trimesh(*H['right-bundle-branch'], process=False).split(only_watertight=False)
    crossing = min(pieces, key=lambda m: trimesh.proximity.closest_point(apm_tm, m.vertices)[1].min())
    free = np.asarray(crossing.vertices)
    ax = np.linalg.svd(free - free.mean(0))[2][0]; pr = (free - free.mean(0)) @ ax
    bins = np.linspace(pr.min(), pr.max(), 9); C = np.array([free[(pr >= bins[i]) & (pr <= bins[i + 1])].mean(0) for i in range(8) if ((pr >= bins[i]) & (pr <= bins[i + 1])).sum() > 3])
    if np.linalg.norm(C[0] - apm[0].mean(0)) < np.linalg.norm(C[-1] - apm[0].mean(0)): C = C[::-1]   # from the septum to the muscle
    th = SEP.thickness(sR[0], sR[1])                                    # the band's root where the septum is thick enough to hold it
    good_root = np.isfinite(th) & (th > MB_THICK + 0.006)
    s0 = sR[0][good_root][cKDTree(sR[0][good_root]).query(C[0])[1]]; m0 = trimesh.proximity.closest_point(apm_tm, [C[-1]])[0][0]
    band = np.r_[s0[None], C, m0[None]]
    band = spline(band, per=6)
    L_free = np.linalg.norm(np.diff(band, axis=0), axis=1).sum()
    # its two ends run on into the septum and the muscle (anchored), the band thickest in its middle
    d0, d1 = unit(band[0] - band[1]), unit(band[-1] - band[-2])
    full = np.r_[band[:1] + d0 * 0.0012, band, band[-1:] + d1 * 0.0015]
    r = MB_THICK / 2 * (0.85 + 0.15 * np.sin(np.linspace(0, np.pi, len(full))))
    bv, bf = round_tube(full, r)
    # the body: up the right face of the septum from the band's root towards the pulmonary valve
    sep_only = np.where(RL.septal)[0]
    tgt = RL.p[sep_only[np.argmin(np.linalg.norm(RL.p[sep_only] - (s0 + unit(pv.mean(0) - s0) * SMT_UP_DRAWN), axis=1))]]
    Pb, Nb = RL.path(s0, tgt, cost=np.where(RL.septal, 1.0, 50.0))
    body = ridge(Pb, Nb, SMT_W_DRAWN, SMT_RISE_DRAWN, taper=0.35)
    out['smt'] = merge([(bv, bf), body]); out['_mb'] = mm(L_free)
    report(f'moderator band: {mm(L_free):.1f} mm free across the cavity from the septum to the anterior papillary muscle (measured {MB_LEN_MM[0]} ± {MB_LEN_MM[1]}, {MB_LEN_MM[2]} to {MB_LEN_MM[3]}), {mm(MB_THICK)} mm thick; '
           f'the right bundle branch inside it ({len(free)} of its vertices on the crossing, furthest {mm(np.max(np.linalg.norm(free[:, None] - full[None], axis=2).min(1))):.1f} mm from the band\'s axis); its body {mm(np.linalg.norm(np.diff(Pb, axis=0), axis=1).sum()):.0f} mm up the septum')
    # ---- crista supraventricularis: the ridge halfway between the tricuspid and pulmonary valves, septum to free wall
    band_pts = (np.abs(dTV - dPV) < 0.002) & (dTV < 0.03)
    Q = RL.p[band_pts]
    axq = np.linalg.svd(Q - Q.mean(0))[2][0]; prq = (Q - Q.mean(0)) @ axq
    e_a, e_b = Q[np.argmin(prq)], Q[np.argmax(prq)]
    cost = 1 + 400 * np.abs(dTV - dPV) + 20 * np.maximum(0, dTV - 0.02)
    Pc, Nc = RL.path(e_a, e_b, cost=cost)
    out['csv'] = ridge(Pc, Nc, CSV_W_DRAWN, CSV_RISE_DRAWN, taper=0.3)
    report(f'crista supraventricularis: {mm(np.linalg.norm(np.diff(Pc, axis=0), axis=1).sum()):.0f} mm over the roof of the right ventricle, halfway between the tricuspid and pulmonary valves (at most {mm(np.max(np.abs(cKDTree(tv).query(Pc)[0] - cKDTree(pv).query(Pc)[0]))):.1f} mm off halfway)')
    # ---- trabeculae carneae
    rng = np.random.default_rng(13)
    pap = np.r_[[H[k][0] for k in H if 'papillary' in k] and np.concatenate([H[k][0] for k in H if 'papillary' in k])]
    pap_tree = cKDTree(pap)
    cords = cKDTree(np.r_[H['chordae-tendineae-mitral'][0], H['chordae-tendineae-tricuspid'][0], H['right-bundle-branch'][0], bv])
    for side, lin, ring, semilunar, key in (('right', RL, tv, pv, 'trab_rv'), ('left', LL, mv, av, 'trab_lv')):
        apex = lin.p[np.argmax(np.linalg.norm(lin.p - ring.mean(0), axis=1))]
        axis = unit(ring.mean(0) - apex); Lax = (ring.mean(0) - apex) @ axis
        hgt = (lin.p - apex) @ axis / Lax
        ok = (hgt < 1 - TRAB_TOP_DRAWN) & (cKDTree(semilunar).query(lin.p)[0] > TRAB_FREE_DRAWN) & (pap_tree.query(lin.p)[0] > 0.005) & (cords.query(lin.p)[0] > 0.004)
        cand = np.where(ok)[0]; parts, done = [], []
        for k in range(TRAB_N_DRAWN * 4):
            if len(parts) >= TRAB_N_DRAWN: break
            st = lin.p[cand[rng.integers(len(cand))]]
            if done and cKDTree(np.concatenate(done)).query(st)[0] < 0.004: continue
            n0 = lin.n[lin.near(st)]
            hd = unit(np.cross(n0, axis) * rng.normal() + axis * rng.normal() * 0.8)
            Lk = rng.uniform(*TRAB_LEN_DRAWN)
            Qt, Mt = lin.walk(st, hd, Lk, lambda q: not ok[lin.near(q)] or (done and cKDTree(np.concatenate(done)).query(q)[0] < 0.002))
            if len(Qt) < 5: continue
            done.append(Qt)
            rr = ridge(Qt, Mt, rng.uniform(*TRAB_W_DRAWN), rng.uniform(*TRAB_RISE_DRAWN), taper=0.3, sides=8)
            if not INSIDE(rr[0]) or (cross and cross[side](rr[0]) > 0.0005): done.pop(); continue
            parts.append(rr)
        out[key] = merge(parts); out['_n_' + key] = len(parts)
        report(f'trabeculae carneae ({side} ventricle): {len(parts)} ridges over the lower {100 - TRAB_TOP_DRAWN * 100:.0f} % of the cavity, none within {mm(TRAB_FREE_DRAWN):.0f} mm of the {"pulmonary" if side == "right" else "aortic"} valve')
    # ---- the membranous septum: from the crest of the muscular septum (above the bundle of His) up to the aortic valve's ring
    his = H['bundle-of-his'][0]; crest = his[np.argmax(his @ np.array([0, 1.0, 0]))]
    crest = SEP.tm.vertices[cKDTree(SEP.tm.vertices).query(crest)[1]]
    avp = av[cKDTree(av).query(crest)[1]]
    upd = unit(avp - crest); nsep = unit(np.mean(SEP.tm.vertex_normals[cKDTree(SEP.tm.vertices).query(crest, k=40)[1]], axis=0))
    nsep = unit(nsep - upd * (nsep @ upd)); wd = np.cross(upd, nsep)
    ctr = crest + upd * (MS_LEN / 2 - 0.0008)
    uu, vv = np.meshgrid(np.linspace(-1, 1, 17), np.linspace(-1, 1, 13), indexing='xy')
    shape_ = (uu ** 2 + vv ** 2) <= 1.0
    G = lambda off: ctr + (uu * MS_W_DRAWN / 2)[..., None] * wd + (vv * (MS_LEN / 2 + 0.0008))[..., None] * upd + off * nsep
    cells = shape_[:-1, :-1] & shape_[1:, :-1] & shape_[:-1, 1:] & shape_[1:, 1:]
    msv, msf = heightfield(None, cells, G(MS_THICK_DRAWN / 2), G(-MS_THICK_DRAWN / 2))
    # kept out of the right atrium's cavity: moved away from its lining as far as it reaches in, and EMBED_DRAWN more
    RA = walls['right-atrium']; ra_in = trimesh.Trimesh(RA.tm.vertices, RA.tm.faces[RA.inner], process=False)
    shifted = 0.0
    for _ in range(4):
        q, _, fi = trimesh.proximity.closest_point(ra_in, msv)
        sd = np.einsum('ij,ij->i', msv - q, ra_in.face_normals[fi])
        if sd.max() <= -EMBED_DRAWN: break
        bad = sd > -EMBED_DRAWN; d = -unit(ra_in.face_normals[fi[bad]].mean(0))
        step = sd.max() + EMBED_DRAWN; msv = msv + d * step; shifted += step
    out['ms'] = (msv, msf)
    report(f'membranous septum: {mm(MS_LEN):.1f} mm from the crest of the muscular septum to the aortic valve (measured {mm(MS_LEN):.2f} ± 2.10), {mm(MS_W_DRAWN):.0f} mm wide, {mm(MS_THICK_DRAWN):.0f} mm thick; crest to aortic valve here {mm(np.linalg.norm(avp - crest)):.1f} mm')
    out['_linings'] = (RL, LL)
    return out


# ---------------------------------------------------------------------------------------------- the check over the beat
class Faces:
    """a set of faces of the scanned walls that a part must stay behind (sign +1: the side their normals point to is forbidden)"""
    def __init__(self, name, wall, mask): self.name, self.wall, self.mask = name, wall, mask


def filled_heart(H, V, report=print):
    """The heart filled in on a 1 mm grid, walls and cavities together (its chambers, valves and papillary muscles, the
    stubs of the great veins filled so that their openings are closed), as pericardium.py fills it; and its signed
    distance (negative inside)"""
    from pericardium import Grid, sample, winding, roll
    keys = [k for k in H if not any(x in k for x in ('artery', 'vein', 'sinus', 'node', 'bundle', 'purkinje', 'chordae'))]
    allv = np.concatenate([H[k][0] for k in keys])
    G = Grid(allv.min(0) - 0.012, allv.max(0) + 0.012, 0.001)
    shell = G.mark(np.concatenate([sample(*H[k], 0.0003) for k in keys])); shell = ndimage.binary_closing(shell, iterations=2)
    for k, (v, f) in V.items():
        sel = G.box(v.min(0) - 0.002, v.max(0) + 0.002); q = G.ijk[sel[winding(v, f, G.X[sel]) > 0.4]]
        shell[q[:, 0], q[:, 1], q[:, 2]] = True
    from scipy.spatial import ConvexHull, Delaunay
    ch = ConvexHull(allv); dl = Delaunay(allv[ch.vertices]); sel = G.box(allv.min(0), allv.max(0)); q = G.ijk[sel[dl.find_simplex(G.X[sel]) >= 0]]
    hull = np.zeros(G.dims, bool); hull[q[:, 0], q[:, 1], q[:, 2]] = True
    deep = ndimage.distance_transform_edt(hull) * G.h >= 0.008
    body = roll(G, shell | deep, 0.006)
    report(f'the heart filled in: {body.sum() * 1e-3:.0f} mL (walls, cavities, the stubs of the great veins)')
    return G, G.sdf(body).astype(np.float32)


WORST = {}


def check(parts, beat, G, sdf, report=print, reach=0.02, spacing=0.0004, near=0.003):
    """Does any part cross the faces it must stay behind, at any moment of any state? For each part and each set of faces
    it must stay behind, the faces within `reach` of it at rest are covered with points `spacing` apart; at every moment of
    every state the part's vertices and those faces' corners are moved by the app's own two fields, and each vertex's
    signed distance to the nearest moved point is taken along that point's moved face normal (positive: past the face, on
    the side it must not reach). Also, at rest, how deep each vertex lies inside the filled heart (the epicardium's other
    side). The largest signed distance over all moments is reported."""
    rows = {}
    K = np.array(beat.pairs)
    for key, (v, f), rules in parts:
        v = np.asarray(v, float); Mv = beat.read(v)
        inside = G.at(sdf, v); worst = np.full(len(v), -np.inf); rest = np.full(len(v), -np.inf); who = ['' for _ in v]
        for fs in rules:
            W = fs.wall; idx = np.where(fs.mask)[0]
            if not len(idx): continue
            cen = W.tm.triangles_center[idx]
            idx = idx[cKDTree(v).query(cen)[0] < reach]
            if not len(idx): continue
            tri = W.tm.faces[idx]; T0 = W.tm.vertices[tri]; area = W.tm.area_faces[idx]
            n = np.maximum(1, np.ceil(area / spacing ** 2)).astype(int); fi = np.repeat(np.arange(len(idx)), n)
            r = np.random.default_rng(0).random((len(fi), 2)); flip = r.sum(1) > 1; r[flip] = 1 - r[flip]
            bary = np.c_[1 - r.sum(1), r]
            Mt = [m.reshape(-1, 3, 3) for m in beat.read(T0.reshape(-1, 3))]
            this = np.full(len(v), -np.inf)
            S0 = np.einsum('ij,ijk->ik', bary, T0[fi])
            _, cand = cKDTree(S0).query(v, k=24)                         # the candidates for its nearest point, found at rest (the beat moves the two together)
            for pr in np.r_[[[0.0, 0.0]], K]:
                T = T0 + pr[0] * Mt[0] + pr[1] * Mt[1]
                nrm = units(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]))
                Sc = np.einsum('nkj,nkjd->nkd', bary[cand], T[fi[cand]])
                vm = v + pr[0] * Mv[0] + pr[1] * Mv[1]
                d2 = ((Sc - vm[:, None]) ** 2).sum(2); j = np.argmin(d2, 1); r_ = np.arange(len(v))
                sd = np.einsum('ij,ij->i', vm - Sc[r_, j], nrm[fi[cand[r_, j]]])
                sd = np.where(np.sqrt(d2[r_, j]) < near, sd, -np.sqrt(d2[r_, j]))   # (a face's side means something only close to it: a vertex that crosses is close to it as it does)
                this = np.maximum(this, sd)
                if not pr.any(): rest = np.maximum(rest, sd)
            if this.max() > worst.max(): who_max = fs.name
            worst = np.maximum(worst, this)
        WORST[key] = (worst, rest)
        rows[key] = dict(rest_mm=float(mm(rest.max())), worst_mm=float(mm(worst.max())), crossing=int((worst > 0).sum()), of=len(v),
                         rest_inside_mm=float(mm(-inside.max())), against=who_max if worst.max() > 0 else '')
        if worst.max() > 0:
            i = np.argmax(worst); rows[key]['at_mm'] = np.round(mm(v[i]), 1).tolist()
    report(f'over the beat ({len(K)} moments, all states): how far past the faces it must stay behind any vertex of each part goes (negative: it stays behind them), at rest and at worst')
    for k, r in rows.items():
        report(f'  {k:36s} at rest {r["rest_mm"]:+6.2f} mm, at worst {r["worst_mm"]:+6.2f} mm' + (f'   {r["crossing"]} of {r["of"]} vertices cross ({r["against"]}, worst at {r.get("at_mm")})' if r['crossing'] else '') + f'; outermost vertex {r["rest_inside_mm"]:.2f} mm inside the filled heart at rest')
    return rows


def jacobian(beat, pts, report=print, label=''):
    """the least determinant of the map p -> p + move(p) over the points given, at every moment: above zero, the map does not fold space (nothing passes through anything)"""
    h = 0.0005; worst = np.inf
    E = np.eye(3) * h; pts = np.asarray(pts, float)
    M0 = beat.read(pts); Mx = [beat.read(pts + E[a]) for a in range(3)]
    G = [np.stack([(Mx[a][f] - M0[f]) / h for a in range(3)], 2) for f in range(len(M0))]   # each field's gradient, once
    for pr in beat.pairs:
        J = sum(p * g for p, g in zip(pr, G)) + np.eye(3)
        dj = np.linalg.det(J)
        if dj.min() < worst: worst = float(dj.min()); where = pts[np.argmin(dj)]; at = pr
    report(f'the beat\'s map over {label}: least Jacobian determinant {worst:.3f} over all moments (above 0: no folding), at {np.round(mm(where)).tolist()} mm, factors {np.round(at, 3).tolist()}')
    return worst


# ---------------------------------------------------------------------------------------------- texts
FOSSA_TEXT = (
    'An oval hollow low on the septal wall of the right atrium, above and to the left of the opening of the inferior vena '
    'cava: the place of the foramen ovale of the fetus. Before birth, blood from the inferior vena cava is steered by the '
    'Eustachian valve across the right atrium and through the foramen ovale into the left atrium, by-passing the lungs. '
    'At birth the lungs open, pressure in the left atrium rises above the right, and the septum primum, a thin flap on the '
    'left side, is pressed against the septum secundum and later fuses with it: its floor is that flap, and its raised rim, '
    'the limbus, is the edge of the septum secundum. In about {pfo} % of adults the two never fuse: a patent foramen ovale, '
    'a slit under the upper rim of the fossa that opens when pressure in the right atrium rises (coughing, straining, '
    'releasing a Valsalva). Usually harmless, it can let a clot from a leg vein pass to the brain (a paradoxical embolism) and '
    'is looked for after a stroke with no other cause. Measured sizes differ between series: about 15 by 13 mm (Joshi), 17 by 19 mm '
    '(Kydd) and {t:.0f} by {v:.0f} mm (Kishve, 50 cadaveric hearts). Here it is drawn at {here0:.0f} by {here1:.0f} mm, within those, the largest of that shape whose rim fits on this '
    'scanned septum, with a floor {floor:.0f} mm thick (drawn: "thin" in the source).')
LIMBUS_TEXT = (
    'The raised oval margin of the fossa ovalis on the right atrial side of the septum, the free edge of the septum '
    'secundum. It is most distinct above and at the sides and missing below; the Eustachian valve\'s left horn runs '
    'on to it. A patent foramen ovale is a slit under its upper edge into the left atrium. It is drawn here as a ridge '
    '{w:.0f} mm wide and {h:.1f} mm high (drawn), open over the lowest part of its circle; raised in about 84 % of hearts.')
IAS_TEXT = (
    'The wall between the right and left atria. Most of it is muscle with a fold of the atrial walls (the septum '
    'secundum); its thin middle is the floor of the fossa ovalis, the fetal septum primum. An atrial septal defect is a '
    'hole in it, most often at the fossa (secundum type): blood passes from the left atrium to the right, the right heart '
    'is overloaded, and the second heart sound is widely split and fixed. On echocardiography it measures about {a:.0f} to '
    '{b:.0f} mm thick away from the fossa. In this model it is the tissue between the two scanned atrial cavities where '
    'their walls lie back to back: {here:.1f} mm thick at the median, over {area:.1f} cm2.')
CRISTA_TEXT = (
    'A smooth muscular ridge on the inside of the right atrium, from the front of the opening of the superior vena cava '
    'down the lateral wall to the front of the opening of the inferior vena cava. It marks where the smooth-walled sinus '
    'venarum behind it (from the embryonic sinus venosus, which received the veins) meets the rough, trabeculated part in '
    'front of it (the original atrium, with its pectinate muscles); outside, the terminal sulcus runs along the same line. '
    'The SA node lies at its upper end, under the outer surface. It conducts fast along its length and is where many focal '
    'atrial tachycardias start. A normal adult crista is about {L0} ± {L1} mm long and {t} mm thick. Here it is {here:.0f} mm '
    'long, longer than measured, because this scanned atrium is tall (it includes the first part of both venae cavae) and the '
    'crista is drawn the whole way from the SA node to the front of the inferior vena cava; drawn as a ridge {t} mm wide rising '
    '{rise} mm into the cavity.')
PECT_RA_TEXT = (
    'Parallel ridges of muscle on the inside of the right atrium\'s free wall and its auricle, running forwards from the '
    'crista terminalis like the teeth of a comb (hence the name); between them the wall is very thin. The smooth part '
    'behind the crista (the sinus venarum) and the smooth vestibule round the tricuspid valve have none. Blood can stagnate '
    'among them in atrial fibrillation. Their number, size and pattern vary from heart to heart; here {n} are drawn, '
    '{w:.0f} mm wide (drawn).')
PECT_LA_TEXT = (
    'The left atrium has pectinate muscles only in its auricle (the left atrial appendage), where they are fewer and '
    'smaller than on the right; the rest of its wall is smooth, much of it grown from the incorporated pulmonary veins. Its narrow, '
    'ridged appendage is where most clots form in atrial fibrillation (and is what an appendage-closure device seals). '
    'Drawn here as {n} small ridges in the last part of the scanned auricle (their size drawn).')
CSO_TEXT = (
    'The opening of the coronary sinus, which returns most of the heart\'s own venous blood, into the right atrium, between '
    'the opening of the inferior vena cava and the tricuspid valve. With the tendon of Todaro and the septal cusp of the '
    'tricuspid valve it bounds the triangle of Koch, where the AV node lies. It is about {d} mm across (autopsy average), '
    'and cardiologists pass catheters through it for pacing leads to the left ventricle (resynchronisation therapy). Drawn '
    'as a ring where the atlas\'s coronary sinus reaches the scanned atrium; the scanned wall itself has no opening there.')
THEBESIAN_TEXT = (
    'A thin semicircular fold of the lining on the rim of the coronary sinus opening, a remnant of the right valve of the '
    'embryonic sinus venosus. It is found in about {p:.0f} % of hearts, about {h} mm high, covering about half the opening '
    'on average; rarely it covers it all and blocks a catheter. Drawn here on the half of the rim towards the inferior vena '
    'cava (which half, drawn), {h} mm high.')
EUSTACHIAN_TEXT = (
    'A crescentic fold of the lining on the front rim of the opening of the inferior vena cava, another remnant of the '
    'right venous valve. In the fetus it is large and steers the well-oxygenated blood from the placenta (arriving by the '
    'inferior vena cava) across the right atrium to the foramen ovale and so into the left heart; after birth it is '
    'usually small, sometimes net-like (a Chiari network) or absent. Found in about {p:.0f} % of adults, about {h} mm high, '
    'covering about a fifth of the opening; its left end runs on to the front edge of the limbus. A large one can deflect '
    'a catheter coming up from the groin. Drawn {h} mm high on the front half of the opening (where the atlas\'s inferior '
    'vena cava meets the scanned atrium).')
MS_TEXT = (
    'The small thin fibrous part at the top of the interventricular septum, just under the aortic valve between its right '
    'and non-coronary cusps; the septal cusp of the tricuspid valve is attached across its right side, dividing it into a '
    'part between the left ventricle and the right atrium and a part between the two ventricles. The bundle of His runs '
    'along its lower edge, on the crest of the muscular septum. It is the commonest site of a ventricular septal defect '
    '(perimembranous), and why a valve implanted low in the aortic root can cause heart block. Its length below the '
    'aortic ring is about {L:.1f} mm on CT; drawn here as a plate {L:.1f} by {w:.0f} mm, {t:.0f} mm thick (width and '
    'thickness drawn), from the crest of the scanned muscular septum up to the aortic valve.')
SMT_TEXT = (
    'A thick muscular band of the right ventricle. Its body (the septal band) runs down the septum from below the '
    'pulmonary valve, and from its lower end the moderator band crosses the cavity to the base of the anterior papillary '
    'muscle. The right bundle branch runs inside the moderator band, so the impulse reaches that papillary muscle early and '
    'it tenses the tricuspid valve\'s chordae before the ventricle contracts. It may also help to limit overstretching '
    '(hence "moderator"). The band is about {t} mm thick and {L0} ± {L1} mm long ({a} to {b} mm); here {here:.0f} mm free '
    'across the cavity, laid along the course of this model\'s right bundle branch, which runs inside it. Ventricular '
    'arrhythmias can start in it, and pacing leads catch on it.')
CSV_TEXT = (
    'A thick muscular ridge on the inside of the right ventricle, arching over its roof between the tricuspid and '
    'pulmonary valves. It separates the inflow part (rough, with the tricuspid valve and its papillary muscles) from the '
    'outflow part, the smooth conus arteriosus (infundibulum) that leads up to the pulmonary valve; the septal band of the '
    'septomarginal trabecula meets it on the septum. In tetralogy of Fallot the outflow part is narrowed here. Drawn as a '
    'ridge {w:.0f} mm wide and {h:.0f} mm high (drawn) along the line halfway between the two valves on the scanned wall.')
TRAB_TEXT = (
    'Rounded and irregular ridges and columns of muscle covered by endocardium over the inner wall of the {side} '
    'ventricle, coarsest towards the apex. Some are ridges along their whole length, some are free in the middle, and the '
    'papillary muscles are the third kind. {extra} They may help to stop the lining sticking together as the ventricle '
    'empties. Drawn here as {n} ridges over the lower part of the cavity (their number and sizes drawn): the scan shows only '
    'the larger ones as its own surface.')


def past(v, rules, near=0.003):
    """at rest: how far each vertex lies past the nearest of each set of faces (positive: crossed), counted only within `near` of them"""
    out = np.full(len(v), -np.inf)
    for fs in rules:
        if not fs.mask.any(): continue
        if not hasattr(fs, 'sub'): fs.sub = trimesh.Trimesh(fs.wall.tm.vertices, fs.wall.tm.faces[fs.mask], process=False)
        q, d, fi = trimesh.proximity.closest_point(fs.sub, v)
        sd = np.einsum('ij,ij->i', v - q, fs.sub.face_normals[fi]); out = np.maximum(out, np.where(d < near, sd, -d))
    return out


def conform(v, rules, near=0.003, margin=CONFORM_DRAWN, rounds=4):
    """vertices that lie past a face they must stay behind (within `near` of it) moved back along its normal to `margin` short of it"""
    v = np.array(v, float); moved = np.zeros(len(v))
    for _ in range(rounds):
        hit = False
        for fs in rules:
            if not fs.mask.any(): continue
            if not hasattr(fs, 'sub'): fs.sub = trimesh.Trimesh(fs.wall.tm.vertices, fs.wall.tm.faces[fs.mask], process=False)
            q, d, fi = trimesh.proximity.closest_point(fs.sub, v)
            n = fs.sub.face_normals[fi]; sd = np.einsum('ij,ij->i', v - q, n)
            mg = np.broadcast_to(np.asarray(margin, float), (len(v),))
            bad = (d < near) & (sd > -mg)
            if bad.any():
                hit = True; step = sd[bad] + mg[bad]; v[bad] -= n[bad] * step[:, None]; moved[bad] += step
        if not hit: break
    return v, moved


def main(work, install=False):
    t0 = time.time()
    H, V = load(work, 'heart.json'), load(work, 'vessels.json')
    from pericardium import Grid
    G, sdf = filled_heart(H, V)
    whole = trimesh.Trimesh(*merge([H[k] for k in H if not any(x in k for x in ('artery', 'vein', 'sinus', 'node', 'bundle', 'purkinje', 'chordae'))]), process=False)
    global THICK, INSIDE
    INSIDE = lambda v: G.at(sdf, np.asarray(v, float)).max() < OUTSIDE_TOL_DRAWN
    THICK = lambda P, N: first_hit(whole, np.asarray(P) - np.asarray(N) * 0.0002, -units(np.asarray(N)))[0]
    walls = {k: Wall(*H[k], k, whole=whole, cache=os.path.join(work, f'faces2_{k}.npz')) for k in ('right-atrium', 'left-atrium', 'right-ventricle', 'left-ventricle', 'interventricular-septum')}
    for k, W in walls.items():
        # an inner face looks into the heart, not out of it (a face on the outside can see another chamber across a groove)
        into = G.at(sdf, W.tm.triangles_center + W.tm.face_normals * 0.0015) < 0
        W.inner &= into; W.outer = ~into
    for k, W in walls.items(): print(f'{k}: {W.inner.sum()} inner faces, {W.outer.sum()} outer, {len(W.inner) - W.inner.sum() - W.outer.sum()} other')
    sept, floor, limbus, sinfo = septum(walls['right-atrium'], walls['left-atrium'])
    # what must stay behind what: the epicardium (faces whose outside is outside the filled heart), each atrium's lining
    # (for the septum: never into a cavity), the septum's faces towards the other ventricle
    sep = walls['interventricular-septum']; c, n = sep.tm.triangles_center, sep.tm.face_normals
    tR, _ = first_hit(walls['right-ventricle'].tm, c + n * 0.0003, n); tL, _ = first_hit(walls['left-ventricle'].tm, c + n * 0.0003, n)
    epi = [Faces('epicardium of ' + k, W, W.outer) for k, W in walls.items() if W.outer.any()]
    RAi, LAi = Faces('right atrial lining', walls['right-atrium'], lining_faces(walls['right-atrium'], walls['left-atrium'])), Faces('left atrial lining', walls['left-atrium'], lining_faces(walls['left-atrium'], walls['right-atrium']))
    toL, toR = Faces('septum, left face', sep, np.isfinite(tL) & (tL < tR)), Faces('septum, right face', sep, np.isfinite(tR) & (tR < tL))
    for x in epi: print(f'{x.name}: {x.mask.sum()} faces')
    A = atria(H, V, walls, sinfo)
    RVr, LVr = epi + [toL], epi + [toR]
    Vn = ventricles(H, walls, cross={'right': lambda v: past(v, RVr).max(), 'left': lambda v: past(v, LVr).max()})
    RL, LL = Vn.pop('_linings')
    print(f'built in {time.time() - t0:.0f} s')
    P = [('interatrial-septum', sept, epi + [RAi, LAi]), ('fossa-ovalis', floor, epi + [RAi, LAi]), ('limbus-fossae-ovalis', limbus, epi + [LAi]),
         ('crista-terminalis', A['crista'], epi), ('pectinate-muscles-right-atrium', A['pect_ra'], epi), ('pectinate-muscles-left-auricle', A['pect_la'], epi),
         ('opening-of-coronary-sinus', A['cso'], epi), ('valve-of-coronary-sinus', A['thebesian'], epi), ('valve-of-inferior-vena-cava', A['eustachian'], epi),
         ('membranous-septum', Vn['ms'], epi + [RAi]), ('septomarginal-trabecula', Vn['smt'], epi + [toL]), ('crista-supraventricularis', Vn['csv'], epi + [toL]),
         ('trabeculae-carneae-right-ventricle', Vn['trab_rv'], epi + [toL]), ('trabeculae-carneae-left-ventricle', Vn['trab_lv'], epi + [toR])]
    P2 = []
    for key, (v, f), rules in P:
        v2, moved = conform(v, rules)
        if moved.any(): print(f'{key}: {(moved > 0).sum()} of {len(v)} vertices moved back behind a wall they had been drawn past, by up to {mm(moved.max()):.2f} mm')
        P2.append((key, (v2, f), rules))
    P = P2
    sys.path.insert(0, HERE); from pericardium import Beat
    beat = Beat(json.load(open(os.path.join(work, 'fields.json'))))
    res = check(P, beat, G, sdf)
    # where the beat still carries a vertex past a wall, it is moved back at rest by as much as it went past, and checked again
    if any(r['crossing'] for r in res.values()):
        P2 = []
        for key, (v, f), rules in P:
            if res[key]['crossing']:
                worst, rest = WORST[key]; extra = np.where(worst > 0, worst - np.minimum(rest, 0) + CONFORM_DRAWN, CONFORM_DRAWN)
                v, moved = conform(v, rules, margin=extra)
                print(f'{key}: {(moved > 0).sum()} vertices moved back by up to {mm(moved.max()):.2f} mm, so that the beat keeps them behind the wall')
            P2.append((key, (v, f), rules))
        P = P2
        res = check(P, beat, G, sdf)
    jac = {k: jacobian(beat, np.asarray(vf[0]), label=k) for k, vf, _ in P}
    # and over the scanned heart itself and the stubs of its vessels (both fields move heart, artery and vein tissue)
    scanned = {k: jacobian(beat, v, label='the scanned ' + k) for k, (v, f) in list(H.items()) + list(V.items())}
    k = min(scanned, key=scanned.get)
    print(f'over the scanned heart and its vessels ({len(scanned)} meshes): least Jacobian determinant {scanned[k]:.3f} ({k}); {sum(x <= 0 for x in scanned.values())} meshes fold')
    json.dump({'parts': res, 'least_jacobian': jac, 'least_jacobian_scanned': scanned, 'moments': len(beat.pairs)}, open(os.path.join(work, 'landmarks_check.json'), 'w'), indent=1)
    np.savez_compressed(os.path.join(work, 'landmarks.npz'), **{k + '|v': v for k, (v, f), _ in P}, **{k + '|f': f for k, (v, f), _ in P})
    write(work, H, P, sinfo, A, Vn, res, install)


def write(work, H, P, sinfo, A, Vn, res, install):
    geo = {k: vf for k, vf, _ in P}
    RA_, LA_ = ['Right atrium', 'Heart.g'], ['Left atrium', 'Heart.g']
    RV_, LV_ = ['Right ventricle', 'Heart.g'], ['Left ventricle', 'Heart.g']
    S_ = ['Interatrial septum', 'Heart.g']
    ct_len = np.linalg.norm(np.diff(A['crista'][0][::10], axis=0), axis=1).sum()
    E = [
        ('interatrial-septum', 'Interatrial septum', ['Heart.g'], 'heart', IAS_TEXT.format(a=IAS_MM[0], b=IAS_MM[1], here=sinfo['thick'] * 1000, area=sinfo['area'] * 1e4), {}),
        ('fossa-ovalis', 'Fossa ovalis', S_, 'heart', FOSSA_TEXT.format(pfo=PFO_SHARE, t=FOSSA_MM[0], v=FOSSA_MM[1], r0=FOSSA_RANGE_MM[0][0], r1=FOSSA_RANGE_MM[0][1], here0=sinfo['size'][0] * 1000, here1=sinfo['size'][1] * 1000, floor=FLOOR_DRAWN * 1000), {'color': PALE_DRAWN}),
        ('limbus-fossae-ovalis', 'Limbus of fossa ovalis', S_, 'heart', LIMBUS_TEXT.format(w=LIMBUS_W_DRAWN * 1000, h=LIMBUS_RISE_DRAWN * 1000), {}),
        ('crista-terminalis', 'Crista terminalis', RA_, 'heart', CRISTA_TEXT.format(L0=CT_LEN_MM[0], L1=CT_LEN_MM[1], t=CT_THICK * 1000, here=A['_ct_len'], rise=CT_RISE_DRAWN * 1000), {}),
        ('pectinate-muscles-right-atrium', 'Pectinate muscles of right atrium', RA_, 'heart', PECT_RA_TEXT.format(n=A.get('_n_ra', PECT_N_DRAWN), w=PECT_W_DRAWN * 1000), {}),
        ('pectinate-muscles-left-auricle', 'Pectinate muscles of left auricle', LA_, 'heart', PECT_LA_TEXT.format(n=A['_n_la']), {}),
        ('opening-of-coronary-sinus', 'Opening of coronary sinus', RA_, 'vein', CSO_TEXT.format(d=CSO_MM), {}),
        ('valve-of-coronary-sinus', 'Valve of coronary sinus (Thebesian valve)', RA_, 'ligament', THEBESIAN_TEXT.format(p=THEBESIAN_PCT, h=THEBESIAN_MM), {'color': PALE_DRAWN}),
        ('valve-of-inferior-vena-cava', 'Valve of inferior vena cava (Eustachian valve)', RA_, 'ligament', EUSTACHIAN_TEXT.format(p=EUSTACHIAN_PCT, h=EUSTACHIAN_MM), {'color': PALE_DRAWN}),
        ('membranous-septum', 'Membranous part of interventricular septum', ['Interventricular septum', 'Heart.g'], 'ligament', MS_TEXT.format(L=MS_LEN * 1000, w=MS_W_DRAWN * 1000, t=MS_THICK_DRAWN * 1000), {'color': PALE_DRAWN}),
        ('septomarginal-trabecula', 'Septomarginal trabecula (moderator band)', RV_, 'heart', SMT_TEXT.format(t=MB_THICK * 1000, L0=MB_LEN_MM[0], L1=MB_LEN_MM[1], a=MB_LEN_MM[2], b=MB_LEN_MM[3], here=Vn['_mb']), {}),
        ('crista-supraventricularis', 'Crista supraventricularis', RV_, 'heart', CSV_TEXT.format(w=CSV_W_DRAWN * 1000, h=CSV_RISE_DRAWN * 1000), {}),
        ('trabeculae-carneae-right-ventricle', 'Trabeculae carneae of right ventricle', RV_, 'heart', TRAB_TEXT.format(side='right', n=Vn['_n_trab_rv'], extra='In the right ventricle they are coarse, and the smooth outflow part (the conus arteriosus) has none.'), {}),
        ('trabeculae-carneae-left-ventricle', 'Trabeculae carneae of left ventricle', LV_, 'heart', TRAB_TEXT.format(side='left', n=Vn['_n_trab_lv'], extra='In the left ventricle they are finer, and the outflow below the aortic valve is smooth.'), {}),
    ]
    meta = json.load(open(os.path.join(work, 'landmarks_meta.json'))) if os.path.exists(os.path.join(work, 'landmarks_meta.json')) else {}
    w = Writer(); organs = {}
    for zid, name, parents, tissue, desc, extra in E:
        v, f = (np.asarray(x) for x in geo[zid])
        w.node(zid, [(w.material('tissue_' + tissue), v.astype(float), vertex_normals(v.astype(float), f), None, f)])
        lo, hi = src(v.min(0)), src(v.max(0))
        organs[zid] = {'id': zid, 'name': name, 'source_name': name, 'side': None, 'role': 'organ', 'system': 'cardiovascular', 'parents': parents, 'tissue': tissue, 'tissues': [tissue],
                       'source_material': 'inhouse', 'optional': False, 'tris_source': int(len(f)), 'tris': int(len(f)), 'description': desc + SRC_IN, 'file': 'heart_landmarks.glb', **extra,
                       'bbox': {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]}}
    out = os.path.join(work, 'heart_landmarks.glb'); w.save(out)
    json.dump(organs, open(os.path.join(work, 'landmarks_organs.json'), 'w'), indent=1)
    print(f'heart_landmarks.glb: {len(organs)} structures, {sum(o["tris"] for o in organs.values()):,} triangles, {os.path.getsize(out) / 1e6:.2f} MB')
    if install:
        assets = os.path.join(HERE, '..', '..', 'web', 'public', 'assets'); mpath = os.path.join(assets, 'manifest.json')
        text = open(mpath).read(); man = json.loads(text)
        assert json.dumps(man, indent=1) == text, 'the manifest does not round-trip through json.dumps(indent=1)'
        sysm = man['systems']['cardiovascular']
        for zid, o in organs.items():
            if zid in man['organs']: sysm['meshes'] -= 1; sysm['tris'] -= man['organs'][zid]['tris']
            man['organs'][zid] = o; sysm['meshes'] += 1; sysm['tris'] += o['tris']
        man['files'] = sorted({o['file'] for o in man['organs'].values() if o.get('file')})
        import shutil; shutil.copy(out, os.path.join(assets, 'heart_landmarks.glb'))
        s = json.dumps(man, indent=1); assert json.loads(s) == man
        open(mpath, 'w').write(s)
        print('installed: then  cd ../../web && node scripts/optimize.mjs heart_landmarks && rm public/assets/heart_landmarks.glb')


if __name__ == '__main__':
    main(sys.argv[1], '--install' in sys.argv)
