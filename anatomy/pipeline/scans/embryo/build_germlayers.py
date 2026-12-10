"""micro-germlayers.glb: real MOUSE embryos from the eMouseAtlas (EMAP) 3D models on Edinburgh DataShare, CC BY 4.0.

Data (all Mus musculus, C57BL6 x CBA F2, reconstructed from serial histological sections and painted by hand with
EMAPA anatomy terms; fetch.sh has the exact URLs):
  EMA10  Theiler stage 10, E7.0   2 um sections, voxels 2 x 2 x 2 um     https://doi.org/10.7488/ds/2141
  EMA24  Theiler stage 13, E8.5   7 um sections, voxels 4 x 4 x 7 um     https://doi.org/10.7488/ds/2149
  EMA27  Theiler stage 14, E9.0   7 um sections, voxels 4 x 4 x 7 um     https://doi.org/10.7488/ds/2182

What is done (nothing is modelled by hand):
  * Each node is the surface of one painted label, or of several labels merged, of the item's label volume
    (TS*_EMA*_anatomy.nii, index -> name in TS*_EMA*_anatomy.txt): binary mask, Gaussian blur of 0.6 voxel, marching
    cubes at 0.5 with the true voxel size, Taubin smoothing (no shrinkage) to take the voxel and section staircase off,
    pieces under 30 triangles dropped, quadric decimation. The STL files of Surfaces.zip are NOT used, because several
    are misnamed (check_ema.py; e.g. EMA10 'ectoderm.stl' is the extra-embryonic ectoderm).
  * E7.0 only: all labels are cut by ONE plane that contains the proximal-distal axis of the egg cylinder and is turned
    20 degrees from the midsagittal plane (the plane through the axis and the middle of the primitive streak); the half
    towards +z is removed and the cut vertices are snapped flat onto the plane.
  * Each embryo is rotated rigidly (no mirroring, no scaling) and centred; the three stand side by side along x at
    their true relative size. Unit: micrometres. y up, the view from +z is the intended one.
Usage: build_germlayers.py <dl/ema dir> <out.glb> <measurements.json>
"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules')
import numpy as np
from scipy import ndimage
import nii, axis
from meshing import mask_mesh, decimate, drop_small, merge

CUT_TURN_DEG = -20.0          # E7.0 cut plane, turned from the midsagittal plane about the proximal-distal axis
GAP = 250.0                   # um between the groups

def rot_z(deg):
    c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg)); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])

def mesh_node(mask, pd, target, sigma=0.6, smooth=10, min_faces=30, fill=False):
    if fill: mask = ndimage.binary_fill_holes(mask)
    v, f = mask_mesh(mask, pd, sigma=sigma, smooth=smooth)
    v, f = drop_small(v, f, min_faces)
    return v, f, target

def local_thickness(mask, pd):
    """Thickness of a sheet-like painted layer, three ways (um):
    sheet = from the mean distance of its voxels to the outside (a slab n voxels thick has mean distance (n/2 + 1)/2 voxels);
    two_v_over_a = 2 x volume / surface area of its smoothed surface (mean thickness of a thin sheet);
    thickest = diameter of the largest ball that fits inside."""
    import trimesh
    vox = float(np.min(pd)); edt = ndimage.distance_transform_edt(mask, sampling=pd)
    v, f = mask_mesh(mask, pd, sigma=0.8, smooth=10); m = trimesh.Trimesh(v, f, process=False)
    return dict(sheet=float((4 * edt[mask].mean() / vox - 2) * vox), two_v_over_a=float(2 * abs(m.volume) / m.area), thickest=float(2 * edt.max() - vox))

# ------------------------------------------------------------------------------------------------- E7.0 (EMA10)
def build_e7(dl, M):
    a, h = nii.read(f'{dl}/ema10_anatomy.nii'); pd = np.array(h['pixdim'], float); lab = nii.labels(f'{dl}/ema10_anatomy.txt')
    emb = np.isin(a, [1, 11, 12, 13, 14]); idx = np.argwhere(emb)
    zs = np.unique(idx[:, 2]); cen = np.array([idx[idx[:, 2] == z].mean(0) for z in zs])
    ax_dir = np.array([np.polyfit(cen[:, 2], cen[:, 0], 1)[0], np.polyfit(cen[:, 2], cen[:, 1], 1)[0], 1.0]); ax_dir /= np.linalg.norm(ax_dir)   # points distally
    c = idx.mean(0) * pd
    st = np.argwhere(a == 14).mean(0) * pd - c; us = st - ax_dir * (st @ ax_dir); us /= np.linalg.norm(us)        # towards the streak = posterior
    w0 = np.cross(ax_dir, us)                                                                                      # completes the frame
    ang = np.radians(CUT_TURN_DEG); u = np.cos(ang) * us + np.sin(ang) * w0
    X = u; Y = -ax_dir; Z = np.cross(X, Y); R = np.stack([X, Y, Z])                                              # rows: out axes in volume coordinates
    assert abs(np.linalg.det(R) - 1) < 1e-6
    grid = np.stack(np.meshgrid(*[np.arange(n) for n in a.shape], indexing='ij'), -1) * pd - c
    keep = (grid @ Z) <= 0                                                                                        # remove the half towards the viewer
    groups = {
        'e7_ectoderm': ([11], 7000, 1.0), 'e7_mesoderm': ([13], 6000, 0.8), 'e7_endoderm': ([12], 6000, 0.8), 'e7_streak': ([14], 3000, 1.0),
        'e7_extraembryonic': ([2, 3, 6, 7, 8, 10], 9000, 0.9), 'e7_ectoplacental_cone': ([9], 5000, 2.5)}
    out = {}
    for name, (ids, target, sigma) in groups.items():
        v, f = mask_mesh(np.isin(a, ids) & keep, pd, sigma=sigma, smooth=30)
        v, f = drop_small(v, f, 200 if name == 'e7_ectoplacental_cone' else 30)
        v = (v - c) @ R.T
        v[v[:, 2] > -1.5, 2] = 0.0                                             # flat cut face
        v, f = decimate(v, f, target); v = v.astype(np.float64); v[v[:, 2] > -1.0, 2] = 0.0
        out[name] = (v, f.astype(np.int64))
    # measurements
    P = (np.argwhere(a > 0) * pd - c) @ R.T; E = (idx * pd - c) @ R.T; cyl = (np.argwhere((a > 0) & (a != 9)) * pd - c) @ R.T
    M['e7'] = dict(
        item='EMA10, Theiler stage 10, E7.0', voxel_um=pd.tolist(), block_um=(np.array(a.shape) * pd).tolist(),
        whole_specimen_height_um=float(np.ptp(P[:, 1])), egg_cylinder_without_cone_height_um=float(np.ptp(cyl[:, 1])),
        embryonic_part_height_um=float(np.ptp(E[:, 1])), embryonic_part_width_um=[float(np.ptp(E[:, 0])), float(np.ptp(E[:, 2]))],
        egg_cylinder_max_width_um=float(max(np.ptp(cyl[:, 0]), np.ptp(cyl[:, 2]))),
        thickness_um={n: local_thickness(a == i, pd) for n, i in (('ectoderm (epiblast)', 11), ('mesoderm', 13), ('endoderm', 12), ('primitive streak', 14), ('visceral extraembryonic endoderm', 7), ('extraembryonic ectoderm', 6))},
        volume_um3={lab[i]: float((a == i).sum() * pd.prod()) for i in range(1, 15)},
        primitive_streak_length_um=float(np.ptp(((np.argwhere(a == 14) * pd - c) @ R.T)[:, 1])),
        proamniotic_cavity_embryonic_part_um=[float(x) for x in np.ptp((np.argwhere(a == 1) * pd - c) @ R.T, axis=0)],
        axis_tilt_in_block_deg=float(np.degrees(np.arccos(ax_dir[2]))), cut='plane through the proximal-distal axis, turned %g deg from the midsagittal plane; the +z half removed' % CUT_TURN_DEG)
    return out

# ------------------------------------------------------------------------------------- E8.5 (EMA24) and E9.0 (EMA27)
def heart_mask(a, ids, blood, radius=5):
    """Heart wall labels plus the blood they enclose (blood voxels inside a morphological closing of the wall)."""
    m = np.isin(a, ids); st = ndimage.generate_binary_structure(3, 1)
    closed = ndimage.binary_erosion(ndimage.binary_dilation(m, st, radius), st, radius)
    return m | ((a == blood) & closed)

def tube_sections(a, pd, line, t, neural_ids, lumen_id, noto_id, s_lo, s_hi, step=40.0):
    """Cross-sections perpendicular to the notochord between arc positions s_lo..s_hi: notochord equal-area diameter,
    neural tube height (dorsoventral) and width (left-right), lumen width."""
    tan = np.gradient(line, axis=0); tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    NT = np.argwhere(np.isin(a, neural_ids + [lumen_id])) * pd; LU = np.argwhere(a == lumen_id) * pd; NO = np.argwhere(a == noto_id) * pd
    from scipy.spatial import cKDTree
    tn, tl, to = cKDTree(NT), cKDTree(LU), cKDTree(NO); rows = []; slab = 6.0
    for s in np.arange(s_lo, s_hi, step):
        i = int(np.searchsorted(t, s)); p0, d = line[i], tan[i]
        def sect(tree, pts, r):
            q = pts[tree.query_ball_point(p0, r)]; return q[np.abs((q - p0) @ d) < slab / 2] if len(q) else q
        no = sect(to, NO, 60); nt = sect(tn, NT, 220); lu = sect(tl, LU, 220)
        if len(no) < 3 or len(nt) < 30: continue
        # keep only the neural piece nearest the notochord (the tube can pass twice through a plane in a curled embryo)
        dv = nt.mean(0) - no.mean(0)
        if np.linalg.norm(dv) > 200: continue
        dv -= d * (dv @ d); dv /= np.linalg.norm(dv); lr = np.cross(d, dv)
        area = len(no) * pd.prod() / slab
        rows.append(dict(s=float(s), noto_d=float(2 * np.sqrt(area / np.pi)), nt_h=float(np.ptp((nt - p0) @ dv) + 4), nt_w=float(np.ptp((nt - p0) @ lr) + 4),
                         lumen_w=float(np.ptp((lu - p0) @ lr) + 4) if len(lu) > 3 else 0.0, lumen_h=float(np.ptp((lu - p0) @ dv) + 4) if len(lu) > 3 else 0.0,
                         gap=float(((nt - p0) @ dv).min() - ((no - p0) @ dv).max())))
    return rows

def count_somites(a, pd, ids):
    """Blocks of the painted somite labels: watershed of the smoothed distance transform. Returns blocks per label."""
    from skimage.feature import peak_local_max
    from skimage.segmentation import watershed
    out = {}
    for sid in ids:
        m = a == sid; edt = ndimage.distance_transform_edt(m, sampling=pd); sm = ndimage.gaussian_filter(edt, (1.5, 1.5, 1.0))
        pk = peak_local_max(sm, min_distance=5, threshold_abs=10.0, labels=m.astype(int), exclude_border=False)
        mk = np.zeros(a.shape, int); mk[tuple(pk.T)] = np.arange(1, len(pk) + 1); ws = watershed(-sm, mk, mask=m)
        vol = ndimage.sum(m, ws, range(1, len(pk) + 1)) * pd.prod()
        comp, n = ndimage.label(m, structure=np.ones((3, 3, 3))); side = comp[tuple(pk.T)]
        ext = []
        for k in range(1, len(pk) + 1):
            q = np.argwhere(ws == k) * pd; q = q - q.mean(0); ext.append(float(np.sqrt(np.linalg.eigvalsh(np.cov(q.T)).max()) * 2 * np.sqrt(3)))   # length of the longest axis of an equivalent box
        out[sid] = dict(blocks=int(len(pk)), per_connected_column=[int((side == s).sum()) for s in np.unique(side)], volume_um3_median=float(np.median(vol)),
                        equivalent_sphere_diameter_um_median=float(np.median((6 * vol / np.pi) ** (1 / 3))))
    return out

def build_late(dl, M, key, item, R, spin, prefix, G, noto, neural, lumen, somite_ids, sections):
    a, h = nii.read(f'{dl}/{item}_anatomy.nii'); pd = np.array(h['pixdim'], float); lab = nii.labels(f'{dl}/{item}_anatomy.txt')
    R = rot_z(spin) @ np.array(R, float); assert abs(np.linalg.det(R) - 1) < 1e-6
    emb = a > 1; c = (np.argwhere(emb).min(0) + np.argwhere(emb).max(0)) / 2 * pd
    out = {}
    for name, g in G.items():
        if g.get('heart'): m = heart_mask(a, g['ids'], g['blood'])
        elif g.get('body'): m = ndimage.binary_fill_holes(emb)
        else: m = np.isin(a, g['ids'])
        v, f = mask_mesh(m, pd, sigma=g.get('sigma', 0.6), smooth=g.get('smooth', 20), level=g.get('level', 0.5))
        v, f = drop_small(v, f, g.get('min_faces', 30))
        if g.get('largest'):
            from meshing import components
            cc = components(v, f)[0]; f = f[np.sort(cc)]; used = np.unique(f); re = -np.ones(len(v), int); re[used] = np.arange(len(used)); v, f = v[used], re[f]
        v = (v - c) @ R.T; v, f = decimate(v, f, g['tris'])
        out[prefix + name] = (v.astype(np.float64), f.astype(np.int64))
    # measurements
    P = (np.argwhere(emb) * pd - c) @ R.T
    from scipy.spatial import ConvexHull
    hull = P[ConvexHull(P).vertices]; D = np.linalg.norm(hull[:, None] - hull[None], axis=2)
    line, t, frac = axis.centreline(a == noto, pd)
    S = np.argwhere(np.isin(a, somite_ids)) * pd; s_som, _, _ = axis.arc_of(S, line, t)
    rows = tube_sections(a, pd, line, t, neural, lumen, noto, *np.percentile(s_som, [10, 90]))
    med = lambda k: [float(np.percentile([r[k] for r in rows], q)) for q in (50, 10, 90)] if rows else None
    M[key] = dict(item=sections, voxel_um=pd.tolist(), embryo_bbox_um_xyz=[float(x) for x in np.ptp(P, axis=0)], greatest_length_um=float(D.max()),
                  notochord_length_um=float(t[-1]), notochord_volume_um3=float((a == noto).sum() * pd.prod()),
                  notochord_mean_diameter_from_volume_um=float(2 * np.sqrt((a == noto).sum() * pd.prod() / t[-1] / np.pi)),
                  sections_at_somite_levels=len(rows), notochord_diameter_um_median_p10_p90=med('noto_d'), neural_tube_height_um=med('nt_h'), neural_tube_width_um=med('nt_w'),
                  neural_lumen_width_um=med('lumen_w'), neural_lumen_height_um=med('lumen_h'), gap_notochord_to_neural_tube_um=med('gap'),
                  somites={lab[k]: v for k, v in count_somites(a, pd, somite_ids).items()},
                  volume_um3={lab[i]: float((a == i).sum() * pd.prod()) for i in sorted(lab) if i and (a == i).any()})
    return out

E9 = dict(
    neural_tube=dict(ids=[73, 75, 12], tris=16000), notochord=dict(ids=[47], tris=2500, sigma=0.5, min_faces=10), somites=dict(ids=[51, 56], tris=11000),
    presomitic_mesoderm=dict(ids=[50], tris=2500), heart=dict(ids=[23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35], blood=36, heart=True, tris=8000),
    gut=dict(ids=[2, 4, 3, 5, 8, 62, 64, 66, 68, 69], tris=8000), neural_crest=dict(ids=[57, 58], tris=3000), primitive_streak=dict(ids=[46], tris=1500),
    body=dict(body=True, tris=12000, sigma=0.8, smooth=40, largest=True))
E85 = dict(
    neural_tube=dict(ids=[34, 36, 51], tris=12000), notochord=dict(ids=[25], tris=2000, sigma=0.5, min_faces=10), somites=dict(ids=[53, 32], tris=6000),
    presomitic_mesoderm=dict(ids=[52], tris=2500), heart=dict(ids=[8, 54, 9, 10, 55, 11, 47, 48, 12, 13, 14, 15], blood=16, heart=True, tris=6000),
    gut=dict(ids=[50, 49, 21, 45], tris=7000, sigma=0.5, level=0.3), primitive_streak=dict(ids=[24], tris=1500), body=dict(body=True, tris=10000, sigma=0.8, smooth=40, largest=True))

def main(dl, out_glb, out_json, spin9=0.0, spin85=0.0):
    M = {}
    g7 = build_e7(dl, M)
    # volume axes -> out axes (rows). EMA24: left-right is volume x; EMA27: left-right is volume y. Proper rotations.
    g85 = build_late(dl, M, 'e85', 'ema24', [[0, 1, 0], [0, 0, -1], [-1, 0, 0]], spin85, 'e85_', E85, 25, [34, 36], 35, [53, 32], 'EMA24, Theiler stage 13, E8.5')
    g9 = build_late(dl, M, 'e9', 'ema27', [[1, 0, 0], [0, 0, -1], [0, 1, 0]], spin9, '', E9, 47, [73, 75], 74, [51, 56], 'EMA27, Theiler stage 14, E9.0')
    # lay out along x: E7.0, E8.5, E9.0, each centred on y = 0 and z-centred, true relative size
    meshes = {}; x = 0.0; layout = {}
    for key, g in (('e7', g7), ('e85', g85), ('e9', g9)):
        allv = np.vstack([v for v, f in g.values()]); lo, hi = allv.min(0), allv.max(0)
        shift = np.array([x - lo[0], -(lo[1] + hi[1]) / 2, -hi[2] if key == 'e7' else -(lo[2] + hi[2]) / 2])     # E7.0: cut face on z = 0
        for n, (v, f) in g.items(): meshes[n] = (v + shift, f)
        layout[key] = dict(x_range=[x, x + hi[0] - lo[0]], size=(hi - lo).tolist()); x += hi[0] - lo[0] + GAP
    total = x - GAP
    for n in meshes: meshes[n] = ((meshes[n][0] - [total / 2, 0, 0]).astype(np.float32), meshes[n][1].astype(np.uint32))
    for k in layout: layout[k]['x_range'] = [layout[k]['x_range'][0] - total / 2, layout[k]['x_range'][1] - total / 2]
    M['layout_um'] = layout
    M['nodes'] = {n: dict(triangles=int(len(f)), min=v.min(0).round(1).tolist(), max=v.max(0).round(1).tolist()) for n, (v, f) in meshes.items()}
    M['total_triangles'] = int(sum(len(f) for v, f in meshes.values()))
    from common import save
    save(out_glb, meshes); json.dump(M, open(out_json, 'w'), indent=1)
    return meshes, M

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])
