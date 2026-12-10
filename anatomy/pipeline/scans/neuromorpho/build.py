"""Five real neurons as tube meshes for the microscope scenes (neuron, cerebellum, cord, retina, olfactory).

WHAT THE DATA IS
    Digital tracings of single dye-filled neurons from NeuroMorpho.Org (release 8.8), "CNG version" SWC files.
    An SWC file is a tree of points: x, y, z in micrometres, a radius, a type (1 soma, 2 axon, 3 dendrite or basal
    dendrite, 4 apical dendrite) and a parent point. Somebody followed each branch of one stained cell under a light
    microscope and recorded its path and thickness. Licence: CC BY 4.0 (https://neuromorpho.org/useterm.jsp); each
    cell's own paper must be cited too (see CELLS below and report.md).

WHERE IT CAME FROM
    code/fetch.sh downloads the five files by their direct URLs into dl/swc/<archive>/ and the metadata into dl/meta/.

WHAT IS DONE TO IT (nothing is drawn by hand)
    1. Each unbranched run of the tree is swept as a tube whose radius at every point is the recorded radius
       (an SWC segment is by definition a truncated cone between a point and its parent). At a branch point the
       daughter starts with the parent's radius, as the format says. Nothing is thickened.
    2. The soma is a sphere of the recorded radius when the file gives the standard three soma points (centre and two
       points one radius away), or the recorded stack of outlines (one ring per focal plane) when the file gives that.
       The link from the soma to the first point of each stem is a file convention; it is started at the soma centre
       (hidden inside the soma). Where a tree's first traced point lies more than 20 um outside the soma the link is a
       straight line nobody traced, and it is left out (this happens once: the motor neuron's axon, see report.md).
    3. To stay near 60,000 triangles per file, points within a tolerance of the straight line between their neighbours
       are dropped (Ramer-Douglas-Peucker on position and radius; thin branches get 2x, medium 1.5x the tolerance), and
       tubes have 8, 6 or 5 sides by mean radius (>= 1.5, >= 0.6, < 0.6 um). No branch is deleted. The tolerance used
       is printed and written to measurements.json.
    4. Two light smoothings, only where the file needs them (flag 'focus_steps' in CELLS; motor neuron and ganglion cell):
       these two tracings record depth (the file's z) in whole focus steps, a staircase, so z alone is averaged along
       each branch (tubes.smooth_z); and their somas are stacks of hand-drawn outlines whose centres and radii jitter
       from one focal plane to the next, so each outline is averaged twice with its neighbours (tubes.smooth_stack).
       All measurements in measurements.json are taken from the untouched file.
    5. The cell is rotated rigidly (no mirror, no scaling) and moved so the soma centre is at the origin. Rules per
       cell are in CELLS ('orient'). Unit: micrometres.

Run:  python3 -I code/build.py        (from the work directory; writes micro-*.glb and measurements.json)
"""
import json, os, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.dirname(HERE)
sys.path.insert(0, HERE)
sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules')
import swc as S          # noqa: E402
import tubes as T        # noqa: E402
from common import save  # noqa: E402

BUDGET = 60000
CELLS = [
    dict(out='micro-neuron.glb', scene='neuron', swc='dl/swc/tamas/Fig1b_140312-1rm6_pyr.CNG.swc', nmo_id=107146, orient='apical',
         dendrite_names={3: 'basal_dendrites', 4: 'apical_dendrites'}),
    dict(out='micro-purkinje.glb', scene='cerebellum', swc="dl/swc/d_angelo/Human_PC.CNG.swc", nmo_id=307495, orient='dendrites',
         dendrite_names={3: 'dendrites'}),
    dict(out='micro-motoneuron.glb', scene='cord', swc='dl/swc/alvarez/Alvarez-Control-Cell-1.CNG.swc', nmo_id=32021, orient='axon_down', focus_steps=True,
         dendrite_names={3: 'dendrites'}),
    dict(out='micro-ganglion.glb', scene='retina', swc='dl/swc/kantor_szarka/160107_B6_1.CNG.swc', nmo_id=110412, orient='flat', focus_steps=True,
         dendrite_names={3: 'dendrites'}),
    dict(out='micro-mitral.glb', scene='olfactory', swc='dl/swc/fukunaga/IF04208.CNG.swc', nmo_id=35112, orient='laminar',
         dendrite_names={3: 'basal_dendrites', 4: 'apical_dendrites'}),
]


def unit(v): return v / np.linalg.norm(v)


def least_spread(X, up):
    """The direction, at right angles to `up`, along which the points X spread least."""
    Y = X - X.mean(0); Y = Y - np.outer(Y @ up, up)
    w, V = np.linalg.eigh(Y.T @ Y)
    for k in np.argsort(w):
        if abs(V[:, k] @ up) < 0.5: return unit(V[:, k] - up * (V[:, k] @ up))


def orientation(n, rule, centre):
    """Rows of the result are the new x, y, z axes written in the file's axes (a proper rotation)."""
    x, t, p = n['xyz'], n['type'], n['parent']
    dend = (t == 3) | (t == 4)
    note = ''
    if rule == 'apical':            # +y: from the soma to the middle of the apical dendrite; +z: thinnest direction of the dendrites
        up = unit(x[t == 4].mean(0) - centre); z = least_spread(x[dend], up)
        note = '+y = from the soma to the centroid of the apical dendrite; +z = direction in which the dendrites spread least'
    elif rule == 'dendrites':       # +y: from the soma to the middle of the dendritic tree
        up = unit(x[dend].mean(0) - centre); z = least_spread(x[dend], up)
        note = '+y = from the soma to the centroid of the dendritic tree; +z = direction in which the tree is thinnest (the fan faces +z)'
    elif rule == 'axon_down':
        # the main axon is the axon path that ends furthest from the soma; in the cord it runs ventrally to the ventral
        # root. The tissue was cut parasagittally, so the file's z is the cord's side-to-side axis; a cross-section of
        # the cord is seen along the cord's length, which is the in-plane direction at right angles to the axon.
        ax = np.where(t == 2)[0]; far = ax[np.linalg.norm(x[ax] - centre, axis=1).argmax()]
        dv = x[far] - centre; dv[2] = 0; up = -unit(dv)
        xnew = np.array([0, 0, 1.0]); z = np.cross(xnew, up)
        note = ('-y = from the soma to the far end of the main axon, projected into the plane of sectioning (ventral); x = the file z '
                '(side to side; which side is medial is not recorded); +z = along the length of the cord, so the view is a cross-section')
    elif rule == 'flat':            # +z: the normal of the flat dendritic tree, on the side of the soma where the tree lies
        Y = x[dend] - x[dend].mean(0); w, V = np.linalg.eigh(Y.T @ Y); z = V[:, 0]
        if (x[dend].mean(0) - centre) @ z < 0: z = -z
        up = unit(np.array([0, 1.0, 0]) - z * z[1])
        note = ('+z = normal of the flat dendritic tree, pointing from the soma to the tree (towards the outer retina); '
                '+y = the file y (direction on the retina not recorded)')
    elif rule == 'laminar':
        # mitral cell: its lateral dendrites (type 3) lie in one layer of the bulb (the external plexiform layer) and its
        # primary dendrite (type 4) climbs out of that layer to a glomerulus. +y is the normal of the layer on the side
        # of the tuft; the primary dendrite is turned into the x-y plane so its whole course is seen from +z.
        Y = x[t == 3] - x[t == 3].mean(0); w, V = np.linalg.eigh(Y.T @ Y); up = V[:, 0]
        a = x[t == 4].mean(0) - centre
        if a @ up < 0: up = -up
        z = unit(np.cross(unit(a - up * (a @ up)), up))
        note = ('+y = normal of the sheet of lateral dendrites, on the side of the primary dendrite and its tuft (towards the glomeruli, '
                'the surface of the bulb); the primary dendrite lies in the x-y plane, leaning to +x; the layer is seen edge-on from +z')
    if z @ np.array([0, 0, 1.0]) < 0 and rule in ('apical', 'dendrites'): z = -z
    xn = np.cross(up, z)
    R = np.stack([xn, up, z])
    assert abs(np.linalg.det(R) - 1) < 1e-6
    return R, note


def extras(n, y, tuft=False):
    """More numbers a scene could quote, from the untouched tracing in the new axes (y = rotated points, soma at 0)."""
    from scipy.spatial import ConvexHull
    t, p, r = n['type'], n['parent'], n['r']
    ch = S.children(n); has = p >= 0
    seg = np.zeros(len(t)); seg[has] = np.linalg.norm(y[has] - y[p[has]], axis=1)
    path = np.zeros(len(t))
    for i in range(len(t)):
        if p[i] >= 0: path[i] = path[p[i]] + seg[i]
    nkids = np.array([len(c) for c in ch])
    dend = (t == 3) | (t == 4)
    e = {}
    hull = ConvexHull(y[dend][:, :2])
    e['dendritic_field_area_seen_from_z'] = round(float(hull.volume), 0)          # in 2D, .volume is the area
    e['dendritic_field_equal_area_diameter'] = round(float(2 * (hull.volume / np.pi) ** 0.5), 1)
    q = np.percentile(y[dend][:, 2], [5, 50, 95])
    e['dendrites_z_5_50_95_percent'] = [round(float(v), 1) for v in q]
    e['dendrite_path_from_soma_to_furthest_tip'] = round(float(path[dend].max()), 0)
    e['dendrite_reach_straight_line_max'] = round(float(np.linalg.norm(y[dend], axis=1).max()), 0)
    e['dendrite_reach_straight_line_95_percent_of_points'] = round(float(np.percentile(np.linalg.norm(y[dend], axis=1), 95)), 0)
    for code, nm in ((3, 'type3'), (4, 'type4')):
        m = t == code
        if m.any():
            e[nm + '_reach_max'] = round(float(np.linalg.norm(y[m], axis=1).max()), 0)
            e[nm + '_stems'] = int(sum(1 for i in np.where(m)[0] if t[p[i]] == 1))
            e[nm + '_tips'] = int((m & (nkids == 0)).sum())
            # thickness of each stem where it leaves the soma: largest diameter within the first 10 um of path
    stems = [i for i in range(len(t)) if t[i] != 1 and p[i] >= 0 and t[p[i]] == 1]
    def first_stretch(i, lim=15.0):
        out = []; j = i; d0 = path[i]
        while path[j] - d0 <= lim:
            out.append(2 * r[j]); k = [c for c in ch[j] if t[c] == t[i]]
            if len(k) != 1: break
            j = k[0]
        return float(np.median(out))
    e['stem_diameters_median_over_first_15um'] = {('axon' if t[i] == 2 else 'dendrite type %d' % t[i]) + ' #%d' % k: round(first_stretch(i), 2) for k, i in enumerate(stems)}
    if (t == 2).any():
        ax = np.where(t == 2)[0]
        far = ax[np.linalg.norm(y[ax], axis=1).argmax()]
        root = [i for i in ax if t[p[i]] == 1][0]
        origin, how = root, 'the axon leaves the soma at the first axon point of the file'
        if T.soma_gap(n, n['xyz'][root]) > T.LINK_MAX_GAP:
            # the file hangs the axon tree on the soma by a point far from it; look for the end of the axon that touches the soma
            ends = [i for i in ax if nkids[i] == 0 and T.soma_gap(n, n['xyz'][i]) < 5]
            if ends:
                origin = max(ends, key=lambda i: r[i])
                how = ('the file joins the axon tree to the soma at a point %.0f um outside it (an untraced straight link, not drawn); the thick end of the axon '
                       'that touches the soma is taken as where the axon really leaves it' % T.soma_gap(n, n['xyz'][root]))
        def up(i):
            out = [i]
            while p[i] >= 0 and t[p[i]] == 2: i = p[i]; out.append(i)
            return out
        A, B = up(origin), up(far); sb = set(B)
        lca = next(i for i in A if i in sb)
        main = np.array(A[:A.index(lca)] + B[:B.index(lca) + 1][::-1])          # from the origin to the far end, through the tree
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(y[main], axis=0), axis=1))]
        onmain = set(main.tolist())
        side = [k for k, j in enumerate(main) if 0 < k < len(main) - 1 and sum(1 for c in list(ch[j]) + [p[j]] if t[c] == 2 and c not in onmain) >= 1]
        e['axon_origin'] = how
        e['axon_origin_xyz'] = [round(float(v), 1) for v in y[origin]]
        e['main_axon_path_length_to_its_far_end'] = round(float(d[-1]), 0)
        e['main_axon_far_end_xyz'] = [round(float(v), 0) for v in y[far]]
        e['main_axon_diameter_by_100um_of_path_median'] = [round(float(np.median(2 * r[main][(d >= a) & (d < a + 100)])), 2) for a in range(0, int(d[-1]), 100)]
        e['main_axon_diameter_median'] = round(float(np.median(2 * r[main])), 2)
        e['main_axon_diameter_first_30um_median'] = round(float(np.median(2 * r[main][d <= 30])), 2)
        e['main_axon_side_branches'] = len(side)
        e['main_axon_side_branches_at_path'] = [round(float(d[k]), 0) for k in side]
        e['axon_diameter_5_50_95_percent_of_points'] = [round(float(v), 2) for v in np.percentile(2 * r[ax], [5, 50, 95])]
        e['axon_lowest_y'] = round(float(y[ax][:, 1].min()), 0)
    if (t == 4).any():
        e['apical_highest_y'] = round(float(y[t == 4][:, 1].max()), 0)
    if tuft:
        tips = np.where((t == 4) & (nkids == 0))[0]
        med = np.median(y[tips], axis=0)
        near = (t == 4) & (np.linalg.norm(y - med, axis=1) < 75)
        e['apical_tuft_estimate'] = dict(how='apical points within 75 um of the median position of the apical tips', centre=[round(float(v), 0) for v in med],
                                         tips=int((near & (nkids == 0)).sum()), of_all_apical_tips=int(len(tips)),
                                         size_xyz=[round(float(v), 0) for v in (y[near].max(0) - y[near].min(0))],
                                         length_in_it=round(float(seg[near].sum()), 0))
    return e


def build(cell):
    n = S.read(os.path.join(WORK, cell['swc']))
    x, t, r = n['xyz'], n['type'], n['r']
    som = np.where(t == 1)[0]
    stack = len(som) > 3
    if stack:                                   # soma recorded as outlines in successive focal planes
        h = np.abs(np.diff(x[som][:, 2])); hh = np.r_[h[0], (h[:-1] + h[1:]) / 2, h[-1]]
        vol = np.pi * r[som] ** 2 * hh
        centre = (x[som] * vol[:, None]).sum(0) / vol.sum()
        sv, sf = T.contour_stack(*T.smooth_stack(x[som], r[som])) if cell.get('focus_steps') else T.contour_stack(x[som], r[som])
        soma = dict(recorded_as=f'{len(som)} outlines in successive focal planes (centre and mean radius of each)', largest_outline_diameter=float(2 * r[som].max()),
                    height_of_stack=float(x[som][:, 2].max() - x[som][:, 2].min()), volume=float(vol.sum()),
                    equal_volume_sphere_diameter=float(2 * (3 * vol.sum() / (4 * np.pi)) ** (1 / 3)))
    else:
        centre = x[som[0]].copy(); rad = float(r[som[0]])
        sv, sf = T.icosphere(centre, rad)
        soma = dict(recorded_as='one outline, given by NeuroMorpho as a centre and one radius (sphere of that radius)', diameter=2 * rad)
    assert T.signed_volume(sv, sf) > 0
    R, note = orientation(n, cell['orient'], centre)
    secs, dropped = T.prepare(n, centre, T.smooth_z(n) if cell.get('focus_steps') else None)
    full = T.count(secs)
    fitted, eps = T.fit(secs, BUDGET - len(sf))
    parts = T.sweep(fitted)
    tf = lambda v: ((v.astype(np.float64) - centre) @ R.T).astype(np.float32)
    meshes = {'soma': (tf(sv), sf)}
    names = dict(cell['dendrite_names']); names[2] = 'axon'
    for code in (4, 3, 2):
        if code in parts: meshes[names[code]] = (tf(parts[code][0]), parts[code][1])
    save(os.path.join(WORK, cell['out']), meshes)

    # measurements, from the full tracing (not the simplified one), in the new axes
    m = S.measure(n)
    y = (x - centre) @ R.T
    dend = (t == 3) | (t == 4)
    box = lambda mask: dict(min=[round(float(v), 1) for v in y[mask].min(0)], max=[round(float(v), 1) for v in y[mask].max(0)],
                            size=[round(float(v), 1) for v in (y[mask].max(0) - y[mask].min(0))])
    out = dict(file=cell['out'], scene=cell['scene'], swc=cell['swc'], neuromorpho_id=cell['nmo_id'], unit='micrometre', orientation=note,
               rotation_rows_xyz=[[round(float(v), 5) for v in row] for row in R], soma=soma, tolerance_um=round(eps, 3),
               triangles={k: int(len(f)) for k, (v, f) in meshes.items()}, triangles_total=int(sum(len(f) for v, f in meshes.values())),
               triangles_if_every_point_kept=int(full), points_in_file=int(len(t)), rings=int(sum(len(P) for _, P, _, _ in fitted)),
               sections=len(secs), untraced_links_to_soma_not_drawn=dropped, z_smoothed_and_soma_outlines_smoothed=bool(cell.get('focus_steps')), box_dendrites_and_soma=box(dend | (t == 1)), box_all=box(np.ones(len(t), bool)), measured=m)
    out['extra'] = extras(n, y, tuft=cell['orient'] == 'laminar')
    if (t == 2).any(): out['box_axon'] = box(t == 2)
    for code, nm in ((3, 'type3'), (4, 'type4')):
        if (t == code).any(): out['box_' + nm] = box(t == code)
    # how much length the simplification changed (a check that the shape is kept)
    Lfull = sum(np.linalg.norm(np.diff(P, axis=0), axis=1).sum() for _, P, _, _ in secs)
    Lfit = sum(np.linalg.norm(np.diff(P, axis=0), axis=1).sum() for _, P, _, _ in fitted)
    out['path_length_kept_fraction'] = round(float(Lfit / Lfull), 4)
    print(f"  tolerance {eps:.2f} um, {out['rings']} rings from {out['points_in_file']} points, path length kept {Lfit / Lfull:.3f}, {out['triangles']}")
    return out


if __name__ == '__main__':
    res = [build(c) for c in CELLS]
    json.dump(res, open(os.path.join(WORK, 'measurements.json'), 'w'), indent=1)
