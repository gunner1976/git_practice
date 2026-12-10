"""micro-cochlea.glb: one real mouse cochlea, whole: every inner hair cell of its row and every nerve cell body of its
spiral ganglion, from the CochleaNet light-sheet data set.

DATA
  CochleaNet: light-sheet volumes of a mouse and a gerbil cochlea with SGN and IHC segmentations.
  BioImage Archive study S-BIAD4285, https://www.ebi.ac.uk/biostudies/bioimages/studies/S-BIAD4285
  (https://doi.org/10.6019/S-BIAD4285), released 2026-10-20. Licence, as the record's own "License" field states it:
  "CC BY 4.0" (https://creativecommons.org/licenses/by/4.0/legalcode).
  Paper named by the record: Roos L, Diniz AM, Koert E, Schilling M, Uhl M, Thirumalai A, Aakhte M, Kusch K, Huisken J,
  Moser T, Pape C. CochleaNet: deep learning-based image analysis for cochlear connectomics and gene therapy. bioRxiv
  2025, https://doi.org/10.1101/2025.11.16.688700; since published in Molecular Therapy (2026),
  https://doi.org/10.1016/j.ymthe.2026.10.025. Code: https://github.com/computational-cell-analytics/cochlea-net.

  Used here: the two label volumes of the MOUSE cochlea only (sample M_02R: the right cochlea of a wild-type mouse 52
  days old, sex not recorded), M_IHC.ome.zarr.zip (10 MB) and M_SGN.ome.zarr.zip (84 MB). The cochlea was fixed,
  decalcified, stained whole with antibodies (Vglut3 for the inner hair cells, parvalbumin for the neurons of the
  spiral ganglion), dehydrated, cleared in ethyl cinnamate and imaged by light-sheet fluorescence microscopy with
  voxels of 0.38 um. Two trained networks (3D U-Nets) then marked every inner hair cell (IHC) and every spiral
  ganglion neuron (SGN) as its own label. The record says: "The segmentations are automatic and were not proofread"
  and "The files contain all objects of the volume, also objects outside of Rosenthal's canal". The image volumes
  themselves (43 to 63 GB each) are not fetched.

WHAT IS DONE (nothing is modelled by hand)
  1. Every label is measured at full resolution (0.38 um): voxel count, centre, covariance of its voxels.
  2. The row of inner hair cells = the largest group of labels of at least 5,000 voxels whose centres are chained by
     gaps of at most 30 um (the two settings the authors record for this cochlea in their repository,
     reproducibility/processing/M_LR_000227_R_IHC.json). The spiral ganglion = the largest such group of the SGN
     labels (their default settings: 1,000 voxels, 30 um). The second largest SGN group, a separate mass of larger
     cells beside the base, is kept as its own node. Everything else (scattered objects) is left out and counted.
  3. A centre line is laid through the row and another through the ganglion (cells ordered by distance through the
     chain graph from one end, centres averaged in short slices, the chain of averages smoothed); its length is the
     length quoted. The axis of the spiral is the straight line about which the row's distance changes most evenly
     with the angle turned; the turns are the angle turned about it.
  4. The row is divided into thirds of its length, base to apex, as three nodes. The ganglion is one node: which
     neuron serves which stretch of the row is not in the data (the fibres are not segmented).
  5. Each inner hair cell: its voxels at 0.76 um, blurred (Gaussian, one voxel), marching cubes at one half, thinned
     with fast_simplification to 60 triangles. Its real segmented shape.
  6. Each neuron: an eight-faced solid at its measured centre whose six corners lie at root 5 times the standard
     deviation of its voxels along its three principal axes (where the surface of an ellipsoid with those moments
     would be). Not its real shape: 13,689 neurons at real shape would be far more triangles than a phone can draw.
  7. One rotation and one shift for everything (no mirroring, no scaling): the axis becomes Y with the apex up, the
     view is turned about it by a chosen angle, and the middle of the bounding box goes to the origin. Micrometres.

NODES of micro-cochlea.glb (micrometres; Y = the fitted axis of the spiral, apex up; origin = middle of the bounding box)
  ihc_base         213 inner hair cells, the basal third of the row's length     real shapes, 60 triangles each   12,780
  ihc_middle       222 inner hair cells, the middle third                        real shapes, 60 triangles each   13,320
  ihc_apex         200 inner hair cells, the apical third                        real shapes, 60 triangles each   12,000
  spiral_ganglion  11,820 nerve cell bodies of the largest SGN group             eight-faced solids                94,560
  ganglion_other   1,869 larger cell bodies of the second SGN group              eight-faced solids                14,952
                                                                                                          total   147,612

MEASURED (measurements.json has all of it)
  Inner hair cells: 682 labels, 649 of at least 5,000 voxels, 635 in the row (the authors' own record of a later
  version of this cochlea's segmentation gives 636 + 1). Row 5.24 mm along its centre line (5.16 to 5.28 with other
  smoothing), 1.77 turns, 236 um from the axis at the apical end and up to 561 um in the basal turn, rising 1.08 mm.
  8.3 um of row for each cell (121 cells per mm); neighbours' centres 9.1 um apart. A cell as labelled: 29 um long,
  11.5 by 13.8 um across, 1,931 cubic um. Spiral ganglion: 13,868 labels, 11,820 in the canal, 1,869 in the second
  group, 179 scattered. Canal centre line 2.1 mm (1.99 to 2.25), 1.56 turns, 219 um from the axis; 211 um from an
  inner hair cell to the nearest neuron; a cell body 11.4 um across (ball of equal volume); 18.6 neurons for each
  inner hair cell.

DOUBTS
  - Automatic segmentation, not proofread. The authors' test records (reproducibility/model_accuracy/IHC_3D.json
    and SGN_3D.json in their repository; sample blocks with cell centres marked by three people) give precision
    0.933 and recall 0.822 for the IHC model (v11) and 0.887 and 0.880 for the SGN model (v2). The paper's full
    text could not be opened by a script (see fetch.sh), so these figures come from the repository, not the paper.
  - 10 of the 635 row labels have more than 1.6 times the median volume (probably two cells in one label) and 14
    have less than half; 5 small labels on the row line are left out. The true count is uncertain by some per cent.
  - The row and the canal both end 20 to 30 um from the y = 0 face of the imaged block: the very start of the basal
    turn (the hook) may lie outside the block. The row length equals the 5.23 +- 0.24 mm that Muniak et al. 2013
    measured in CBA/J mice, but this specimen was dehydrated and cleared and its strain is not recorded.
  - The second group is not named anywhere in the record: "vestibular ganglion" is our reading (a solid mass, not
    a sheet; larger cells; beside the base; parvalbumin-positive).
  - No mirroring only if the file's x, y, z axes are right-handed, which the file cannot show. As built, the row
    turns anticlockwise from base to apex when seen from the apex.
  - Pitch is not in the data. The thirds are thirds of the measured length of the row.
  - Neurons are not real shapes (see 6); the hair cells lose about 10% of their volume to thinning.

  usage: python3 -I build.py <dl dir> <out.glb> <measurements.json> [cache dir]
  Needs numpy, scipy, scikit-image, fast_simplification; pipeline/molecules/common.py writes the GLB.
"""
import sys, os, json
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', '..', 'molecules'))
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from skimage import measure
import fast_simplification
import cells, spiral
from common import save

DL, OUT, MEAS = sys.argv[1], sys.argv[2], sys.argv[3]
CACHE = sys.argv[4] if len(sys.argv) > 4 else None
if CACHE: os.makedirs(CACHE, exist_ok=True)

LINK = 30.0            # um: centres closer than this are chained (the authors' max_edge_distance for this cochlea)
MIN_IHC = 5000         # voxels at 0.38 um: smaller IHC labels are not counted as cells (the authors' min_size for this cochlea)
IHC_TRIS = 60          # triangles of an inner hair cell after thinning
TURN = 205.0           # degrees: the turn about the axis that sets which side faces +z (a choice of view)
ROOT5 = float(np.sqrt(5.0))
# the place-to-pitch functions that are quoted, NOT measured here: kHz at the share x of the length from the apex
GREENWOOD = lambda x: 1.46 * 10 ** (1.77 * x)                    # the function in the authors' code for wild-type mice
MUELLER = lambda x: 10 ** ((156.5 - 100 * (1 - x)) / 82.5)       # Mueller et al. 2005, Hear Res 202:63, as written in the authors' code


def r(x, n=1): return round(float(x), n)
def pct(a, q): return [r(v, 1) for v in np.percentile(a, q)]
def signed_volume(v, f): a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6)


def real_shape(idx, voxel, tris):
    """The surface of one label from its voxels (zyx indices): blurred by one voxel, marching cubes, thinned."""
    lo = idx.min(0) - 3; box = np.zeros(idx.max(0) - lo + 4, np.float32); box[tuple((idx - lo).T)] = 1
    v, f, _, _ = measure.marching_cubes(gaussian_filter(box, 1.0), 0.5); v = (v + lo + 0.5) * voxel
    if signed_volume(v, f) < 0: f = f[:, ::-1]
    full = len(f)
    v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=tris, agg=7)
    return v.astype(np.float64), f.astype(np.int64), full


def solids(centre, cov):
    """An eight-faced solid for each cell: corners at root 5 standard deviations along its principal axes."""
    w, e = np.linalg.eigh(cov); a = ROOT5 * np.sqrt(np.clip(w, 0, None))                 # (n, 3) half-lengths, (n, 3, 3) axes in columns
    e[:, :, 2] = np.cross(e[:, :, 0], e[:, :, 1])                                        # right-handed
    V = np.concatenate([centre[:, None, :] + s * a[:, k, None, None] * e[:, None, :, k] for k in range(3) for s in (1, -1)], 1)   # +0 -0 +1 -1 +2 -2
    F = []
    for sx in (0, 1):
        for sy in (0, 1):
            for sz in (0, 1):
                t = [sx, 2 + sy, 4 + sz]
                if (sx + sy + sz) % 2: t = [t[0], t[2], t[1]]
                F.append(t)
    F = np.array(F); n = len(centre)
    return V.reshape(-1, 3), (F[None] + 6 * np.arange(n)[:, None, None]).reshape(-1, 3), 2 * a


# ---------------------------------------------------------------- measure every label
ihc = cells.cached(cells.stats, CACHE and f'{CACHE}/M_IHC_s0_stats.npz', f'{DL}/M_IHC.ome.zarr.zip', 's0')
sgn = cells.cached(cells.stats, CACHE and f'{CACHE}/M_SGN_s0_stats.npz', f'{DL}/M_SGN.ome.zarr.zip', 's0')
voxel = float(ihc['voxel']); block = ihc['shape'] * voxel                               # um; z, y, x
M = {'about': 'Measurements behind micro-cochlea.glb, all computed by build.py from the two mouse label volumes of BioImage Archive S-BIAD4285 (CochleaNet). Lengths in micrometres unless said. Automatic segmentations, not proofread.',
     'voxel_um': voxel, 'imaged_block_um_zyx': [r(v) for v in block], 'imaged_block_voxels_zyx': [int(v) for v in ihc['shape']]}

# ---------------------------------------------------------------- the row of inner hair cells
big = ihc['voxels'] >= MIN_IHC
rank, size = spiral.groups(ihc['centre'][big], LINK)
sel = np.nonzero(big)[0][rank == 0]                                                    # indices into ihc arrays
C = ihc['centre'][sel]; Vol = ihc['volume'][sel]
line, L, s = spiral.centre_line(C, LINK, 25.0, 2)
p0, axis, th, rad, hgt, rms = spiral.fit_axis(line)
# the base is the wide end of the spiral (and the apex the tight end): orient the line base -> apex
if rad[:200].mean() < rad[-200:].mean(): line = line[::-1]; s = L - s; th = th[::-1]; rad = rad[::-1]; hgt = hgt[::-1]
if hgt[-1] < hgt[0]: axis = -axis; hgt = -hgt                                           # the axis points from base to apex
turns = abs(th[-1] - th[0]) / (2 * np.pi)
order = np.argsort(s); gaps = np.diff(s[order])
lengths = {f'step{st}_smooth{sm}': r(spiral.centre_line(C, LINK, st, sm)[1]) for st, sm in [(15.0, 2), (25.0, 1), (25.0, 3), (40.0, 2)]}
nn = cKDTree(C).query(C, 2)[0][:, 1]
third = np.minimum((3 * s / L).astype(int), 2)                                          # 0 base, 1 middle, 2 apex
# handedness: seen from the apex looking down the axis, does the row turn clockwise from base to apex?
e1 = np.cross(axis, [1.0, 0, 0]); e1 /= np.linalg.norm(e1); e2 = np.cross(axis, e1)     # e1, e2, axis right-handed if e1 x e2 = axis
if np.dot(np.cross(e1, e2), axis) < 0: e2 = -e2
q = line - p0; ang = np.unwrap(np.arctan2(q @ e2, q @ e1))
# the file's axes are (z, y, x); positions are kept as (z, y, x) triples, so a right-handed (x, y, z) frame is a LEFT-handed triple here
anticlockwise_in_zyx = ang[-1] > ang[0]
small_in_row = int(((ihc['voxels'] < MIN_IHC) & (cKDTree(line).query(ihc['centre'])[0] < 15)).sum())
far_from_faces = float(min(ihc['lo'][sel].min(), (block - ihc['hi'][sel]).min()))
M['inner_hair_cells'] = {
    'labels_in_file': int(len(ihc['ids'])), 'labels_of_at_least_5000_voxels': int(big.sum()), 'in_the_row': int(len(sel)),
    'other_groups_of_large_labels': [int(v) for v in size[1:]], 'small_labels_within_15_um_of_the_row_line_left_out': small_in_row,
    'row_length_um': r(L), 'row_length_with_other_settings_um': lengths, 'turns': r(turns, 2), 'axis_fit_rms_um': r(rms),
    'distance_from_axis_um': {'apex_end': r(rad[-1], 0), 'base_end': r(rad[0], 0), 'least': r(rad.min(), 0), 'most': r(rad.max(), 0)},
    'rise_along_axis_um': r(hgt[-1] - hgt[0], 0),
    'spacing_um': {'length_over_cells_minus_one': r(L / (len(sel) - 1), 2), 'cells_per_mm': r(len(sel) / L * 1000, 0), 'median_gap_along_line': r(np.median(gaps), 1),
                   'largest_gap_along_line': r(gaps.max(), 1), 'nearest_neighbour_centre_distance_median': r(np.median(nn), 1), 'nearest_neighbour_5_95': pct(nn, [5, 95])},
    'volume_um3': {'median': r(np.median(Vol), 0), 'p5_p95': pct(Vol, [5, 95]), 'over_1.6_medians_probably_two_cells': int((Vol > 1.6 * np.median(Vol)).sum()), 'under_half_median': int((Vol < 0.5 * np.median(Vol)).sum())},
    'thirds_base_middle_apex': {'cells': [int((third == k).sum()) for k in range(3)], 'median_volume_um3': [r(np.median(Vol[third == k]), 0) for k in range(3)]},
    'least_distance_of_a_row_cell_from_a_face_of_the_block_um': r(far_from_faces),
    'base_end_of_line_zyx_um': [r(v) for v in line[0]], 'apex_end_of_line_zyx_um': [r(v) for v in line[-1]],
    'turning_base_to_apex_seen_from_the_apex': ('clockwise' if anticlockwise_in_zyx else 'anticlockwise') + ' if the file axes x, y, z are right-handed (not verifiable from the file)',
}

# ---------------------------------------------------------------- the spiral ganglion and the second mass of cells
rank2, size2 = spiral.groups(sgn['centre'], LINK)
g = np.nonzero(rank2 == 0)[0]; o = np.nonzero(rank2 == 1)[0]
G = sgn['centre'][g]
line2, L2, s2 = spiral.centre_line(G, LINK, 40.0, 2)
if np.linalg.norm(line2[0] - line[0]) > np.linalg.norm(line2[-1] - line[0]): line2 = line2[::-1]; s2 = L2 - s2
q2 = line2 - p0; ang2 = np.unwrap(np.arctan2(q2 @ e2, q2 @ e1)); rad2 = np.hypot(q2 @ e1, q2 @ e2)
ev = np.sqrt(np.clip(np.linalg.eigvalsh(sgn['cov']), 0, None)) * 2 * ROOT5                # extents along the principal axes, as an ellipsoid
dia = lambda v: (6 * v / np.pi) ** (1 / 3)
# the two angles are each unwrapped from their own base end: bring the ganglion's onto the row's turn (nearest whole turn at the base)
ang2 += 2 * np.pi * np.round((ang[0] - ang2[0]) / (2 * np.pi))
turn_of = lambda a: r((a - ang[0]) / (ang[-1] - ang[0]) * turns, 2)                    # turns from the base end of the row, in the row's sense
near_sgn = cKDTree(G).query(C)[0]                                                      # from each inner hair cell to the nearest neuron centre
M['spiral_ganglion'] = {
    'labels_in_file': int(len(sgn['ids'])), 'in_the_canal_group': int(len(g)), 'second_group': int(len(o)), 'scattered_left_out': int(len(sgn['ids']) - len(g) - len(o)),
    'next_groups': [int(v) for v in size2[2:7]], 'canal_centre_line_length_um': r(L2),
    'canal_length_with_other_settings_um': {f'step{st}_smooth{sm}': r(spiral.centre_line(G, LINK, st, sm)[1]) for st, sm in [(25.0, 2), (40.0, 1), (60.0, 2)]},
    'turns_about_the_row_axis': r(abs(ang2[-1] - ang2[0]) / (2 * np.pi), 2),
    'distance_from_axis_um': {'base_end': r(rad2[0], 0), 'apex_end': r(rad2[-1], 0), 'median': r(np.median(rad2), 0)},
    'neurons_per_inner_hair_cell': r(len(g) / len(sel), 1),
    'volume_um3': {'median': r(np.median(sgn['volume'][g]), 0), 'p5_p95': pct(sgn['volume'][g], [5, 95])},
    'equal_volume_diameter_um': {'median': r(np.median(dia(sgn['volume'][g])), 1), 'p5_p95': pct(dia(sgn['volume'][g]), [5, 95])},
    'extent_along_own_axes_um_median': [r(v) for v in np.median(ev[g], 0)],
    'nearest_neighbour_centre_distance_median_um': r(np.median(cKDTree(G).query(G, 2)[0][:, 1]), 1),
    'where_the_canal_begins_and_ends_in_turns_from_the_base_end_of_the_row': [turn_of(ang2[0]), turn_of(ang2[-1])],
    'distance_from_an_inner_hair_cell_to_the_nearest_neuron_centre_um': {'median': r(np.median(near_sgn), 0), 'p5_p95': pct(near_sgn, [5, 95]), 'median_by_thirds_base_middle_apex': [r(np.median(near_sgn[third == k]), 0) for k in range(3)]},
    'least_distance_of_a_canal_cell_from_a_face_of_the_block_um': r(min(sgn['lo'][g].min(), (block - sgn['hi'][g]).min())),
}
O = sgn['centre'][o]; uo, so, vo = np.linalg.svd(O - O.mean(0), full_matrices=False)
M['second_group_of_stained_cell_bodies'] = {
    'cells': int(len(o)), 'volume_um3_median': r(np.median(sgn['volume'][o]), 0), 'equal_volume_diameter_um_median': r(np.median(dia(sgn['volume'][o])), 1),
    'extent_um_as_a_box_with_the_same_spread': [r(v, 0) for v in so / np.sqrt(len(o)) * np.sqrt(12)],
    'nearest_neighbour_centre_distance_median_um': r(np.median(cKDTree(O).query(O, 2)[0][:, 1]), 1),
    'distance_of_its_middle_from_the_base_end_of_the_canal_um': r(np.linalg.norm(O.mean(0) - line2[0]), 0),
    'least_gap_to_a_canal_cell_um': r(cKDTree(G).query(O)[0].min(), 0),
    'what_it_is': 'not named in the record. A solid mass (not a sheet) of parvalbumin-stained cell bodies larger than the spiral ganglion neurons, beside the base of the cochlea: by place, size and stain probably the vestibular (Scarpa) ganglion. Our reading, unverified.',
}
fr = [0, 1 / 3, 2 / 3, 1]
M['pitch_not_measured'] = {
    'note': 'kHz at the boundaries of the thirds (apex end, 1/3, 2/3, base end of the length) from two published place-to-pitch functions for the mouse, as written in the authors\' code (flamingo_tools/postprocessing/cochlea_mapping.py). Nothing in this data set measures pitch.',
    'authors_function_wild_type_mouse_khz': [r(GREENWOOD(x), 1) for x in fr], 'mueller_2005_khz': [r(MUELLER(x), 1) for x in fr],
}

# ---------------------------------------------------------------- one rotation for everything
t = np.radians(TURN); X = np.cos(t) * e1 + np.sin(t) * e2; Z = np.cross(X, axis)       # rows of a rotation taking (z, y, x) triples to scene (X, Y, Z)
R = np.stack([X, axis, Z])
# the data triple is (z, y, x); in (x, y, z) order the same rotation has determinant -det(R). A proper rotation of real space needs det = +1 there.
if np.linalg.det(R[:, ::-1]) < 0: Z = -Z; R = np.stack([X, axis, Z])
assert abs(np.linalg.det(R[:, ::-1]) - 1) < 1e-9
to = lambda p: (p - p0) @ R.T

# ---------------------------------------------------------------- meshes
lab, idx, start, v1 = cells.sparse(f'{DL}/M_IHC.ome.zarr.zip', 's1')
parts = {k: ([], []) for k in ['ihc_base', 'ihc_middle', 'ihc_apex']}; names = ['ihc_base', 'ihc_middle', 'ihc_apex']
ratio, full, length, width = [], [], [], []
for j in order:
    i = int(ihc['ids'][sel[j]]); pts = idx[start[i]:start[i + 1]]
    v, f, n0 = real_shape(pts, v1, IHC_TRIS)
    ratio.append(signed_volume(v, f) / Vol[j]); full.append(n0)
    w, e = np.linalg.eigh(ihc['cov'][sel[j]]); pr = ((pts + 0.5) * v1 - C[j]) @ e; ext = pr.max(0) - pr.min(0) + v1; length.append(ext[2]); width.append(ext[:2])
    V, F = parts[names[third[j]]]; F.append(f + sum(len(x) for x in V)); V.append(to(v))
M['inner_hair_cells']['size_um'] = {'length_median': r(np.median(length)), 'length_p5_p95': pct(length, [5, 95]), 'width_median_narrow_and_wide': [r(v) for v in np.median(np.array(width), 0)],
                                    'note': 'extent of the labelled voxels along the principal axes of each label (measured at 0.76 um)'}
M['inner_hair_cells']['mesh'] = {'triangles_per_cell': IHC_TRIS, 'triangles_before_thinning_median': int(np.median(full)), 'volume_of_thinned_surface_over_voxel_volume_median': r(np.median(ratio), 2)}
meshes = {k: (np.concatenate(V), np.concatenate(F)) for k, (V, F) in parts.items()}
V, F, ext = solids(sgn['centre'][g], sgn['cov'][g]); meshes['spiral_ganglion'] = (to(V), F)
V, F, ext = solids(sgn['centre'][o], sgn['cov'][o]); meshes['ganglion_other'] = (to(V), F)
M['spiral_ganglion']['mesh'] = {'triangles_per_cell': 8, 'solid_volume_over_voxel_volume_median': r(np.median((4 / 3) * np.prod(ev[g] / 2, 1) / sgn['volume'][g]), 2),
                                'note': 'eight-faced solid, corners at root 5 standard deviations of the voxels along the principal axes'}

# centre the bounding box; say where the axis is in the file's frame
allv = np.concatenate([v for v, f in meshes.values()]); mid = (allv.min(0) + allv.max(0)) / 2
# the triangles were wound in the file's (z, y, x) order of axes, which is the mirror image of (x, y, z): turn them to face outward
meshes = {k: ((v - mid).astype(np.float32), f[:, ::-1].astype(np.uint32)) for k, (v, f) in meshes.items()}
for k, (v, f) in meshes.items(): assert signed_volume(v.astype(np.float64), f.astype(np.int64)) > 0, k
base_y = float(min(meshes[k][0][:, 1].min() for k in names)); apex_y = float(max(meshes[k][0][:, 1].max() for k in names))
M['scene_frame'] = {
    'unit': 'micrometre', 'rotation_rows_XYZ_in_file_zyx': [[r(v, 5) for v in row] for row in R], 'origin_in_file_zyx_um': [r(v, 2) for v in (p0 + mid @ R)],
    'axis_crosses_the_scene_at_X_Z': [r(-mid[0], 1), r(-mid[2], 1)], 'row_spans_Y_from_to': [r(base_y), r(apex_y)], 'turn_about_axis_deg': TURN,
    'size_XYZ_um': [r(v, 0) for v in (allv.max(0) - allv.min(0))],
    'note': 'Y is the fitted axis of the spiral, apex up. A rotation and a shift only: no mirroring (given right-handed file axes), no scaling.',
}
M['nodes'] = {k: {'triangles': int(len(f)), 'cells': int(len(f) // (IHC_TRIS if k.startswith('ihc') else 8))} for k, (v, f) in meshes.items()}
M['nodes']['total_triangles'] = int(sum(len(f) for v, f in meshes.values()))
save(OUT, meshes)
json.dump(M, open(MEAS, 'w'), indent=1)
if CACHE: np.savez(f'{CACHE}/parts.npz', **{f'{k}_{a}': x for k, (v, f) in meshes.items() for a, x in (('v', v), ('f', f))}, axis_xz=np.array([-mid[0], -mid[2]]), row_y=np.array([base_y, apex_y]))
print(json.dumps(M, indent=1))
