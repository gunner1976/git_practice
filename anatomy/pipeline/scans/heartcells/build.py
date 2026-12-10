"""micro-myocytes.glb: whole human heart muscle cells in 3D, from real data.

WHAT THE DATA ARE
  Zenodo record 16362349 (version 2 of concept 14390418), "A Deep Learning-Enabled Toolkit for the 3D Segmentation of
  Ventricular Cardiomyocytes", Greiner J, Frangiamore F, Sonak F, Madl J, Seidel T, Kohl P, Rog-Zielinska E (2025),
  doi:10.5281/zenodo.16362349. Licence, on the record page (Rights box): "Creative Commons Attribution Share Alike 4.0
  International" (API: "license": {"id": "cc-by-sa-4.0"}). Paper: Greiner et al., J Physiol 604(13):5561-5584 (2026),
  doi:10.1113/JP288557, PMC13327770 (CC BY).
  Only human.zip is read (1,055,144,330 bytes, md5 64f7adf00cea4164372ee8bcd3a0023c): two image volumes of human left
  ventricular myocardium ("Dataset III"), each with the stain image (imgs_norm) and a label volume in which every
  cardiomyocyte has its own number and everything else is 0. This scene uses the stack 160130_2 (1024 x 1024 x 283
  voxels); the other, 160129_2, holds a single whole cell and is only surveyed. The NRRD headers carry no voxel size;
  200 nm in each direction is taken from Table 1 of the paper ("Healthy human ... Leica TCS SP8, 40x oil ... 2 [stacks],
  205 x 205 x 54 [um], 200 x 200 x 200 [nm]"), which agrees with 1024 voxels = 204.8 um.
  Donors (paper): "two image volumes of ventricular myocardium from two female donors, aged 42 and 48 years, whose
  hearts were rejected for transplantation. The donors were individuals who had passed away from causes unrelated to
  cardiac diseases". Consent (paper, Ethical approval): "Human cardiac tissue datasets had been acquired by the
  Intermountain Donor Services at the University of Utah, USA, with ethical approval and informed consent, as
  previously published (Seidel et al., 2017)". Stain: wheat germ agglutinin, which "effectively stains the glycocalyx
  and can therefore be used to visualise cardiomyocyte outlines"; confocal microscope. The labels: the output of the
  authors' automatic method (DTWS-MC, trained on rabbit and other animal data) "proofread using SegmentPuzzler,
  requiring 28 and 76 min for the two stacks containing 82 and 232 cardiomyocytes" (we count 81 and 231 labels).

WHAT IS DONE (nothing is modelled by hand)
  survey.py    labels -> uint16 volume, one number per cell; which faces of the imaged volume each cell touches
  contacts.py  every unlabelled voxel is given to its nearest cell; the faces between voxels of different cells are
               the mid-surface between two cells, with the gap between the cell surfaces there
  cells.py     per cell: principal axes, length, width, thickness, ends and branches; direction of the cells by depth
  stain.py     brightness of the stain in the gap between each pair of cells (a check: see measurements)
  build.py     (this file) picks nothing by itself: the nine whole cells named in SHOWN were chosen by eye from the
               whole cells of the stack because they lie against one another; makes the surfaces and the numbers.
  Meshes, in micrometres, y up, the side where the stack begins (z = 0) facing +z:
    scene = (x - 102.4, 102.4 - y, 28.3 - z) of the stack in um: a half turn about x, no mirroring.
    cell_<n>       one whole cell (touches no face of the imaged volume): its voxels averaged over 2 x 2 x 2 (0.4 um),
                   blurred by 0.28 um, surface at one half (marching cubes), thinned by quadric edge collapse
    contacts_end, contacts_side   between the nine cells: the unlabelled voxels within one voxel of the mid-surface
                   between two of them where the gap between the two cells is at most GAP (1.6 um); a plate that fills
                   the gap. 'end' if the vector area of the mid-surface lies within 45 degrees of the long axis of at
                   least one of the two cells, 'side' otherwise
    rest_cut       all other labelled cells of the stack deeper than CUT (34 um), as one surface (voxels averaged over 3 x 3 x 3, 0.6 um, no blur), closed flat at the
                   cut and at the faces of the imaged volume; the part of the block in front of the cut is left out
RESULT (numbers in measurements.json; sources, quotations and doubts in SOURCES.json)
  12 nodes, 149,998 triangles: nine whole cells (7,000 to 9,000 each), contacts_end and contacts_side (5,000 each),
  rest_cut (69,000). Block 204.8 x 204.8 x 56.6 um; 231 labels, 68.7 % of the block; 36 whole cells of at least
  3,000 um3: 35 to 129 um long (median 65), 21 um wide, 12 um thick, 10,800 um3 as medians.
DOUBTS
  The voxel size is from the paper, not from the files. Which of the two donors this stack is from is not recorded.
  The labels are software output corrected by people in 76 minutes, not drawn by hand; a cell split in two or two
  cells joined would change lengths and counts. Whole cells are a biased (small) sample. The thin side of the cells
  lies along the optical axis (mean |cos| 0.96), so flattening of the section cannot be ruled out; the earlier study
  that prepared such donor tissue (Seidel et al. 2017, Circulation) cut 100 um cryosections, fixed them, mounted and
  dried them. The gap of 0.8 um or more between labels means contact is inferred from nearness; the stain is as
  bright in end gaps as in side gaps, so nothing in the data marks the intercalated discs. End/side and branch
  counts follow rules of ours stated above and in cells.py and contacts.py.
  Peak memory (resident, each step its own process capped at 3 GB of address space by lowmem.py): survey 661 MB,
  contacts 1,885 MB, cells 746 MB, stain 1,480 MB, build 1,531 MB.
usage: build.py <human.zip> <work dir> <out.glb> <measurements.json>     (runs the earlier steps if their files are missing)"""
import sys, os, json, subprocess
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lowmem
import numpy as np
from scipy import ndimage as ndi
import meshlib as M
sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules')

STACK, VOX = '160130_2', 0.2
SHOWN = [67, 61, 90, 84, 59, 70, 56, 82, 111]      # our numbers (order of first appearance in the label file), chosen by eye
GAP, MIN_AREA = 8, 10.0                        # voxels (1.6 um); um2 of flat-projected mid-surface for two cells to count as neighbours
CUT = 170                                      # section (34 um) behind which the rest of the block is shown
WHOLE_MIN = 3000.0                             # um3: smaller unlabelled-border-free pieces are fragments (the authors' counting threshold, 3 pL)
TRI = {'cell': 7000, 'cell_big': 9000, 'contacts': 5000, 'rest': 69000}


def steps(zpath, work):
    need = [('survey.py', [zpath, STACK, work], STACK + '_survey.json'), ('contacts.py', [work, STACK], STACK + '_contacts.npz'), ('cells.py', [work, STACK], STACK + '_cells.json'), ('stain.py', [zpath, work, STACK], STACK + '_stain.json')]
    for script, args, made in need:
        if not os.path.exists(os.path.join(work, made)): subprocess.run([sys.executable, '-I', os.path.join(HERE, script)] + args, check=True)


def stats(a):
    a = np.asarray(a, float)
    return {'n': int(len(a)), 'least': round(float(a.min()), 1), 'median': round(float(np.median(a)), 1), 'mean': round(float(a.mean()), 1), 'sd': round(float(a.std(ddof=1)), 1), 'most': round(float(a.max()), 1)}


def main():
    zpath, work, glb, mjson = sys.argv[1:5]
    steps(zpath, work)
    vol = np.load(os.path.join(work, STACK + '_labels.npy'), mmap_mode='r'); nz, ny, nx = vol.shape
    cj = json.load(open(os.path.join(work, STACK + '_cells.json'))); cells = {c['id']: c for c in cj['cells']}
    sv = json.load(open(os.path.join(work, STACK + '_survey.json'))); st = json.load(open(os.path.join(work, STACK + '_stain.json')))
    d = np.load(os.path.join(work, STACK + '_contacts.npz')); n = int(d['n']); keys = d['keys']; T = d['table']; A = VOX * VOX
    zmid = nz * VOX / 2; half = nx * VOX / 2
    to_scene = lambda v: (np.asarray(v, np.float64) * [1, -1, -1] + [-half, half, zmid]).astype(np.float32)

    # ---- neighbours
    pairs = {}
    for k, t in zip(keys.tolist(), T):
        a, b = k // n, k % n
        if 'axis_xyz' not in cells[a] or 'axis_xyz' not in cells[b]: continue
        S = t[:GAP + 1, 3:].sum(0) * A; flat = float(np.linalg.norm(S))
        if flat < MIN_AREA: continue
        faces = t[:GAP + 1, :3].sum(1); ca, cb = (abs(float(np.dot(S / flat, cells[i]['axis_xyz']))) for i in (a, b))
        pairs[(a, b)] = {'flat_um2': round(flat, 1), 'flat_um2_up_to_3um_apart': round(float(np.linalg.norm(t[:16, 3:].sum(0)) * A), 1), 'stepped_um2': round(float(faces.sum() * A), 1), 'mean_gap_um': round(float((faces * np.arange(GAP + 1)).sum() / faces.sum() * VOX), 2),
                         'cos_a': round(ca, 2), 'cos_b': round(cb, 2), 'kind': 'end to end' if min(ca, cb) > 0.7071 else 'end to side' if max(ca, cb) > 0.7071 else 'side to side',
                         'stain': round(st['pairs'][str(k)][0]) if str(k) in st['pairs'] else None}
    nb = {i: {'neighbours': 0, 'end_on': 0, 'side_on': 0} for i in cells}
    for (a, b), p in pairs.items():
        for i, c in ((a, p['cos_a']), (b, p['cos_b'])): nb[i]['neighbours'] += 1; nb[i]['end_on' if c > 0.7071 else 'side_on'] += 1
    whole = [c for c in cells.values() if not c['faces'] and c['volume_um3'] >= WHOLE_MIN]
    top30 = sorted([c for c in cells.values() if 'length_um' in c], key=lambda c: -c['volume_um3'])[:30]
    allgap = np.sum([t[:, :3].sum(1) for t in T], 0)

    # ---- meshes
    meshes = {}; shown = []
    for i in SHOWN:
        c = cells[i]; lo, hi = c['lo_zyx'], c['hi_zyx']
        m = np.asarray(vol[lo[0]:hi[0] + 1, lo[1]:hi[1] + 1, lo[2]:hi[2] + 1]) == i
        v, f = M.surface(M.binned(m, 2), 2 * VOX, [(a + 0.5) * VOX for a in lo], sigma=0.7); raw = len(f)
        v, f = M.thin(v, f, TRI['cell_big' if c['volume_um3'] > 14000 else 'cell']); v = to_scene(v)
        meshes['cell_%d' % i] = (v, f)
        r = {k: c[k] for k in ('id', 'volume_um3', 'length_um', 'mean_width_um', 'mean_thickness_um', 'box_width_um', 'box_thickness_um', 'mean_section_um2', 'azimuth_deg', 'tilt_out_of_plane_deg', 'ends', 'forks', 'ends_if_arms_from_4um', 'raw_free_ends', 'arms')}
        r.update(nb[i]); r.update(node='cell_%d' % i, depth_um=[round(lo[0] * VOX, 1), round((hi[0] + 1) * VOX, 1)], triangles=int(len(f)), triangles_before_thinning=raw, mesh_volume_um3=round(M.volume(v, f)), surface_um2=round(M.area(v, f)))
        r['with_shown'] = {str(b if a == i else a): p['kind'] + ', %.0f um2 (%.0f um2 up to 3 um apart)' % (p['flat_um2'], p['flat_um2_up_to_3um_apart']) for (a, b), p in pairs.items() if i in (a, b) and a in SHOWN and b in SHOWN}
        shown.append(r)
    # contact plates between the shown cells
    lo3 = [max(0, min(cells[i]['lo_zyx'][a] for i in SHOWN) - 4) for a in range(3)]; hi3 = [min(vol.shape[a], max(cells[i]['hi_zyx'][a] for i in SHOWN) + 5) for a in range(3)]
    crop = tuple(slice(lo3[a], hi3[a]) for a in range(3)); z0, y0, x0 = lo3
    def opened(name): return np.load(os.path.join(work, STACK + name), mmap_mode='r')     # a memory map counts against the cap: open, copy the crop, let go
    e = np.array(opened('_expanded.npy')[crop]); dd = np.array(opened('_dist.npy')[crop])
    lut = np.zeros(n, bool); lut[SHOWN] = True; sh = lut[e]
    kind_of = {}
    for (a, b), p in pairs.items():
        if a in SHOWN and b in SHOWN: kind_of[a * n + b] = 1 if p['kind'] != 'side to side' else 2
    mid = np.zeros(e.shape, np.uint8)
    for ax in range(3):
        sa = [slice(None)] * 3; sb = [slice(None)] * 3; sa[ax] = slice(0, -1); sb[ax] = slice(1, None); sa, sb = tuple(sa), tuple(sb)
        m = e[sa] != e[sb]; m &= sh[sa]; m &= sh[sb]
        idx = np.nonzero(m); del m
        if not len(idx[0]): continue
        ok = dd[sa][idx].astype(np.int16) + dd[sb][idx] <= GAP * 10 + 5; idx = tuple(i_[ok] for i_ in idx)
        ea, eb = e[sa][idx].astype(np.int64), e[sb][idx].astype(np.int64); key = np.minimum(ea, eb) * n + np.maximum(ea, eb)
        kd = np.array([kind_of.get(k, 0) for k in key.tolist()], np.uint8); ok = kd > 0
        for s_ in (sa, sb):
            view = mid[s_]; view[tuple(i_[ok] for i_ in idx)] = kd[ok]
    del e, dd, sh
    lab = np.array(opened('_labels.npy')[crop]) > 0
    contact_area = {}
    for kd, name in ((1, 'contacts_end'), (2, 'contacts_side')):
        m = ndi.binary_dilation(mid == kd, iterations=1); m &= ~lab; m &= mid != (3 - kd)
        zz = np.nonzero(m.any((1, 2)))[0]; yy = np.nonzero(m.any((0, 2)))[0]; xx = np.nonzero(m.any((0, 1)))[0]
        m = m[zz[0]:zz[-1] + 1, yy[0]:yy[-1] + 1, xx[0]:xx[-1] + 1]
        v, f = M.surface(m.astype(np.float32), VOX, [(z0 + zz[0] + 0.5) * VOX, (y0 + yy[0] + 0.5) * VOX, (x0 + xx[0] + 0.5) * VOX], sigma=0.8, level=0.4); raw = len(f)
        v, f = M.thin(v, f, TRI['contacts']); meshes[name] = (to_scene(v), f); contact_area[name] = {'triangles_before_thinning': raw, 'plate_volume_um3': round(float(m.sum()) * VOX ** 3)}
    del mid, lab
    # the rest of the block behind the cut
    keep = np.ones(n, bool); keep[0] = False; keep[SHOWN] = False
    B = 3                                                              # the rest is read at 0.6 um
    field = np.zeros(((nz - CUT) // B, ny // B, nx // B), np.float32)
    for k in range(field.shape[0]):
        field[k] = M.binned(keep[np.asarray(vol[CUT + B * k:CUT + B * k + B])], B)[0]
    v, f = M.surface(field, B * VOX, [(CUT + B / 2) * VOX, B / 2 * VOX, B / 2 * VOX], sigma=0.0); raw_rest = len(f); rest_vol = float(field.sum()) * (B * VOX) ** 3; del field
    rest_ids = set()
    for k in range(CUT, nz, 4): rest_ids.update(np.unique(np.asarray(vol[k])).tolist())
    rest_ids -= set(SHOWN) | {0}
    del vol; import gc; gc.collect(); print('rest: triangles before thinning', raw_rest, 'peak MB %.0f' % lowmem.peak_mb(), flush=True)
    v, f = M.thin(v, f, TRI['rest']); meshes['rest_cut'] = (to_scene(v), f)

    order = ['cell_%d' % i for i in SHOWN] + ['contacts_end', 'contacts_side', 'rest_cut']
    from common import save
    save(glb, {k: (meshes[k][0].astype(np.float32), meshes[k][1].astype(np.uint32)) for k in order})

    az = cj['by_depth']
    front = [a for a in az if a['z_um'] <= 30]; back = [a for a in az if a['z_um'] >= 42]
    circ = lambda l: float(np.degrees(0.5 * np.arctan2(np.mean([np.sin(np.radians(2 * a['azimuth_deg'])) for a in l]), np.mean([np.cos(np.radians(2 * a['azimuth_deg'])) for a in l]))) % 180)
    af, ab = circ(front), circ(back); turn = abs(af - ab); turn = min(turn, 180 - turn)
    low = [a for a in az if a['agreement'] < 0.6]
    kinds = {}
    for p in pairs.values(): kinds.setdefault(p['kind'], []).append(p)
    out = {
        'about': 'Numbers behind micro-myocytes.glb, all computed by pipeline/scans/heartcells from human.zip of Zenodo record 16362349 (stack 160130_2), unless a source is named. Lengths in micrometres.',
        'unit': 'micrometres', 'voxel_um': VOX, 'voxel_source': 'Table 1 of Greiner et al. 2026 (the files carry no voxel size)',
        'block_um': [round(nx * VOX, 1), round(ny * VOX, 1), round(nz * VOX, 1)], 'voxels': [nx, ny, nz],
        'labels': len(cells), 'labels_from_3000_um3': sum(1 for c in cells.values() if c['volume_um3'] >= WHOLE_MIN), 'myocyte_share_of_block': round(1 - sv['background_voxels'] / (nx * ny * nz), 3),
        'whole_cells': {'rule': 'touches no face of the imaged volume and is at least %d um3' % WHOLE_MIN, 'n': len(whole),
                        'length_um': stats([c['length_um'] for c in whole]), 'mean_width_um': stats([c['mean_width_um'] for c in whole]), 'mean_thickness_um': stats([c['mean_thickness_um'] for c in whole]),
                        'volume_um3': stats([c['volume_um3'] for c in whole]), 'mean_section_um2': stats([c['mean_section_um2'] for c in whole]),
                        'thickness_axis_along_z_mean_abs_cos': round(float(np.mean([abs(c['axis3_xyz'][2]) for c in whole])), 2),
                        'tilt_of_long_axis_out_of_plane_deg': stats([c['tilt_out_of_plane_deg'] for c in whole]),
                        'with_a_branch_arms_from_8um': sum(1 for c in whole if c['ends'] >= 3), 'with_a_branch_arms_from_4um': sum(1 for c in whole if c['ends_if_arms_from_4um'] >= 3), 'with_more_than_one_branch': sum(1 for c in whole if c['ends'] >= 4),
                        'length_100_to_150': sum(1 for c in whole if 100 <= c['length_um'] <= 150), 'length_under_100': sum(1 for c in whole if c['length_um'] < 100),
                        'neighbours': stats([nb[c['id']]['neighbours'] for c in whole]), 'end_on': stats([nb[c['id']]['end_on'] for c in whole]), 'side_on': stats([nb[c['id']]['side_on'] for c in whole]),
                        'bias': 'a cell that fits whole into a slab 56.6 um thick and 205 um wide is more likely a small one: long and thick cells are cut by the faces and are left out'},
        'largest_30_labels_cut_or_not': {'note': "the authors' lower-bound method (their Table 4, 'Top 30 cells by volume analysed per stack'); no human row is given there", 'length_um': stats([c['length_um'] for c in top30]), 'mean_width_um': stats([c['mean_width_um'] for c in top30]), 'mean_thickness_um': stats([c['mean_thickness_um'] for c in top30]), 'volume_um3': stats([c['volume_um3'] for c in top30]), 'whole_among_them': sum(1 for c in top30 if not c['faces'])},
        'contacts': {'rule': 'two cells are neighbours if the mid-surface between them, where their surfaces are at most %.1f um apart, has a flat-projected (vector) area of at least %d um2; end-on for a cell if that vector area lies within 45 degrees of its long axis' % (GAP * VOX, MIN_AREA),
                     'pairs': len(pairs), 'by_kind': {k: {'pairs': len(v), 'median_flat_um2': round(float(np.median([p['flat_um2'] for p in v])), 1), 'total_flat_um2': round(float(sum(p['flat_um2'] for p in v))), 'median_stain': round(float(np.median([p['stain'] for p in v if p['stain']])))} for k, v in kinds.items()},
                     'mid_surface_faces_by_gap_um': {('%.1f' % (g * VOX)): int(c) for g, c in enumerate(allgap.tolist())},
                     'stain_mean_inside_cells': round(st['mean_in_cells']), 'stain_mean_outside_cells': round(st['mean_outside_cells']),
                     'note': 'the labels of two cells never share a face except in %d voxel faces; the least usual gap is 0.8 um, so the membranes and whatever lies between them are inside the unlabelled band. The stain in end gaps is as bright as in side gaps: it does not single out the intercalated discs.' % int(allgap[0])},
        'direction': {'rule': 'per section, the long axis of each cell outline (second moments), averaged with area times elongation as weight; angle in the plane of the sections, from the x axis of the stack',
                      'front_0_to_30um_deg': round(af, 1), 'back_42_to_56um_deg': round(ab, 1), 'turn_deg': round(turn, 1), 'depths_of_low_agreement_um': [a['z_um'] for a in low], 'by_depth': az,
                      'authors': "'one of the volumes showed an unusually abrupt 90 degree change of cardiomyocyte orientation in the centre of the volume'; Fig. A2: 'A ~90 degree cardiomyocyte orientation change starts around 35.6 um'"},
        'shown_cells': shown, 'contact_plates': contact_area,
        'rest': {'cut_depth_um': CUT * VOX, 'thickness_um': round((nz - CUT) * VOX, 1), 'labels_in_it': len(rest_ids), 'volume_um3': round(rest_vol), 'triangles_before_thinning': raw_rest},
        'triangles': {k: int(len(meshes[k][1])) for k in order}, 'triangles_total': int(sum(len(meshes[k][1]) for k in order)),
        'peak_memory_mb_build': round(lowmem.peak_mb()),
    }
    json.dump(out, open(mjson, 'w'), indent=1)
    print(json.dumps({k: out[k] for k in ('block_um', 'labels', 'labels_from_3000_um3', 'myocyte_share_of_block', 'whole_cells', 'largest_30_labels_cut_or_not', 'triangles', 'triangles_total', 'rest', 'contact_plates')}, indent=1))
    print(json.dumps(out['contacts']['by_kind'])); print(json.dumps({k: v for k, v in out['direction'].items() if k != 'by_depth'}))
    for r in shown: print({k: v for k, v in r.items() if k not in ('arms',)})
    print('peak MB %.0f' % lowmem.peak_mb())

main()
