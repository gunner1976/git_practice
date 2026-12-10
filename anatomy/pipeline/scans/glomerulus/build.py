"""micro-glomerulus.glb: a piece of a real glomerulus (mouse kidney), from volume electron microscopy.

DATA    OpenOrganelle `jrc_mus-kidney-glomerulus-2` (HHMI Janelia, CellMap project): "Near-isotropic, reconstructed
        volume electron microscopy (FIB-SEM) of mouse kidney glomerulus". Kidney of a wild-type C57BL/6 mouse, 3 months
        old, fixed by perfusion, stained with reduced osmium, embedded in Epon and imaged by focused-ion-beam scanning
        electron microscopy with voxels of 4 x 4 x 4 nm. The imaged block is a leaning prism about 15 x 15 um in
        section and 26.5 um long (the record gives its box: 18.98 x 24.61 x 26.54 um).
        Licence CC BY 4.0, stated on the record itself: https://doi.org/10.25378/janelia.24164004 (figshare: "CC BY
        4.0"; DataCite: "Creative Commons Attribution 4.0 International").
        Read from the public bucket s3://janelia-cosem-datasets/jrc_mus-kidney-glomerulus-2/ (anonymous HTTPS):
          .../jrc_mus-kidney-glomerulus-2.zarr/recon-1/em/fibsem-uint8/s3   the grey volume at 32 nm, all of it
          .../em/fibsem-uint8/s2                                             16 nm, only the window of full detail
          .../em/fibsem-uint8/s1                                             8 nm, only a box inside that window (measuring)
          .../labels/groundtruth/crop421/nuc/s0                             nuclei drawn by annotators, 16 nm
        The data set has NO segmentation of the glomerulus: the only labels are one ground-truth crop of the CellMap
        segmentation challenge (crop 421), which in this tissue marks nothing but two nuclei.

WHAT IS DONE (nothing is modelled; every surface is a threshold of the grey volume or the annotators' label)
      * Tissue against empty space, by ONE brightness threshold (seg.py). The kidney was perfused, so capillary
        lumens and urinary space are empty resin, uniformly bright; everything stained is darker. The grey volume
        (32 nm) is blurred by one voxel and cut at grey 128, the valley between the two peaks of its histogram.
        Specks, strands and blebs that float or dangle in a space are removed (seg.tissue_mask says exactly how);
        a thin piece that separates two different spaces is always kept. Enclosed holes under 2 cubic um are filled.
      * The empty space falls into separate connected rooms. The largest is the urinary space (it touches every
        podocyte); every other room is on the blood side of the basement membrane: capillary lumens (two large, three
        small) and a few narrow spaces in the stalk between them. Which room is which was read by us from the
        sections (lumens are lined by thin fenestrated endothelium; the urinary space is faced by foot processes).
      * The block is cut flat at data z = 21.8 um (through the middle of the one nucleus that annotators outlined
        completely) and the part beyond is left out, so that a podocyte's nucleus and a second capillary are seen in
        section. All other flat faces are the limits of what was imaged.
      * Surfaces: the tissue mask (less the nucleus) on a 64 nm grid, blurred by 1.5 voxels, marching cubes at 0.5,
        closed at the limits of the block, welded, thinned by quadric edge collapse. Its triangles are then sorted by
        what lies in front of them: urinary space -> `podocytes`; a blood-side room -> `capillary_lining`; outside
        the block -> `cut_faces`; the nucleus -> dropped (the nucleus has its own surface).
      * `foot_processes`: in one window on the front wall of the large capillary the urinary side is made again from
        the 16 nm level (same threshold; blur 0.7 voxel) and thinned much less, and the coarse triangles of that
        window are taken out. Elsewhere foot processes are blurred into ridges by the thinning.
      * `nucleus`: the annotators' label of nucleus 1 of crop 421, resampled to 32 nm, cut at the same plane.
      * Axes: scene x = data z (the long axis of the block; the large capillary runs along it), scene y (up) = data x,
        scene z (toward the viewer) = data y; a rotation, nothing mirrored; micrometres; origin at the middle of the
        box of the block shown. The urinary space faces the viewer; the end where the large capillary is cut across
        whole is on the left, the cut through the nucleus on the right.

MEASURED (measurements.json): volumes and shares, widths of the capillary lumens, the tissue between blood and urinary
        space, sizes of the nucleus, and in the window at 8 nm the shortest way through the wall and the width of
        foot-process profiles (footproc.py; with its limits).

    sh fetch.sh <work>                               downloads (kept as chunks under <work>/dl, about 0.5 GB)
    python3 -I -B build.py <work>/dl <out dir>       writes micro-glomerulus.glb and measurements.json (4 minutes, 5 GB of memory)
    python3 -I -B preview.py <out dir>/micro-glomerulus.glb <out dir>/preview.png
The GLB goes to web/public/assets/micro-glomerulus.glb; the scene is web/src/micro/glomerulus.ts.
Needs numpy, scipy, scikit-image, fast_simplification, zstandard (BSD / MIT licences).
"""
import sys, os, json, time
import numpy as np
from scipy import ndimage as ndi
from skimage import measure as skm
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', '..', 'molecules'))      # pipeline/molecules/common.py writes the GLB
import zarrs3, seg, meshutil as mu, footproc

DS = 'jrc_mus-kidney-glomerulus-2/jrc_mus-kidney-glomerulus-2.zarr/recon-1/'
EM = DS + 'em/fibsem-uint8/'
ZCUT = 680                                            # last 32 nm slice kept: the cut is at 32 * 680 + 14 + 16 nm = 21.79 um
WIN = np.array([[8, 168], [566, 704], [250, 430]])    # window of full detail on the 32 nm grid: z, y, x (first, one past last)
BOX8 = np.array([[40, 136], [572, 700], [290, 390]])  # the box inside it that is measured at 8 nm
TARGET = dict(tissue=90000, nucleus=2500, feet=52000)
V32 = 0.032 ** 3
um32 = lambda j: (32.0 * np.asarray(j) + 14.0) / 1000.0   # centre of 32 nm voxel j, in um


def log(*a): print(f'[{time.time() - T0:6.0f} s]', *a, flush=True)


def nucleus_on_32(dl, shape):
    """Annotators' nucleus 1 of crop 421 (16 nm; voxel i centred at 17190 + 16 i nm in z, 4022 + 16 i in y, 3222 + 16 i
    in x) on the 32 nm grid (voxel j spans 32 j - 2 .. 32 j + 30 nm): a 32 nm voxel is nucleus if half of it is."""
    nuc = zarrs3.read(dl, DS + 'labels/groundtruth/crop421/nuc/s0')
    info = {}
    for k in (1, 2):
        zz, yy, xx = np.nonzero(nuc == k)
        info[k] = dict(volume_um3=round(len(zz) * 0.016 ** 3, 1), box_um=[round((a.max() - a.min() + 1) * 0.016, 2) for a in (xx, yy, zz)],
                       touches_crop_face=bool(zz.min() == 0 or yy.min() == 0 or xx.min() == 0 or zz.max() == nuc.shape[0] - 1 or yy.max() == nuc.shape[1] - 1 or xx.max() == nuc.shape[2] - 1),
                       z_range_um=[round((17190 + 16 * int(zz.min()) - 8) / 1000, 2), round((17190 + 16 * int(zz.max()) + 8) / 1000, 2)])
    m = (nuc == 1).astype(np.float32); first = ((537, False), (125, True), (100, True)); org = []
    for ax, (j0, upper) in enumerate(first):
        if upper: m = np.concatenate([np.zeros_like(np.take(m, [0], ax)), m], ax)
        n = m.shape[ax] // 2 * 2; m = np.take(m, range(n), ax)
        sh = list(m.shape); sh[ax:ax + 1] = [n // 2, 2]; m = m.reshape(sh).mean(ax + 1); org.append(j0)
    out = np.zeros(shape, bool); n = [min(shape[a] - org[a], m.shape[a]) for a in range(3)]
    out[org[0]:org[0] + n[0], org[1]:org[1] + n[1], org[2]:org[2] + n[2]] = m[:n[0], :n[1], :n[2]] >= 0.5
    return out, info


def pool(m):
    s = [d // 2 * 2 for d in m.shape]; m = m[:s[0], :s[1], :s[2]]
    return m.reshape(s[0] // 2, 2, s[1] // 2, 2, s[2] // 2, 2).mean((1, 3, 5), dtype=np.float32)


def normals(v, t):
    n = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def main(dl, out):
    M = {}
    # ------------------------------------------------------------------ 1. tissue and spaces at 32 nm
    raw = zarrs3.read(dl, EM + 's3'); full_shape = raw.shape
    valid_per_slice = (raw > 0).reshape(raw.shape[0], -1).sum(1)
    M['imaged_block'] = dict(voxels_32nm=list(map(int, full_shape[::-1])), box_um=[round(s * 0.032, 2) for s in full_shape[::-1]],
                             field_um2_per_slice=round(float(valid_per_slice.mean()) * 0.032 ** 2, 1), field_side_um=round(float(np.sqrt(valid_per_slice.mean())) * 0.032, 1),
                             volume_um3=round(float(valid_per_slice.sum()) * V32))
    h = np.bincount(raw[raw > 0][::7], minlength=256)
    M['threshold'] = dict(grey=seg.THRESHOLD, tissue_peak=int(np.argmax(h[:seg.THRESHOLD])), resin_peak=int(seg.THRESHOLD + np.argmax(h[seg.THRESHOLD:])), valley=int(100 + np.argmin(np.convolve(h, np.ones(5) / 5, 'same')[100:140])))
    raw = raw[:ZCUT + 4]
    block, tis = seg.tissue_mask(raw); del raw
    block[ZCUT + 1:] = False; tis &= block
    sp, holes, _ = seg.spaces(block, tis, V32)
    lab = sp; lab[tis | holes] = 3; del tis, sp
    M['holes_filled_um3'] = round(float(holes.sum()) * V32, 1); del holes
    N3, ninfo = nucleus_on_32(dl, lab.shape)
    M['nucleus_label'] = dict(source='crop421/nuc, instance 1, drawn by annotators', voxels_outside_thresholded_tissue=int((N3 & (lab != 3) & (lab > 0)).sum()), instances=ninfo,
                              below_cut_um3=round(float((N3 & (lab == 3)).sum()) * V32, 1))
    lab[N3 & (lab > 0)] = 4; del N3
    log('labels', {int(k): int(c) for k, c in zip(*np.unique(lab, return_counts=True))})
    nb = float((lab > 0).sum())
    M['shown_block'] = dict(height_um=round((ZCUT + 1) * 0.032, 2), volume_um3=round(nb * V32), tissue_share=round(float((lab >= 3).sum()) / nb, 3), urinary_share=round(float((lab == 1).sum()) / nb, 3),
                            blood_side_share=round(float((lab == 2).sum()) / nb, 3), tissue_um3=round(float((lab >= 3).sum()) * V32), urinary_um3=round(float((lab == 1).sum()) * V32), blood_side_um3=round(float((lab == 2).sum()) * V32))

    # ------------------------------------------------------------------ 2. the rooms on the blood side
    rooms, n = ndi.label(lab == 2); sz = np.bincount(rooms.ravel()); sz[0] = 0; order = np.argsort(sz)[::-1][:n]
    outside = lab == 0; R = []
    for rank, k in enumerate(order[:8]):
        sl = ndi.find_objects((rooms == k).astype(np.uint8))[0]; m = rooms[sl] == k
        d = ndi.distance_transform_edt(np.pad(m[::2, ::2, ::2], 1))
        r = dict(volume_um3=round(float(sz[k]) * V32, 1), z_range_um=[round(sl[0].start * 0.032, 1), round(sl[0].stop * 0.032, 1)], widest_ball_um=round(float(d.max()) * 2 * 0.064, 2))
        if rank < 2:                                   # cross-sections (planes of constant z) in which the lumen lies wholly inside the block
            eq, mn, mj, zs = [], [], [], []
            for z in range(sl[0].start, sl[0].stop, 4):
                a = rooms[z] == k
                if a.sum() < 500: continue
                if (ndi.binary_dilation(a, iterations=3) & outside[z]).any(): continue
                p = skm.regionprops(a.astype(np.uint8))[0]
                eq.append(2 * np.sqrt(a.sum() / np.pi) * 0.032); mn.append(p.axis_minor_length * 0.032); mj.append(p.axis_major_length * 0.032); zs.append(z)
            if eq: r['whole_cross_sections'] = dict(count=len(eq), z_range_um=[round(min(zs) * 0.032, 1), round(max(zs) * 0.032, 1)], equal_circle_um=[round(float(np.percentile(eq, q)), 1) for q in (0, 50, 100)],
                                                    short_axis_um_median=round(float(np.median(mn)), 1), long_axis_um_median=round(float(np.median(mj)), 1))
        R.append(r)
    M['blood_side_rooms'] = dict(count_over_2um3=int((sz * V32 >= 2).sum()), largest=R)
    del rooms, outside
    # tissue between blood and urinary space: from each voxel of a blood-side room that touches tissue, the distance to the urinary space (64 nm grid)
    l64 = np.ascontiguousarray(lab[::2, ::2, ::2])
    du = ndi.distance_transform_edt(l64 != 1) * 0.064
    face = (l64 == 2) & ndi.binary_dilation(l64 >= 3)
    d = du[face]; M['blood_to_urinary_um'] = dict(note='from the lining of every blood-side room to the nearest urinary space, 64 nm grid, whole block shown', percentiles_5_25_50_75=[round(float(x), 2) for x in np.percentile(d, [5, 25, 50, 75])],
                                                    share_under_1um=round(float((d < 1.0).mean()), 2), share_under_2um=round(float((d < 2.0).mean()), 2))
    # a clear place in the urinary space, for the drawn scale bar
    # (seen from the front, i.e. from larger data y, with nothing but urinary space in front of it)
    hidden = np.flip(np.cumsum(np.flip(l64 >= 2, 1), 1), 1) > 0
    dc = ndi.distance_transform_edt(l64 == 1) * ~hidden; kz, ky, kx = np.unravel_index(np.argmax(dc), dc.shape)
    bar_data = (um32(2 * np.array([kx, ky, kz])), float(dc.max()) * 0.064); del hidden
    del du, dc, face
    log('measured rooms')

    # ------------------------------------------------------------------ 3. coarse surfaces (64 nm grid)
    blk = pool(lab > 0)
    def field(mask, sigma=1.5):
        f = ndi.gaussian_filter(pool(mask), sigma) / np.maximum(ndi.gaussian_filter(blk, sigma), 1e-3); f[blk < 0.5] = 0; return f
    org64 = 0.014 + 0.016
    ft = field(lab == 3)
    # the blur must not open a wall: no room of the blurred field may hold both urinary space and blood-side space
    cl, n = ndi.label((ft + field(lab == 4) < 0.5) & (blk >= 0.5)); s = [d // 2 * 2 for d in lab.shape]; lp = lab[:s[0]:2, :s[1]:2, :s[2]:2]
    a = np.zeros(n + 1, bool); a[np.unique(cl[lp == 1])] = True; b = np.zeros(n + 1, bool); b[np.unique(cl[lp == 2])] = True; a[0] = b[0] = False
    M['coarse_surface'] = dict(grid_nm=64, blur_voxels=1.5, rooms_joining_blood_and_urine=int((a & b).sum())); del cl
    assert not (a & b).any(), 'the blur opened a capillary wall'
    tv, tt = mu.surface(ft.transpose(2, 1, 0), (0.064,) * 3, (org64,) * 3); del ft
    tv, tt = mu.weld(tv, tt, 1e-4); n0 = len(tt); tv, tt = mu.decimate(tv, tt, TARGET['tissue'], 1e-4); log('tissue', n0, '->', len(tt))
    nv, nt = mu.surface(field(lab == 4).transpose(2, 1, 0), (0.064,) * 3, (org64,) * 3)
    nv, nt = mu.weld(nv, nt, 1e-4); nv, nt = mu.decimate(nv, nt, TARGET['nucleus'], 1e-4)
    idx = ndi.distance_transform_edt(l64 == 3, return_distances=False, return_indices=True)
    p = tv[tt].mean(1) + normals(tv, tt) * 0.05
    q = np.round((p - 0.014) / 0.064).astype(int); lim = np.array(l64.shape)[::-1]
    inb = (q >= 0).all(1) & (q < lim).all(1); q = np.clip(q, 0, lim - 1)
    near = idx[:, q[:, 2], q[:, 1], q[:, 0]]; cls = np.where(inb, l64[near[0], near[1], near[2]], 0); del idx
    # the window: coarse triangles of the urinary side that lie wholly inside it (less 50 nm) make way for the fine ones
    wlo = (32.0 * WIN[:, 0] - 2) / 1000 + 0.05; whi = (32.0 * WIN[:, 1] - 2) / 1000 - 0.05         # z, y, x in um
    vin = ((tv[:, ::-1] > wlo) & (tv[:, ::-1] < whi)).all(1); inwin = vin[tt].all(1) & (cls == 1)

    # ------------------------------------------------------------------ 4. the window of full detail (16 nm)
    m = 12; lo = np.maximum(WIN[:, 0] - m, 0); hi = WIN[:, 1] + m
    lc = lab[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]
    up = lambda a, k: np.repeat(np.repeat(np.repeat(a, k, 0), k, 1), k, 2)
    raw16 = zarrs3.read(dl, EM + 's2', lo * 2, hi * 2); lc2 = up(lc, 2)
    g = ndi.gaussian_filter(raw16.astype(np.float32), 1.0)
    M['window'] = dict(size_um=[round(float(x), 2) for x in ((WIN[:, 1] - WIN[:, 0]) * 0.032)[::-1]], axes='data x, y, z', voxel_nm=16,
                       threshold_16nm_agrees_with_32nm=round(float(((g <= seg.THRESHOLD) == (lc2 >= 3))[lc2 > 0].mean()), 3))
    t16 = (g <= seg.THRESHOLD) & (raw16 > 0) & ndi.binary_dilation(lc2 >= 3, iterations=3); del g, raw16
    f = ndi.gaussian_filter(t16.astype(np.float32), 0.7); del t16
    m2 = (WIN[:, 0] - lo) * 2; n2 = (WIN[:, 1] - WIN[:, 0]) * 2
    f = f[m2[0]:m2[0] + n2[0], m2[1]:m2[1] + n2[1], m2[2]:m2[2] + n2[2]]; lcw = lc2[m2[0]:m2[0] + n2[0], m2[1]:m2[1] + n2[1], m2[2]:m2[2] + n2[2]]
    org = (WIN[:, 0] * 2 * 16 + 6) / 1000.0
    fv, ft_ = mu.surface(f.transpose(2, 1, 0), (0.016,) * 3, org[::-1], cap=False); fv, ft_ = mu.weld(fv, ft_, 1e-5)
    idx = ndi.distance_transform_edt(lcw >= 3, return_distances=False, return_indices=True)
    q = np.round(((fv[ft_].mean(1) + normals(fv, ft_) * 0.03)[:, ::-1] - org) / 0.016).astype(int); q = np.clip(q, 0, np.array(lcw.shape) - 1)
    near = idx[:, q[:, 0], q[:, 1], q[:, 2]]; fc = lcw[near[0], near[1], near[2]]; del idx
    fv, ft_ = mu.weld(fv, ft_[fc == 1], 1e-5); fv, ft_ = mu.drop_small(fv, ft_, min_area=0.05)
    M['window'].update(urinary_side_area_um2=round(mu.area(fv, ft_), 1), triangles_before=int(len(ft_)))
    fv, ft_ = mu.decimate(fv, ft_, TARGET['feet'], 1e-5); log('window', M['window'])

    # ------------------------------------------------------------------ 5. the wall and the foot processes at 8 nm
    lc = np.array(lab[BOX8[0, 0]:BOX8[0, 1], BOX8[1, 0]:BOX8[1, 1], BOX8[2, 0]:BOX8[2, 1]]); lc4 = up(lc, 4)
    raw8 = zarrs3.read(dl, EM + 's1', BOX8[:, 0] * 4, BOX8[:, 1] * 4)
    g = ndi.gaussian_filter(raw8.astype(np.float32), 1.5); del raw8
    t8 = (g <= seg.THRESHOLD) & ndi.binary_dilation(lc4 >= 3, iterations=6); del g
    t8 |= ndi.binary_erosion(lc4 >= 3, iterations=8)
    cl, n = ndi.label(~t8)
    hl = np.zeros(n + 1, bool); hl[np.unique(cl[lc4 == 2])] = True; hu = np.zeros(n + 1, bool); hu[np.unique(cl[lc4 == 1])] = True; hl[0] = hu[0] = False
    lum = hl[cl] & ~hu[cl]; uri = hu[cl] & ~hl[cl]; del cl, lc4
    dlum = ndi.distance_transform_edt(~lum).astype(np.float32); dur = ndi.distance_transform_edt(~uri).astype(np.float32)
    d = dur[lum & ndi.binary_dilation(t8)] * 8
    F = dict(box_um=[round(float(x), 2) for x in ((BOX8[:, 1] - BOX8[:, 0]) * 0.032)[::-1]], voxel_nm=8, blur_nm=12, rooms_joining_blood_and_urine=int((hl & hu).sum()),
             lumen_to_urinary_nm=dict(note='from each voxel of the lumen that touches the wall to the nearest urinary space: endothelium, basement membrane and whatever closes the slit, together', percentiles_1_5_25_50_75=[int(round(float(x), -1)) for x in np.percentile(d, [1, 5, 25, 50, 75])]))
    prof, gaps, length = [], [], 0.0
    for d_nm in (450, 500, 550):
        for (L, tr, sr) in footproc.along(t8, dlum, dur, d_nm / 8, 1000 / 8, 8, (0, 2)):
            prof += [x * 8 for x in tr]; gaps += [x * 8 for x in sr]; length += L * 8
    prof = np.array(prof); gaps = np.array(gaps); sep = prof[(prof >= 100) & (prof <= 500)]
    F['foot_process_profiles'] = dict(note='lines 450, 500 and 550 nm outside the lumen, in planes of constant z and of constant x, every 64 nm; a profile is a run of tissue with urinary space at both ends',
                                      profiles=int(len(prof)), of_them_100_to_500nm=int(len(sep)), width_nm_quartiles_of_those=[int(round(float(x), -1)) for x in np.percentile(sep, [25, 50, 75])],
                                      wider_than_500nm=int((prof > 500).sum()), gap_nm_quartiles=[int(round(float(x), -1)) for x in np.percentile(gaps, [25, 50, 75])],
                                      histogram_100nm_bins_to_1000=np.histogram(prof, bins=np.arange(0, 1100, 100))[0].tolist())
    M['wall_at_8nm'] = F; del t8, dlum, dur, lum, uri; log('8 nm', F)

    # ------------------------------------------------------------------ 6. to the scene's axes, and out
    allv = tv; lo3, hi3 = allv.min(0), allv.max(0); c = (lo3 + hi3) / 2
    S = lambda v: np.stack([v[:, 2] - c[2], v[:, 0] - c[0], v[:, 1] - c[1]], 1).astype(np.float32)   # a rotation (determinant +1): nothing is mirrored
    def part(v, t):
        v, t = mu.weld(v, t, 1e-6); return S(v), t.astype(np.uint32)
    parts = {'podocytes': part(tv, tt[(cls == 1) & ~inwin]), 'foot_processes': part(fv, ft_), 'capillary_lining': part(tv, tt[cls == 2]),
             'cut_faces': part(tv, tt[cls == 0]), 'nucleus': part(nv, nt)}
    table = {}
    for k, (v, t) in parts.items():
        table[k] = dict(triangles=int(len(t)), area_um2=round(mu.area(v, t), 1), box_um=[round(float(x), 2) for x in (v.max(0) - v.min(0))])
        log(f'{k:18s} {len(t):7d} triangles, {table[k]["area_um2"]:8.1f} um2')
    M['meshes'] = table; M['triangles_total'] = int(sum(t['triangles'] for t in table.values()))
    M['dropped'] = dict(tissue_faces_against_the_nucleus=int((cls == 4).sum()), coarse_triangles_in_window=int(inwin.sum()))
    M['scene_box_um'] = [round(float(x), 2) for x in (hi3 - lo3)[[2, 0, 1]]]
    M['nucleus_shown'] = dict(box_um=table['nucleus']['box_um'], volume_um3=round(abs(mu.signed_volume(*parts['nucleus'])), 1))
    bc = S(bar_data[0][None])[0]; M['urinary_clear_place'] = dict(scene_xyz_um=[round(float(x), 2) for x in bc], clear_radius_um=round(bar_data[1], 2))
    M['window_scene'] = dict(centre_um=[round(float(x), 2) for x in (parts['foot_processes'][0].min(0) + parts['foot_processes'][0].max(0)) / 2], box_um=table['foot_processes']['box_um'])
    import common
    common.save(os.path.join(out, 'micro-glomerulus.glb'), parts)
    json.dump(M, open(os.path.join(out, 'measurements.json'), 'w'), indent=1)
    log('wrote', M['triangles_total'], 'triangles')


if __name__ == '__main__':
    T0 = time.time(); main(sys.argv[1], sys.argv[2])
