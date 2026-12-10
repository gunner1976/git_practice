"""micro-fetusreal.glb: the human fetus from 22 to 38 weeks of gestation (20 to 36 weeks after fertilization) from
in-utero MRI atlases, at true relative size.

DATA (all King's College London, Centre for the Developing Brain; all CC0 1.0 by the README of each repository)
  A. "Normal fetal development models for low field MRI", GIN kcl_cdb/055t_fetal_mri_atlases. 4D atlases at 0.55 T
     (Siemens MAGNETOM Free.Max, T2w HASTE, TE about 100 ms; stacks of 1.48 mm in-plane and 4.5 mm slices, combined
     into one volume by slice-to-volume reconstruction, then registered and averaged with MIRTK using a window of one
     week). BODY (trunk) atlas: 106 normal fetuses, one volume per week from 22 to 38 weeks, 0.7 mm voxels, with a
     label map of 9 organs per week. BRAIN atlas: 108 normal fetuses, 0.8 mm voxels, with label maps of 19 regions
     for 21 to 32 weeks. Used here: the weeks 22, 26, 30, 34 and 38 of the body atlas (image and labels) and the
     weeks 22, 26 and 30 of the brain labels. Also read: the spreadsheets of organ volumes by week (centiles/), whose
     header rows are the only label key the repository gives.
  B. "3D fetal MRI atlases of craniofacial features", GIN kcl_cdb/craniofacial_fetal_mri_atlas: the average head of 12
     normal fetuses of 29 to 31 weeks at 1.5 T, 0.5 mm grid, with a one-value mask of the whole head (made by a network
     and smoothed, by the paper: Matthew et al. 2024, BMC Med Imaging 24:52).
  Ages are weeks of GESTATION (from the last period), as the atlases give them: two more than weeks after fertilization.

WHAT IS IN THE DATA AND WHAT IS NOT
  The body atlas is the TRUNK only: no head, no arms, no legs (they move between fetuses and blur away in an average),
  no cord, no placenta. It has no body mask. The brain atlas is in a space of its own: the atlases do not say where
  the head sits relative to the trunk.

WHAT IS DONE
  Organs (labels 1 lungs, 2 liver, 3 stomach, 4 spleen, 5 renal pelvis + 6 renal parenchyma = kidneys, 7 bladder,
  8 thymus, 9 gallbladder): each binary mask blurred by 1 voxel (0.7 mm), marching cubes at 0.5 on the 0.7 mm grid,
  Taubin smoothing (10 passes), thinning. Volumes before and after are in the measurements file.
  Trunk (trunk.py): a watershed of the smoothed T2w image flooded from the organs and the convex outline round them in each cross-section (inside) and from the empty border
  of the atlas (outside); the floods meet on the crest of the bright layer round the trunk (fat under the skin plus
  the fluid outside it), so the surface is the skin to within a few millimetres, not a traced skin. The trunk is
  closed by two flat cuts, 4 % of the organs' extent above the top of the lungs or thymus and below the bladder,
  where the atlas fades. For the GLB the mask is blurred (sigma 1.4 mm), everything in FRONT of the coronal plane
  through the middle of the kidneys is taken away, and a socket is hollowed for each organ (the organ masks grown by
  one voxel), then marching cubes: one closed solid, the back of the trunk with a flat cut face.
  Brain (brain.py): the union of every label but the outer fluid, holes filled; the same blur (1 voxel of 0.8 mm),
  marching cubes, Taubin, thinning.
  Head: the mask of atlas B blurred (sigma 0.8 mm), marching cubes, thinning.
  Axes: the voxel grid of each atlas, in which the fetus is upright (the affine of the body atlas is oblique by about
  30 degrees and is not applied); x = the fetus's left, y = toward the head, z = front: a proper rotation of (R, A, S).
  Left and right are checked (stomach on the left of the liver's centre).
  Layout (ours, not anatomy): the five trunks stand in a row on one line, youngest at the viewer's left, 22 mm apart;
  each brain is set above its trunk and the head above the 30-week brain, with a gap of 12 % of that trunk's height.
  Sizes are those of the atlases: nothing is rescaled.

usage: python3 -I build.py <dl dir> <out dir>      (writes micro-fetusreal.glb and measure-fetusreal.json)
Peak memory about 1.2 GB (printed at the end; lowmem.py sets a hard limit of 3 GB).
"""
import json, os, sys
import numpy as np
from scipy import ndimage as ndi
from skimage import measure
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(1, '/home/user/git_practice/anatomy/pipeline/molecules')
sys.path.insert(1, os.path.join(HERE, '..', '..', 'molecules'))
import lowmem                                                      # noqa: E402  (3 GB address-space limit)
import nibabel as nib                                              # noqa: E402
import trunk as trunk_mod, brain as brain_mod, xlsx                # noqa: E402
from meshutil import surface, taubin, thin, volume                 # noqa: E402
from common import save                                            # noqa: E402

AGES = [22, 26, 30, 34, 38]                 # weeks of gestation of the body atlas used
BRAIN_AGES = [22, 26, 30]                   # the brain label maps of the repository stop at 32 weeks
HEAD_ON = 30                                # the head atlas (29 to 31 weeks) is set above this fetus
ORGANS = {'lungs': (1,), 'liver': (2,), 'stomach': (3,), 'spleen': (4,), 'kidneys': (5, 6), 'bladder': (7,), 'thymus': (8,), 'gallbladder': (9,)}
# triangles per node, as a share that grows with the size of the fetus
TRI = {'trunk': 9000, 'lungs': 3000, 'liver': 3000, 'stomach': 800, 'spleen': 600, 'kidneys': 2000, 'bladder': 800, 'thymus': 800, 'gallbladder': 400, 'brain': 8000, 'head': 16000}
GAP_X, GAP_Y = 22.0, 0.12
# WHO fetal growth charts, 50th centile (Kiserud et al. 2017, PLoS Med 14:e1002220, tables of abdominal and head circumference, biparietal diameter, estimated weight)
WHO = {22: dict(ac=173, hc=198, bpd=53, efw=476), 26: dict(ac=219, hc=244, bpd=66, efw=902), 30: dict(ac=260, hc=281, bpd=77, efw=1523), 34: dict(ac=298, hc=309, bpd=85, efw=2312), 38: dict(ac=338, hc=332, bpd=92, efw=3186)}


def to_scene(v):
    """(R, A, S) millimetres -> x = left, y = superior, z = anterior."""
    v = np.asarray(v, np.float64); return np.stack([-v[:, 0], v[:, 2], v[:, 1]], 1)


def flip(f): return np.asarray(f)[:, ::-1]       # to_scene has determinant +1, so winding is kept; helper unused unless a check fails


def mask_mesh(mask, zoom, target):
    """A label mask -> closed smoothed surface in scene axes (mm), and its volumes before and after."""
    nz = np.argwhere(mask); lo = np.maximum(nz.min(0) - 2, 0); hi = nz.max(0) + 3
    sub = ndi.gaussian_filter(np.pad(mask[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]].astype(np.float32), 3), 1.0)
    v, f = surface(sub, zoom, 0.5, origin=lo - 3); v = taubin(v, f, passes=10); vol = volume(v, f)
    v, f = thin(to_scene(v), f, target)
    if volume(v, f) < 0: f = f[:, ::-1]
    return v, f, vol / 1000.0


def perimeter(field2d, zoom, level=0.5):
    """Length (mm) of the longest closed contour of a 2D field at `level`, and its two extents."""
    cs = measure.find_contours(np.pad(field2d, 1), level)
    best, ext = 0.0, (0.0, 0.0)
    for c in cs:
        L = float(np.linalg.norm(np.diff(c, axis=0) * zoom, axis=1).sum())
        if L > best: best, ext = L, tuple(float(x) for x in np.ptp(c, axis=0) * zoom)
    return best, ext


def centile_means(path, wanted):
    """Mean volume (mL) per week from the 'formulas' sheet of a centile workbook: {week: {column title: value}}."""
    rows = xlsx.sheets(path)['formulas']; head = rows[0]; cols = []
    start = next(k for k, t in head.items() if t == 'ga')
    keys = list(head.keys()); i = keys.index(start)
    for k in keys[i + 1:]:
        if not str(head[k]).endswith(': mean'): break
        cols.append((k, head[k][:-6]))
    out = {}
    for r in rows[1:]:
        try: ga = int(float(r.get(start, 'x')))
        except ValueError: continue
        if ga in wanted: out[ga] = {t: round(float(r[k]), 2) for k, t in cols if k in r}
    return out


def main(dl, out):
    K = os.path.join(dl, 'kcl_055'); M = {'unit': 'mm', 'axes': 'x = the fetus\'s left, y = toward the head, z = front', 'ages_weeks_gestation': AGES, 'fetuses': {}}
    parts = {}                      # age -> {node: (v, f)} in the atlas's own frame (scene axes, mm)
    for age in AGES:
        t2, aff, zoom = trunk_mod.load_ras(nib, f'{K}/t2w-body/t2w-{age}.nii.gz'); lab, _, _ = trunk_mod.load_ras(nib, f'{K}/body-labels/label-t2w-{age}.nii.gz', np.int16)
        zoom = np.array(zoom); vv = float(np.prod(zoom)) / 1000.0
        cm = {k: np.array(ndi.center_of_mass(np.isin(lab, ids))) for k, ids in ORGANS.items()}
        assert cm['stomach'][0] < cm['liver'][0] and cm['spleen'][0] < cm['liver'][0], 'left and right: the stomach and spleen must lie to the left of the liver'
        assert cm['thymus'][2] > cm['liver'][2] > cm['bladder'][2] and cm['kidneys'][1] < cm['liver'][1], 'up/down or front/back is not as expected'
        P = {}; D = {'organs': {}}
        for name, ids in ORGANS.items():
            m = np.isin(lab, ids); v, f, vol_mesh = mask_mesh(m, zoom, TRI[name])
            P[f'{name}_{age}'] = (v, f)
            nz = np.argwhere(m); D['organs'][name] = dict(labels=list(ids), volume_ml=round(float(m.sum()) * vv, 2), mesh_volume_before_thinning_ml=round(vol_mesh, 2), mesh_volume_ml=round(volume(v, f) / 1000, 2),
                                                           pieces=int(ndi.label(m)[1]), extent_mm_left_right_up_down_front_back=[round(float(x), 1) for x in (np.ptp(nz, 0) + 1)[[0, 2, 1]] * zoom[[0, 2, 1]]])
        D['organs']['kidneys']['renal_pelvis_ml'] = round(float((lab == 5).sum()) * vv, 2)
        # --- the trunk
        tm, z0, z1 = trunk_mod.trunk_mask(t2, lab)
        F = ndi.gaussian_filter(tm.astype(np.float32), 2.0)
        F[:, :, :z0] = 0; F[:, :, z1:] = 0
        ks = int(round(cm['stomach'][2])); ac, ext = perimeter(F[:, :, ks], zoom[:2])
        kl = int(round(cm['liver'][2])); ac_l, _ = perimeter(F[:, :, kl], zoom[:2])
        kt = int(round(cm['lungs'][2])); tc, ext_t = perimeter(F[:, :, kt], zoom[:2])
        nz = np.argwhere(tm)
        D['trunk'] = dict(volume_ml=round(float(tm.sum()) * vv, 1), height_between_cuts_mm=round(float((z1 - z0) * zoom[2]), 1), width_max_mm=round(float((np.ptp(nz[:, 0]) + 1) * zoom[0]), 1), depth_max_mm=round(float((np.ptp(nz[:, 1]) + 1) * zoom[1]), 1),
                          girth_at_stomach_mm=round(ac, 1), width_depth_at_stomach_mm=[round(ext[0], 1), round(ext[1], 1)], girth_at_liver_centre_mm=round(ac_l, 1), girth_of_chest_at_lung_centre_mm=round(tc, 1),
                          who_abdominal_circumference_50th_mm=WHO[age]['ac'], who_estimated_weight_50th_g=WHO[age]['efw'],
                          cut_above_top_organ_mm=round(float((z1 - 1 - np.argwhere(lab > 0)[:, 2].max()) * zoom[2]), 1), cut_below_bladder_mm=round(float((np.argwhere(lab > 0)[:, 2].min() - z0) * zoom[2]), 1))
        D['trunk']['organs_share_of_trunk_volume'] = round(sum(o['volume_ml'] for o in D['organs'].values()) / D['trunk']['volume_ml'], 3)
        # the opened trunk: back part only, with sockets for the organs
        ycut = int(round(cm['kidneys'][1]))
        G = F.copy(); G[:, ycut + 1:, :] = 0
        sock = ndi.gaussian_filter(ndi.binary_dilation(lab > 0, iterations=1).astype(np.float32), 0.8)
        G = np.minimum(G, 1.0 - sock); del sock
        lo = np.maximum(nz.min(0) - 4, 0); hi = nz.max(0) + 5
        v, f = surface(G[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]], zoom, 0.5, origin=lo); n0 = len(f)
        v, f = thin(to_scene(v), f, TRI['trunk']); P[f'trunk_{age}'] = (v, f)
        D['trunk']['cut_plane_behind_front_of_trunk_mm'] = round(float((nz[:, 1].max() - ycut) * zoom[1]), 1); D['trunk']['triangles_before_thinning'] = int(n0)
        # frame of this fetus: bounding box of the whole trunk mask, in scene axes
        b = to_scene(np.array([nz.min(0), nz.max(0) + 1]) * zoom); D['_box'] = [b.min(0).tolist(), b.max(0).tolist()]
        D['_box'][0][1] = float(z0 * zoom[2]); D['_box'][1][1] = float(z1 * zoom[2])
        parts[age] = P; M['fetuses'][str(age)] = D
        print(age, 'trunk %.0f mL, girth %.0f mm (WHO %d), organs' % (D['trunk']['volume_ml'], ac, WHO[age]['ac']), {k: o['volume_ml'] for k, o in D['organs'].items()}, 'peak %.0f MB' % lowmem.peak_mb(), flush=True)
        del t2, lab, tm, F, G
    # --- brains
    brains = {}
    for age in BRAIN_AGES:
        lab, _, zoom = trunk_mod.load_ras(nib, f'{K}/brain-labels/label-t2w-{age}.nii.gz', np.int16); zoom = np.array(zoom); vv = float(np.prod(zoom)) / 1000.0
        m = brain_mod.from_labels(lab); v, f, vol_mesh = mask_mesh(m, zoom, TRI['brain']); brains[age] = (v, f)
        nz = np.argwhere(m); al = np.argwhere(lab > 0)
        M['fetuses'][str(age)]['brain'] = dict(volume_ml=round(float(m.sum()) * vv, 1), mesh_volume_ml=round(volume(v, f) / 1000, 1), regions_ml={k: round(float(np.isin(lab, ids).sum()) * vv, 2) for k, ids in brain_mod.KEY.items()},
                                               width_mm=round(float((np.ptp(nz[:, 0]) + 1) * zoom[0]), 1), length_front_back_mm=round(float((np.ptp(nz[:, 1]) + 1) * zoom[1]), 1), height_mm=round(float((np.ptp(nz[:, 2]) + 1) * zoom[2]), 1),
                                               width_with_outer_fluid_mm=round(float((np.ptp(al[:, 0]) + 1) * zoom[0]), 1), length_with_outer_fluid_mm=round(float((np.ptp(al[:, 1]) + 1) * zoom[1]), 1),
                                               who_biparietal_diameter_50th_mm=WHO[age]['bpd'], who_head_circumference_50th_mm=WHO[age]['hc'])
        print(age, 'brain', M['fetuses'][str(age)]['brain'], flush=True)
    # --- the head (atlas B)
    im = nib.as_closest_canonical(nib.load(os.path.join(dl, 'kcl_cranio', 'fetal-t2w-head-label.nii.gz'))); hm = np.asarray(im.dataobj) > 0; hz = np.array([float(z) for z in im.header.get_zooms()[:3]])
    l, n = ndi.label(hm); assert n >= 1
    if n > 1: hm = l == (np.argmax(ndi.sum(hm, l, range(1, n + 1))) + 1)
    del l
    F = ndi.gaussian_filter(hm.astype(np.float32), 1.6); nz = np.argwhere(hm)
    per = [(perimeter(F[:, :, k], hz[:2]), k) for k in range(int(nz[:, 2].min() + 0.45 * np.ptp(nz[:, 2])), int(nz[:, 2].max()))]
    (hc, hext), khc = max(per)
    v, f = surface(F, hz, 0.5); n0 = len(f); v, f = thin(to_scene(v), f, TRI['head']); head = (v, f)
    touches = [bool(hm[0].any()), bool(hm[-1].any()), bool(hm[:, 0].any()), bool(hm[:, -1].any()), bool(hm[:, :, 0].any()), bool(hm[:, :, -1].any())]
    M['head'] = dict(source='craniofacial atlas, 12 fetuses of 29 to 31 weeks, 1.5 T', voxel_mm=float(hz[0]), mask_volume_ml=round(float(hm.sum()) * float(np.prod(hz)) / 1000, 1), pieces=int(n), mesh_volume_ml=round(volume(v, f) / 1000, 1),
                     extent_mm_left_right_up_down_front_back=[round(float(x), 1) for x in (np.ptp(nz, 0) + 1)[[0, 2, 1]] * hz[[0, 2, 1]]], largest_horizontal_girth_mm=round(hc, 1), girth_slice_above_bottom_mm=round(float((khc - nz[:, 2].min()) * hz[2]), 1),
                     width_length_at_that_level_mm=[round(hext[0], 1), round(hext[1], 1)], who_head_circumference_50th_at_30_weeks_mm=WHO[30]['hc'], who_biparietal_diameter_50th_at_30_weeks_mm=WHO[30]['bpd'],
                     mask_touches_faces_of_volume_Rlo_Rhi_Alo_Ahi_Slo_Shi=touches, triangles_before_thinning=int(n0))
    print('head', M['head'], flush=True); del F, hm
    # --- layout: a row of trunks on one line, brains above, the head above the 30-week brain
    meshes = {}; x = 0.0; slots = {}
    for age in AGES:
        lo, hi = np.array(M['fetuses'][str(age)].pop('_box')); w = hi[0] - lo[0]; h = hi[1] - lo[1]
        if age in brains: w = max(w, float(np.ptp(brains[age][0][:, 0])))
        if age == HEAD_ON: w = max(w, float(np.ptp(head[0][:, 0])))
        cx = x + w / 2; x += w + GAP_X
        shift = np.array([cx - (lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2])
        for name, (v, f) in parts[age].items(): meshes[name] = (v + shift, f)
        top = h; slot = dict(x=cx, trunk_height=float(h), trunk_width=float(hi[0] - lo[0]), trunk_depth=float(hi[2] - lo[2]))
        if age in brains:
            v, f = brains[age]; b0, b1 = v.min(0), v.max(0); gap = GAP_Y * h
            meshes[f'brain_{age}'] = (v + np.array([cx - (b0[0] + b1[0]) / 2, top + gap - b0[1], -(b0[2] + b1[2]) / 2]), f); top += gap + (b1[1] - b0[1]); slot['brain_gap'] = float(gap)
        if age == HEAD_ON:
            v, f = head; b0, b1 = v.min(0), v.max(0); gap = GAP_Y * h
            meshes[f'head_{age}'] = (v + np.array([cx - (b0[0] + b1[0]) / 2, top + gap - b0[1], -(b0[2] + b1[2]) / 2]), f); top += gap + (b1[1] - b0[1])
        slot['top'] = float(top); slots[str(age)] = slot
    allv = np.vstack([v for v, f in meshes.values()]); c = (allv.min(0) + allv.max(0)) / 2; c[2] = 0
    final = {}
    for name, (v, f) in meshes.items():
        v = (v - c).astype(np.float32); f = np.asarray(f, np.uint32); assert volume(v, f) > 0, name; final[name] = (v, f)
    for s in slots.values(): s['x'] -= float(c[0]); s['baseline_y'] = float(-c[1]); s['top'] += float(-c[1])
    M['layout'] = dict(slots=slots, gap_between_fetuses_mm=GAP_X, gap_above_trunk_as_share_of_trunk_height=GAP_Y, extent_mm=[round(float(x), 1) for x in np.ptp(allv, 0)])
    M['nodes'] = {name: dict(triangles=int(len(f)), vertices=int(len(v)), volume_ml=round(volume(v, f) / 1000, 2), box_min=[round(float(x), 1) for x in v.min(0)], box_max=[round(float(x), 1) for x in v.max(0)]) for name, (v, f) in final.items()}
    M['triangles_total'] = int(sum(len(f) for v, f in final.values()))
    # --- how the atlas grows: one shape at five sizes?
    ref = M['fetuses']['22']['organs']; g = {}
    for age in AGES:
        o = M['fetuses'][str(age)]['organs']; g[str(age)] = dict(linear_factor_from_22_weeks={k: round((o[k]['volume_ml'] / ref[k]['volume_ml']) ** (1 / 3), 3) for k in o}, lung_to_liver_volume=round(o['lungs']['volume_ml'] / o['liver']['volume_ml'], 3),
                                                                  trunk_girth_factor=round(M['fetuses'][str(age)]['trunk']['girth_at_stomach_mm'] / M['fetuses']['22']['trunk']['girth_at_stomach_mm'], 3))
    M['growth_in_the_atlas'] = g
    M['published_mean_volumes_ml_same_repository'] = dict(source='centiles/body-organ-MRI-centiles-055t.xlsx and fetal-brain-MRI-tissue-centiles-055t.xlsx, sheet "formulas", columns ": mean"; volumes measured by a network on 125 (body) and 115 (brain) individual fetuses',
                                                         body=centile_means(f'{K}/centiles/body-organ-MRI-centiles-055t.xlsx', AGES), brain=centile_means(f'{K}/centiles/fetal-brain-MRI-tissue-centiles-055t.xlsx', AGES))
    M['who_charts_50th_centile'] = dict(source='Kiserud T et al. 2017, PLoS Med 14(1):e1002220, https://doi.org/10.1371/journal.pmed.1002220 (CC BY 4.0); abdominal and head circumference, outer-inner biparietal diameter in mm, estimated fetal weight in g', values={str(k): v for k, v in WHO.items()})
    M['peak_memory_mb'] = round(lowmem.peak_mb())
    os.makedirs(out, exist_ok=True)
    save(os.path.join(out, 'micro-fetusreal.glb'), final)
    json.dump(M, open(os.path.join(out, 'measure-fetusreal.json'), 'w'), indent=1)
    print('triangles', M['triangles_total'], 'extent mm', M['layout']['extent_mm'], 'peak MB', M['peak_memory_mb'])


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
