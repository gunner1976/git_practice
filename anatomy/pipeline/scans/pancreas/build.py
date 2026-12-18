"""micro-isletreal.glb: a real piece of human pancreas with its islets of Langerhans, from synchrotron X-ray tomography.

DATA. BioImage Archive study S-BIAD2917, "Synchrotron X-ray Data of normal and diabetic Human Pancreas Tissue and Islet
Segmentation Model" (Hessel, Albers, Gaida, ... Salg; https://doi.org/10.6019/S-BIAD2917; paper: Scientific Data 2026,
https://doi.org/10.1038/s41597-026-08613-1). Licence, on the study's own record: "License: CC BY 4.0". Tissue core
P_6_10_2: cohort P_6 "non-diabetic, healthy pancreatic tissue; origin: organ donor", a man of 40 to 49 (medical_data_P6.csv:
healthy, diabetes n); the paper: "donor pancreata that were deemed unsuitable for transplantation but were otherwise free
of overt pancreatic disease". Formalin-fixed, paraffin-embedded; a core 1 mm across punched from the block; propagation
phase-contrast tomography at EMBL beamline P14 (PETRA III, DESY), voxels of 0.65 um, resolution 1.64 um by Fourier
shell correlation. fetch.sh has every download (about 1.1 GB): every 4th slice of slices 2720 to 3516 of 4916.

WHAT THE AUTHORS' LABELS ARE. Not a label for every voxel. Their "annotation" stack has as many slices as the tomogram
but is empty except for one rectangular frame on about 40 slices (three experts drew them, in Dragonfly, with the SAM2
tool; classes islet, exocrine tissue, paraffin-filled space, masked background); these trained a 2.5D U-Net whose
full output is not in the archive (the network file opens only in Dragonfly). In our 800 slices there are four
frames (slices 2746, 3038, 3332, 3454) with five islet profiles. So the islets here are outlined BY OUR RULE and CHECKED
against those frames (labels.py); the rule's thresholds were set with the frames in view.

WHAT IS DONE (nothing is modelled by hand).
 vol.py      each slice binned 4 x 4 -> a grid of 2.6 um in all directions (every 4th slice), with for each cell its
             mean grey, the spread of its 16 pixels, and how many of them are dark.
 segment.py  paraffin-filled space = fine grain at noise level; islet = compact tissue with almost no dark pixels.
 here        islets: each connected piece; "marked" if it overlaps an islet profile drawn by the authors.
             paraffin-filled space: opened with a ball of 10 um and parted by shape into round closed spaces (read as
             fat cells: the fat is dissolved in processing) and the rest (sheets: the clefts between lobules).
             surfaces: marching cubes of the smoothed masks; welded; thinned with fast_simplification.
             the tissue and the clefts are shown only behind the plane through the two large islets (cut in the label
             volume, so closed); islets and fat cells are whole.
 Units micrometres; origin at the middle of the block; scene X = -row, Y = slice (along the core), Z = -column of the
 authors' images (a rotation of the stack, no mirroring; whether the stack itself is mirrored is not recorded).

  build.py <dl-dir> <work-dir> <out.glb> <measurements.json>
"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import lowmem
import numpy as np, scipy.ndimage as ndi
import vol as V, segment as S, labels as LB, meshutil as M
sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules')
FIRST, LAST, STEP = 2720, 3516, 4
VOX = V.VOX * V.BIN                     # 2.6 um
CUT_X = 142                             # the cut: tissue and clefts are shown for columns >= this (grid cells)
CELL_UM3 = 805.0                        # mean volume of an islet cell, Pisania et al. 2010 (as in islet.ts)
ball = S.ball
def eqd(n): return float((6 * n * VOX ** 3 / np.pi) ** (1 / 3))
def axes(mask, origin=(0, 0, 0)):
    """centre (grid) and the three calipers along the principal axes (um): the range holding 98% of the voxels"""
    p = np.argwhere(mask).astype(np.float64); c = p.mean(0); w, e = np.linalg.eigh(np.cov((p - c).T))
    q = (p - c) @ e; ext = (np.percentile(q, 99, axis=0) - np.percentile(q, 1, axis=0) + 1) * VOX
    return c + np.array(origin), sorted(ext.tolist())
def gap(a, b):
    from scipy.spatial import cKDTree
    pa = np.argwhere(a & ~ndi.binary_erosion(a)); pb = np.argwhere(b & ~ndi.binary_erosion(b)); return round(float(cKDTree(pa).query(pb)[0].min()) * VOX)
def to_scene(v, shape):
    cz, cy, cx = [(n - 1) / 2 * VOX for n in shape]
    return np.stack([-(v[:, 1] - cy), v[:, 0] - cz, -(v[:, 2] - cx)], 1).astype(np.float32)
def mesh(mask, shape, origin=(0, 0, 0), step=1, sigma=1.0, target=None, objects=False):
    """closed surface of a mask given in a sub-box at `origin` (grid cells) of the volume `shape`"""
    m = np.pad(mask, 3).astype(np.float32)
    if step > 1:
        n = [s // step * step for s in m.shape]; m = m[:n[0], :n[1], :n[2]].reshape(n[0] // step, step, n[1] // step, step, n[2] // step, step).mean((1, 3, 5))
    f = ndi.gaussian_filter(m, sigma)
    v, t = M.surface(f, (VOX * step,) * 3, (np.array(origin) - 3) * VOX + (step - 1) / 2 * VOX, 0.5, cap=True)
    v, t = M.weld(v, t, 0.05)
    if target and len(t) > target: v, t = (M.decimate_objects(v, t, target, min_tris=40, tol=0.05) if objects else M.decimate(v, t, target, tol=0.05))
    v = to_scene(v, shape)
    if M.signed_volume(v, t) < 0: t = t[:, ::-1]
    return v, t.astype(np.uint32)
def main(dl, work, out_glb, out_json):
    os.makedirs(work, exist_ok=True); vp = os.path.join(work, 'vol.npz')
    if not os.path.exists(vp):
        ks = list(range(FIRST, LAST + 1, STEP)); arr = None
        for i, k in enumerate(ks):
            r = V.binned(V.read(os.path.join(dl, 'raw', 'slice_%04d.tiff' % k)))
            if arr is None: arr = [np.zeros((len(ks),) + r[0].shape, np.uint8) for _ in r]
            for a, b in zip(arr, r): a[i] = b
        np.savez_compressed(vp, grey=arr[0], fine=arr[1], inside=arr[2], dark=arr[3], bright=arr[4], slices=np.array(ks), voxel_um=VOX, step_um=V.VOX * STEP); del arr
    d = np.load(vp); L, share = S.run(d['fine'], d['inside'], d['dark'], VOX); del share
    np.savez_compressed(os.path.join(work, 'seg.npz'), label=L)
    shp = L.shape; core = L > 0; ncore = int(core.sum()); meas = {}
    area = core.sum((1, 2)) * VOX ** 2
    meas['block'] = {'grid_um': VOX, 'voxel_of_data_um': V.VOX, 'slices': [FIRST, LAST], 'every_nth_slice': STEP, 'height_um': shp[0] * VOX,
                     'core_diameter_um_circle_of_equal_area_median': round(float(np.sqrt(4 * np.median(area) / np.pi))), 'rim_left_out_um': 10,
                     'volume_measured_mm3': round(ncore * VOX ** 3 / 1e9, 4), 'core_slices_total': 4916, 'core_length_um': round(4916 * V.VOX)}
    # ---- the authors' frames
    cmp_ = LB.compare(os.path.join(dl, 'labels'), L, FIRST, STEP); meas['against_authors_frames'] = cmp_
    marked = np.zeros(shp, bool)
    for r in cmp_:
        from PIL import Image
        b = np.asarray(Image.open(os.path.join(dl, 'labels', 'slice_%04d.tif' % r['slice']))); z = (r['our_slice'] - FIRST) // STEP
        marked[z] = (LB.cells(b) == 255).mean(2) >= 0.5
    # ---- islets
    lab, n = ndi.label(L == 3); sl = ndi.find_objects(lab); rim = np.pad(L == 0, 2, constant_values=True)
    isl = []
    for i, s in enumerate(sl):
        m = lab[s] == i + 1; nv = int(m.sum()); c, ext = axes(m, [a.start for a in s])
        isl.append({'id': i + 1, 'volume_um3': round(nv * VOX ** 3), 'diameter_equal_volume_um': round(eqd(nv), 1), 'calipers_um': [round(e) for e in ext],
                    'centre_grid_zyx': [round(float(x), 1) for x in c], 'centre_slice': int(round(FIRST + STEP * c[0])),
                    'marked_by_authors': bool((marked[s] & m).sum() >= 20), 'cut_by_block_end': bool(s[0].start == 0 or s[0].stop == shp[0]),
                    'cut_by_core_rim': bool((rim[tuple(slice(a.start, a.stop + 4) for a in s)] & ndi.binary_dilation(np.pad(m, 2), ball(2))).sum() > 0), 'cells_if_805_um3_each': int(round(nv * VOX ** 3 / CELL_UM3 / 10) * 10)})
    isl.sort(key=lambda r: -r['volume_um3']); mk = [r for r in isl if r['marked_by_authors']]; un = [r for r in isl if not r['marked_by_authors']]
    def nn(rows):
        c = np.array([r['centre_grid_zyx'] for r in rows]) * VOX
        if len(c) < 2: return []
        dd = np.linalg.norm(c[:, None] - c[None], axis=2); np.fill_diagonal(dd, 1e9); return [round(float(x)) for x in dd.min(1)]
    whole = [r for r in isl if not r['cut_by_block_end'] and not r['cut_by_core_rim']]
    meas['islets'] = {'pieces': isl, 'marked': len(mk), 'rule_only': len(un),
                      'share_of_core_marked': round(sum(r['volume_um3'] for r in mk) / (ncore * VOX ** 3), 4), 'share_of_core_all': round(sum(r['volume_um3'] for r in isl) / (ncore * VOX ** 3), 4),
                      'per_mm3_marked': round(len(mk) / (ncore * VOX ** 3 / 1e9), 1), 'per_mm3_all': round(len(isl) / (ncore * VOX ** 3 / 1e9), 1),
                      'nearest_neighbour_centre_to_centre_um_marked': nn(mk), 'nearest_neighbour_centre_to_centre_um_all': nn(isl),
                      'two_largest_gap_surface_to_surface_um': gap(lab == isl[0]['id'], lab == isl[1]['id']),
                      'authors_profile_diameters_um_circle_of_equal_area': sorted(x for r in cmp_ for x in r['authors_profile_diam_um']),
                      'two_largest_centre_to_centre_um': round(float(np.linalg.norm((np.array(isl[0]['centre_grid_zyx']) - np.array(isl[1]['centre_grid_zyx'])) * VOX))),
                      'diameters_equal_volume_um_all_whole': sorted(r['diameter_equal_volume_um'] for r in whole)}
    # ---- paraffin-filled space: round closed spaces (fat cells) and the rest (clefts)
    P = L == 2; O = ndi.binary_opening(P, ball(4)); ol, on = ndi.label(O); fatcore = np.zeros(shp, bool); fat = []
    for i, s in enumerate(ndi.find_objects(ol)):
        m = ol[s] == i + 1; nv = int(m.sum())
        if nv < 600: continue
        c, ext = axes(m, [a.start for a in s])
        if ext[0] / ext[2] >= 0.45 and ext[2] < 170 and not (s[0].start == 0 or s[0].stop == shp[0]):
            fatcore[s] |= m; fat.append([nv, ext])
    fatm = ndi.binary_dilation(fatcore, ball(4)) & P & ~ndi.binary_dilation(O & ~fatcore, ball(5)) | fatcore
    fl, fn = ndi.label(fatm); fv = ndi.sum(fatm, fl, np.arange(1, fn + 1)); fd = np.array([eqd(x) for x in fv]); fd = fd[fd >= 25]
    rest = P & ~fatm; rl, rn = ndi.label(rest); rv = ndi.sum(rest, rl, np.arange(1, rn + 1)); big = np.flatnonzero(np.array([eqd(x) for x in rv]) >= 60) + 1
    cleft = np.isin(rl, big); del rl, ol
    c2 = cleft[::2, ::2, ::2]                              # width of the clefts: twice the distance to the wall on their mid-surface, on a grid of 5.2 um
    edt = ndi.distance_transform_edt(c2).astype(np.float32) * VOX * 2; ridge = c2 & (edt >= ndi.maximum_filter(edt, 3) - 1e-6); th = 2 * edt[ridge]; del edt, c2
    cv, ct = M.surface(np.pad(cleft, 1).astype(np.float32), (VOX,) * 3, (0, 0, 0), 0.5); sheet_thick = 2 * float(cleft.sum()) * VOX ** 3 / M.area(cv, ct); del cv, ct
    meas['paraffin_filled_space'] = {'share_of_core': round(float(P.sum()) / ncore, 4), 'round_spaces_fat_cells': int(len(fd)), 'fat_share_of_core': round(float(fatm.sum()) / ncore, 4),
        'fat_cell_diameter_equal_volume_um_median_quartiles': [round(float(x)) for x in np.percentile(fd, [50, 25, 75])], 'fat_cell_diameter_um_min_max': [round(float(fd.min())), round(float(fd.max()))],
        'clefts_share_of_core': round(float(cleft.sum()) / ncore, 4), 'cleft_pieces': int(len(big)), 'cleft_width_um_mean_as_twice_volume_over_surface': round(sheet_thick), 'cleft_width_um_on_mid_surface_median_p90_max': [round(float(x)) for x in np.percentile(th, [50, 90, 100])],
        'small_spaces_not_shown_share_of_core': round(float((rest & ~cleft).sum()) / ncore, 4)}
    meas['tissue_not_islet_share_of_core'] = round(float((L == 1).sum()) / ncore, 4)
    # ---- surfaces
    parts = {}; tris = {}
    def islets(rows, target):
        ms = np.isin(lab, [r['id'] for r in rows]); return mesh(ms, shp, target=target, objects=len(rows) > 1)
    parts['islet_a'] = islets(mk[:1], 14000); parts['islet_b'] = islets(mk[1:2], 14000)
    parts['islets_small_marked'] = islets(mk[2:], 8000)   # the pieces found by the rule alone are measured but not shown: see SOURCES.json
    keep = np.zeros(shp, bool); keep[:, :, CUT_X:] = True
    tissue = ((L == 1) | (rest & ~cleft)) & keep
    parts['exocrine_cut'] = mesh(tissue, shp, step=2, sigma=0.7, target=74000)
    parts['clefts_cut'] = mesh(cleft & keep, shp, step=2, sigma=0.6, target=22000)
    parts['fat_cells'] = mesh(fatm & (fl > 0) & np.isin(fl, np.flatnonzero(fv * VOX ** 3 * 6 / np.pi >= 25 ** 3) + 1), shp, target=14000, objects=True)
    meas['cut'] = {'column': CUT_X, 'scene_z_um': round(float(-(CUT_X - 0.5 - (shp[2] - 1) / 2) * VOX), 1), 'fat_cells_shown': int(len(fd))}
    meas['meshes'] = {k: {'triangles': int(len(t)), 'vertices': int(len(v)), 'bbox_um': [[round(float(x)) for x in v.min(0)], [round(float(x)) for x in v.max(0)]]} for k, (v, t) in parts.items()}
    meas['meshes_total_triangles'] = int(sum(len(t) for v, t in parts.values())); meas['peak_memory_MB'] = round(lowmem.peak_mb())
    from common import save
    save(out_glb, parts); json.dump(meas, open(out_json, 'w'), indent=1)
    print(json.dumps({k: v for k, v in meas.items() if k not in ('against_authors_frames',)}, indent=1))
if __name__ == '__main__': main(*sys.argv[1:5])
