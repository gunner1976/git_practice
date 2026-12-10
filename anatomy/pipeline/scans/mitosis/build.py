"""micro-mitosisreal.glb: one real human cell dividing, at six moments, from live three-dimensional microscopy.

    sh fetch.sh <work dir>                    downloads into <work dir>/dl (163 MB of masks; 85 MB of optional images)
    python3 -I build.py <work dir>            writes <work dir>/micro-mitosisreal.glb, measurements.json, meshes.npz
    python3 -I preview.py <work dir>          writes <work dir>/preview.png
    python3 -I check_raw.py <work dir>/dl <out.png> 1 12 16 19 20 24 40      (optional) masks over the images
    then copy micro-mitosisreal.glb to web/public/assets/

Needs numpy, scipy, scikit-image, fast_simplification, tifffile (BSD-3) and matplotlib (for the preview only).
Nothing here is modelled by hand: every surface is marching cubes of a mask of the data set, blurred a little,
thinned, turned once about the optical axis and moved sideways. SOURCES.json holds the same account as data;
measurements.json holds every number the scene quotes.

Data. Image Data Resource study idr0052, experiment A (data DOI https://doi.org/10.17867/10000123): Walther N, Hossain
MJ, Politi AZ, Koch B, Kueblbeck M, Odegard-Fougner O, Lampe M, Ellenberg J (2018) "A quantitative map of human
Condensins provides new insights into mitotic chromosome architecture", J Cell Biol 217:2309-2328,
https://doi.org/10.1083/jcb.201801048. Licence, as stated on the study's own record at the Image Data Resource (the DOI's landing
page, https://idr.openmicroscopy.org/webclient/?show=project-751, read through its annotations API): "License: CC BY
4.0 https://creativecommons.org/licenses/by/4.0/", "Copyright: Walther et al."; and in the study's metadata file
(idr0052-study.txt in https://github.com/IDR/idr0052-walther-condensinmap, and study.txt beside the data): "Study
License CC BY 4.0", "Study License URL https://creativecommons.org/licenses/by/4.0/", "Study Copyright Walther et al.".
Human HeLa Kyoto cells (a cancer cell line) growing on glass, each with one condensin protein tagged with green
fluorescent protein (this cell: SMC4), the DNA stained in the living cell with SiR-DNA, and a large fluorescent
dextran (500 kDa, Dy481XL) in the medium, which fills the space round the cells and leaves the cells dark. A confocal
microscope (Zeiss LSM780, 40x NA 1.2 water objective) found cells in prophase by itself and then took a stack of 31
optical slices every 90 s, 40 times (0 to 58.5 min). Voxels are 0.2516 x 0.2516 x 0.75 um and the time step 90 s: both
are read here from the OME header of every TIFF, and agree with the study file ("a spatial resolution of 0.25 um in
x-y and 0.75 um in z", "every 90 seconds for 60 minutes").
The study publishes, for each stack, two masks made by an automatic pipeline (the paper: "A 3D segmentation pipeline
was used to detect and track cells through mitosis as well as to reconstruct chromosomal and cell surfaces from the
SiR-DNA and Dextran-Dy481XL channels, respectively (Cai et al., 2017)"; "3D segmentations of the Dextran-DY481XL and
SiR-DNA channels defined binary masks for the cell and chromatin/nuclear regions"): channel "NUC", the chromatin
(values 1 and 2 once there are two masses), and channel "CELL", the cell. Only these masks are used for the meshes
and the measurements; check_raw.py lays them over the fluorescence images of seven time points as a check.

The cell. Experiment 160515_SMC4gfpz82z68_MitoSys1, cell0004_R0018: chosen, after looking at the last time point of
ten cells drawn at random and at the whole series of this one, because its division axis lies almost in the image
plane (so the coarse z direction is not the one along which things happen) and the whole cell stays in the field.

Time points (chosen from the measurements below, not by eye alone; see measurements.json "chosen"):
  t0  T01   0.0 min  prophase: the mask is still the whole nucleus (1,425 um3); the cell is spread on the glass
  t1  T06   7.5 min  prometaphase: the mask has shrunk to the chromosomes (893 um3), a ragged lump; the cell is round
  t2  T14  19.5 min  metaphase: the thinnest plate of the series, with its flat faces exactly upright
  t3  T20  28.5 min  anaphase: the first time point with two separate masses; no furrow yet
  t4  T24  34.5 min  telophase with cytokinesis: the masses are small and dense; the furrow is deep
  t5  T40  58.5 min  two daughter cells, re-spread, with nuclei of 732 and 726 um3; one outline (see doubts)

What is done to each mesh.
  1. The mask is padded, specks under 5 um3 are dropped, and it is blurred with a Gaussian (chromatin: sigma 0.3 um
     in x and y, 0.75 um in z; cell: 0.5 um and 0.75 um) to take away the voxel steps, which are 0.75 um high in z;
     the blurred field is then resampled (cubic) to slices 0.25 um apart, so that the surface has no terraces.
  2. Cell only: everything above the level of the middle of the chromatin at that time point is taken away BEFORE
     meshing (the blurred field is limited by a ramp that crosses the level 0.5 at the cut), so the cut is a flat face.
  3. Marching cubes at 0.5; thinned with fast_simplification. For the cell the flat face is taken off first, the wall
     is thinned, and the face is made again by filling the wall's rim with triangles. The face goes into a node of
     its own, cellcut_tN: cell_tN (the wall, an open bowl) and cellcut_tN (its lid) together are one closed surface.
  4. Axes: scene x = stack x, scene y = minus stack y (the image row), scene z = stack z (away from the glass, toward
     the viewer); then ONE turn about z for all time points, so that the mean division axis of T20-T24 is upright;
     then each time point is shifted along x by a multiple of 26 um. No time point is turned, scaled or re-centred on
     its own: the small drift of the cell between time points is kept.
  Nodes: chromatin_t0..t5, cell_t0..t5, cellcut_t0..t5; 99,840 triangles. Unit: micrometres. y is the division axis.

Doubts. See SOURCES.json. The chief ones: the chromatin mask is one lump because the microscope cannot separate
chromosomes (and it is larger than the chromosomes themselves: blur is included); the cell outline is the border of
the space the dextran reaches, so it cannot show a membrane between two daughter cells lying against each other, and
it is smooth; the masks are automatic (the pipeline paper, Cai et al. 2018, says they were looked over and some cells run again with other settings; no source says any was redrawn by hand); at 27.0 min the images already show two sets
of chromosomes while the mask is still one piece; the top of the cell mask ends flat a little below the true top;
whether the stack is a mirror image of the cell is not recorded (for a cell this does not matter).
"""
import hashlib, json, os, sys
import numpy as np
from scipy import ndimage as ndi
from skimage import measure
import fast_simplification
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mitolib as M                                    # noqa: E402

CELL = 'MitoSys/160515_SMC4gfpz82z68_MitoSys1/cell0004_R0018'
CHOSEN = [1, 6, 14, 20, 24, 40]                        # time points (1-based file numbers)
STAGE = ['prophase', 'prometaphase', 'metaphase', 'anaphase', 'telophase and cytokinesis', 'two daughter cells']
SLOT = 26.0                                            # um between neighbouring time points along x
SIG_CHR, SIG_CELL = (0.75, 0.3, 0.3), (0.75, 0.5, 0.5)  # Gaussian blur, um, (z, y, x)
ZUP = 3                                                # the blurred field is resampled to slices 0.25 um apart (cubic) before meshing
TRIS_CHR, TRIS_CELL = 9000, 7500                       # triangles per time point after thinning
SPECK = 5.0                                            # um3: smaller pieces of a mask are dropped
PAD = 5


def field(mask, vox, sigma):
    """A mask -> a smooth field on a grid three times finer in z. Returns the field, its voxel size, the volume of specks dropped."""
    lab, n = ndi.label(mask); dropped = 0.0
    if n > 1:
        size = ndi.sum(mask, lab, range(1, n + 1)) * vox.prod()
        for i, s in enumerate(size):
            if s < SPECK: mask = mask & (lab != i + 1); dropped += float(s)
    f = ndi.gaussian_filter(np.pad(mask.astype(np.float32), PAD), [s / v for s, v in zip(sigma, vox)])
    return ndi.zoom(f, (ZUP, 1, 1), order=3, mode='nearest', grid_mode=True), vox / np.array([ZUP, 1, 1]), dropped


def thin(v, t, tris):
    if len(t) <= tris: return v, t
    v, t = fast_simplification.simplify(v.astype(np.float32), t.astype(np.uint32), target_count=tris); return v.astype(np.float64), t.astype(np.int64)


def mesh(f, voxf, vox):
    """Marching cubes of a field at 0.5 -> vertices in stack micrometres (x, y, z) and triangles, not thinned."""
    v, t, _, _ = measure.marching_cubes(f, 0.5, spacing=tuple(voxf))
    v = v + 0.5 * voxf - PAD * vox                     # voxel i of the stack has its centre at (i + 0.5) * size
    return v[:, ::-1].astype(np.float64), t.astype(np.int64)


def compact(v, t):
    used = np.unique(t); m = -np.ones(len(v), int); m[used] = np.arange(len(used)); return v[used], m[t]


def loops(t):
    """The open edges of a surface, chained into closed loops of vertex numbers (each in the direction of its triangles)."""
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); have = set(map(tuple, e)); nxt = {a: b for a, b in e if (b, a) not in have}
    out = []
    while nxt:
        a0, b = next(iter(nxt.items())); loop = [a0]; del nxt[a0]
        while b != a0: loop.append(b); b = nxt.pop(b)
        out.append(loop)
    return out


def earclip(p):
    """Triangles filling a simple polygon given as points (n, 2) in anticlockwise order: ear clipping."""
    cr = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    idx = list(range(len(p))); out = []
    while len(idx) > 3:
        n = len(idx); done = False
        for k in range(n):
            i, j, l = idx[k - 1], idx[k], idx[(k + 1) % n]; a, b, c = p[i], p[j], p[l]
            if cr(a, b, c) <= 1e-12: continue
            rest = np.array([m for m in idx if m not in (i, j, l)]); q = p[rest]
            inside = (cr(a, b, q.T) >= 0) & (cr(b, c, q.T) >= 0) & (cr(c, a, q.T) >= 0)
            if inside.any(): continue
            out.append((i, j, l)); idx.pop(k); done = True; break
        if not done: out.append((idx[-1], idx[0], idx[1])); idx.pop(0)      # a degenerate corner: clip it anyway
    out.append(tuple(idx)); return np.array(out)


def volume(v, t):
    a, b, c = v[t[:, 0]], v[t[:, 1]], v[t[:, 2]]; return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6)


def measure_all(folder):
    """Every time point measured from the masks as they are (no blur). Returns the table and the header."""
    rows = []; hd = None
    for t in range(1, 41):
        nuc, cell, h = M.load(folder, t); vox = h['vox']; vv = float(vox.prod()); hd = hd or h
        assert np.allclose(vox, hd['vox']) and h['dt'] == hd['dt']
        pc = M.coords(cell > 0, vox); pn = M.coords(nuc > 0, vox)
        L, Wd, ang = M.feret_xy(cell > 0, vox)
        area = cell.sum((1, 2)) * vox[1] * vox[2]; zz = np.where(area > 20)[0]; zc = np.where(area > 0)[0]
        V = len(pc) * vv; c, ax, sd = M.pca(pn)
        r = dict(file=f'T{t:04d}', minutes=(t - 1) * h['dt'] / 60,
                 cell=dict(volume_um3=V, equal_sphere_diameter_um=(6 * V / np.pi) ** (1 / 3), longest_seen_from_above_um=L, across_that_um=Wd,
                           height_um=(zz.max() - zz.min() + 1) * vox[0], lowest_slice=int(zc.min()), top_ends_flat_um2=float(area[zz.max()]), voxels_in_last_slice=int(cell[-1].sum()),
                           centre_um=[float(x) for x in pc.mean(0)], pieces=int(ndi.label(cell > 0)[1])),
                 chromatin=dict(volume_um3=len(pn) * vv, masses=int(nuc.max()), centre_um=[float(x) for x in c],
                                height_of_centre_above_lowest_cell_slice_um=float(c[2] - zc.min() * vox[0]),
                                sd_um=[float(x) for x in sd], span95_um=[M.span(pn, c, a)[1] for a in ax], span_full_um=[M.span(pn, c, a)[0] for a in ax],
                                thin_axis=[float(x) for x in ax[2]], thin_axis_out_of_image_plane_deg=float(np.degrees(np.arcsin(abs(ax[2][2]))))))
        if nuc.max() == 2:
            p1, p2 = M.coords(nuc == 1, vox), M.coords(nuc == 2, vox); c1, c2 = p1.mean(0), p2.mean(0); d = c2 - c1; dist = float(np.linalg.norm(d)); u = d / dist * np.sign(d[1])
            r['chromatin'].update(each_um3=[len(p1) * vv, len(p2) * vv], centre_to_centre_um=dist, axis=[float(x) for x in u],
                                  axis_in_plane_deg=float(np.degrees(np.arctan2(u[1], u[0]))), axis_out_of_plane_deg=float(np.degrees(np.arcsin(abs(u[2])))),
                                  each_span95_um=[[M.span(p, p.mean(0), a)[1] for a in M.pca(p)[1]] for p in (p1, p2)])
            cc = pc.mean(0); pos, ar = M.profile(pc, cc, u, vv); s1, s2 = sorted([(c1 - cc) @ u, (c2 - cc) @ u]); mid = (pos > s1) & (pos < s2)
            k = np.where(mid)[0][np.argmin(ar[mid])]; lobes = [float(ar[pos <= s1 + 1].max()), float(ar[pos >= s2 - 1].max())]
            side = (pc - cc) @ u < pos[k]
            r['cell'].update(neck_um2=float(ar[k]), lobes_um2=lobes, neck_over_smaller_lobe=float(ar[k] / min(lobes)), neck_equal_circle_diameter_um=float(np.sqrt(4 * ar[k] / np.pi)),
                             halves_um3=[float(side.sum() * vv), float((~side).sum() * vv)])
        rows.append(r)
    # round the start of anaphase: the extent of all the chromatin along the division axis of the first time point with two masses
    first = next(r for r in rows if r['chromatin']['masses'] == 2); u = np.array(first['chromatin']['axis']); k = rows.index(first)
    for r in rows[k - 4:k + 3]:
        nuc, _, h = M.load(folder, int(r['file'][1:])); pn = M.coords(nuc > 0, h['vox']); r['chromatin']['extent_along_first_division_axis_um'] = M.span(pn, pn.mean(0), u)[1]
    return rows, hd


def derive(rows, hd):
    """The numbers the scene quotes, each from the table."""
    R = {r['file']: r for r in rows}; mn = lambda t: R[f'T{t:04d}']['minutes']
    pre = [r for r in rows if r['chromatin']['masses'] == 1]
    two = [r for r in rows if r['chromatin']['masses'] == 2]; first_two = two[0]
    # anaphase is under way at the last one-piece time point if the mass has thickened again: find the last thin plate
    thin = np.array([r['chromatin']['sd_um'][2] for r in pre]); k_min = int(np.argmin(thin)); floor = thin[k_min]
    plate = [r for r in pre if r['chromatin']['sd_um'][2] <= 1.15 * floor]            # "a plate": within 15 % of the thinnest
    assert all(b['minutes'] - a['minutes'] == hd['dt'] / 60 for a, b in zip(plate, plate[1:])), 'the plate time points are not consecutive'
    widened = [r for r in pre if r['minutes'] > plate[-1]['minutes']]                 # one piece still, but thick again
    furrow = next(r for r in two if r['cell']['neck_over_smaller_lobe'] < 0.8); deep = next(r for r in two if r['cell']['neck_over_smaller_lobe'] < 0.5)
    met = lambda key: [r['chromatin'][key] for r in plate]
    sp = np.array([r['chromatin']['span95_um'] for r in plate])
    # separation along the axis of the first two-mass time point: extent of all chromatin along it, for every time point
    out = dict(
        voxel_um=dict(x=float(hd['vox'][2]), y=float(hd['vox'][1]), z=float(hd['vox'][0]), source='OME header of every mask TIFF (PhysicalSizeX/Y/Z)'),
        time_step_s=hd['dt'], stack=dict(slices=hd['size'][0], rows=hd['size'][1], columns=hd['size'][2], field_um=float(hd['size'][2] * hd['vox'][2]), depth_um=float(hd['size'][0] * hd['vox'][0])),
        time_points=len(rows), last_minutes=rows[-1]['minutes'],
        cell_volume_um3=dict(min=min(r['cell']['volume_um3'] for r in rows), max=max(r['cell']['volume_um3'] for r in rows), mean=float(np.mean([r['cell']['volume_um3'] for r in rows]))),
        rounding=dict(
            start=dict(minutes=0.0, long_um=R['T0001']['cell']['longest_seen_from_above_um'], across_um=R['T0001']['cell']['across_that_um'], high_um=R['T0001']['cell']['height_um']),
            first_round=next(dict(file=r['file'], minutes=r['minutes'], long_um=r['cell']['longest_seen_from_above_um'], across_um=r['cell']['across_that_um']) for r in rows if r['cell']['longest_seen_from_above_um'] / r['cell']['across_that_um'] < 1.15),
            in_metaphase=dict(long_um=float(np.mean([r['cell']['longest_seen_from_above_um'] for r in plate])), across_um=float(np.mean([r['cell']['across_that_um'] for r in plate])), high_at_least_um=float(np.mean([r['cell']['height_um'] for r in plate])),
                              equal_sphere_diameter_um=float(np.mean([r['cell']['equal_sphere_diameter_um'] for r in plate])), note='the mask ends flat at its top (see top_ends_flat_um2), so the height is a lower bound'),
            end=dict(minutes=rows[-1]['minutes'], long_um=rows[-1]['cell']['longest_seen_from_above_um'], across_um=rows[-1]['cell']['across_that_um'], high_um=rows[-1]['cell']['height_um'])),
        chromatin_volume_um3=dict(first=rows[0]['chromatin']['volume_um3'], largest_before_plate=max(r['chromatin']['volume_um3'] for r in pre[:8]),
                                  plate_mean=float(np.mean(met('volume_um3'))), smallest_two=min(r['chromatin']['volume_um3'] for r in two), smallest_two_at=min(two, key=lambda r: r['chromatin']['volume_um3'])['minutes'],
                                  smallest_two_each=min(two, key=lambda r: r['chromatin']['volume_um3'])['chromatin']['each_um3'], last=rows[-1]['chromatin']['volume_um3'], last_each=rows[-1]['chromatin']['each_um3'],
                                  note='the volume of the marked region, which includes the blur of the microscope and the gaps between chromosomes: larger than the chromosomes themselves'),
        plate=dict(criterion='one mass whose spread along its thin axis is within 15 % of the smallest of the series', files=[r['file'] for r in plate], first_minutes=plate[0]['minutes'], last_minutes=plate[-1]['minutes'],
                   wide_um=[float(sp[:, 0].min()), float(sp[:, 0].max())], other_width_um=[float(sp[:, 1].min()), float(sp[:, 1].max())], thick_um=[float(sp[:, 2].min()), float(sp[:, 2].max())],
                   wide_mean_um=float(sp[:, 0].mean()), other_width_mean_um=float(sp[:, 1].mean()), thick_mean_um=float(sp[:, 2].mean()),
                   tilt_of_normal_out_of_image_plane_deg=[float(min(met('thin_axis_out_of_image_plane_deg'))), float(max(met('thin_axis_out_of_image_plane_deg')))],
                   note='widths and thickness are the extent holding the middle 95 % of the marked voxels along the three principal axes; the second width lies mostly along z, where a voxel is 0.75 um'),
        anaphase=dict(last_plate_minutes=plate[-1]['minutes'], one_piece_but_thick_again=[dict(file=r['file'], minutes=r['minutes'], thick_um=r['chromatin']['span95_um'][2], volume_um3=r['chromatin']['volume_um3']) for r in widened],
                      first_two_masses_minutes=first_two['minutes'],
                      extent_along_division_axis_um={r['file']: r['chromatin']['extent_along_first_division_axis_um'] for r in rows if 'extent_along_first_division_axis_um' in r['chromatin']},
                      centre_to_centre_um={r['file']: r['chromatin']['centre_to_centre_um'] for r in two},
                      speed_um_per_min=dict(first=dict(from_minutes=plate[-1]['minutes'], to_minutes=first_two['minutes'], value=first_two['chromatin']['centre_to_centre_um'] / (first_two['minutes'] - plate[-1]['minutes']),
                                                       note='from one plate (distance 0) to the first time point with two masses; both masses together, so each moves at half of it'),
                                            then=[dict(from_minutes=a['minutes'], to_minutes=b['minutes'], value=(b['chromatin']['centre_to_centre_um'] - a['chromatin']['centre_to_centre_um']) / (b['minutes'] - a['minutes'])) for a, b in zip(two[:6], two[1:7])])),
        furrow=dict(criterion='the smallest cross-section of the cell between the two masses, as a share of the larger cross-sections beside it (slabs 0.5 um thick across the division axis); "visible" under 0.8, "deep" under 0.5',
                    share={r['file']: r['cell']['neck_over_smaller_lobe'] for r in two[:8]}, first_visible_minutes=furrow['minutes'], deep_minutes=deep['minutes'],
                    neck_um2={r['file']: r['cell']['neck_um2'] for r in two}, narrowest_neck_um2=min(r['cell']['neck_um2'] for r in two), narrowest_neck_equal_circle_um=min(r['cell']['neck_equal_circle_diameter_um'] for r in two),
                    last_neck_um2=two[-1]['cell']['neck_um2'], last_neck_equal_circle_um=two[-1]['cell']['neck_equal_circle_diameter_um'], cell_pieces_at_end=rows[-1]['cell']['pieces']),
        daughters=dict(minutes=rows[-1]['minutes'], halves_um3=rows[-1]['cell']['halves_um3'], halves_equal_sphere_um=[float((6 * v / np.pi) ** (1 / 3)) for v in rows[-1]['cell']['halves_um3']],
                       nuclei_um3=rows[-1]['chromatin']['each_um3'], nuclei_span95_um=rows[-1]['chromatin']['each_span95_um'], centres_apart_um=rows[-1]['chromatin']['centre_to_centre_um'],
                       note='the cell mask is one piece: it is divided here at its narrowest cross-section between the two nuclei'),
    )
    a = out['anaphase']; out['timing_minutes'] = dict(prophase_start=0.0, plate_first=plate[0]['minutes'], plate_last=plate[-1]['minutes'], separation_first_seen=(widened[0]['minutes'] if widened else first_two['minutes']),
                                                     two_masses_first=first_two['minutes'], furrow_first_visible=furrow['minutes'], furrow_deep=deep['minutes'], last=rows[-1]['minutes'],
                                                     plate_to_separation=(widened[0]['minutes'] if widened else first_two['minutes']) - plate[0]['minutes'],
                                                     separation_to_furrow=furrow['minutes'] - (widened[0]['minutes'] if widened else first_two['minutes']),
                                                     note='every time is known only to the 1.5 min between stacks')
    return out


def main(work):
    folder = os.path.join(work, 'dl', 'mask')
    rows, hd = measure_all(folder); vox = hd['vox']; D = derive(rows, hd)
    R = {r['file']: r for r in rows}
    # one turn about the optical axis for everything: the mean division axis of T20..T24 becomes scene +y
    ang = float(np.mean([R[f'T{t:04d}']['chromatin']['axis_in_plane_deg'] for t in range(20, 25)]))   # in the stack (y down)
    # scene before the turn: (x, -y, z); the axis there is at -ang from x; turn it to +90 or -90, whichever is nearer
    turn = np.radians(-90 + ang); cs, sn = np.cos(turn), np.sin(turn); rot = np.array([[cs, -sn, 0], [sn, cs, 0], [0, 0, 1]])
    x0, y0 = [float(np.mean([r['cell']['centre_um'][i] for r in rows])) for i in (0, 1)]
    zb = min(R[f'T{t:04d}']['cell']['lowest_slice'] for t in CHOSEN) * vox[0]
    ztop = 0.0
    for t in CHOSEN: nuc, _, _ = M.load(folder, t); ztop = max(ztop, (np.where((nuc > 0).any((1, 2)))[0].max() + 1) * vox[0])
    z0 = float(round((zb + ztop) / 2, 2))
    place = lambda v, k: (np.stack([v[:, 0] - x0, -(v[:, 1] - y0), v[:, 2] - z0], 1) @ rot.T + np.array([(k - (len(CHOSEN) - 1) / 2) * SLOT, 0, 0]))
    meshes, table, chosen = {}, [], []
    for k, t in enumerate(CHOSEN):
        nuc, cell, h = M.load(folder, t); r = R[f'T{t:04d}']; cut = float(round(r['chromatin']['centre_um'][2], 2))
        # chromatin
        f, voxf, dropped = field(nuc > 0, vox, SIG_CHR); v, tr = mesh(f, voxf, vox); n0 = len(tr); v, tr = thin(v, tr, TRIS_CHR); v = place(v, k)
        if volume(v, tr) < 0: tr = tr[:, ::-1]
        meshes[f'chromatin_t{k}'] = (v, tr)
        table.append(dict(node=f'chromatin_t{k}', what=f'chromatin mass(es) at {r["minutes"]:.1f} min ({STAGE[k]})', derived=f'mask channel NUC > 0 of {r["file"]}.tif, blur {SIG_CHR[1]} um (xy) / {SIG_CHR[0]} um (z), marching cubes 0.5',
                          triangles=int(len(tr)), triangles_before_thinning=int(n0), mask_volume_um3=r['chromatin']['volume_um3'], mesh_volume_um3=volume(v, tr), specks_dropped_um3=dropped))
        # cell, cut open above the middle of the chromatin; the flat face in a node of its own
        f, voxf, dropped = field(cell > 0, vox, SIG_CELL)
        whole = abs(volume(*mesh(f, voxf, vox)))
        zc = (np.arange(f.shape[0]) + 0.5) * voxf[0] - PAD * vox[0]; ramp = np.clip(0.5 + (cut - zc) / voxf[0] * 0.5, 0, 1).astype(np.float32)
        v, tr = mesh(np.minimum(f, ramp[:, None, None]), voxf, vox); n0 = len(tr); closed = abs(volume(v, tr))
        flat = np.abs(v[:, 2] - cut) < 1e-4; cap0 = flat[tr].all(1)                       # the triangles lying in the cut plane
        a, b, c = v[tr[cap0, 0]], v[tr[cap0, 1]], v[tr[cap0, 2]]; area0 = float(0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1).sum())
        wv, wt = thin(*compact(v, tr[~cap0]), TRIS_CELL); wv = place(wv, k)
        if volume(np.concatenate([wv, [[wv[:, 0].mean(), wv[:, 1].mean(), cut - z0]]]), wt) < 0: wt = wt[:, ::-1]      # outward: an open bowl with its mouth at +z
        cv, ct = [], []
        for lp in loops(wt):
            wv[lp, 2] = cut - z0; q = wv[lp][:, :2]; ar = 0.5 * float(np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]))
            assert ar < 0, 'a hole in the cut face: not handled'                              # the wall's rim runs clockwise seen from +z
            ct.append(earclip(q[::-1]) + sum(len(x) for x in cv)); cv.append(wv[lp][::-1])
        cv, ct = np.concatenate(cv), np.concatenate(ct)
        a, b, c = cv[ct[:, 0]], cv[ct[:, 1]], cv[ct[:, 2]]; nrm = np.cross(b - a, c - a); assert (nrm[:, 2] > -1e-9).all()
        meshes[f'cell_t{k}'] = (wv, wt); meshes[f'cellcut_t{k}'] = (cv, ct)
        both = volume(np.concatenate([wv, cv]), np.concatenate([wt, ct + len(wv)]))
        table.append(dict(node=f'cell_t{k}', what=f'cell outline at {r["minutes"]:.1f} min, the part below the cut', derived=f'mask channel CELL of {r["file"]}.tif, blur {SIG_CELL[1]} um (xy) / {SIG_CELL[0]} um (z), cut at stack z = {cut} um, marching cubes 0.5',
                          triangles=int(len(wt)), triangles_before_thinning=int(n0), mask_volume_um3=r['cell']['volume_um3'], whole_mesh_volume_um3=whole, cut_mesh_volume_before_thinning_um3=closed, cut_mesh_volume_um3=both, specks_dropped_um3=dropped))
        table.append(dict(node=f'cellcut_t{k}', what='the flat face that closes cell_t%d at the cut: a cut, not anatomy' % k, derived='the rim of the thinned cell surface in the cut plane, filled with triangles (ear clipping)',
                          triangles=int(len(ct)), area_um2=float(0.5 * np.linalg.norm(nrm, axis=1).sum()), area_before_thinning_um2=area0, rim_loops=len(loops(wt))))
        ext = lambda m: [float(m[0][:, i].min()) for i in range(3)] + [float(m[0][:, i].max()) for i in range(3)]
        chosen.append(dict(node_suffix=f't{k}', file=r['file'], minutes=r['minutes'], stage=STAGE[k], shift_x_um=(k - (len(CHOSEN) - 1) / 2) * SLOT,
                           cut_above_glass_um=cut - zb, cut_stack_z_um=cut, cut_scene_z_um=cut - z0, cell_box_um=ext(meshes[f'cell_t{k}']), chromatin_box_um=ext(meshes[f'chromatin_t{k}']),
                           cell=r['cell'], chromatin=r['chromatin']))
    gaps = [chosen[i + 1]['cell_box_um'][0] - chosen[i]['cell_box_um'][3] for i in range(len(chosen) - 1)]
    allv = np.concatenate([m[0] for m in meshes.values()])
    pl = np.array(R[f'T{CHOSEN[2]:04d}']['chromatin']['thin_axis']); pl_ang = float(np.degrees(np.arctan2(pl[1], pl[0])) % 180)
    off = abs((pl_ang - ang + 90) % 180 - 90)
    layout = dict(unit='micrometres', slot_um=SLOT, plate_normal_in_stack_deg=pl_ang, plate_normal_off_division_axis_deg=float(off), turn_about_optical_axis_deg=float(np.degrees(turn)), division_axis_in_stack_deg=ang, origin_in_stack_um=[x0, y0, z0], glass_at_scene_z_um=zb - z0,
                  gaps_between_neighbours_um=gaps, box_um=[float(x) for x in allv.min(0)] + [float(x) for x in allv.max(0)], axes='x: along the row of time points; y: the division axis (after the turn); z: the optical axis, away from the glass, toward the viewer')
    sha = {}
    for t in CHOSEN: sha[f'T{t:04d}.tif'] = hashlib.sha1(open(os.path.join(folder, f'T{t:04d}.tif'), 'rb').read()).hexdigest()
    total = sum(len(m[1]) for m in meshes.values())
    out = dict(about='Every number quoted by web/src/micro/mitosisreal.ts, measured by pipeline/scans/mitosis/build.py from the masks of IDR idr0052, cell ' + CELL + '. Lengths in micrometres, times in minutes from the first stack. "derived" holds the figures the scene quotes; "per_time_point" the table they come from.',
               cell=CELL, derived=D, layout=layout, chosen=chosen, meshes=table, triangles=total, sha1_of_chosen_masks=sha, per_time_point=rows)
    json.dump(out, open(os.path.join(work, 'measurements.json'), 'w'), indent=1)
    sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules' if not os.path.isdir(os.path.join(HERE, '..', '..', 'molecules')) else os.path.join(HERE, '..', '..', 'molecules'))
    from common import save
    save(os.path.join(work, 'micro-mitosisreal.glb'), {k: (v.astype(np.float32), f.astype(np.uint32)) for k, (v, f) in meshes.items()})
    np.savez(os.path.join(work, 'meshes.npz'), **{k + '_v': v for k, (v, f) in meshes.items()}, **{k + '_f': f for k, (v, f) in meshes.items()})
    for row in table: print('  %-14s %6d triangles  %s' % (row['node'], row['triangles'], {k: round(v, 1) for k, v in row.items() if k.endswith('um3') or k.endswith('um2')}))
    print('total', total, 'triangles; gaps between neighbours (um):', [round(g, 1) for g in gaps], '; box', [round(x, 1) for x in layout['box_um']], '; turn', round(layout['turn_about_optical_axis_deg'], 1))
    return out


if __name__ == '__main__':
    main(sys.argv[1])
