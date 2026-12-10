"""Measurements of the three end organs, from the authors' meshes at level 3 of 0..5 (their volume is within about 1%
of level 2's). All lengths in micrometres, in the frame of each data set (the guard hair's shaft is its z axis; the
Meissner corpuscle's lamellae lie in its x-z plane and its axons arrive from +y; the Pacinian axon runs along z).

How things are measured:
  volume, surface   of the closed mesh (pieces under 2 square um dropped first).
  filled voxels     the mesh filled by the parity of crossings along x (geom.voxelize), in voxels of 0.05 um (lamellar
                    cells) or 0.1 um (axons); the filled volume agrees with the mesh volume to better than 0.1%.
  centre line       rings of surface vertices at equal distance along the surface (geom.centreline), twigs pruned.
  calibre           "equivalent diameter" = the diameter of the circle with the mean cross-section, sqrt(4 V / (pi L)),
                    V the volume and L the centre-line length; or, for one cross-section, sqrt(4 area / pi).
  profile           a connected patch of one axon class in one plane across the hair (z = const); its long and short
                    width are 4 x the root of the two eigenvalues of its second moments (exact for an ellipse).
  lanceolate endings  counted two ways: (1) profiles of at least 0.3 square um in a plane across the palisade;
                    (2) tips: the filled volume is swept plane by plane from the tips toward the base, joining
                    patches that overlap (a merge tree of the height); every branch that starts at a tip and runs at
                    least 5 um before it joins another such branch is an ending, and that run is its free length.
                    Protrusions and stray fragments start branches too, but these run less than 5 um.

Usage: python3 -I measure.py <dl> <out.json>
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy import ndimage as ndi
import ngmesh, geom, organs
from organs import M2, HF, PC

MIN_PIECE = 2.0
S8 = ndi.generate_binary_structure(2, 2)


def load(dl, ds, label, seg):
    v, f, _ = ngmesh.Layer(dl, ds, label).mesh(seg, organs.MEASURE_LOD)
    v, f = geom.weld(v / 1000.0, f, 1e-3)
    (v, f), _ = geom.drop_small(v, f, MIN_PIECE)
    return v, f


def r(x, n=2):
    if isinstance(x, (list, tuple, np.ndarray)): return [r(y, n) for y in x]
    return round(float(x), n)


def stats(a, n=2):
    a = np.asarray(a, np.float64)
    return dict(n=int(len(a)), median=r(np.median(a), n), p10=r(np.percentile(a, 10), n), p90=r(np.percentile(a, 90), n), min=r(a.min(), n), max=r(a.max(), n))


def line(v, f, step, twig):
    """Centre line of a mesh: (positions, radii, links, total length)."""
    pos, rad, links, cnt = geom.centreline(v, f, step)
    links = geom.prune_twigs(pos, links, twig)
    L = float(np.linalg.norm(pos[links[:, 0]] - pos[links[:, 1]], axis=1).sum()) if len(links) else 0.0
    return pos, rad, links, L


def moments(mask2d, h):
    """Area, long and short width of the patches of a 2-D mask, and the direction of the long axis."""
    cc, n = ndi.label(mask2d, S8); out = []
    for i in range(1, n + 1):
        p = np.argwhere(cc == i) * h
        if len(p) < 3: continue
        c = p.mean(0); w, e = np.linalg.eigh(np.cov((p - c).T) + np.eye(2) * h * h / 12)
        q = (p - c) @ e
        out.append(dict(area=len(p) * h * h, centre=c, long=4 * np.sqrt(w[1]), short=4 * np.sqrt(w[0]), axis=e[:, 1], reach_long=np.ptp(q[:, 1]) + h, reach_short=np.ptp(q[:, 0]) + h))
    return out


def circle(xy):
    A = np.c_[2 * xy, np.ones(len(xy))]; s = np.linalg.lstsq(A, (xy ** 2).sum(1), rcond=None)[0]
    c = s[:2]; return c, float(np.sqrt(s[2] + c @ c))


def runs_along(mask, axis):
    """Runs of filled voxels along one axis: (number of runs in each column, length of every run in voxels)."""
    m = np.moveaxis(mask, axis, 0); pad = np.zeros((1,) + m.shape[1:], bool)
    d = np.diff(np.concatenate([pad, m, pad]).astype(np.int8), axis=0)
    count = (d == 1).sum(0)
    starts = np.argwhere(np.moveaxis(d == 1, 0, -1)); ends = np.argwhere(np.moveaxis(d == -1, 0, -1))   # sorted by column, then along the axis
    return count, ends[:, -1] - starts[:, -1]


# ---------------------------------------------------------------------------------------------- Meissner corpuscle
def meissner(dl):
    out = {}
    lam = {s: load(dl, M2, 'Lamellar', s) for s in (1, 2, 3, 4)}
    allv = np.concatenate([v for v, f in lam.values()])
    lo, hi = np.percentile(allv, 0.5, axis=0), np.percentile(allv, 99.5, axis=0)
    out['lamellar_cells'] = dict(count=len(lam), volume_um3=[r(geom.signed_volume(v, f), 1) for v, f in lam.values()], surface_um2=[r(geom.area(v, f), 0) for v, f in lam.values()],
                                 extent_xyz_um=r(allv.max(0) - allv.min(0), 1), extent_xyz_um_central_99pc=r(hi - lo, 1),
                                 note='x and z lie in the plane of the lamellae, y is the axis of the stack (the axons arrive from +y)')
    y_top = float(hi[1])                                                # the deep face of the corpuscle
    # the stack: how many separate lamellar sheets a line along y passes through
    h = 0.05; glo = np.floor(allv.min(0) / h) * h - 4 * h; shape = np.ceil((allv.max(0) - glo) / h).astype(int) + 5
    filled = np.zeros(shape, bool)
    for s, (v, f) in lam.items():
        m, _, bad = geom.voxelize(v, f, h, lo=glo, shape=shape); filled |= m
    count, lengths = runs_along(filled, 1)
    foot = count > 0
    core = ndi.binary_erosion(foot, iterations=int(3.0 / h))             # columns at least 3 um inside the outline of the stack
    out['lamellar_stack'] = dict(voxel_um=h, footprint_um2=r(foot.sum() * h * h, 0),
                                 sheets_crossed_all_columns=stats(count[foot], 0), sheets_crossed_3um_inside_outline=stats(count[core], 0),
                                 sheet_thickness_along_y_um=stats(lengths * h, 2),
                                 note='a column is a line along y (the axis of the stack); a sheet is one unbroken run of lamellar cell along it, so cell bodies count as one thick sheet')
    # the two A-beta axons
    for key, label in (('axon_trkb', 'Ab_RA_TrkB'), ('axon_ret', 'Ab_Ret')):
        v, f = load(dl, M2, label, 1); V = geom.signed_volume(v, f)
        pos, rad, links, L = line(v, f, 1.5, 3.0)
        mid = (pos[links[:, 0]] + pos[links[:, 1]]) / 2; seg = np.linalg.norm(pos[links[:, 0]] - pos[links[:, 1]], axis=1); inside = mid[:, 1] <= y_top
        m, mlo, bad = geom.voxelize(v, f, 0.1)
        yy = mlo[1] + np.arange(m.shape[1]) * 0.1; m_in = m[:, yy <= y_top, :]; m_out = m[:, yy > y_top, :]
        V_in, V_out = m_in.sum() * 1e-3, m_out.sum() * 1e-3
        plan = m_in.any(1); cnt, lengths = runs_along(m_in, 1)
        px = np.argwhere(plan) * 0.1
        prof = []                                                        # cross-sections of the part outside the corpuscle, taken across y
        for j in np.nonzero(yy > y_top + 2)[0][::20]:
            ms = moments(m[:, j, :], 0.1)
            if ms: b = max(ms, key=lambda q: q['area']); prof.append((b['area'], b['long'], b['short']))
        prof = np.array(prof) if prof else np.zeros((0, 3))
        out[key] = dict(volume_um3=r(V, 1), surface_um2=r(geom.area(v, f), 0), centre_line_outside_um=r(seg[~inside].sum(), 1), outside_volume_um3=r(V_out, 1),
                        equivalent_diameter_outside_um=r(np.sqrt(4 * V_out / (np.pi * max(seg[~inside].sum(), 1e-9))), 2),
                        outside_cross_sections_across_y=dict(n=int(len(prof)), area_um2=stats(prof[:, 0]) if len(prof) else None, long_um=stats(prof[:, 1]) if len(prof) else None, short_um=stats(prof[:, 2]) if len(prof) else None),
                        inside_volume_um3=r(V_in, 1), inside_plan_area_um2=r(plan.sum() * 0.01, 1), inside_plan_extent_x_z_um=r([np.ptp(px[:, 0]), np.ptp(px[:, 1])], 1) if len(px) else None,
                        inside_thickness_along_y_um=stats(lengths * 0.1, 2) if len(lengths) else None, inside_layers_along_y=stats(cnt[plan], 0) if plan.any() else None,
                        reach_xyz_um=r(v.max(0) - v.min(0), 1), failed_rays=bad,
                        note='inside = within the height of the lamellar cells (y below %.1f um); there the axon is a flat, branching plate with many protrusions, for which a centre line means little, so it is described by its plan (seen along y) and its thickness along y' % y_top)
    # the small axons
    small = []
    for s in range(1, 9):
        v, f = load(dl, M2, 'Unmyelinated', s); V = geom.signed_volume(v, f)
        pos, rad, links, L = line(v, f, 1.0, 2.0); used = np.unique(links)
        small.append(dict(segment=s, volume_um3=r(V, 1), centre_line_um=r(L, 1), equivalent_diameter_um=r(np.sqrt(4 * V / (np.pi * L)), 2), median_ring_diameter_um=r(2 * np.median(rad[used]), 2)))
    out['unmyelinated_axons'] = dict(count=len(small), each=small, total_centre_line_um=r(sum(a['centre_line_um'] for a in small), 0),
                                     equivalent_diameter_um=stats([a['equivalent_diameter_um'] for a in small]))
    return out


# ------------------------------------------------------------------------------------------------- guard hair collar
def merge_tree(mask, h, min_run):
    """Sweep a filled volume plane by plane along +z, joining patches that overlap from one plane to the next: every tip
    (a patch with nothing under it) starts a branch. Where two branches meet, the younger (the one whose tip is
    higher) ends, and each of the two notes the level if the other had already run at least `min_run`.
    The free run of a branch is from its tip to the first such meeting, or else to where it ends.
    Returns [(tip z index, end z index, tip x, y)] for the branches whose free run is at least `min_run`."""
    parent, birth, tip_xy, first, death, last = [], [], [], [], [], []

    def find(a):
        while parent[a] != a: parent[a] = parent[parent[a]]; a = parent[a]
        return a
    prev = None
    for k in range(mask.shape[2]):
        cc, n = ndi.label(mask[:, :, k], S8)
        if n == 0: prev = None; continue
        ids = np.full(n + 1, -1, np.int64)
        if prev is not None:
            both = (cc > 0) & (prev >= 0)
            pairs = np.unique(np.stack([cc[both], prev[both]], 1), axis=0) if both.any() else np.zeros((0, 2), np.int64)
            for c, root in pairs:
                root = find(int(root))
                if ids[c] < 0: ids[c] = root; continue
                a = find(int(ids[c]))
                if a == root: continue
                old, young = (a, root) if birth[a] <= birth[root] else (root, a)
                run_o, run_y = (k - birth[old]) * h, (k - birth[young]) * h
                if first[young] < 0 and run_o >= min_run: first[young] = k
                if first[old] < 0 and run_y >= min_run: first[old] = k
                parent[young] = old; death[young] = k; ids[c] = old
        for c in range(1, n + 1):
            if ids[c] < 0:
                ids[c] = len(parent); parent.append(len(parent)); birth.append(k); first.append(-1); death.append(-1); last.append(k)
                tip_xy.append(np.argwhere(cc == c).mean(0))
        look = np.array([find(int(i)) if i >= 0 else -1 for i in ids]); lab = np.full(cc.shape, -1, np.int64); m = cc > 0; lab[m] = look[cc[m]]
        for i in set(look[1:].tolist()): last[i] = k
        prev = lab
    out = []
    for i in range(len(parent)):
        end = first[i] if first[i] >= 0 else (death[i] if death[i] >= 0 else last[i])        # a branch that joins nothing ends where it was last seen
        if (end - birth[i]) * h >= min_run: out.append((birth[i], end, tip_xy[i], first[i] >= 0))
    return out


def hair(dl):
    out = {}; h = 0.1
    glo = np.zeros(3); shape = np.ceil(np.array([88.2, 96.0, 78.0]) / h).astype(int) + 2
    ra = {s: load(dl, HF, 'Ab_RA', s) for s in range(1, 7)}
    lab = np.zeros(shape, np.uint8); vols = []
    for s, (v, f) in ra.items():
        m, _, bad = geom.voxelize(v, f, h, lo=glo, shape=shape); lab[m] = s; vols.append(r(geom.signed_volume(v, f), 1))
    A = lab > 0
    # the axis of the follicle and the width of the palisade, level by level
    levels = []
    for z0 in np.arange(18.0, 45.0, 3.0):
        k0, k1 = int(z0 / h), int((z0 + 3) / h); p = np.argwhere(A[:, :, k0:k1])[:, :2] * h
        if len(p) < 500: continue
        c, rad = circle(p); d = np.linalg.norm(p - c, axis=1)
        levels.append(dict(z_um=[r(z0, 1), r(z0 + 3, 1)], axis_xy_um=r(c, 1), radius_um=r(rad, 1), inner_radius_um=r(np.percentile(d, 2), 1), outer_radius_um=r(np.percentile(d, 98), 1)))
    out['palisade_levels'] = levels
    cx = np.array([l['axis_xy_um'] for l in levels]); out['axis'] = dict(mean_xy_um=r(cx.mean(0), 1), drift_um=r(np.ptp(cx, axis=0), 1), note='the centre of the ring of endings moves by this much over 27 um of height: the hair runs along the z axis of the data')
    axis = cx.mean(0)
    # profiles of the endings, plane by plane
    per = []
    for z in np.arange(15.0, 66.0, 1.5):
        ms = [q for q in moments(A[:, :, int(z / h)], h) if q['area'] >= 0.3]
        if not ms: continue
        rel = [abs(np.dot(q['axis'], (q['centre'] - axis) / np.linalg.norm(q['centre'] - axis))) for q in ms]      # 1 = the long width points away from the hair
        per.append(dict(z_um=r(z, 1), profiles=len(ms), area_um2=r(np.median([q['area'] for q in ms])), long_um=r(np.median([q['long'] for q in ms])), short_um=r(np.median([q['short'] for q in ms])),
                        long_axis_radial_share=r(np.mean(np.array(rel) > np.cos(np.radians(45))), 2), distance_from_axis_um=r(np.median([np.linalg.norm(q['centre'] - axis) for q in ms]), 1)))
    out['lanceolate_profiles_by_level'] = per
    mid = [p for p in per if 30 <= p['z_um'] <= 45]
    out['lanceolate_profiles'] = dict(most_in_one_plane=max(p['profiles'] for p in per), at_z_um=[p['z_um'] for p in per if p['profiles'] == max(q['profiles'] for q in per)],
                                      in_planes_z30_to_45=stats([p['profiles'] for p in mid], 0), area_um2=r(np.median([p['area_um2'] for p in mid])),
                                      long_width_um=r(np.median([p['long_um'] for p in mid])), short_width_um=r(np.median([p['short_um'] for p in mid])),
                                      long_axis_radial_share=r(np.mean([p['long_axis_radial_share'] for p in mid]), 2),
                                      note='profiles of at least 0.3 square um; the base of the complex is at high z, the tips at low z')
    # tips and free lengths
    br = merge_tree(A, h, 5.0)
    tips = [(b * h, (e - b) * h, xy * h, met) for b, e, xy, met in br]
    in_pal = [t for t in tips if t[0] < 45.0 and np.linalg.norm(t[2] - axis) < 26.0]
    out['lanceolate_endings'] = dict(branches_with_free_run_of_5um=len(tips), of_them_in_the_palisade=len(in_pal), free_length_um=stats([t[1] for t in in_pal], 1), tip_z_um=stats([t[0] for t in in_pal], 1),
                                     ending_at_a_meeting=int(sum(t[3] for t in in_pal)), authors_count=47, voxel_um=h,
                                     note='in the palisade = tip below z 45 um and within 26 um of the axis; free length = from the tip toward the base to the first meeting with another branch that had itself run 5 um (vertical distance along the hair)')
    # the parent axons where they come in at the base: profiles in planes z 59 to 66 um
    base = [q for z in np.arange(59.0, 66.1, 1.0) for q in moments(A[:, :, int(z / h)], h) if q['area'] >= 0.3]
    out['lanceolate_axons'] = dict(count=6, volume_um3=vols, total_volume_um3=r(sum(vols), 0), z_range_um=[r([v[:, 2].min(), v[:, 2].max()], 1) for v, f in ra.values()],
                                   profiles_at_base_z59_to_66=dict(n=len(base), equivalent_diameter_um=stats([np.sqrt(4 * q['area'] / np.pi) for q in base]), short_width_um=stats([q['short'] for q in base])),
                                   note='six separately traced A-beta axons enter the volume (the authors presume two or three neurons); the planes are across the hair, not across each axon')
    del lab, A
    # the circumferential endings
    for key, label, n, step, twig in (('field_axons', 'Ab_field', 2, 1.5, 3.0), ('adelta_axons', 'Ad_circ', 2, 1.0, 2.0), ('small_lanceolate_axons', 'Small_lan', 4, 1.0, 2.0)):
        each, allp = [], []
        for s in range(1, n + 1):
            v, f = load(dl, HF, label, s); V = geom.signed_volume(v, f)
            pos, rad, links, L = line(v, f, step, twig); used = np.unique(links)
            a, b = pos[links[:, 0]], pos[links[:, 1]]; mid = (a + b) / 2; seg = np.linalg.norm(a - b, axis=1)
            th = np.arctan2(a[:, 1] - axis[1], a[:, 0] - axis[0]); th2 = np.arctan2(b[:, 1] - axis[1], b[:, 0] - axis[0])
            dth = np.abs((th2 - th + np.pi) % (2 * np.pi) - np.pi)
            rr = np.linalg.norm(mid[:, :2] - axis, axis=1); near = rr < 36                      # the part wound round the follicle
            tang = np.abs(dth * rr) / np.maximum(seg, 1e-9)                                    # 1 = running round the hair, 0 = along or away from it
            each.append(dict(segment=s, volume_um3=r(V, 1), centre_line_um=r(L, 0), equivalent_diameter_um=r(np.sqrt(4 * V / (np.pi * L)), 2), median_ring_diameter_um=r(2 * np.median(rad[used]), 2),
                             turns_round_the_axis=r(dth[near].sum() / (2 * np.pi), 1), share_of_length_running_round=r(seg[tang > 0.7].sum() / seg.sum(), 2),
                             distance_from_axis_um=stats(np.repeat(rr[near], np.maximum((seg[near] * 4).astype(int), 1)), 1), z_range_um=r([v[:, 2].min(), v[:, 2].max()], 1)))
            allp.append(v)
        allp = np.concatenate(allp)
        out[key] = dict(count=n, each=each, total_centre_line_um=r(sum(e['centre_line_um'] for e in each), 0), total_turns=r(sum(e['turns_round_the_axis'] for e in each), 1),
                        height_of_band_um_p2_p98=r(np.ptp(np.percentile(allp[:, 2], [2, 98])), 1))
    # the Schwann cells and support cells
    for key, label, n in (('terminal_schwann_cells_lanceolate', 'lTSC', 17), ('terminal_schwann_cells_circumferential', 'cTSC', 7), ('circumferential_support_cells', 'CSC', 4)):
        vols, ang, allp = [], [], []
        for s in range(1, n + 1):
            v, f = load(dl, HF, label, s); vols.append(geom.signed_volume(v, f)); allp.append(v)
            a = np.arctan2(v[:, 1] - axis[1], v[:, 0] - axis[0]); m = np.arctan2(np.sin(a).mean(), np.cos(a).mean()); rel = np.degrees((a - m + np.pi) % (2 * np.pi) - np.pi)
            ang.append(float(np.ptp(np.percentile(rel, [5, 95]))))
        allp = np.concatenate(allp)
        out[key] = dict(count=n, volume_um3=stats(vols, 0), arc_covered_deg_p5_p95=stats(ang, 0), z_range_um=r([allp[:, 2].min(), allp[:, 2].max()], 1))
    # the whole collar
    pal = np.concatenate([v for v, f in ra.values()])
    out['collar'] = dict(height_of_palisade_um=r(np.ptp(np.percentile(pal[(np.linalg.norm(pal[:, :2] - axis, axis=1) < 24), 2], [1, 99])), 0),
                         follicle_width_inside_palisade_um=dict(at_tips=r(2 * levels[0]['inner_radius_um'], 0), at_base=r(2 * levels[-1]['inner_radius_um'], 0)),
                         palisade_outer_width_um=dict(at_tips=r(2 * levels[0]['outer_radius_um'], 0), at_base=r(2 * levels[-1]['outer_radius_um'], 0)))
    return out


# ---------------------------------------------------------------------------------------------------- Pacinian axon
def pacinian(dl):
    out = {}; h = 0.1
    v, f = load(dl, PC, 'Ab_RA', 1); V = geom.signed_volume(v, f)
    m, lo, bad = geom.voxelize(v, f, h)
    out['mesh'] = dict(volume_um3=r(V, 0), surface_um2=r(geom.area(v, f), 0), reach_xyz_um=r(v.max(0) - v.min(0), 1), filled_volume_um3=r(m.sum() * h ** 3, 0), failed_rays=bad)
    ball = ndi.generate_binary_structure(2, 1); ball = ndi.iterate_structure(ball, 4)                     # opening by about 0.4 um takes the protrusions off a profile
    rows = []
    for k in range(0, m.shape[2], 10):                                                                   # every micrometre
        sl = m[:, :, k]
        if not sl.any(): continue
        body = ndi.binary_opening(sl, ball); ms = moments(body, h); allp = moments(sl, h)
        big = [q for q in ms if q['area'] >= 1.0]
        if not ms: continue
        b = max(ms, key=lambda q: q['area'])
        rows.append((lo[2] + k * h, sl.sum() * h * h, body.sum() * h * h, len(big), b['area'], b['long'], b['short'], b['centre'][0] + lo[0], b['centre'][1] + lo[1], len(allp), np.degrees(np.arctan2(b['axis'][1], b['axis'][0])) % 180, b['reach_long'], b['reach_short']))
    R = np.array(rows); z = R[:, 0]
    out['profile_every_10um'] = [dict(z_um=r(a[0], 1), area_um2=r(a[1]), body_area_um2=r(a[2]), bodies_over_1um2=int(a[3]), largest_body_long_um=r(a[5]), largest_body_short_um=r(a[6]), patches=int(a[9])) for a in R[::10]]
    # the three stretches: the entering axon (round, thin), the terminal region (one flat ribbon), the ultraterminal region (branched, swollen)
    ribbon = (R[:, 5] / np.maximum(R[:, 6], 1e-9) >= 2.0) & (R[:, 3] == 1)
    branched = R[:, 3] >= 2
    zs = np.convolve(ribbon.astype(float), np.ones(9) / 9, 'same'); z_in = float(z[np.argmax(zs > 0.5)])
    zb = np.convolve(branched.astype(float), np.ones(9) / 9, 'same'); late = z > z_in + 50; z_ut = float(z[late][np.argmax(zb[late] > 0.5)])
    cen = R[:, 7:9]; path = np.c_[ndi.uniform_filter1d(cen[:, 0], 5), ndi.uniform_filter1d(cen[:, 1], 5), z]
    seg = np.linalg.norm(np.diff(path, axis=0), axis=1)
    term = (z >= z_in) & (z < z_ut)
    out['stretches'] = dict(z_first_um=r(z.min(), 1), z_terminal_region_begins_um=r(z_in, 1), z_ultraterminal_region_begins_um=r(z_ut, 1), z_last_um=r(z.max(), 1),
                            entering_axon_um=r(z_in - z.min(), 0), terminal_region_um=r(z_ut - z_in, 0), ultraterminal_region_um=r(z.max() - z_ut, 0),
                            path_length_terminal_region_um=r(seg[term[:-1]].sum(), 0),
                            note='terminal region = where a plane across the axon cuts one body at least twice as wide as thick; ultraterminal region = from where it cuts two or more bodies of over 1 square um')
    out['terminal_region'] = dict(body_long_um=stats(R[term, 5]), body_short_um=stats(R[term, 6]), body_reach_long_um=stats(R[term, 11]), body_reach_short_um=stats(R[term, 12]), body_area_um2=stats(R[term, 4]), whole_area_um2=stats(R[term, 1]), patches_per_plane=stats(R[term, 9], 0),
                                  protrusions_share_of_area=r(1 - R[term, 2].sum() / R[term, 1].sum(), 2), long_axis_direction_deg=stats(R[term, 10], 0),
                                  note='body = the profile after a morphological opening of about 0.4 um, which removes the fine protrusions; long and short = 4 x the root of the second moments (exact for an ellipse); reach = the full extent along those two directions; the planes are across z, to which the axon is inclined by a few degrees')
    ent = z < z_in
    out['entering_axon'] = dict(equivalent_diameter_um=stats(np.sqrt(4 * R[ent, 4] / np.pi)), body_long_um=stats(R[ent, 5]), body_short_um=stats(R[ent, 6])) if ent.sum() > 2 else None
    ut = z >= z_ut; k_ut = int((z_ut - lo[2]) / h); sub = m[:, :, k_ut:]
    edt = ndi.distance_transform_edt(sub) * h
    out['ultraterminal_region'] = dict(volume_um3=r(sub.sum() * h ** 3, 0), share_of_axon_volume=r(sub.sum() / m.sum(), 2), widest_ball_inside_um=r(2 * edt.max(), 1), largest_body_reach_um=r([R[ut, 11].max(), R[ut, 12][np.argmax(R[ut, 11])]], 1),
                                       spread_xy_um=r(np.ptp(np.argwhere(sub.any(2)) * h, axis=0), 1), area_um2=stats(R[ut, 1]), bodies_over_1um2_per_plane=stats(R[ut, 3], 0))
    out['authors'] = dict(corpuscle_length_um=[200, 300], corpuscle_diameter_um=40, axon_in_terminal_region_um=[1.5, 4.5], terminal_region_um=200, ultraterminal_region_um=60, lamellar_cells=73,
                          note='from the text of Handler et al. 2023; the lamellar cells and the capsule are not segmented in the data set')
    return out


if __name__ == '__main__':
    dl, dst = sys.argv[1], sys.argv[2]; which = sys.argv[3:] or ['meissner', 'hair', 'pacinian']
    res = json.load(open(dst)) if os.path.exists(dst) else {}
    res['about'] = 'Measured by pipeline/scans/touch/measure.py from the level-3 meshes of three OpenOrganelle data sets (Handler et al. 2023). Micrometres, in the frame of each data set. See the docstring of measure.py for the methods.'
    for w in which:
        res[w] = {'meissner': meissner, 'hair': hair, 'pacinian': pacinian}[w](dl); print(w, json.dumps(res[w], indent=1), flush=True)
        json.dump(res, open(dst, 'w'), indent=1)
