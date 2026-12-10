"""Seven real retinal neurons, set in their layers at one scale, as tube meshes for the scene "retinacells".

WHAT THE DATA IS
    Digital tracings of single neurons from NeuroMorpho.Org (release 8.8; CC BY 4.0, https://neuromorpho.org/useterm.jsp).
    A tracing (SWC file) is a tree of points: x, y, z in micrometres, a radius and a parent point. Two kinds are used.

    Four cells of a MACAQUE (pig-tailed macaque, Macaca nemestrina, adult male), archive Patterson_Neitz, all traced by
    hand (Viking software: one disc per section, linked from section to section) in ONE block of retina imaged by serial
    block-face scanning electron microscopy: inferior retina about 1 mm from the centre of the fovea, sections 90 nm
    apart, pixels 7.5 nm (Patterson et al. 2019, Sci Rep 9:11913, doi 10.1038/s41598-019-48042-2):
        c619         NMO_194129  horizontal cell, H1 type
        c1403        NMO_194141  midget bipolar cell, ON type
        c1411_Scone  NMO_194142  midget bipolar cell, OFF type (the one fed by a short-wavelength "S" cone)
        c1441_Scone  NMO_194130  midget ganglion cell, OFF type (the one c1411_Scone synapses on)
    For these the file AS DEPOSITED (Source-Version) is used, because it keeps the block's own coordinates, so the four
    cells stand exactly where they stood in the tissue relative to one another. (NeuroMorpho's standardised "CNG" file
    moves each cell to the origin and turns it onto its principal axes; it also differs from the deposited file by up to
    a few micrometres in places, see 'cng_check' in measurements.json.) The deposited files mark no cell body and no
    axon: every point is a disc of the traced process.

    Three cells of HUMAN retinas, each traced with Neurolucida from a confocal image stack of a flat-mounted
    (whole-mount) retina fixed after death; the standardised CNG files are used:
        151109_B15_1          NMO_110397  ganglion cell, small tree   } filled with Lucifer yellow in fixed retina, donors
        151109_B13_2          NMO_110421  ganglion cell, wide tree    } aged 59-85, 3-7 h after death, 3-9 mm from the
                                                                        fovea (Kantor et al. 2018, Front Cell Neurosci
                                                                        12:409, doi 10.3389/fncel.2018.00409)
        humret_CR_AII_63x_5   NMO_53281   AII amacrine cell, traced in a retina stained with an antibody to calretinin
                                          (not a single filled cell); donors aged 37-59 (Kantor et al. 2016, Cell Tissue
                                          Res 365:29, doi 10.1007/s00441-016-2376-z)
    The records of the two ganglion cells name no type (midget, parasol ...). No shrinkage correction is reported for
    any of the seven. The three flat-mount tracings are strongly flattened in depth (see 'soma' in measurements.json: a
    cell body 21 um across is recorded 6 um high).

WHERE IT CAME FROM
    fetch.sh downloads the files by their direct URLs into <work>/dl/ and each cell's record through the API.

WHAT IS DONE TO IT (nothing is drawn by hand)
    1. Each unbranched run of a tree is swept as a tube whose radius at every point is the recorded radius
       (../tubes.py, as for the scene of five neurons). Nothing is thickened here (the scene thickens, and says so).
    2. Cell bodies.
       Human cells: the file gives the cell body as a stack of outlines, one per focal plane (centre and mean radius of
       each); a ring is made in each plane and the rings joined (tubes.contour_stack), after each outline is averaged
       twice with its neighbours (tubes.smooth_stack), which takes out the jitter of hand-drawn outlines.
       Macaque cells: the deposited file marks no cell body. It is taken here, by a rule of ours, as the run of
       sections through the widest disc in which the disc stays wider than half the widest, continued to the end of
       the stack where that end is a closed pole (an unbranched run that ends within one body radius). The discs of
       that run are averaged five sections at a time (0.45 um), smoothed in the same way, and joined as rings in the
       planes of the sections.
    3. To keep the file small, points within a tolerance of the straight line between their neighbours are dropped
       (Ramer-Douglas-Peucker on position and radius; thin branches get 2x, medium 1.5x the tolerance), and tubes have
       8, 6 or 5 sides by mean radius. No branch is deleted. Tolerances are in measurements.json.
    4. The human tracings record depth in whole focus steps (0.5 um or less), a staircase, so depth alone is averaged
       along each branch (tubes.smooth_z). The macaque tracings are not smoothed.
    5. Placing (rigid motions only: no scaling, no mirror). Unit: micrometres. y is depth through the retina, up =
       towards the ganglion cells and the vitreous (as in the drawn scene "Retina"); y = 0 is where the scene draws the
       line between the outer plexiform and inner nuclear layers.
       Macaque block: x = block y, y = -(block z), z = -(block x), one motion for all four cells, so they keep their
       places. It is lifted so that the highest dendrite tips of the bipolar and horizontal cells (the level of the
       cone feet) reach TIPS_INTO_OPL below y = 0.
       Human cells: the plane of the flat mount becomes the x-z plane and the focus axis becomes y, the tree on the side
       of the plexiform layer it belongs in; each is lifted so that the end of its cell body nearest that layer touches
       the scene's line (ganglion cells: the line between inner plexiform and ganglion cell layers, drawn at
       INL + IPL = 80 um; amacrine cell: the line between inner nuclear and inner plexiform layers, at INL = 40 um;
       human parafoveal means measured by OCT, Beijing Eye Study, BMC Ophthalmol 2020;20:49, Table 2).
       Sideways the cells are set in a row with GAP between one box and the next: a drawing choice.

WHAT IS MEASURED (measurements.json; from the untouched points of the files, in micrometres)
    For every cell: the cell body (widest disc or outline, height of its stack); the length of its processes (segments
    between two process points: the file's link from the cell body to the first point of a stem is not counted, which
    is why the human lengths are a few per cent under NeuroMorpho's own); forks (process points with three or more
    links) and ends (one link), also without "stubs" (end branches under STUB = 1 um, of which hand tracing in
    electron-microscope sections leaves many); the diameter of the circle with the area of the convex outline of the
    processes seen from above (the usual dendritic field diameter). For the macaque bipolar and ganglion cells the
    same on each side of the cell body; for the horizontal cell also without its one long process; and how near the
    macaque cells come to one another (distance between points less both radii). NeuroMorpho's own numbers (API,
    L-Measure, on the CNG files) are in dl/meta/morphometry_<id>.json.

Run:  python3 -I build.py <work dir> [out.glb]     (writes <work>/micro-retinacells.glb and <work>/measurements.json)
"""
import json, os, sys
import numpy as np
sys.dont_write_bytecode = True      # leave no __pycache__ beside the helpers that are imported from other folders
HERE = os.path.dirname(os.path.abspath(__file__))
for cand in (os.path.join(HERE, '..'), '/home/user/git_practice/anatomy/pipeline/scans/neuromorpho'):
    if os.path.exists(os.path.join(cand, 'tubes.py')): sys.path.insert(0, os.path.abspath(cand)); break
for cand in (os.path.join(HERE, '..', '..', '..', 'molecules'), '/home/user/git_practice/anatomy/pipeline/molecules'):
    if os.path.exists(os.path.join(cand, 'common.py')): sys.path.insert(0, os.path.abspath(cand)); break
import swc as S          # noqa: E402
import tubes as T        # noqa: E402
from common import save  # noqa: E402
from scipy.spatial import ConvexHull, cKDTree  # noqa: E402

# the scene's drawn layers (human, beside the fovea; um): only used here to place the cells
INL, IPL = 40.0, 40.0
TIPS_INTO_OPL = 2.0     # um: how far below y = 0 the highest dendrite tips of the macaque cells are set. A drawing choice
GAP = 25.0              # um between one cell's box and the next along the row. A drawing choice
STUB = 1.0              # um: an end branch shorter than this is counted as a stub of the tracing, not as a branch
EM = [  # key, file, NeuroMorpho id, triangle budget for the processes
    dict(key='horizontal', name='c619', nmo=194129, budget=13000),
    dict(key='onbipolar', name='c1403', nmo=194141, budget=11000),
    dict(key='offbipolar', name='c1411_Scone', nmo=194142, budget=9000),
    dict(key='midget', name='c1441_Scone', nmo=194130, budget=9000),
]
FLAT = [  # line = the y of the scene's line the cell body touches; side = +1 body above the line, -1 below it
    dict(key='amacrine', name='humret_CR_AII_63x_5', archive='kantor', nmo=53281, budget=6500, line=INL, side=-1),
    dict(key='small', name='151109_B15_1', archive='kantor_szarka', nmo=110397, budget=7500, line=INL + IPL, side=+1),
    dict(key='wide', name='151109_B13_2', archive='kantor_szarka', nmo=110421, budget=32000, line=INL + IPL, side=+1),
]
ROW = ['horizontal+onbipolar+offbipolar+midget', 'amacrine', 'small', 'wide']       # from left to right


# ------------------------------------------------------------------------------------------------ reading
def read_source(path):
    """A deposited (Source-Version) SWC of the Patterson_Neitz archive, as swc.read gives it. Its type column holds 3
    (a point), 5 (a fork), 6 (an end) or NaN and marks no cell body, so every point is given type 3 here."""
    ids, xyz, r, par = [], [], [], []
    with open(path, encoding='utf-8', errors='replace') as fh:
        for line in fh:
            s = line.strip()
            if not s or s.startswith('#'): continue
            p = s.split()
            if len(p) < 7: continue
            ids.append(int(float(p[0]))); xyz.append([float(p[2]), float(p[3]), float(p[4])]); r.append(float(p[5])); par.append(int(float(p[6])))
    index = {i: k for k, i in enumerate(ids)}
    return dict(id=np.array(ids), type=np.full(len(ids), 3), xyz=np.array(xyz), r=np.array(r), parent=np.array([index.get(p, -1) for p in par]))


def soma_run(n):
    """The cell body of a macaque tracing, by our rule (see the docstring, step 2): indices in order along the stack."""
    r, par = n['r'], n['parent']; ch = S.children(n)
    j = int(r.argmax()); thr = r[j] / 2
    run = [j]; k = j
    while par[k] >= 0 and r[par[k]] >= thr: k = par[k]; run.insert(0, k)
    k = j
    while True:
        c = [q for q in ch[k] if r[q] >= thr]
        if not c: break
        k = max(c, key=lambda q: r[q]); run.append(k)

    def pole(k, came_from):
        """the points beyond k if they are a closed pole: an unbranched run ending within one body radius"""
        out, prev, L = [], came_from, 0.0
        while True:
            nxt = [q for q in ch[k] + ([par[k]] if par[k] >= 0 else []) if q != prev]
            if len(nxt) == 0: return out
            if len(nxt) > 1: return []
            L += np.linalg.norm(n['xyz'][nxt[0]] - n['xyz'][k])
            if L > r[j]: return []
            prev, k = k, nxt[0]; out.append(k)
    run = pole(run[0], run[1])[::-1] + run + pole(run[-1], run[-2])
    return run, float(thr)


def em_soma_mesh(C, R, group=5):
    """Rings in the planes of the sections (z = constant in the block), the discs averaged `group` sections at a time."""
    order = np.argsort(C[:, 2]); C, R = C[order], R[order]
    k = int(np.ceil(len(C) / group))
    Cg = np.array([C[i * group:(i + 1) * group].mean(0) for i in range(k)]); Rg = np.array([R[i * group:(i + 1) * group].mean() for i in range(k)])
    Cg[0, 2], Cg[-1, 2] = C[0, 2], C[-1, 2]                      # the stack keeps its full height
    return T.contour_stack(*T.smooth_stack(Cg, Rg))


def prepare_em(n):
    """tubes.prepare for a macaque tracing: a process that leaves the cell body starts at the centre of the disc it is
    linked to (inside the body) with the radius of its own first point."""
    x, r, t = n['xyz'], n['r'], n['type']; out = []
    for code, run in T.sections(n):
        P = x[run].copy(); R = r[run].copy()
        if t[run[0]] == 1 and len(run) > 1: R[0] = R[1]
        d = np.linalg.norm(np.diff(P, axis=0), axis=1); ok = np.r_[True, d > 1e-6]; P, R = P[ok], R[ok]
        if len(P) < 2: continue
        L = np.linalg.norm(np.diff(P, axis=0), axis=1)
        out.append((code, P, R, float(((R[:-1] + R[1:]) / 2 * L).sum() / L.sum())))
    return out


# ------------------------------------------------------------------------------------------------ measuring
def hull_diameter(P2):
    """Diameter of the circle with the area of the convex outline of these points (the usual 'dendritic field diameter')."""
    if len(P2) < 3: return 0.0, 0.0
    h = ConvexHull(P2); return float(2 * (h.volume / np.pi) ** 0.5), float(h.volume)


def neighbours(n):
    """For every point, the points it is linked to (its parent and its children)."""
    nb = [list(c) for c in S.children(n)]
    for i, p in enumerate(n['parent']):
        if p >= 0: nb[i].append(int(p))
    return nb


def tree_numbers(n, mask=None):
    """Length, forks and ends of the processes (points that are not cell body), optionally of the points in `mask`.
    Counted by links, so that it does not matter where the file starts the tree: a fork is a process point with three
    or more links, an end a process point with one."""
    t, p, x, r = n['type'], n['parent'], n['xyz'], n['r']; nb = neighbours(n)
    proc = t != 1 if mask is None else (t != 1) & mask
    has = (p >= 0) & proc & (t[np.maximum(p, 0)] != 1)            # a segment between two process points
    link = (p >= 0) & (((t != 1) & (t[np.maximum(p, 0)] == 1)) | ((t == 1) & (t[np.maximum(p, 0)] != 1)))    # a segment between a process point and the cell body
    if mask is not None: link &= mask | mask[np.maximum(p, 0)]
    seg = np.zeros(len(t)); seg[has] = np.linalg.norm(x[has] - x[p[has]], axis=1)
    deg = np.array([len(v) for v in nb])
    # the same count leaving out stubs: end branches shorter than STUB from their fork to their end (hand tracing in
    # electron-microscope sections leaves many of one or two discs)
    stub_pts = np.zeros(len(t), bool); stubs = 0
    for i in np.where((deg <= 1) & (t != 1))[0]:
        k, prev, L, pts = i, -1, 0.0, []
        while t[k] != 1 and deg[k] <= 2:
            pts.append(k); nxt = [q for q in nb[k] if q != prev]
            if not nxt: break
            L += np.linalg.norm(x[nxt[0]] - x[k]); prev, k = k, nxt[0]
        if L < STUB and t[k] != 1 and deg[k] >= 3: stub_pts[pts] = True; stubs += 1
    deg2 = np.array([sum(1 for q in v if not stub_pts[q]) for v in nb])
    return dict(points=int(proc.sum()), length=round(float(seg.sum()), 1), branch_points=int(((deg >= 3) & proc).sum()), tips=int(((deg <= 1) & proc).sum()),
                stubs_shorter_than_1um=int(stub_pts[proc].any() and sum(1 for i in np.where((deg <= 1) & proc)[0] if stub_pts[i])),
                branch_points_not_counting_stubs=int(((deg2 >= 3) & proc & ~stub_pts).sum()), tips_not_counting_stubs=int(((deg <= 1) & proc & ~stub_pts).sum()),
                length_not_counting_stubs=round(float(seg[~stub_pts].sum()), 1),
                stems_from_cell_body=int(link.sum()),
                diameter_length_weighted_mean=round(float((2 * r[has] * seg[has]).sum() / max(seg[has].sum(), 1e-9)), 2),
                diameter_5_50_95_percent_of_points=[round(float(v), 2) for v in np.percentile(2 * r[proc], [5, 50, 95])])


def beyond_first_fork(n, start, side_mask):
    """Walking away from the cell body from `start` (a process point linked to it): the first fork met and everything past it."""
    nb = neighbours(n); t = n['type']; prev, k = -1, start
    while True:
        nxt = [q for q in nb[k] if q != prev and t[q] != 1 and side_mask[q]]
        if len(nxt) != 1: break
        prev, k = k, nxt[0]
    out, st, seen = [], [(k, prev)], set()
    while st:
        a, b = st.pop()
        if a in seen: continue
        seen.add(a); out.append(a); st += [(q, a) for q in nb[a] if q != b and t[q] != 1 and side_mask[q]]
    return np.array(out)


def long_process(n, y, centre_index):
    """The process that ends furthest from the cell body (seen from above), followed back towards the body until the
    first side branch longer than 3 um: its length, width and the points on it (with their stubs)."""
    t, x, r = n['type'], n['xyz'], n['r']; nb = neighbours(n)
    som = np.where(t == 1)[0]; prev = {int(k): -1 for k in som}; dq = [int(k) for k in som]
    while dq:
        k = dq.pop(0)
        for q in nb[k]:
            if q not in prev: prev[q] = k; dq.append(q)
    d = np.linalg.norm((y - y[centre_index])[:, [0, 2]], axis=1); far = int(np.argmax(np.where(t != 1, d, 0)))
    path = [far]
    while prev[path[-1]] != -1 and t[prev[path[-1]]] != 1: path.append(prev[path[-1]])
    on = set(path); mine = []; L = 0.0

    def side(start, block):
        st, seen, tot = [start], {block}, 0.0; pts = []
        while st:
            a = st.pop()
            if a in seen: continue
            seen.add(a); pts.append(a)
            for q in nb[a]:
                if q not in seen and t[q] != 1: tot += np.linalg.norm(x[a] - x[q]); st.append(q)
        return tot, pts
    for i, a in enumerate(path):
        big = False
        for q in nb[a]:
            if q not in on and t[q] != 1:
                tot, pts = side(q, a)
                if tot + np.linalg.norm(x[a] - x[q]) > 3.0: big = True
                else: mine += pts
        if big: break
        mine.append(a)
        if i + 1 < len(path): L += np.linalg.norm(x[path[i + 1]] - x[a])
    run = np.array(path[:i + 1])
    return dict(length=round(float(L), 1), diameter_median=round(float(np.median(2 * r[run])), 2), ends_at_distance_from_cell_body_seen_from_above=round(float(d[far]), 1),
                starts_at_distance_from_cell_body_seen_from_above=round(float(d[run[-1]]), 1), side_stubs_on_it=int(len(set(mine)) - len(set(run) & set(mine))),
                end_point_block_xyz=[round(float(v), 1) for v in x[far]]), np.array(sorted(set(mine)))


def box(y): return dict(min=[round(float(v), 1) for v in y.min(0)], max=[round(float(v), 1) for v in y.max(0)], size=[round(float(v), 1) for v in (y.max(0) - y.min(0))])


# ------------------------------------------------------------------------------------------------ the cells
def build_em(work):
    cells = []
    for c in EM:
        n = read_source(os.path.join(work, 'dl/src/patterson_neitz', c['name'] + '.swc'))
        run, thr = soma_run(n); n['type'][run] = 1
        cells.append((c, n, np.array(run), thr))
    tip_z = max(n['xyz'][:, 2].max() for _, n, _, _ in cells)                  # the deepest traced point: the dendrite tips at the cone feet
    allx = np.vstack([n['xyz'] for _, n, _, _ in cells])
    cx = (allx[:, 0].min() + allx[:, 0].max()) / 2; y0 = allx[:, 1].min()
    R = np.array([[0, 1.0, 0], [0, 0, -1.0], [-1.0, 0, 0]]); assert abs(np.linalg.det(R) - 1) < 1e-9
    shift = np.array([-y0, tip_z - TIPS_INTO_OPL, cx])
    tf = lambda v: (np.asarray(v, float) @ R.T + shift)                         # block -> scene (before the cell is moved along the row)
    out = []
    for c, n, run, thr in cells:
        x, r, t = n['xyz'], n['r'], n['type']
        sv, sf = em_soma_mesh(x[run], r[run]); assert T.signed_volume(sv, sf) > 0
        secs = prepare_em(n); full = T.count(secs); fitted, eps = T.fit(secs, c['budget']); parts = T.sweep(fitted)
        y = tf(x); som = t == 1; j = int(r.argmax())
        # which side of the cell body a process lies on, through the tree: the neighbours of the body's two ends
        ch = S.children(n); side = np.zeros(len(t), int); nb_all = neighbours(n)
        def flood(start, val):
            st = [start]
            while st:
                k = st.pop()
                if side[k] or t[k] == 1: continue
                side[k] = val; st += ch[k] + ([n['parent'][k]] if n['parent'][k] >= 0 else [])
        for k in run:
            for q in ch[k] + ([n['parent'][k]] if n['parent'][k] >= 0 else []):
                if t[q] != 1 and not side[q]: flood(q, 1 if y[q, 1] < y[j, 1] else 2)      # 1 = leaves towards the cones, 2 = towards the ganglion cells
        hd, ha = hull_diameter(y[~som][:, [0, 2]])
        zs = np.sort(x[run][:, 2]); hh = np.r_[zs[1] - zs[0], (zs[2:] - zs[:-2]) / 2, zs[-1] - zs[-2]]; rr = r[run][np.argsort(x[run][:, 2])]
        m = dict(key=c['key'], file=f"dl/src/patterson_neitz/{c['name']}.swc (Source-Version, block coordinates)", neuromorpho_id=c['nmo'], species='pig-tailed macaque',
                 points_in_file=int(len(t)), separate_pieces=int((n['parent'] < 0).sum()),
                 soma=dict(rule='run of sections through the widest disc with disc radius >= half the widest, continued over a closed pole', radius_threshold=round(thr, 3),
                           sections=int(len(run)), widest_disc_diameter=round(float(2 * r[j]), 2), height_of_stack=round(float(zs[-1] - zs[0]), 2),
                           volume_of_discs=round(float((np.pi * rr ** 2 * hh).sum()), 1),
                           equal_volume_sphere_diameter=round(float(2 * (3 * (np.pi * rr ** 2 * hh).sum() / (4 * np.pi)) ** (1 / 3)), 2),
                           centre_of_widest_disc_block_xyz=[round(float(v), 2) for v in x[j]]),
                 processes=tree_numbers(n), field_seen_from_above=dict(equal_area_diameter=round(hd, 1), convex_area=round(ha, 0)),
                 depth_extent_y=round(float(y[:, 1].max() - y[:, 1].min()), 1), tolerance_um=round(eps, 3),
                 triangles_if_every_point_kept=int(full), path_length_kept_fraction=round(float(sum(np.linalg.norm(np.diff(P, axis=0), axis=1).sum() for _, P, _, _ in fitted) /
                                                                                              sum(np.linalg.norm(np.diff(P, axis=0), axis=1).sum() for _, P, _, _ in secs)), 4))
        for val, nm in ((1, 'cone_side'), (2, 'ganglion_side')):
            mk = side == val
            if mk.any():
                d, a = hull_diameter(y[mk][:, [0, 2]])
                m[nm] = dict(tree_numbers(n, mk), field_equal_area_diameter=round(d, 1), y_min=round(float(y[mk][:, 1].min()), 1), y_max=round(float(y[mk][:, 1].max()), 1),
                             box=box(y[mk]))
                starts = [q for k in run for q in nb_all[k] if t[q] != 1 and mk[q]]
                if len(starts) == 1:
                    arb = beyond_first_fork(n, starts[0], mk); d2, _ = hull_diameter(y[arb][:, [0, 2]])
                    m[nm]['arbor_beyond_first_fork'] = dict(points=int(len(arb)), field_equal_area_diameter=round(d2, 1), y_min=round(float(y[arb][:, 1].min()), 1), y_max=round(float(y[arb][:, 1].max()), 1),
                                                            y_5_50_95_percent=[round(float(v), 1) for v in np.percentile(y[arb][:, 1], [5, 50, 95])], box=box(y[arb]),
                                                            unbranched_run_before_it=round(float(np.linalg.norm(y[arb[0]] - y[starts[0]])), 1))
        if c['key'] in ('onbipolar', 'offbipolar'):
            # how far the axon ending lies to the side of the dendritic tuft: middle of the points in the lowest 5 um against middle of those in the highest 8 um
            lo_, hi_ = y[:, 1] < y[:, 1].min() + 5, y[:, 1] > y[:, 1].max() - 8
            m['lean'] = dict(sideways_from_tuft_to_axon_ending=round(float(np.linalg.norm((y[hi_].mean(0) - y[lo_].mean(0))[[0, 2]])), 1),
                             rise=round(float(y[hi_].mean(0)[1] - y[lo_].mean(0)[1]), 1), axon_ending_top_8um_field_equal_area_diameter=round(hull_diameter(y[hi_][:, [0, 2]])[0], 1),
                             axon_ending_y_range=[round(float(y[:, 1].max() - 8), 1), round(float(y[:, 1].max()), 1)])
        if c['key'] == 'horizontal':
            lp, pts = long_process(n, y, j); rest = ~som; rest[pts] = False
            d3, a3 = hull_diameter(y[rest][:, [0, 2]]); dist = np.linalg.norm((y[rest] - y[j])[:, [0, 2]], axis=1)
            m['long_process'] = lp
            m['dendrites_without_long_process'] = dict(field_equal_area_diameter=round(d3, 1), convex_area=round(a3, 0), box=box(y[rest]), furthest_reach_from_cell_body_seen_from_above=round(float(dist.max()), 1),
                                                       reach_95_percent_of_points=round(float(np.percentile(dist, 95)), 1))
        out.append(dict(c=c, n=n, y=y, m=m, meshes={'soma': (tf(sv), sf), 'processes': (tf(parts[3][0]), parts[3][1])}))
    return out, dict(rotation_rows_xyz=R.tolist(), shift=[round(float(v), 3) for v in shift], tip_z_block=float(tip_z))


def build_flat(work, c):
    n = S.read(os.path.join(work, 'dl/swc', c['archive'], c['name'] + '.CNG.swc'))
    x, t, r = n['xyz'], n['type'], n['r']
    som = np.where(t == 1)[0]; assert len(som) > 3
    o = np.argsort(x[som][:, 2]); zs = x[som][o][:, 2]; rs = r[som][o]
    hh = np.r_[zs[1] - zs[0], (zs[2:] - zs[:-2]) / 2, zs[-1] - zs[-2]]; vol = np.pi * rs ** 2 * hh
    centre = (x[som][o] * vol[:, None]).sum(0) / vol.sum()
    sv, sf = T.contour_stack(*T.smooth_stack(x[som][o], rs)); assert T.signed_volume(sv, sf) > 0
    secs, dropped = T.prepare(n, centre, T.smooth_z(n)); assert not dropped
    full = T.count(secs); fitted, eps = T.fit(secs, c['budget']); parts = T.sweep(fitted)
    proc = t != 1
    # the tree lies on the side of the plexiform layer: for a cell whose body is above its line (side +1) the tree goes down
    s = 1.0 if (np.median(x[proc][:, 2]) < centre[2]) == (c['side'] > 0) else -1.0
    R = np.array([[1.0, 0, 0], [0, 0, s], [0, -s, 0]]); assert abs(np.linalg.det(R) - 1) < 1e-9
    ys = x[som] @ R.T
    lift = c['line'] - (ys[:, 1].min() if c['side'] > 0 else ys[:, 1].max())
    xy = x @ R.T; shift = np.array([-xy[:, 0].min(), lift, -(xy[:, 2].min() + xy[:, 2].max()) / 2])
    tf = lambda v: (np.asarray(v, float) @ R.T + shift)
    y = tf(x)
    hd, ha = hull_diameter(y[proc][:, [0, 2]])
    names = {2: 'axon', 3: 'dendrites', 4: 'dendrites'}
    meshes = {'soma': (tf(sv), sf)}
    for code in parts: meshes[names[code]] = (tf(parts[code][0]), parts[code][1])
    tips_xz = y[proc][:, [0, 2]] - tf(centre)[[0, 2]]
    m = dict(key=c['key'], file=f"dl/swc/{c['archive']}/{c['name']}.CNG.swc", neuromorpho_id=c['nmo'], species='human', points_in_file=int(len(t)),
             soma=dict(recorded_as=f'{len(som)} outlines in successive focal planes (centre and mean radius of each)', largest_outline_diameter=round(float(2 * rs.max()), 2),
                       height_of_stack=round(float(zs[-1] - zs[0]), 2), focal_step=round(float(np.median(np.diff(zs))), 2), volume=round(float(vol.sum()), 1),
                       equal_volume_sphere_diameter=round(float(2 * (3 * vol.sum() / (4 * np.pi)) ** (1 / 3)), 2)),
             processes=tree_numbers(n), types_in_file={int(k): int((t == k).sum()) for k in np.unique(t)},
             field_seen_from_above=dict(equal_area_diameter=round(hd, 1), convex_area=round(ha, 0), longest_span=round(float(max(np.linalg.norm(a - b) for a in y[proc][ConvexHull(y[proc][:, [0, 2]]).vertices][:, [0, 2]] for b in y[proc][ConvexHull(y[proc][:, [0, 2]]).vertices][:, [0, 2]])), 1),
                                        furthest_point_from_cell_body_centre=round(float(np.linalg.norm(tips_xz, axis=1).max()), 1)),
             tree_depth_y=dict(min=round(float(y[proc][:, 1].min()), 1), max=round(float(y[proc][:, 1].max()), 1), middle_90_percent=round(float(np.percentile(y[proc][:, 1], 95) - np.percentile(y[proc][:, 1], 5)), 1),
                               whole=round(float(y[proc][:, 1].max() - y[proc][:, 1].min()), 1)),
             soma_y=[round(float(tf(x[som])[:, 1].min()), 1), round(float(tf(x[som])[:, 1].max()), 1)],
             depth_extent_y=round(float(y[:, 1].max() - y[:, 1].min()), 1), tolerance_um=round(eps, 3), triangles_if_every_point_kept=int(full),
             path_length_kept_fraction=round(float(sum(np.linalg.norm(np.diff(P, axis=0), axis=1).sum() for _, P, _, _ in fitted) / sum(np.linalg.norm(np.diff(P, axis=0), axis=1).sum() for _, P, _, _ in secs)), 4),
             rotation_rows_xyz=R.tolist(), depth_smoothed_and_outlines_smoothed=True)
    return dict(c=c, n=n, y=y, m=m, meshes=meshes)


def gaps(a, b):
    """How near two tracings come: for every point of a, the distance to the nearest point of b less both radii."""
    d, i = cKDTree(b['y']).query(a['y']); g = d - a['n']['r'] - b['n']['r'][i]; k = int(g.argmin())
    return dict(smallest_gap_between_surfaces=round(float(g[k]), 2), points_of_first_within_0_3um_of_second=int((g < 0.3).sum()),
                where_y=round(float(a['y'][k, 1]), 1), first_is_cell_body_there=bool(a['n']['type'][k] == 1), second_is_cell_body_there=bool(b['n']['type'][i[k]] == 1))


def cng_check(work, cell):
    """How the standardised (CNG) file of a macaque cell compares with the deposited one: NeuroMorpho's numbers are for the CNG file."""
    c = S.read(os.path.join(work, 'dl/swc/patterson_neitz', cell['c']['name'] + '.CNG.swc')); m = S.measure(c)
    return dict(points=int(len(c['type'])), soma_points=int((c['type'] == 1).sum()), dendrite_length=round(m['dendrite_length'], 1), dendrite_branch_points=m['dendrite_branch_points'],
                soma_diameter=round(m['soma_diameter'], 2), extent_xyz=[round(v, 1) for v in m['all_extent_xyz']])


if __name__ == '__main__':
    work = sys.argv[1]; out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(work, 'micro-retinacells.glb')
    em, em_place = build_em(work)
    cells = {e['c']['key']: e for e in em}
    for c in FLAT: cells[c['key']] = build_flat(work, c)
    # the row
    meshes, x, row = {}, 0.0, []
    for group in ROW:
        keys = group.split('+')
        lo = min(cells[k]['y'][:, 0].min() - cells[k]['n']['r'].max() * 0 for k in keys); lo = min(lo, min(v[:, 0].min() for k in keys for v, _ in cells[k]['meshes'].values()))
        hi = max(v[:, 0].max() for k in keys for v, _ in cells[k]['meshes'].values())
        zmid = (min(v[:, 2].min() for k in keys for v, _ in cells[k]['meshes'].values()) + max(v[:, 2].max() for k in keys for v, _ in cells[k]['meshes'].values())) / 2
        move = np.array([x - lo, 0.0, -zmid])
        for k in keys:
            e = cells[k]; e['y'] = e['y'] + move
            for nm, (v, f) in e['meshes'].items(): meshes[f'{k}_{nm}'] = ((v + move).astype(np.float32), f.astype(np.uint32))
            e['m']['box_in_scene'] = box(np.vstack([(v + move) for v, _ in e['meshes'].values()]))
            j = int(e['n']['r'].argmax()) if k in [c['key'] for c in EM] else None
            som = e['n']['type'] == 1
            e['m']['soma_in_scene'] = dict(y_min=round(float((e['y'][som, 1] - 0).min()), 1), y_max=round(float(e['y'][som, 1].max()), 1),
                                           centre=[round(float(v), 1) for v in (e['y'][j] if j is not None else e['y'][som].mean(0))])
            e['m']['processes_y_in_scene'] = [round(float(e['y'][~som, 1].min()), 1), round(float(e['y'][~som, 1].max()), 1)]
            e['m']['triangles'] = {nm: int(len(f)) for nm, (v, f) in e['meshes'].items()}
        row.append(dict(cells=keys, x_from=round(x, 1), x_to=round(x + hi - lo, 1)))
        x += hi - lo + GAP
    # centre the whole row on x = 0
    allv = np.vstack([v for v, _ in meshes.values()]); cx = (allv[:, 0].min() + allv[:, 0].max()) / 2
    meshes = {k: ((v - np.array([cx, 0, 0], np.float32)).astype(np.float32), f) for k, (v, f) in meshes.items()}
    for e in cells.values():
        e['y'] = e['y'] - np.array([cx, 0, 0])
        for b in (e['m']['box_in_scene']['min'], e['m']['box_in_scene']['max'], e['m']['soma_in_scene']['centre']): b[0] = round(b[0] - cx, 1)
    for r_ in row: r_['x_from'] = round(r_['x_from'] - cx, 1); r_['x_to'] = round(r_['x_to'] - cx, 1)
    save(out_path, meshes)
    allv = np.vstack([v for v, _ in meshes.values()])
    res = dict(unit='micrometre', axes='y = depth through the retina, up = towards the ganglion cells; y = 0 = the scene\'s line between outer plexiform and inner nuclear layer; x = along the row; z = towards the viewer',
               file=os.path.basename(out_path), triangles_total=int(sum(len(f) for _, f in meshes.values())), triangles={k: int(len(f)) for k, (v, f) in meshes.items()},
               box=box(allv), row=row, gap_between_boxes=GAP, drawn_layers_used_for_placing=dict(INL=INL, IPL=IPL, tips_into_OPL=TIPS_INTO_OPL),
               macaque_block_to_scene=em_place,
               contacts=dict(offbipolar_to_midget=gaps(cells['offbipolar'], cells['midget']), onbipolar_to_midget=gaps(cells['onbipolar'], cells['midget']),
                             onbipolar_to_horizontal=gaps(cells['onbipolar'], cells['horizontal']), offbipolar_to_horizontal=gaps(cells['offbipolar'], cells['horizontal'])),
               cells=[cells[k]['m'] for k in [c['key'] for c in EM] + [c['key'] for c in FLAT]],
               cng_check={e['c']['name']: cng_check(work, e) for e in em})
    json.dump(res, open(os.path.join(work, 'measurements.json'), 'w'), indent=1)
    print(f"{res['triangles_total']} triangles; box {res['box']['size']}")
    for m in res['cells']: print(f"  {m['key']:11s} tol {m['tolerance_um']:.3f}  kept {m['path_length_kept_fraction']:.3f}  full {m['triangles_if_every_point_kept']:6d}  {m['triangles']}  box {m['box_in_scene']}")
