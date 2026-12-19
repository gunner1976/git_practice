"""The heart as it ships: the scanned heart (fit.py), the atlas's coronary vessels laid on it, and what no open scan
has, built on it to published sizes: the chordae tendineae and the conducting system.

    python3 build.py <work dir>     after fit.py; writes <work>/heart.glb, heart_organs.json and pictures

Sizes of what is modelled (see the README for which were checked against a source):
  chordae tendineae   0.5 mm thick (0.36 mm after they split), 10-25 mm long, about ten from each large papillary muscle
  SA node             about 15 x 3 x 1 mm, under the outer lining where the superior vena cava meets the right atrium
  AV node             about 6 x 3 x 2 mm, in the floor of the right atrium by the septal cusp of the tricuspid valve
  bundle of His       about 2 mm thick, from the AV node to the crest of the muscular septum
  bundle branches     about 1 mm, down the two faces of the septum; Purkinje fibres about 0.5 mm, under the lining
  SA nodal artery     from the first part of the right coronary artery up the right atrium to the SA node, round the
                      end of the superior vena cava; AV nodal artery from the right coronary artery at the crux into the
                      floor of the right atrium to the AV node (both drawn about 1 mm across: NODAL_ARTERY_R_DRAWN)

The posterior interventricular (posterior descending) artery is not in the atlas's file. It is taken from BodyParts3D
(DBCLS, CC BY 4.0: the model the atlas itself was made from), whose OBJ files for it (FJ2692-FJ2700, with its two
septal branches FJ2735-FJ2736, and the trunk of the right coronary artery FJ2723 to place them) go in <work>/bp3d/.
They are moved onto the atlas's heart by the shift that lays BodyParts3D's right coronary trunk on the atlas's, and
then laid on the scanned heart like the atlas's own vessels.
"""
import json, os, sys
import numpy as np, trimesh
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'skin'))
from common import merge, sample_surface, preview
from wrap import vertex_normals
from glbwrite import Writer
from female_parts import tube, spline, join
from fit import envelope, VENTRICLES, ATRIA

SCAN = ' From a scan: the heart of the Visible Human Male (HuBMAP Human Reference Atlas, CC BY 4.0), fitted to this body.'
DRAWN = ' Modelled on the scanned heart to published sizes; not itself from a scan, so its exact course is approximate.'
unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
src = lambda p: [p[0], -p[2], p[1]]                                    # app space (y up) -> the manifest's (z up)


def simplify(v, f, target):
    if len(f) <= target: return np.asarray(v, float), np.asarray(f)
    import fast_simplification
    v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int64), target_reduction=1 - target / len(f))
    return v2.astype(float), f2.astype(np.int64)


def free_run(tm, p, n, reach=0.09):
    """how far a ray from each point along its normal runs before it meets the mesh again (inf: never)"""
    out = np.full(len(p), np.inf)
    for at in range(0, len(p), 1000):
        o, d = p[at:at + 1000] + n[at:at + 1000] * 0.0004, n[at:at + 1000]
        loc, ray, _ = tm.ray.intersects_location(o, d, multiple_hits=False)
        out[at + ray] = np.linalg.norm(loc - o[ray], axis=1)
    return out


class Lining:
    """the inner lining of a cavity as points with normals: what a path along the wall is laid on (`septal`: which of them are on the septum)"""
    def __init__(self, p, n, septal): self.p, self.n, self.septal, self.tree = p, n, septal, cKDTree(p)
    def at(self, q, lift=0.0004): i = self.tree.query(q)[1]; return self.p[i] + self.n[i] * lift
    def normal(self, q): return self.n[self.tree.query(q)[1]]

    def path(self, a, b, among=None, lift=0.0005):
        """the shortest way along the wall from a to b (to the point nearest b that can be reached; `among`: of these points only)"""
        from scipy.sparse import csr_matrix
        from scipy.sparse.csgraph import dijkstra
        if not hasattr(self, 'g'):
            d, i = self.tree.query(self.p, k=10); n = len(self.p)
            rows, cols, w = np.repeat(np.arange(n), 9), i[:, 1:].ravel(), d[:, 1:].ravel(); ok = w < 0.006
            self.g = csr_matrix((w[ok], (rows[ok], cols[ok])), shape=(n, n))
        ia = self.tree.query(a)[1]
        dist, pred = dijkstra(self.g, directed=False, indices=ia, return_predecessors=True)
        cand = np.where(np.isfinite(dist) & (True if among is None else among))[0]
        k = cand[np.argmin(np.linalg.norm(self.p[cand] - b, axis=1))]; chain = [k]
        while chain[-1] != ia: chain.append(pred[chain[-1]])
        pts = (self.p[chain] + self.n[chain] * lift)[::-1]
        keep = [pts[0]]
        for q in pts[1:]:
            if np.linalg.norm(q - keep[-1]) > 0.003: keep.append(q)
        if np.linalg.norm(pts[-1] - keep[-1]) > 1e-4: keep.append(pts[-1])
        keep = np.array(keep)
        if len(keep) > 2: keep[1:-1] = (keep[:-2] + 2 * keep[1:-1] + keep[2:]) / 4      # the zigzag of a path from point to point, smoothed
        return keep

    def tree_of(self, start, heading, rng, gens=4, length=0.011, spread=0.6):
        """a branching net over the wall: each twig runs on, then forks"""
        twigs, todo = [], [(self.at(start), unit(heading), 0)]
        while todo:
            p, d, g = todo.pop()
            path = [p]
            for _ in range(5):
                n = self.normal(p); d = unit(d - n * (d @ n))
                q = self.at(p + d * length * (0.7 + 0.5 * rng.random()) / 5, 0.0005)
                if np.linalg.norm(q - p) < 1e-4: break
                d = unit(q - p); path.append(q); p = q
            if len(path) > 2: twigs.append(np.array(path))
            if g < gens and len(path) > 2:
                n = self.normal(p)
                for sgn in (-1, 1):
                    ang = sgn * spread * (0.6 + 0.8 * rng.random())
                    todo.append((p, unit(d * np.cos(ang) + np.cross(n, d) * np.sin(ang)), g + 1))
        return twigs


# the nodal arteries: radius, metres. Drawn: about 1 mm across, the order of the published calibre of the SA nodal artery
# at its origin (about 1 to 2 mm in angiographic and cadaver series; not checked against one source here)
NODAL_ARTERY_R_DRAWN = 0.0005
# where the SA nodal artery leaves the right coronary artery: this far along it from the aortic root, metres. Drawn
# (it arises from the first 1 to 2 cm of the right coronary artery in about 60 % of hearts, Gray's Anatomy)
SA_ARTERY_ORIGIN_DRAWN = 0.012
BP3D = {'posterior-interventricular-artery': ['FJ2692', 'FJ2693', 'FJ2694', 'FJ2695', 'FJ2696', 'FJ2697', 'FJ2698', 'FJ2699', 'FJ2700'],
        'septal-branches-of-posterior-interventricular-artery': ['FJ2735', 'FJ2736']}


def read_obj(path):
    v, f = [], []
    for line in open(path):
        if line.startswith('v '): v.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('f '): f.append([int(x.split('/')[0]) - 1 for x in line.split()[1:4]])
    return np.array(v), np.array(f)


def bodyparts3d(work, atlas, report=print):
    """BodyParts3D's posterior interventricular artery on the atlas's heart: BodyParts3D is in millimetres, z up, y to the
    back; the atlas is the same body, moved and a little reshaped, so a shift found from the trunk of the right coronary
    artery (nearest points, repeated) carries it over"""
    d = os.path.join(work, 'bp3d')
    if not os.path.isdir(d): return {}
    to_app = lambda m: np.c_[m[:, 0], m[:, 2], -m[:, 1]] / 1000.0
    trunk = to_app(read_obj(os.path.join(d, 'FJ2723.obj'))[0])
    rca = atlas['right-coronary-artery'][0]; tree = cKDTree(rca); off = rca.mean(0) - trunk.mean(0)
    for _ in range(40): off += (rca[tree.query(trunk + off)[1]] - (trunk + off)).mean(0)
    report(f'BodyParts3D right coronary trunk on the atlas\'s: shift {np.round(off * 1000, 1).tolist()} mm, then {tree.query(trunk + off)[0].mean() * 1000:.1f} mm apart (mean)')
    out = {}
    for zid, ids in BP3D.items():
        out[zid] = join([(to_app(v) + off, f) for v, f in (read_obj(os.path.join(d, i + '.obj')) for i in ids)])
    return out


def nodal_arteries(vessels, P, atlas, cond_pts, epi_ra, report=print):
    """The SA nodal and AV nodal arteries, from the right coronary artery as laid on the scanned heart (right dominant)"""
    rca = vessels['right-coronary-artery'][0]
    aorta = atlas['ascending-aorta'][0]
    root = rca[np.argmin(cKDTree(aorta).query(rca)[0])]                 # where it leaves the aorta
    # along the artery: a chain of its points from the root, by nearest steps
    order = np.argsort(np.linalg.norm(rca - root, axis=1))
    o = rca[order[np.argmin(np.abs(np.linalg.norm(rca[order] - root, axis=1) - SA_ARTERY_ORIGIN_DRAWN))]]
    sa, p_av = cond_pts['sa'], cond_pts['av']
    lining = Lining(epi_ra[0], epi_ra[1], np.zeros(len(epi_ra[0]), bool))
    w = lining.path(o, sa[0], lift=0.0008)
    w = np.vstack([o, w, sa[len(sa) // 2]])
    sa_art = tube(spline(w, per=3), NODAL_ARTERY_R_DRAWN, 7)
    run = lambda q: np.linalg.norm(np.diff(q, axis=0), axis=1).sum() * 1000
    report(f'SA nodal artery: {run(w):.0f} mm, from {np.linalg.norm(o - root) * 1000:.0f} mm along the right coronary artery to the middle of the SA node')
    pda = vessels['posterior-interventricular-artery'][0]
    crux = rca[np.argmin(cKDTree(pda).query(rca)[0])]
    gap = cKDTree(pda).query(crux)[0]
    mid = (crux + p_av) / 2 + unit(P['VH_M_right_cardiac_atrium'][0].mean(0) - (crux + p_av) / 2) * 0.002
    av_line = spline([crux, mid, p_av], per=8)
    report(f'AV nodal artery: {run(av_line):.0f} mm from the right coronary artery at the crux (where the posterior interventricular artery starts, {gap * 1000:.1f} mm from it) to the AV node')
    return sa_art, tube(av_line, NODAL_ARTERY_R_DRAWN, 7)


def lay_vessels(atlas, names, walls, E, En, report=print):
    """The atlas's vessels that lie on its heart, laid on the scanned heart: each point keeps its height over the surface."""
    tm = trimesh.Trimesh(*walls, process=False); tree = cKDTree(E); out = {}
    before, after = [], []
    for n in names:
        v, f = atlas[n]
        h = trimesh.proximity.closest_point(tm, v)[1]
        d, i = tree.query(v)
        w = np.clip((0.014 - h) / 0.008, 0, 1)                           # on the heart: in full; a centimetre off it (the aorta's wall): not at all
        disp = (E[i] + En[i] * h[:, None] - v) * w[:, None]
        dd, ii = cKDTree(v).query(v, k=min(48, len(v))); ww = np.exp(-(dd / 0.004) ** 2)   # one shift for a whole cross-section, smooth along the vessel
        v2 = v + (disp[ii] * ww[..., None]).sum(1) / ww.sum(1)[:, None]
        out[n] = (v2, f); before.append(d[w > 0.5]); after.append(tree.query(v2)[0][w > 0.5])
    b, a = np.concatenate(before), np.concatenate(after)
    report(f'vessels on the heart: {len(names)} laid on the scanned surface; from it {b.mean() * 1000:.1f} mm mean ({np.percentile(b, 95) * 1000:.1f} at the 95th percentile) before, {a.mean() * 1000:.1f} ({np.percentile(a, 95) * 1000:.1f}) after; moved up to {max(np.linalg.norm(out[n][0] - atlas[n][0], axis=1).max() for n in names) * 1000:.1f} mm')
    return out


def chordae(valve, muscles, rng, report=print, name=''):
    """Cords from the tips of the papillary muscles to the free edges of the cusps: each splits in three before it arrives."""
    vv = valve[0]; cv = vv.mean(0)
    a = unit(np.mean([m[0].mean(0) for m in muscles], axis=0) - cv)       # from the valve into the ventricle
    proj = (vv - cv) @ a
    margin = vv[proj > np.percentile(proj, 86)]
    tips = []
    for mv, _ in muscles:
        pm = (mv - cv) @ a; tips.append(mv[pm <= np.percentile(pm, 14)])
    owner = np.argmin(np.linalg.norm(margin[:, None] - np.array([t.mean(0) for t in tips])[None], axis=2), axis=1)
    parts, lengths = [], []
    for k, (mv, _) in enumerate(muscles):
        mine = margin[owner == k]
        if len(mine) < 3: continue
        n = 11 if np.linalg.norm(mv.max(0) - mv.min(0)) > 0.02 else 5
        pick = [mine[rng.integers(len(mine))]]
        for _ in range(n - 1): pick.append(mine[np.argmax(np.min(np.linalg.norm(mine[:, None] - np.array(pick)[None], axis=2), axis=1))])
        for e in pick:
            s = tips[k][rng.integers(len(tips[k]))]
            b = s + (e - s) * 0.62 + rng.normal(scale=0.0006, size=3)
            parts.append(tube(spline([s, (s + b) / 2 + rng.normal(scale=0.0006, size=3), b], per=5), 0.00025, 6))
            near = mine[np.argsort(np.linalg.norm(mine - e, axis=1))[:40]]
            for t in [e] + [near[rng.integers(len(near))] for _ in range(2)]:
                parts.append(tube(spline([b, (b + t) / 2 + rng.normal(scale=0.0003, size=3), t], per=4), 0.00018, 5))
            lengths.append(np.linalg.norm(e - s))
    L = np.array(lengths) * 1000
    report(f'chordae tendineae{name}: {len(L)} cords from {len(muscles)} papillary muscles, {L.mean():.0f} mm long on average ({L.min():.0f}-{L.max():.0f}), {len(L) * 3} insertions')
    return join(parts)


def conduction(P, atlas, lining, epi_ra, rng, report=print):
    out = {}
    # SA node: where the superior vena cava meets the right atrium, at the front and outer side, under the outer lining
    svc = atlas['superior-vena-cava'][0]; low = svc[svc[:, 1] < np.percentile(svc[:, 1], 15)]; c = low.mean(0); r = np.linalg.norm(low - c, axis=1).mean()
    tree = cKDTree(epi_ra[0])
    p = epi_ra[0][tree.query(c + r * unit(np.array([-0.75, -0.3, 0.6])))[1]]
    path = [p]
    for _ in range(7):
        p = epi_ra[0][tree.query(p + np.array([-0.0004, -0.002, 0.0003]))[1]]; path.append(p)
    path = np.array(path); path = path + np.array([epi_ra[1][tree.query(q)[1]] for q in path]) * 0.0006
    t = np.linspace(0, 1, 25); sa = spline(path, per=3)[:25]
    taper = 0.3 + 0.7 * np.sin(np.pi * np.linspace(0.05, 0.95, len(sa)))
    out['sa'] = tube(sa, 0.0006 * taper, 10, up=np.mean([epi_ra[1][tree.query(q)[1]] for q in sa], axis=0), flat=0.0015 * taper)   # 3 mm wide, about 1 mm thick
    report(f'SA node: {np.linalg.norm(np.diff(sa, axis=0), axis=1).sum() * 1000:.0f} mm long, {np.linalg.norm(path[0] - c) * 1000:.0f} mm from the middle of the end of the superior vena cava (its radius there {r * 1000:.0f} mm)')

    # AV node: in the floor of the right atrium, on the septum, between the opening of the coronary sinus and the
    # septal cusp of the tricuspid valve
    tri, mit = P['VH_M_tricuspid_valve'][0], P['VH_M_mitral_valve'][0]
    rv_pap = [P['VH_M_papillary_muscle_of_heart_' + n][0] for n in ('anterior', 'medial', 'posterior')]
    a_t = unit(np.mean([m.mean(0) for m in rv_pap], axis=0) - tri.mean(0))
    pr = (tri - tri.mean(0)) @ a_t; ann = tri[pr < np.percentile(pr, 20)]
    p_ann = ann[np.argmin(np.linalg.norm(ann - mit.mean(0), axis=1))]
    cs = atlas['coronary-sinus'][0]; ostium = cs[np.argmin(np.linalg.norm(cs - tri.mean(0), axis=1))]
    u = unit(ostium - p_ann)
    ra = trimesh.Trimesh(*P['VH_M_right_cardiac_atrium'], process=False)
    p_av = trimesh.proximity.closest_point(ra, [p_ann - a_t * 0.004 + u * 0.005])[0][0]
    av = np.array([p_av + u * k for k in np.linspace(-0.003, 0.003, 9)])
    out['av'] = tube(av, 0.0015 * (0.25 + 0.75 * np.sin(np.pi * np.linspace(0.04, 0.96, 9))), 10)
    report(f'AV node: {np.linalg.norm(p_av - p_ann) * 1000:.0f} mm from the septal side of the tricuspid ring, {np.linalg.norm(p_av - ostium) * 1000:.0f} mm from the coronary sinus')

    # bundle of His: on from the AV node to the crest of the muscular septum
    sep = P['VH_M_interventricular_septum'][0]
    crest = sep[np.argmin(np.linalg.norm(sep - p_av, axis=1))]
    his = spline([av[-3] if np.linalg.norm(av[-1] - crest) < np.linalg.norm(av[0] - crest) else av[2], (p_av + crest) / 2 + a_t * 0.001, crest], per=6)
    out['his'] = tube(his, 0.001, 8)
    report(f'bundle of His: {np.linalg.norm(np.diff(his, axis=0), axis=1).sum() * 1000:.0f} mm from the AV node to the crest of the septum')

    # the branches, down the two faces of the septum, and the Purkinje fibres from their ends
    L, R = lining['left'], lining['right']
    a_m = unit(np.mean([P['VH_M_papillary_muscle_of_heart_' + n][0].mean(0) for n in ('anterolateral', 'posteromedial')], axis=0) - mit.mean(0))
    base = lambda v, a, c: v[np.argmax((v - c) @ a)]                      # the end of a papillary muscle away from its valve
    apex_l = L.p[np.argmax((L.p - mit.mean(0)) @ a_m)]
    left, purk = [], []
    run = lambda w: np.linalg.norm(np.diff(w, axis=0), axis=1).sum() * 1000
    goals = (base(P['VH_M_papillary_muscle_of_heart_anterolateral'][0], a_m, mit.mean(0)), base(P['VH_M_papillary_muscle_of_heart_posteromedial'][0], a_m, mit.mean(0)), apex_l)
    for k, goal in enumerate(goals):
        w = np.vstack([crest, L.path(crest, goal)])
        if k == 2: left.append(tube(spline(w[:max(3, len(w) // 3)], per=3), 0.0008, 7))     # the stem, before it fans out
        left.append(tube(spline(w, per=3), 0.0005, 6))
        report(f'  left fascicle {k + 1}: {run(w):.0f} mm along the wall, ending {np.linalg.norm(w[-1] - goal) * 1000:.0f} mm from its goal')
        for t in L.tree_of(w[-1], w[-1] - w[-2], rng): purk.append(tube(spline(t, per=2), 0.00025, 5))
    out['left'] = join(left)
    # the right branch: down the septum, then across the cavity to the anterior papillary muscle (in life, in the moderator band)
    goal_r = base(P['VH_M_papillary_muscle_of_heart_anterior'][0], a_t, tri.mean(0))
    apex_r = R.p[np.argmax((R.p - tri.mean(0)) @ a_t)]
    w = np.vstack([crest, R.path(crest, goal_r, among=R.septal)])
    report(f'  right branch: {run(w):.0f} mm down the septum, then {np.linalg.norm(w[-1] - goal_r) * 1000:.0f} mm across to the anterior papillary muscle')
    for t in R.tree_of(w[-1], w[-1] - w[-2], rng, gens=3): purk.append(tube(spline(t, per=2), 0.00025, 5))
    w2 = R.path(w[-1], apex_r)
    for t in R.tree_of(w2[-1], w2[-1] - w2[-2], rng, gens=4): purk.append(tube(spline(t, per=2), 0.00025, 5))
    purk.append(tube(spline(w2, per=3), 0.0003, 5))
    across = spline([w[-1], (w[-1] + goal_r) / 2 + a_t * 0.002, goal_r], per=6)
    out['right'] = join([tube(spline(w, per=3), 0.0005, 6), tube(across, 0.0006, 6)])
    for t in R.tree_of(R.at(goal_r), unit(apex_r - goal_r), rng, gens=4): purk.append(tube(spline(t, per=2), 0.00025, 5))
    out['purkinje'] = join(purk)
    report(f'Purkinje fibres: {len(purk)} twigs')
    out['_points'] = {'sa': sa, 'av': p_av}
    return out


def main(work):
    d = np.load(os.path.join(work, 'fitted.npz'))
    P = {n: (d[n + '|v'], d[n + '|f']) for n in sorted({k.split('|')[0] for k in d.files})}
    a = json.load(open(os.path.join(work, 'atlas.json')))
    atlas = {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3)) for k, o in a.items()}
    rng = np.random.default_rng(11)

    # the outer surface, and the linings of the two ventricles
    hv, hf = merge([P[n] for n in VENTRICLES + ATRIA])
    lining = {}
    samples = {n: sample_surface(*P[n], 9000, seed=i)[:2] for i, n in enumerate(VENTRICLES)}
    cache = os.path.join(work, 'surfaces.npz')                       # the slow part (rays), kept while the fit is unchanged
    if os.path.exists(cache) and os.path.getmtime(cache) > os.path.getmtime(os.path.join(work, 'fitted.npz')):
        c = np.load(cache); E, En = c['E'], c['En']; run = {n: c[n] for n in VENTRICLES}
    else:
        sv, sf = simplify(hv, hf, 40000)
        E, En = envelope(sv, sf, 40000, seed=3)
        tm = trimesh.Trimesh(sv, sf, process=False)
        run = {n: free_run(tm, *samples[n]) for n in VENTRICLES}
        np.savez_compressed(cache, E=E, En=En, **run)
    inner = {n: (run[n] > 0.004) & np.isfinite(run[n]) for n in VENTRICLES}       # faces a cavity: room in front of it, and a wall beyond
    cl = samples[VENTRICLES[0]][0][inner[VENTRICLES[0]]].mean(0)
    sp, sn = samples[VENTRICLES[2]]; si = inner[VENTRICLES[2]]; to_left = ((cl - sp) * sn).sum(1) > 0
    for side, wall, pick in (('left', VENTRICLES[0], si & to_left), ('right', VENTRICLES[1], si & ~to_left)):
        p = np.vstack([samples[wall][0][inner[wall]], sp[pick]]); n = np.vstack([samples[wall][1][inner[wall]], sn[pick]])
        lining[side] = Lining(p, n, np.arange(len(p)) >= inner[wall].sum())
    print(f'linings: left ventricle {len(lining["left"].p)} points, right {len(lining["right"].p)}')
    rp, rn = sample_surface(*P['VH_M_right_cardiac_atrium'], 12000, seed=9)[:2]
    near = cKDTree(E).query(rp)[0] < 0.001
    epi_ra = (rp[near], rn[near])

    walls = merge([atlas[n] for n in ('left-ventricle', 'right-ventricle', 'left-atrium', 'right-atrium')])
    atlas.update(bodyparts3d(work, atlas))
    on_heart = [n for n in atlas if any(k in n for k in ('coronary-artery', 'interventricular', 'circumflex', 'cardiac-vein', 'coronary-sinus'))]
    vessels = lay_vessels(atlas, on_heart, walls, E, En)

    pap = lambda *names: [P['VH_M_papillary_muscle_of_heart_' + n] for n in names]
    cords_m = chordae(P['VH_M_mitral_valve'], pap('anterolateral', 'posteromedial'), rng, name=' of the mitral valve')
    cords_t = chordae(P['VH_M_tricuspid_valve'], pap('anterior', 'medial', 'posterior'), rng, name=' of the tricuspid valve')
    cond = conduction(P, atlas, lining, epi_ra, rng)
    sa_artery, av_artery = nodal_arteries(vessels, P, atlas, cond.pop('_points'), epi_ra)
    bp = {z: vessels.pop(z) for z in BP3D if z in vessels}

    # ---- what ships: (id, name, parents, tissue, mesh, description)
    old = json.load(open(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'manifest.json')))['organs']
    text = lambda zid, more='': ((old.get(zid, {}).get('description') or '').replace(SCAN, '').strip() + more).strip()
    H, V = ['Heart.g', 'Arterial system.g'], ['Valvular complex of heart.g', 'Heart.g']
    BP = ' From BodyParts3D (DBCLS, CC BY 4.0), the model the atlas was made from, laid on the scanned heart; drawn as in the larger share of people.'
    CA = ['Arteries of heart.g', 'Arterial system.g']; RC = ['Right coronary artery'] + CA
    PM, CS, CT = ['Papillary muscles.g', 'Heart.g'], ['Conducting system of heart.g', 'Heart.g'], ['Chordae tendineae.g', 'Heart.g']
    # the four chambers in house style (Gray's 42e; Guyton and Hall ch. 9; pressures and volumes as in the heartbeat motion)
    CHAMBER = {
        "right-atrium": "Receives the superior and inferior venae cavae and the coronary sinus, and empties through the tricuspid valve. The SA node lies in its wall at the junction with the superior vena cava; the crista terminalis divides its smooth back part (the sinus venarum) from the pectinate muscles of its appendage, and the fossa ovalis, the closed fetal foramen ovale, marks its septal wall. Its pressure is 2 to 6 mmHg, and its a, c and v waves are what is seen in the neck as the jugular venous pulse.",
        "left-atrium": "Receives the four pulmonary veins and empties through the mitral valve. It is the most posterior chamber, lying against the oesophagus, which is why it is imaged from behind by transoesophageal echo. Its mean pressure is about 8 mmHg; raised, it backs up into the lungs. Clots form in its appendage in atrial fibrillation.",
        "right-ventricle": "Pumps the same stroke volume as the left against a fifth of the pressure (about 25/4 mmHg against 120/10), so its wall is thin: 3 to 5 mm against the left's 10. Crescentic in cross-section, with coarse trabeculae carneae, the moderator band carrying the right bundle branch to its anterior papillary muscle, and the smooth infundibulum leading to the pulmonary valve.",
        "left-ventricle": "The thickest chamber, about 10 mm at the end of filling, conical, with two papillary muscles. It holds about 120 mL at the end of filling and ejects about 70 mL (an ejection fraction near 58 %) at a peak pressure of 120 mmHg, into the aorta."
}
    E_ = [
        ('left-ventricle', 'Left ventricle', H, 'heart', P['VH_M_heart_left_ventricle'], CHAMBER['left-ventricle'] + SCAN),
        ('right-ventricle', 'Right ventricle', H, 'heart', P['VH_M_heart_right_ventricle'], CHAMBER['right-ventricle'] + SCAN),
        ('left-atrium', 'Left atrium', H, 'heart', P['VH_M_left_cardiac_atrium'], CHAMBER['left-atrium'] + SCAN),
        ('right-atrium', 'Right atrium', H, 'heart', P['VH_M_right_cardiac_atrium'], CHAMBER['right-atrium'] + SCAN),
        ('interventricular-septum', 'Interventricular septum', H, 'heart', P['VH_M_interventricular_septum'],
         'The wall between the two ventricles: thick and muscular for most of its height, thin and membranous just under the valves. The bundle of His reaches the ventricles through it and its two branches run down its faces. A hole in it (a ventricular septal defect) lets blood pass from the left ventricle to the right.' + SCAN),
        ('mitral-valve', 'Mitral valve', ['Left atrioventricular valve.g'] + V, 'ligament', P['VH_M_mitral_valve'],
         'The left atrioventricular valve, between the left atrium and the left ventricle, with two cusps (bicuspid). It is open while the ventricle fills and shuts when the ventricle contracts; the chordae tendineae hold its cusps from being pushed back into the atrium. Its closing, with that of the tricuspid valve, is the first heart sound.' + SCAN),
        ('tricuspid-valve', 'Tricuspid valve', ['Right atrioventricular valve.g'] + V, 'ligament', P['VH_M_tricuspid_valve'],
         'The right atrioventricular valve, between the right atrium and the right ventricle, with three cusps. It shuts when the ventricle contracts, so that blood goes out through the pulmonary valve and not back into the atrium.' + SCAN),
        ('aortic-valve', 'Aortic valve', ['Aortic valve.g', 'Root of aorta.g'] + V, 'ligament', P['VH_M_aortic_valve'],
         'The semilunar valve at the exit of the left ventricle, with three pocket-shaped cusps and no chordae. It opens when the pressure in the ventricle rises above that in the aorta and shuts when the ventricle relaxes; that closing, with the pulmonary valve, is the second heart sound. The coronary arteries leave the aorta just above two of its cusps.' + SCAN),
        ('pulmonary-valve', 'Pulmonary valve', ['Pulmonary valve.g', 'Root of pulmonary trunk.g'] + V, 'ligament', P['VH_M_pulmonary_valve'],
         'The semilunar valve at the exit of the right ventricle, on the way to the lungs: three pocket-shaped cusps, no chordae.' + SCAN),
        ('anterolateral-papillary-muscle', 'Anterolateral papillary muscle of left ventricle', ['Left ventricle'] + PM, 'heart', P['VH_M_papillary_muscle_of_heart_anterolateral'], 'One of the two papillary muscles of the left ventricle. Its chordae tendineae go to both cusps of the mitral valve.' + SCAN),
        ('posteromedial-papillary-muscle', 'Posteromedial papillary muscle of left ventricle', ['Left ventricle'] + PM, 'heart', P['VH_M_papillary_muscle_of_heart_posteromedial'], 'One of the two papillary muscles of the left ventricle. It usually has a single blood supply, so it is the one more often damaged by a heart attack, which lets the mitral valve leak.' + SCAN),
        ('anterior-papillary-muscle-of-right-ventricle', 'Anterior papillary muscle of right ventricle', ['Right ventricle'] + PM, 'heart', P['VH_M_papillary_muscle_of_heart_anterior'], 'The largest papillary muscle of the right ventricle. The right bundle branch reaches it across the cavity in the moderator band.' + SCAN),
        ('posterior-papillary-muscle-of-right-ventricle', 'Posterior papillary muscle of right ventricle', ['Right ventricle'] + PM, 'heart', P['VH_M_papillary_muscle_of_heart_posterior'], 'A small papillary muscle of the right ventricle, to the posterior and septal cusps of the tricuspid valve.' + SCAN),
        ('septal-papillary-muscle-of-right-ventricle', 'Septal papillary muscle of right ventricle', ['Right ventricle'] + PM, 'heart', P['VH_M_papillary_muscle_of_heart_medial'], 'A small papillary muscle on the septal wall of the right ventricle, to the anterior and septal cusps of the tricuspid valve.' + SCAN),
        ('chordae-tendineae-mitral', 'Chordae tendineae of mitral valve', CT, 'tendon', cords_m,
         'Thin cords of collagen from the tips of the papillary muscles to the edges and undersides of the cusps: the "heart strings". When the ventricle contracts the papillary muscles contract with it and keep the cords taut, so the cusps meet and are not turned inside out into the atrium. A torn cord lets the valve leak. Each is about half a millimetre thick and one to two and a half centimetres long, and splits before it reaches the cusp.' + DRAWN),
        ('chordae-tendineae-tricuspid', 'Chordae tendineae of tricuspid valve', CT, 'tendon', cords_t,
         'The cords of the right atrioventricular valve, from the three papillary muscles of the right ventricle to its three cusps. They do the same work as those of the mitral valve.' + DRAWN),
        ('sinoatrial-node', 'Sinoatrial (SA) node', CS, 'heart', cond['sa'],
         'The pacemaker of the heart: a spindle of modified cardiac muscle cells, about 15 by 3 by 1 mm, under the outer lining of the right atrium where the superior vena cava enters. Its cells depolarize on their own, 60 to 100 times a minute at rest, faster than any other part of the heart, so they set the rate; sympathetic nerves speed it up and the vagus nerve slows it. It is muscle, not nerve: the heart beats without any nerve supply.' + DRAWN),
        ('atrioventricular-node', 'Atrioventricular (AV) node', CS, 'heart', cond['av'],
         'A small knot of conducting cells, about 6 by 3 mm, in the lower part of the wall between the atria (the triangle of Koch), between the opening of the coronary sinus and the septal cusp of the tricuspid valve. The impulse from the atria reaches the ventricles only through it, and it conducts slowly: a delay of about a tenth of a second, which lets the ventricles finish filling before they contract. If the SA node fails it can take over as pacemaker, at 40 to 60 a minute.' + DRAWN),
        ('bundle-of-his', 'Bundle of His (atrioventricular bundle)', CS, 'heart', cond['his'],
         'The continuation of the AV node through the fibrous skeleton of the heart, which otherwise insulates the atria from the ventricles, to the top of the muscular septum, where it divides into the right and left bundle branches.' + DRAWN),
        ('left-bundle-branch', 'Left bundle branch', CS, 'heart', cond['left'],
         'Runs down the left face of the septum under the lining and fans out into fascicles towards the two papillary muscles and the apex of the left ventricle.' + DRAWN),
        ('right-bundle-branch', 'Right bundle branch', CS, 'heart', cond['right'],
         'A single cord down the right face of the septum to the anterior papillary muscle of the right ventricle.' + DRAWN),
        ('purkinje-fibres', 'Purkinje fibres', CS, 'heart', cond['purkinje'],
         'The last part of the conducting system: large, fast-conducting cardiac muscle cells in a net under the inner lining of both ventricles. They carry the impulse from the bundle branches to the working muscle (after the septum, the apex and the free walls first, the base last), so the ventricles contract from the bottom upward and push the blood towards the valves at the top. The real net is far denser than the one drawn.' + DRAWN),
        ('posterior-interventricular-artery', 'Posterior interventricular artery (posterior descending artery)', RC, 'artery', bp['posterior-interventricular-artery'],
         'Runs down the posterior (inferior) interventricular groove from the crux of the heart towards the apex, beside the middle cardiac vein, and sends septal branches into the back third of the septum. The artery that gives it off makes the heart "right dominant" or "left dominant": in about 70 to 80 % of people it comes from the right coronary artery, as drawn here; in about 10 % from the circumflex (left dominant), and in the rest from both (codominant). It supplies the inferior wall of the left ventricle and the posteromedial papillary muscle, which depends on it alone, so a blocked right coronary artery causes an inferior heart attack (leads II, III and aVF) and can tear that muscle.' + BP),
        ('septal-branches-of-posterior-interventricular-artery', 'Septal branches of posterior interventricular artery', ['Posterior interventricular artery (posterior descending artery)'] + RC, 'artery', bp['septal-branches-of-posterior-interventricular-artery'],
         'Short branches from the posterior interventricular artery into the back third of the interventricular septum. The front two thirds are fed by the septal branches of the anterior interventricular artery.' + BP),
        ('sa-nodal-artery', 'Sinoatrial nodal artery', RC, 'artery', sa_artery,
         'A small artery to the SA node. It comes from the first part of the right coronary artery in about 60 to 70 % of hearts (as drawn), from the circumflex in most of the rest, and from both in a few, runs up the right atrium and circles the end of the superior vena cava to the node. When it is blocked the node can fail: a slow heart (sinus bradycardia) or sinus arrest.' + DRAWN),
        ('av-nodal-artery', 'Atrioventricular nodal artery', RC, 'artery', av_artery,
         'A small artery to the AV node, from the artery that crosses the crux of the heart: the right coronary artery in about 80 to 90 % of people (as drawn), the circumflex in the rest. It runs forward into the floor of the right atrium to the node. This is why an inferior heart attack (a blocked right coronary artery) often slows conduction through the AV node: first-degree or Wenckebach heart block, usually passing.' + DRAWN),
    ]
    w = Writer(); organs = {}
    for zid, name, parents, tissue, (v, f), desc in E_:
        v, f = np.asarray(v, float), np.asarray(f)
        w.node(zid, [(w.material('tissue_' + tissue), v, vertex_normals(v, f), None, f)])
        lo, hi = src(v.min(0)), src(v.max(0))
        organs[zid] = {'id': zid, 'name': name, 'source_name': name, 'side': None, 'role': 'organ', 'system': 'cardiovascular', 'parents': parents, 'tissue': tissue, 'tissues': [tissue],
                       'source_material': 'heart', 'optional': False, 'tris_source': int(len(f)), 'tris': int(len(f)), 'description': desc, 'file': 'heart.glb',
                       **({'color': [0.92, 0.7, 0.08]} if parents is CS else {}),      # the conducting system: yellow, as it is always drawn
                       'bbox': {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]}}
    moved = {}
    for zid, (v, f) in vessels.items():
        tissue = old[zid]['tissue']
        w.node(zid, [(w.material('tissue_' + tissue), v, vertex_normals(v, f), None, f)])
        lo, hi = src(v.min(0)), src(v.max(0))
        moved[zid] = {'file': 'heart.glb', 'bbox': {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]}}
    w.save(os.path.join(work, 'heart.glb'))
    gone = [z for z in atlas if z not in organs and z not in vessels and ('leaflet' in z or 'papillary' in z)]
    json.dump({'organs': organs, 'moved': moved, 'gone': gone}, open(os.path.join(work, 'heart_organs.json'), 'w'))
    print(f'heart: {len(organs)} structures ({sum(1 for e in E_ if e[5].endswith(SCAN))} scanned, {sum(1 for e in E_ if e[5].endswith(DRAWN))} modelled, {sum(1 for e in E_ if e[5].endswith(BP))} from BodyParts3D), {sum(o["tris"] for o in organs.values()):,} triangles; {len(moved)} vessels laid on it; {len(gone)} atlas parts replaced; {os.path.getsize(os.path.join(work, "heart.glb")) / 1e6:.1f} MB')

    # pictures: the inside, without the walls
    allv = hv; lo, hi = allv.min(0) - 0.004, allv.max(0) + 0.004
    get = lambda z: next(e[4] for e in E_ if e[0] == z)
    inside = [(*get(z), c) for z, c in (('interventricular-septum', (0.75, 0.45, 0.4)), ('mitral-valve', (0.9, 0.88, 0.8)), ('tricuspid-valve', (0.9, 0.88, 0.8)), ('aortic-valve', (0.8, 0.8, 0.9)), ('pulmonary-valve', (0.8, 0.8, 0.9)),
                                             ('chordae-tendineae-mitral', (1, 1, 1)), ('chordae-tendineae-tricuspid', (1, 1, 1)), ('sinoatrial-node', (1, 0.9, 0.1)), ('atrioventricular-node', (1, 0.6, 0.1)), ('bundle-of-his', (1, 0.9, 0.1)),
                                             ('left-bundle-branch', (0.2, 1, 0.3)), ('right-bundle-branch', (0.2, 0.7, 1)), ('purkinje-fibres', (1, 0.9, 0.1)))]
    inside += [(*get(z), (0.3, 0.75, 0.35)) for z in organs if 'papillary' in z]
    preview(os.path.join(work, 'inside.png'), inside, views=('front', 'side', 'back'), box=(lo, hi), height=760)
    preview(os.path.join(work, 'outside.png'), [(hv, hf, (0.75, 0.33, 0.3)), (*merge(list(vessels.values())), (0.3, 0.5, 0.95)), (*get('sinoatrial-node'), (1, 0.9, 0.1)),
                                                 *[(*get(z), (1, 0.2, 0.9)) for z in ('posterior-interventricular-artery', 'septal-branches-of-posterior-interventricular-artery', 'sa-nodal-artery', 'av-nodal-artery')], (*get('atrioventricular-node'), (1, 0.6, 0.1)),
                                                 (*merge([atlas[n] for n in ('superior-vena-cava', 'ascending-aorta', 'pulmonary-trunk')]), (0.5, 0.6, 0.8))], views=('front', 'side', 'back', 'left'), box=(lo, hi + np.array([0, 0.02, 0])), height=760)


if __name__ == '__main__':
    main(sys.argv[1])
