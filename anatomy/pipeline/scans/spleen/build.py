"""micro-spleenreal.glb: real 3D models of HUMAN spleen microanatomy, split into named meshes (unit: micrometres).

DATA
  Surface models reconstructed by B. S. Steiniger (Marburg), O. Lobachev (Bayreuth / Hannover) and colleagues from
  immunostained serial paraffin sections (7 um) of the spleen of one healthy man of 22 (an accident victim; specimen
  of the year 2000, fixed in formaldehyde, embedded in paraffin). Two section series of the same specimen:
    * Zenodo 6599487 (CC BY 4.0), supplement of Steiniger, Pfeffer, Gaffling, Lobachev 2022, Sci Rep 12:16487,
      doi 10.1038/s41598-022-19885-z. 21 sections triple-stained for CD141 (brown: endothelium of sinuses and of
      larger vessels), CD34 (blue: endothelium of capillaries, arteries and venules, not of most sinuses) and CD271
      (red: stromal cells of the capillary sheaths; follicular dendritic cells). Scanned at 0.22 um per pixel; four
      regions (ROI 1-4) of 4545 x 4545 px = 1 x 1 mm, 21 x 6.676 um = 140 um deep.
        file_s5.zip  ROI 3: sinuses (outlined BY HAND in a 0.36 x 0.41 mm part), capillaries, open capillary ends
        file_s3.zip  ROI 3: capillaries, capillary sheaths, open ends   (sheaths and capillary widths from here)
        file_s7.zip  ROI 2: a follicle with its artery, the capillary net round it, open ends, sheaths
        file_s1/s2/s4.zip  ROI 1, 2, 4: only counted (painted open ends per region). file_s6 has the mesh of file_s2.
    * Zenodo 4059595 (CC BY 4.0), supplement of Steiniger, Pfeffer, Guthe, Lobachev 2021, Histochem Cell Biol
      155:341, doi 10.1007/s00418-020-01924-3. 83-93 sections stained for smooth muscle actin, CD34 and, in turn,
      CD271 or CD20 (B cells). Scanned at 0.5 um per pixel; blocks of 1 x 1 x 0.58-0.64 mm.
        suppl_file_08_r2_bcell_sel.zip  lower part of ROI 2: a terminal artery with its arterioles, the capillary
                                        sheaths they feed, and CD20 B cells (thinned out by the authors)
        suppl_file_03_r2_art.zip, suppl_file_05_r3.zip   only measured (sheath and follicle sizes)
    * Zenodo 1229434 (CC BY 4.0; Sci Rep 8:15720, 2018) was read and not used: 4059595 has the same in deeper blocks.
  Each zip holds one mesh.ply (binary PLY of VCGLIB / MeshLab), the registered section images and a Windows viewer.
  fetch.sh pulls only mesh.ply out of each remote zip (HTTP range requests, about 0.3 GB in all).

WHAT THE FILES ARE
  One triangle mesh per file. The unit is the MICROMETRE, though the PLY does not say so: the "1 mm" regions run
  0..-1000 in x and y; the 2021 block is 83 sections x 7 um = 581 um deep and its mesh runs 0..581 in z; the viewer's
  img/list.txt of the 2022 files reads "0.22 6.676" and 21 x 6.676 = 140.2, the z range of those meshes; the record
  gives file 8 as "800 (b) x 620 (h) x 614 (d) um" and its mesh measures 806 x 622 x 614.
  Structures are NOT separate objects. They are told apart only by VERTEX COLOUR: one colour for each staining channel
  (iso-surfaces made automatically by the authors in 3D Slicer / ParaView, repaired with PolyMender, smoothed), plus
  colours that the authors painted BY HAND in virtual reality (open capillary ends, the capillary net round the
  follicle, the arteries and arterioles), and the sinuses, which they outlined by hand section by section.

WHAT THIS SCRIPT DOES
  1. reads each PLY and drops exact duplicate triangles (the viewer files store many triangles two or three times);
  2. splits it by vertex colour into the authors' classes (a triangle goes with the colour of two of its corners);
  3. splits two classes further BY CONNECTIVITY, which is this script's decision and not the authors' label: in ROI 2
     the largest connected piece of the CD271 surface is taken as the follicle's network of dendritic cells, the
     largest and the second largest pieces of the unpainted CD34 surface as the central artery and a smaller artery
     (checked by eye against one registered section); of the painted open ends of ROI 2 only the patches that share
     a vertex with the painted capillary net are kept;
  4. red-pulp piece: an exact plane clip to a box of 270 x 270 x 138 um inside the hand-outlined sinus block (RP_LO,
     RP_HI). The SINUSES ARE CUT AT THE MIDDLE PLANE of that box (SINUS_CUT) and only the half away from the viewer
     is kept, because the app cannot draw them see-through and they fill 42 % of the volume: the capillaries, their
     open ends and the sheaths are kept through the whole depth and are seen against the remaining sinuses;
  5. CD20 B cells: the stored surface (single cells, sampled every 14 um in z) tears when thinned, so THE SAME SOLID
     IS RESAMPLED: its inside is voxelised at 2 um, averaged to a 6 um grid, blurred by 0.7 cell and meshed by
     marching cubes at the level that keeps the volume. Clumps under about 6 um are lost;
  6. drops the white bounding-box frame, thins every part with fast_simplification (quadric edge collapse);
  7. turns every piece by 180 degrees about y (x -> -x, z -> -z: no mirroring), which shows the 2022 regions as in
     the authors' section images, centres each piece on its own box and sets the three pieces beside each other
     (white pulp on the left; the arterioles above the red pulp on the right). THEY ARE THREE SEPARATE PIECES OF
     ONE SPLEEN, NOT ONE BLOCK; within a piece nothing is moved, scaled or reshaped;
  8. measures widths, sizes and counts on the full-resolution meshes and writes them to micro-spleen.json.
  Nothing is modelled by hand.

WHAT TO DOUBT
  One person, one spleen. Sections, not a volume scan: 7 um steps across the sections, filled in by the authors'
  interpolation, so shapes are sound in the plane of the section and soft across it. The surfaces are surfaces of
  filtered stain (closing, dilation of the sheaths by about 4 um, blur, a chosen iso-value), so widths include vessel
  walls and that filtering. Sinuses were outlined by hand in part of one region only. The painted "open ends" include
  tens of micrometres of the capillary that leads to each end, and the authors say the number of painted ends
  underestimates the true number at least twofold; they give no density. The gap between an end and a sinus cannot
  be measured on these meshes (see open_end_to_sinus_gap in the json). No complete follicle is in the data read.
  The 2021 paper still allowed a few closed connections to venules; the 2022 paper withdraws them.
  The same account, as data, with the licence sentences and the credit line: SOURCES.json.

usage: python3 -I build.py <dl dir made by fetch.sh> <out dir> [--measure-only]
       writes <out dir>/micro-spleenreal.glb and <out dir>/micro-spleen.json; preview.py draws the result.
       (about 2 minutes, 4 GB of memory; numpy, scipy, scikit-image, trimesh, fast_simplification)
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(1, os.path.join(HERE, '..', '..', 'molecules'))            # common.save (the GLB writer)
sys.path.insert(2, '/home/user/git_practice/anatomy/pipeline/molecules')

import numpy as np                                   # noqa: E402
import trimesh                                       # noqa: E402
from scipy.spatial import cKDTree                    # noqa: E402
from meshlib import (load, colour_faces, compact, components, face_area, signed_volume_terms, centroids, in_box,  # noqa: E402
                     decimate)
import measure                                       # noqa: E402

DL = os.path.abspath(sys.argv[1])
WORK = os.path.abspath(sys.argv[2])
ONLY_MEASURE = '--measure-only' in sys.argv

BLUE, RED, GREEN, YELLOW, WHITE = (0, 0, 127), (255, 0, 0), (0, 170, 0), (255, 255, 0), (255, 255, 255)
BROWN, CYAN, DARKGREEN, LIGHTGREEN = (170, 150, 20), (0, 255, 255), (0, 50, 0), (85, 255, 127)

# red-pulp crop (data coordinates, um): inside the hand-outlined sinus block of ROI 3 (x -805..-445, y -615..-203);
# chosen on a 10 um grid as the 270 um window, at least 15 um inside that block, with the most capillary-sheath
# surface in it. z 1..139 removes the flat lids that the authors' mesh repair put on every vessel at the first and
# last section.
RP_LO, RP_HI = np.array([-790.0, -490.0, 1.0]), np.array([-520.0, -220.0, 139.0])
# the sinuses are kept only where data z >= SINUS_CUT (after the half turn: the half away from the viewer)
SINUS_CUT = 70.0
BUDGET = {  # triangles after decimation
    'rp_sinuses_cd141': 23000, 'rp_capillaries_cd34': 17000, 'rp_capillary_open_ends_cd34': 12500,
    'rp_capillary_sheaths_cd271': 3300,
    'wp_follicle_fdc_cd271': 9000, 'wp_central_artery_cd34': 20000, 'wp_small_artery_cd34': 3500,
    'wp_perifollicular_capillaries_cd34': 12000, 'wp_perifollicular_open_ends_cd34': 6000,
    'wp_capillary_sheaths_cd271': 4000,
    'art_terminal_arterioles_cd34': 11000, 'art_capillary_sheaths_cd271': 9000, 'art_b_cells_cd20': 18000,
}


def read(tag, palette):
    xyz, f, rgb, nraw = load(os.path.join(DL, tag, 'mesh.ply'))
    lab, _ = colour_faces(f, rgb, palette)
    print(f'{tag}: {len(xyz)} vertices, {nraw} triangles stored, {len(f)} distinct; per colour',
          [int((lab == i).sum()) for i in range(len(palette))], 'unassigned', int((lab < 0).sum()))
    return xyz, f, lab


def clip_box(v, f, lo, hi):
    """Exact clip of an open surface to an axis-aligned box (triangles crossing a face are cut, no caps added)."""
    c_lo, c_hi = v[f].min(1), v[f].max(1)
    keep = ((c_hi >= lo[None, :]) & (c_lo <= hi[None, :])).all(1)
    v, f = compact(v, f[keep])
    for ax in range(3):
        for sign, val in ((1.0, lo[ax]), (-1.0, hi[ax])):
            n = np.zeros(3); n[ax] = sign
            o = np.zeros(3); o[ax] = val
            res = trimesh.intersections.slice_faces_plane(v, f, n, o)   # (v, f) or (v, f, uv) by version
            v, f = np.asarray(res[0]), np.asarray(res[1])
            if len(f) == 0:
                return v, f
    return compact(np.asarray(v), np.asarray(f))


def by_component(v, f):
    v, f = compact(v, f)
    nc, vl, fl = components(len(v), f)
    area = np.bincount(fl, weights=face_area(v, f), minlength=nc)
    return v, f, fl, area


# ---------------------------------------------------------------------------------------------- load
s5 = read('z6599487_s5', [BLUE, RED, BROWN])
s3 = read('z6599487_s3', [BLUE, RED, GREEN, YELLOW, WHITE])
s7 = read('z6599487_s7', [BLUE, RED, GREEN, YELLOW, WHITE])
s08 = read('z4059595_s08', [BLUE, GREEN, RED, WHITE])

M = {}          # measurements
parts = {}      # name -> (v, f) full resolution, data coordinates
piece_of = {}
how = {}

# ---------------------------------------------------------------------------------------------- piece 1: red pulp
x5, f5, l5 = s5
x3, f3, l3 = s3
for name, (xyz, f, lab, idx), txt in (
        ('rp_sinuses_cd141', (x5, f5, l5, 2), 'file_s5 vertex colour (170,150,20): CD141+ sinus wall, outlined by hand by the authors (ITK-SNAP)'),
        ('rp_capillaries_cd34', (x5, f5, l5, 0), 'file_s5 vertex colour (0,0,127): CD34 iso-surface, automatic'),
        ('rp_capillary_open_ends_cd34', (x5, f5, l5, 1), 'file_s5 vertex colour (255,0,0): open capillary ends painted by hand in VR on the unfiltered CD34 surface'),
        ('rp_capillary_sheaths_cd271', (x3, f3, l3, 2), 'file_s3 (same ROI 3, same coordinates) vertex colour (0,170,0): CD271 iso-surface, automatic')):
    v, g = compact(xyz, f[lab == idx])
    lo = RP_LO.copy()
    if name == 'rp_sinuses_cd141':
        lo[2] = SINUS_CUT
    parts[name] = clip_box(v, g, lo, RP_HI)
    piece_of[name] = 'redpulp'
    how[name] = txt + f'; clipped to the box x {lo[0]:.0f}..{RP_HI[0]:.0f}, y {lo[1]:.0f}..{RP_HI[1]:.0f}, z {lo[2]:.0f}..{RP_HI[2]:.0f} um'
how['rp_sinuses_cd141'] += f' (cut at the middle plane z = {SINUS_CUT:.0f}: only the half away from the viewer is kept, left open at the cut)'
M['redpulp_counts_in_crop'] = {
    'open_end_patches': int((by_component(*parts['rp_capillary_open_ends_cd34'])[3] >= 30.0).sum()),
    'sheath_components': int((by_component(*parts['rp_capillary_sheaths_cd271'])[3] >= 30.0).sum()),
}

# ---------------------------------------------------------------------------------------------- piece 2: white pulp
x7, f7, l7 = s7
# CD271 (green): the largest connected piece is the follicular-dendritic-cell network of the follicle
v, g, fl, area = by_component(x7, f7[l7 == 2])
k_fdc = int(np.argmax(area))
parts['wp_follicle_fdc_cd271'] = compact(v, g[fl == k_fdc])
parts['wp_capillary_sheaths_cd271'] = compact(v, g[fl != k_fdc])
how['wp_follicle_fdc_cd271'] = 'file_s7 vertex colour (0,170,0), CD271 iso-surface: the largest connected component'
how['wp_capillary_sheaths_cd271'] = 'file_s7 vertex colour (0,170,0), CD271 iso-surface: all other components'
M['white_pulp_fdc_component_share_of_cd271_area'] = round(float(area[k_fdc] / area.sum()), 3)
# CD34 (blue, unpainted): the two largest connected pieces are the arteries inside the white pulp
v, g, fl, area = by_component(x7, f7[l7 == 0])
order = np.argsort(-area)
parts['wp_central_artery_cd34'] = compact(v, g[fl == order[0]])
parts['wp_small_artery_cd34'] = compact(v, g[fl == order[1]])
how['wp_central_artery_cd34'] = 'file_s7 vertex colour (0,0,127), CD34 iso-surface: the largest connected component of the unpainted surface'
how['wp_small_artery_cd34'] = 'file_s7 vertex colour (0,0,127), CD34 iso-surface: the second largest connected component'
M['white_pulp_cd34_unpainted'] = {'components': int(len(area)), 'area_um2_largest': round(float(area[order[0]])),
                                  'area_um2_second': round(float(area[order[1]])), 'area_um2_all': round(float(area.sum())),
                                  'note': 'the remaining unpainted CD34 surface (red-pulp capillaries and CD34 residue of perifollicular sinuses) is not exported'}
parts['wp_perifollicular_capillaries_cd34'] = compact(x7, f7[l7 == 1])
how['wp_perifollicular_capillaries_cd34'] = 'file_s7 vertex colour (255,0,0): perifollicular capillary net painted by hand in VR'
# open ends (yellow): keep the patches that share a mesh vertex with the painted perifollicular net
fy = f7[l7 == 3]
nc, vl, fl = components(len(x7), fy)
redv = np.zeros(len(x7), bool); redv[np.unique(f7[l7 == 1])] = True
touch = np.zeros(nc, bool); np.logical_or.at(touch, fl, redv[fy].any(1))
parts['wp_perifollicular_open_ends_cd34'] = compact(x7, fy[touch[fl]])
how['wp_perifollicular_open_ends_cd34'] = 'file_s7 vertex colour (255,255,0): open capillary ends painted by hand; only the patches that share a vertex with the red perifollicular net'
M['white_pulp_open_end_patches'] = {'all_in_block': int(len(np.unique(fl))), 'attached_to_perifollicular_net': int(touch[np.unique(fl)].sum())}
for n in list(parts):
    if n.startswith('wp_'):
        piece_of[n] = 'whitepulp'

# ---------------------------------------------------------------------------------------------- piece 3: arterioles
x8, f8, l8 = s08
parts['art_terminal_arterioles_cd34'] = compact(x8, f8[l8 == 0])
parts['art_capillary_sheaths_cd271'] = compact(x8, f8[l8 == 1])
# CD20: the stored surface (324,000 triangles, single cells of ~7 um, sampled every 14 um in z) cannot be decimated to
# a phone budget without tearing, so the SAME solid is resampled at 6 um (occupancy grid -> marching cubes).
vb, gb = compact(x8, f8[l8 == 2])
vb2, gb2, info = measure.resample_solid(vb, gb, h_fine=2.0, factor=3)
parts['art_b_cells_cd20'] = (vb2, gb2)
M['b_cell_surface'] = {'stored_triangles': int(len(gb)), 'stored_components': int(by_component(vb, gb)[3].shape[0]),
                       'stored_area_um2': round(float(face_area(vb, gb).sum())), 'resampled_triangles': int(len(gb2)),
                       'resampled_components': int(by_component(vb2, gb2)[3].shape[0]), **{k: round(v, 2) for k, v in info.items()}}
print(' b cells', M['b_cell_surface'])
how['art_terminal_arterioles_cd34'] = 'suppl_file_08 vertex colour (0,0,127): a terminal artery, its arterioles and the capillaries inside the sheaths, painted by hand in VR on the CD34 surface'
how['art_capillary_sheaths_cd271'] = 'suppl_file_08 vertex colour (0,170,0): CD271 iso-surface, the sheaths connected to those arterioles'
how['art_b_cells_cd20'] = 'suppl_file_08 vertex colour (255,0,0): CD20 iso-surface (B cells already thinned out by the authors), RESAMPLED: interior voxelised at 2 um, averaged to a 6 um occupancy grid, blurred 0.7 cell, marching cubes at the volume-keeping level; single cells and clumps under about 6 um are lost'
for n in list(parts):
    if n.startswith('art_'):
        piece_of[n] = 'arterioles'

# ---------------------------------------------------------------------------------------------- layout
ROT = np.array([-1.0, 1.0, -1.0])        # 180 degree turn about y: (x, y, z) -> (-x, y, -z)
bounds = {}
for piece in ('redpulp', 'whitepulp', 'arterioles'):
    if piece == 'redpulp':
        lo, hi = RP_LO, RP_HI
    elif piece == 'whitepulp':
        lo, hi = np.array([-1000.0, -1000.0, 0.0]), np.array([0.0, 0.0, 140.2])
    else:
        allv = np.concatenate([parts[n][0] for n in parts if piece_of[n] == piece])
        lo, hi = allv.min(0), allv.max(0)
    bounds[piece] = (lo, hi)
GAP = 100.0                                 # um between the white-pulp slab and the column of the other two
GAP_Y = 80.0                                # um between the arteriole piece and the red-pulp piece below it
size = {p: bounds[p][1] - bounds[p][0] for p in bounds}
xr = size['whitepulp'][0] / 2 + GAP + size['arterioles'][0] / 2
y_art = size['whitepulp'][1] / 2 - size['arterioles'][1] / 2            # top edges level
y_rp = y_art - size['arterioles'][1] / 2 - GAP_Y - size['redpulp'][1] / 2
shift = -(-size['whitepulp'][0] / 2 + xr + size['arterioles'][0] / 2) / 2   # centre the whole on x = 0
offset = {'whitepulp': np.array([shift, 0.0, 0.0]), 'arterioles': np.array([xr + shift, y_art, 0.0]),
          'redpulp': np.array([xr + shift, y_rp, 0.0])}


def place(v, piece):
    c = (bounds[piece][0] + bounds[piece][1]) / 2
    return (v - c[None, :]) * ROT[None, :] + offset[piece][None, :]


# ---------------------------------------------------------------------------------------------- measurements
def um(x):
    return round(float(x), 1)


print('measuring ...')
M['units'] = 'micrometres'
M['block_sizes_um'] = {
    'redpulp_crop': [um(s) for s in size['redpulp']],
    'whitepulp_slab_roi2_2022': [1000.0, 1000.0, 140.2],
    'arterioles_block_part_of_roi2_2021': [um(s) for s in size['arterioles']],
    'sinus_block_hand_segmented_roi3_2022': [um(s) for s in (x5[np.unique(f5[l5 == 2])].max(0) - x5[np.unique(f5[l5 == 2])].min(0))],
    'full_regions': '2022: 4545 x 4545 px at 0.22 um = 1000 x 1000 um, 21 sections x 6.676 um = 140 um; 2021: 1000 x 1000 um, 83 sections x 7 um = 581 um',
}

# --- sinuses: whole hand-segmented block (watertight), 1 um voxels
vs, gs = compact(x5, f5[l5 == 2])
slo, shi = vs.min(0), vs.max(0)
vol_s = signed_volume_terms(vs, gs).sum(); area_s = face_area(vs, gs).sum()
shape = tuple(int(np.ceil(e)) for e in (shi - slo))
solid = measure.voxelise(vs, gs, slo, shape, 1.0)
inner = solid[20:-20, 20:-20, :]
M['sinuses'] = {
    'kept_in_glb': f'only data z >= {SINUS_CUT:.0f} um of the crop (the half away from the viewer); all figures here are for the whole hand-outlined block',
    'what': 'CD141+ sinuses as outlined by the authors (outer contour of the endothelium, so wall included), ROI 3',
    'block_um': [um(e) for e in (shi - slo)],
    'mesh_volume_um3': round(float(vol_s)), 'mesh_area_um2': round(float(area_s)),
    'voxel_volume_um3_check': int(solid.sum()),
    'volume_fraction_of_red_pulp': round(float(inner.mean()), 3),
    'area_fraction_per_section_plane_min_max': [round(float(inner.mean((0, 1)).min()), 3), round(float(inner.mean((0, 1)).max()), 3)],
    'diameter_4V_over_A_um': um(4 * vol_s / area_s),
    'local_diameter_um': measure.pct(measure.local_diameter(solid, 1.0, inset=20)),
    'local_diameter_note': 'largest inscribed sphere along the thinned centre lines, 1 um voxels; for a flat cleft this is its thickness',
}
print(' sinuses', M['sinuses'])
del solid, inner

# --- capillaries: complete CD34 surface of ROI 3 (file_s3: all colours but green/white are one watertight mesh)
cd34 = np.isin(l3, [0, 1, 3])
vc, gc = compact(x3, f3[cd34])
clo = np.array([RP_LO[0] - 10, RP_LO[1] - 10, 0.0]); h = 0.5
cshape = (int((RP_HI[0] - RP_LO[0] + 20) / h), int((RP_HI[1] - RP_LO[1] + 20) / h), int(140 / h))
solid = measure.voxelise(vc, gc, clo, cshape, h)
tab = measure.component_table(vc, gc, min_volume=200.0)
dh = np.array([r['d_hyd'] for r in tab]); wv = np.array([r['area'] for r in tab])
M['capillaries'] = {
    'what': 'CD34 iso-surface (outer surface of the stained endothelium after a 3 um closing and blur), ROI 3, red pulp; includes the few arterioles and venules of the block',
    'window_um': [um(cshape[0] * h), um(cshape[1] * h), 140.0],
    'volume_fraction_in_window': round(float(solid.mean()), 4),
    'volume_fraction_whole_roi3': round(float(signed_volume_terms(vc, gc).sum() / (1000 * 1000 * 140.2)), 4),
    'local_diameter_um': measure.pct(measure.local_diameter(solid, h, inset=20)),
    'diameter_4V_over_A_whole_roi3_um': um(4 * signed_volume_terms(vc, gc).sum() / face_area(vc, gc).sum()),
    'diameter_4V_over_A_per_connected_piece_um': measure.pct(dh),
    'surface_per_volume_mm2_per_mm3': um(face_area(vc, gc).sum() / (1000 * 1000 * 140.2) * 1000),
}
print(' capillaries', M['capillaries'])
del solid

# --- open ends: painted patches per block (lower bound; the authors did not count them)
ends = {}
for tag, roi in (('z6599487_s1', 'ROI 1'), ('z6599487_s2', 'ROI 2'), ('z6599487_s3', 'ROI 3'), ('z6599487_s4', 'ROI 4')):
    p = os.path.join(DL, tag, 'mesh.ply')
    if not os.path.exists(p):
        continue
    xx, ff, ll = (x3, f3, l3) if tag == 'z6599487_s3' else read(tag, [BLUE, RED, GREEN, YELLOW, WHITE, CYAN])
    out = {}
    for colour, idx in (('red_open_end', 1), ('yellow_ambiguous_or_broken', 3)):
        fr = ff[ll == idx]
        if len(fr) == 0:
            out[colour] = 0
            continue
        v, g, fl, area = by_component(xx, fr)
        out[colour] = int((area >= 30.0).sum())
    out['red_per_mm3'] = round(out['red_open_end'] / 0.1402)
    ends[roi] = out
M['open_capillary_ends'] = {
    'painted_patches_per_1x1x0.14mm_block': ends,
    'note': 'connected red patches of at least 30 um2. A LOWER BOUND: the authors write that they did not count the ends '
            '"because we expected their number to be underestimated by at least a factor of two" (neighbouring ends are painted as one patch, short side ends are missed). No density is given in the paper.',
}
print(' open ends', ends)

# --- closest approach of painted open ends to the sinus surface (inside the sinus block)
tree = cKDTree(vs)
inner_lo, inner_hi = slo + [20, 20, 0], shi - [20, 20, 0]


def closest_approach(xyz, faces):
    vr, gr, flr, arear = by_component(xyz, faces)
    vlr = components(len(vr), gr)[1]
    order_v = np.argsort(vlr, kind='stable'); st = np.searchsorted(vlr[order_v], np.arange(len(arear) + 1))
    g = []
    for k in range(len(arear)):
        p = vr[order_v[st[k]:st[k + 1]]]
        if arear[k] >= 30 and in_box(p, inner_lo, inner_hi).all():
            g.append(tree.query(p)[0].min())
    return np.array(g)


g3 = closest_approach(x3, f3[l3 == 1]); g5 = closest_approach(x5, f5[l5 == 1])
allv5 = x5[np.unique(f5[l5 != 2])]; allv5 = allv5[in_box(allv5, inner_lo, inner_hi)]
M['open_end_to_sinus_gap'] = {
    'what': 'closest approach (surface to surface) of each painted open-end patch lying wholly inside the sinus block to the hand-drawn sinus surface',
    'file_s3_ends_um': measure.pct(g3), 'file_s3_patches_closer_than_1um': int((g3 < 1.0).sum()),
    'file_s5_ends_um': measure.pct(g5),
    'file_s5_share_of_cd34_vertices_within_3um_of_sinus': round(float((tree.query(allv5)[0] < 3.0).mean()), 4),
    'note': 'NOT a biological gap width. In file_s5 the CD34 surfaces keep a uniform clearance of about 3 um from the sinus surface (only ~0.3 % of vertices are nearer), which is how that model was put together; in file_s3 (same region, ordinary CD34 surface) blurred iso-surfaces of 7 um sections sometimes touch. The authors decided open vs joined on the stained sections, not on the meshes, and state only that the end processes keep "a certain distance" (optimally a few microns) from the sinus wall.',
}
print(' gap', M['open_end_to_sinus_gap'])

# --- capillary sheaths: complete sheaths of the 0.58 mm deep block (2021, ROI 2)
p03 = os.path.join(DL, 'z4059595_s03', 'mesh.ply')
if os.path.exists(p03):
    x03, f03, l03 = read('z4059595_s03', [BLUE, DARKGREEN, GREEN, LIGHTGREEN, RED, WHITE])
    vg, gg = compact(x03, f03[np.isin(l03, [1, 2])])
    tab = measure.component_table(vg, gg, min_volume=500.0)
    blo, bhi = np.array([-1000.0, -1000.0, 0.0]), np.array([0.0, 0.0, 581.0])
    whole = [r for r in tab if (r['lo'] > blo + 3).all() and (r['hi'] < bhi - 3).all()]
    M['capillary_sheaths'] = {
        'what': 'CD271 iso-surface, sheath components (green + dark green) of the 2021 block ROI 2 (1 x 1 x 0.58 mm); only components that do not touch the block faces',
        'components_all': len(tab), 'components_complete': len(whole),
        'authors_count_table1_roi2': {'all_sheaths': 186, 'complete_sheaths': 105},
        'length_um_longest_extent': measure.pct([r['length'] for r in whole]),
        'longest_um': um(max(r['length'] for r in whole)),
        'width_um_4V_over_A': measure.pct([r['d_hyd'] for r in whole]),
        'width_um_shortest_extent': measure.pct([r['short'] for r in whole]),
        'volume_um3': measure.pct([r['volume'] for r in whole]),
        'sheaths_per_mm3': round(186 / 0.58),
        'sheath_components_in_arteriole_piece': int(len(by_component(*parts['art_capillary_sheaths_cd271'])[3])),
        'note': 'length = extent along the first principal axis (a straight measure; the authors report sheaths longer than 300 um along the vessel). Widths are inflated by the 4 um dilation used before meshing.',
    }
    print(' sheaths', M['capillary_sheaths'])
    # the artery tree painted by the authors in the same block
    vr3, gr3 = compact(x03, f03[l03 == 4])
    M['terminal_arterioles_painted_area_um2_roi2_2021'] = round(float(face_area(vr3, gr3).sum()))
    # follicles (FDC networks) of this block
    vf, gf = compact(x03, f03[l03 == 3])
    tabf = measure.component_table(vf, gf, min_volume=5000.0)
    M['follicle_fdc_networks_2021_roi2'] = [{'extent_um': [um(r['length']), um(r['mid']), um(r['short'])], 'volume_um3': round(r['volume']),
                                             'cut_by_block_face': bool(not ((r['lo'] > blo + 3).all() and (r['hi'] < bhi - 3).all()))} for r in tabf]
p05 = os.path.join(DL, 'z4059595_s05', 'mesh.ply')
if os.path.exists(p05):
    x05, f05, l05 = read('z4059595_s05', [BLUE, GREEN, LIGHTGREEN, WHITE])
    vf, gf = compact(x05, f05[l05 == 2])
    tabf = measure.component_table(vf, gf, min_volume=5000.0)
    blo, bhi = np.array([-1000.0, -1000.0, 0.0]), np.array([0.0, 0.0, x05[:, 2].max() - 5.0])
    M['follicle_fdc_networks_2021_roi3'] = [{'extent_um': [um(r['length']), um(r['mid']), um(r['short'])], 'volume_um3': round(r['volume']),
                                             'cut_by_block_face': bool(not ((r['lo'] > blo + 3).all() and (r['hi'] < bhi - 3).all()))} for r in tabf]

# --- the follicle and the white pulp of the exported slab
vf, gf = parts['wp_follicle_fdc_cd271']
q = vf[:, :2] - vf[:, :2].mean(0)
w, e = np.linalg.eigh(q.T @ q)
ext = np.sort(np.ptp(q @ e, axis=0))[::-1]
vn = parts['wp_perifollicular_capillaries_cd34'][0]
va = parts['wp_central_artery_cd34'][0]
M['follicle'] = {
    'what': 'the CD271+ follicular-dendritic-cell network of the follicle in the 140 um slab (ROI 2, 2022); it runs through the whole slab, so its depth is cut',
    'in_plane_extent_um': [um(ext[0]), um(ext[1])], 'bounding_box_um': [um(s) for s in np.ptp(vf, axis=0)],
    'volume_inside_surface_um3': round(float(signed_volume_terms(vf, gf).sum())),
    'perifollicular_net_bounding_box_um': [um(s) for s in np.ptp(vn, axis=0)],
    'perifollicular_net_note': 'the painted net rings the whole white-pulp profile (follicle + its artery and T-cell zone), so its box is the size of that profile',
    'central_artery_component_bounding_box_um': [um(s) for s in np.ptp(va, axis=0)],
}
vv, gg2 = parts['wp_perifollicular_capillaries_cd34']
M['perifollicular_net'] = {'painted_area_um2': round(float(face_area(vv, gg2).sum())),
                           'connected_patches': int(len(by_component(vv, gg2)[3]))}
# distance of the net from the FDC surface
d = cKDTree(vf).query(vn)[0]
M['perifollicular_net']['distance_from_fdc_network_um'] = measure.pct(d)
print(' follicle', M['follicle'], M['perifollicular_net'])

# --- sheaths and sinus numbers inside the exported red-pulp crop
M['redpulp_crop'] = {n: {'area_um2': round(float(face_area(*parts[n]).sum()))} for n in parts if piece_of[n] == 'redpulp'}

# ---------------------------------------------------------------------------------------------- decimate, write
out, table = {}, []
for name in BUDGET:
    v, f = parts[name]
    v2, f2 = decimate(place(v, piece_of[name]), f, BUDGET[name])
    out[name] = (v2, f2)
    table.append({'node': name, 'piece': piece_of[name], 'derived': how[name], 'triangles_source': int(len(f)),
                  'triangles': int(len(f2)), 'area_um2_source': round(float(face_area(v, f).sum())),
                  'area_um2_exported': round(float(face_area(v2.astype(np.float64), f2.astype(np.int64)).sum())),
                  'bbox_min': [um(a) for a in v2.min(0)], 'bbox_max': [um(a) for a in v2.max(0)]})
    print(f'  {name:38s} {len(f):8d} -> {len(f2):6d} triangles')
for name in ('rp_capillary_sheaths_cd271', 'wp_follicle_fdc_cd271', 'wp_capillary_sheaths_cd271', 'art_capillary_sheaths_cd271'):
    v2, f2 = out[name]
    sv = signed_volume_terms((v2 - v2.mean(0)).astype(np.float64), f2.astype(np.int64)).sum()
    print(f'  winding check {name}: signed volume {sv:.0f} um3 (positive = normals point outwards)')
total = sum(t['triangles'] for t in table)
print('total triangles', total)
M['layout'] = 'white-pulp slab on the left; on the right the arteriole piece (top edges level) above the red-pulp piece; three separate pieces of one spleen'
M['pieces'] = {p: {'offset_in_glb_um': [um(a) for a in offset[p]], 'size_um': [um(s) for s in size[p]],
                   'data_box_min_um': [um(a) for a in bounds[p][0]], 'data_box_max_um': [um(a) for a in bounds[p][1]],
                   'transform': 'glb = (data - box centre) * (-1, 1, -1) + offset   (a 180 degree turn about y; no mirroring, no scaling)'}
               for p in bounds}
M['nodes'] = table
M['total_triangles'] = total
with open(os.path.join(WORK, 'micro-spleen.json'), 'w') as fh:
    json.dump(M, fh, indent=1, default=lambda o: o.tolist() if hasattr(o, 'tolist') else str(o))
if not ONLY_MEASURE:
    from common import save
    save(os.path.join(WORK, 'micro-spleenreal.glb'), out)
