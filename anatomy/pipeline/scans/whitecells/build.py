"""micro-whitecells.glb: three real white cells at one scale, from three FIB-SEM volumes of OpenOrganelle.

THE DATA (HHMI Janelia Research Campus, COSEM / CellMap project; public bucket s3://janelia-cosem-datasets, read over
anonymous HTTPS; every data set high-pressure frozen, freeze-substituted, embedded in resin and imaged by focused-ion-beam
scanning electron microscopy):
  jrc_jurkat-1      Jurkat cells, clone E6-1 (ATCC TIB-152): a HUMAN T-lymphocyte leukaemia cell line. 4 x 4 x 3.44 nm voxels,
                    40 x 12 x 29 um, eleven cells in the block. Images https://doi.org/10.25378/janelia.13114259, automatic
                    segmentations https://doi.org/10.25378/janelia.13117697 (both CC BY 4.0).
  jrc_macrophage-2  a macrophage made in the dish from the HUMAN monocyte cell line THP-1 (ATCC TIB-202) with PMA.
                    4 x 4 x 3.36 nm voxels, 40 x 8 x 37 um. Images https://doi.org/10.25378/janelia.13114343, automatic
                    segmentations https://doi.org/10.25378/janelia.13117745 (both CC BY 4.0).
  jrc_ctl-id8-2     a cytotoxic T lymphocyte of an OT-I MOUSE (a primary cell, not a line) attacking an ID8 mouse ovarian
                    cancer cell, frozen moments after it released perforin and granzyme. 8 nm voxels, 50 x 9 x 62.9 um.
                    Images https://doi.org/10.6084/m9.figshare.14447541, segmentations by the company ariadne.ai
                    https://doi.org/10.6084/m9.figshare.19196318 (CC BY 4.0 on the DOI records at DataCite).
Cite: Xu C. S. et al., Nature 599, 147-151 (2021); Heinrich L. et al., Nature 599, 141-146 (2021); Ritter A. T. et al.,
Science 376, 377-382 (2022); and the data records above. SOURCES.json has the licence sentences and where each was read.

WHAT IS BUILT. One whole cell from each data set, laid side by side (moved and turned, never resized), seen from above
the coverslip the cells lay on: scene z is the height above the coverslip. For each cell:
  * the cell surface (plasma membrane) as a closed shell SHELL_NM thick, kept only below a plane at CUT of the cell's
    height above the coverslip, so that the inside can be seen (the cut is made in the volume: flat and closed);
  * the nucleus; the mitochondria; the Golgi apparatus; the endoplasmic reticulum of the two human cells (below the same
    plane only, since it would hide everything else); and, as each data set has them, endosomes, lysosomes, lipid
    droplets, lytic granules;
  * for the killer T cell, the part of the cancer cell within TARGET_PAD of it and below the same plane, as a solid
    (closed flat at the plane and at the faces of the window).

HOW. The Jurkat and THP-1 data sets have no whole-cell label: cells.py makes one from the networks' predictions for the
plasma membrane and for the space outside the cells (flood from the nucleus, 64 nm). The killer T cell's nucleus label
is its envelope only, with holes: the space it encloses is found by casting rays (cells.py). Membranes, nuclei and
mitochondria are meshed from the 64 nm level; the Golgi, endosomes, lysosomes and droplets from the 32 nm level, the
small ones one object at a time (only those at least SMALL_NM wide). The coarse levels lose thin structures, so every
volume quoted is measured at 16 nm (density.py), and the endoplasmic reticulum is meshed from its 16 nm label summed
onto the 64 nm grid, blurred by ER_SIGMA voxels and cut at the level ER_LEVEL, at which the surface encloses about the
volume of the label; the nuclear envelope, which the ER class of the two human data sets includes, is left out. The ER
label of the mouse cell is in crumbs that give no surface at that level: it is measured but not drawn. Every surface
is marching cubes of a lightly blurred mask, welded and thinned by quadric edge collapse. Blurring and thinning shrink
a closed surface, so mitochondria, ER, Golgi, granules and the small organelles are afterwards pushed out along their
normals by one distance per object (at most CAP_NM, or SMALL_CAP_NM for the small ones; the distances are in
measurements.json) until each encloses its labelled volume again. Nothing is modelled by hand. Unit: micrometres.
Scene x = data z, y = data x, z = data y (a rotation, no mirroring), then each cell is turned about z and moved to its
place (PLACE). measurements.json holds every number; SOURCES.json the records, licences and doubts.

Usage: python3 -I build.py <dl dir> <out dir>      (missing chunks are downloaded into <dl>/n5; see fetch.sh)
"""
import os, sys, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules')
import numpy as np
from scipy import ndimage as ndi
import n5, cells, parts as P, meshutil as M, density as D

SHELL_NM = 200.0                    # thickness the membrane is drawn with (the real bilayer is about 5 nm)
CUT = 1 / 3                         # the membrane and the ER are kept below this share of the cell's height above the coverslip
TARGET_PAD = (3000.0, 2000.0)       # how far beyond the killer T cell the cancer cell is shown: toward the cancer cell's body, and sideways (nm)
SMALL_NM = 250.0                    # endosomes, lysosomes and droplets are drawn when the ball of equal volume is at least this wide
ER_ZONE, ER_SIGMA, ER_LEVEL = 3, 0.8, 0.3   # ER: voxels (64 nm) round the nucleus left out as nuclear envelope; blur (voxels) and level of its surface
SMALL_CAP_NM, CAP_NM = 60.0, 96.0   # the most a thinned surface is pushed out again to enclose its labelled volume: small organelles; the rest
COUNT_NM = 150.0                    # ... and counted when it is at least this wide
BUDGET = {
    'jurkat': dict(membrane=9000, nucleus=3000, mito=7000, er=7000, golgi=2500, endosomes=2500, lipid_droplets=1500),
    'macrophage': dict(membrane=22000, nucleus=4000, mito=17500, er=20000, golgi=4500, endosomes=6000, lysosomes=9500, lipid_droplets=1200),
    'ctl': dict(membrane=9000, nucleus=3000, mito=3500, golgi=1500, granules=2500, target=7000),
}
# where each cell is put: a turn about scene z (degrees) and the place of the middle of its footprint (um)
PLACE = {'macrophage': (90.0, (-13.5, 0.0)), 'jurkat': (0.0, (15.5, 11.0)), 'ctl': (0.0, (15.5, -8.0))}
log = lambda *a: print(*a, flush=True)


def frame(cell, res, origin):
    """The coverslip level (the height below which 5% of the cell's columns end), the top, and the cut plane, in data y (nm)."""
    cols = cell.any(1); bot = np.argmax(cell, 1)[cols]; ys = np.nonzero(cell.any((0, 2)))[0]
    y0 = origin[1] + (np.percentile(bot, 5) - 0.5) * res[1]; top = origin[1] + (ys.max() + 0.5) * res[1]
    return float(y0), float(top), float(y0 + CUT * (top - y0))


def cell_measures(cell, nuc, res, y0, top):
    vox = res.prod() / 1e9; V = float(cell.sum() * vox); m = {}
    m['volume_um3'] = V; m['equal_volume_ball_diameter_um'] = float((6 * V / np.pi) ** (1 / 3))
    m['principal_extents_um'] = P.principal_extents_um(cell, res)
    p = np.argwhere(cell); m['bbox_um_data_x_y_z'] = [float(x) for x in (np.ptp(p, 0) + 1) * res / 1e3]
    m['height_above_coverslip_um'] = (top - y0) / 1e3; m['footprint_um2'] = float(cell.any(1).sum() * res[0] * res[2] / 1e6)
    m['nucleus_volume_um3'] = float(nuc.sum() * vox); m['nucleus_share_of_cell'] = float(nuc.sum() / cell.sum())
    m['nucleus_principal_extents_um'] = P.principal_extents_um(nuc, res)
    m['nucleus_equal_volume_ball_diameter_um'] = float((6 * nuc.sum() * vox / np.pi) ** (1 / 3))
    m['cytoplasm_volume_um3'] = float((cell & ~nuc).sum() * vox)
    from scipy.spatial import ConvexHull
    hull = ConvexHull(np.argwhere(nuc & ~ndi.binary_erosion(nuc)) * res)
    m['nucleus_share_of_its_convex_hull'] = float(nuc.sum() * res.prod() / hull.volume)       # 1 for a shape without dents
    return m


def small_objects(ids_vol, inside, res, origin, budget, name, m):
    """Endosomes, lysosomes, droplets: every labelled object of the cell at least SMALL_NM wide (ball of equal volume) as its
    own small closed surface; counts and sizes of all those at least COUNT_NM wide."""
    vox = res.prod() / 1e9; ids, vol = P.object_table(ids_vol, inside, vox); d = P.eq_diam_nm(vol)
    cnt = d >= COUNT_NM; big = d >= SMALL_NM
    m[name] = dict(labelled_objects=int(len(ids)), label_volume_um3=float(vol.sum()), counted_at_least_nm=COUNT_NM, counted=int(cnt.sum()),
                   counted_volume_um3=float(vol[cnt].sum()), drawn_at_least_nm=SMALL_NM, drawn=int(big.sum()), drawn_volume_um3=float(vol[big].sum()),
                   equal_volume_diameter_nm_of_counted_p10_p50_p90_max=[float(x) for x in np.percentile(d[cnt], [10, 50, 90, 100])] if cnt.any() else [])
    if not big.any(): return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.int64)
    objs = ndi.find_objects(ids_vol); raw, ratio = [], []
    for i in ids[big]:
        sl = objs[i - 1]; lo = [max(a.start - 3, 0) for a in sl]; hi = [min(a.stop + 3, n) for a, n in zip(sl, ids_vol.shape)]
        sub = tuple(slice(a, b) for a, b in zip(lo, hi)); msk = (ids_vol[sub] == i) & inside[sub]
        p = np.argwhere(msk) * res; q = p - p.mean(0); w = np.sqrt(np.maximum(np.linalg.eigvalsh(q.T @ q / len(q)), 0)); ratio.append(w[0] / max(w[2], 1e-9))
        v, f = M.weld(*M.surface(ndi.gaussian_filter(msk.astype(np.float32), 0.8, mode='constant'), res, origin + np.array(lo) * res), 1.0)
        if len(f): raw.append((v, f, M.area(v, f), msk.sum() * res.prod()))
    tot = sum(r[2] for r in raw); out, shifts = [], []
    for v, f, a, lab_nm3 in raw:                       # thinned one at a time, triangles in proportion to area, then pushed out to the labelled volume
        v, f = M.decimate(v, f, max(12, int(budget * a / tot)), tol=1.0)
        if len(f) < 4: continue
        v, d = P.inflate(v, f, lab_nm3, SMALL_CAP_NM); shifts.append(d); out.append((v, f))
    v, f = M.merge(out)
    m[name].update(triangles_before_weld=int(len(f)), drawn_surfaces_enclose_um3=M.signed_volume(v, f) / 1e9, pushed_out_nm_median_max=[float(np.median(shifts)), float(np.max(shifts))],
                   shortest_to_longest_axis_of_drawn_p25_p50_p75=[float(x) for x in np.percentile(ratio, [25, 50, 75])])
    return v, f


def up2(mask, shape):
    """A mask of level s+1 repeated onto the grid of level s."""
    u = np.repeat(np.repeat(np.repeat(mask, 2, 0), 2, 1), 2, 2)[:shape[0], :shape[1], :shape[2]]
    if u.shape != tuple(shape): u = np.pad(u, [(0, n - k) for n, k in zip(shape, u.shape)])
    return u


def build_cosem(dl, ds, key, cache):
    """One cell of jrc_jurkat-1 or jrc_macrophage-2: parts in data nanometres, and measurements."""
    B = BUDGET[key]; t0 = time.time(); out, m = {}, {}
    cell4, nuc4, r = cells.cosem_cell(dl, ds); lo, hi = cells.bbox(cell4, 4); sl = tuple(slice(a, b) for a, b in zip(lo, hi))
    cell = cell4[sl]; nuc = nuc4[sl] & cell; origin = (lo + 0.5) * r; vox = r.prod() / 1e9
    y0, top, cut = frame(cell, r, origin); m['cell'] = cell_measures(cell, nuc, r, y0, top)
    m['cell'].update(touches_block_face=[bool(x) for x in list(cells.bbox(cell4)[0] <= 5) + list(cells.bbox(cell4)[1] >= np.array(cell4.shape) - 5)])
    # body and tail: the body is what survives an opening with a ball of 1 um radius
    core = ndi.distance_transform_edt(cell, sampling=r) > 1000.0; body = (ndi.distance_transform_edt(~core, sampling=r) <= 1000.0) & cell
    lab, n = ndi.label(body); body = lab == (np.bincount(lab.ravel())[1:].argmax() + 1)
    m['cell'].update(body_volume_um3=float(body.sum() * vox), body_principal_extents_um=P.principal_extents_um(body, r))
    v, f, a = P.shell(cell, r, origin, SHELL_NM, cut, B['membrane']); out['membrane'] = (v, f)
    vs, fs = M.surface(ndi.gaussian_filter(P.signed_distance(cell, r), 1.0, mode='nearest'), r, origin, level=0.0)
    m['membrane'] = dict(surface_area_whole_cell_um2=M.area(vs, fs) / 1e6, surface_area_below_cut_um2=a / 1e6, cut_height_um=(cut - y0) / 1e3, shell_nm=SHELL_NM)
    log(f'  {key} membrane {len(f)} {time.time() - t0:.0f}s')
    out['nucleus'] = P.solid(nuc, r, origin, B['nucleus'], sigma=1.0)
    vn, fn = M.surface(ndi.gaussian_filter(nuc.astype(np.float32), 1.0), r, origin); m['cell']['nucleus_surface_um2'] = M.area(vn, fn) / 1e6
    inside = ndi.binary_dilation(cell, iterations=1); R4 = lambda c: n5.read(dl, ds, 'labels/' + c, 's4', lo, hi)
    cyto = m['cell']['cytoplasm_volume_um3']; V = m['cell']['volume_um3']
    # mitochondria
    mito = R4('mito_seg'); ids, vol = P.object_table(mito, inside, vox); keep = np.isin(mito, ids[vol >= 0.01]) & inside
    im = {}; out['mito'] = P.solid(keep, r, origin, B['mito'], sigma=0.7, per_object=True, min_tris=16, label_nm3=float(keep.sum() * r.prod()), cap_nm=CAP_NM, info=im)
    vm, fm = M.surface(ndi.gaussian_filter(keep.astype(np.float32), 0.7), r, origin); am = M.area(vm, fm); vv = M.signed_volume(vm, fm)
    m['mito'] = dict(labelled_objects=int(len(ids)), objects_at_least_0p01_um3=int((vol >= 0.01).sum()), volume_um3=float(vol.sum()), share_of_cell=float(vol.sum() / V), share_of_cytoplasm=float(vol.sum() / cyto),
                     object_volume_um3_p50_p90_max=[float(x) for x in np.percentile(vol[vol >= 0.01], [50, 90, 100])], mean_width_nm_4V_over_A=float(4 * vv / am),
                     note='objects are the ids of the automatic segmentation: touching mitochondria can share an id and one mitochondrion can be split', mesh=im)
    log(f'  {key} mito {len(out["mito"][1])} {time.time() - t0:.0f}s')
    # endoplasmic reticulum, without the nuclear envelope (which the ER class includes), below the cut plane only
    dens = lambda c: D.density(dl, cache, ds, 'labels/' + c, 2, lo, hi, 4)          # share of each 64 nm voxel labelled at 16 nm
    v16 = lambda c: float(dens(c)[cell].sum() * vox)
    erd = dens('er_seg') * cell; zone = ndi.binary_dilation(nuc, iterations=ER_ZONE) | nuc
    yy = origin[1] + np.arange(cell.shape[1]) * r[1]; low = (yy < cut)[None, :, None]
    e = erd * ~zone
    ie = {}; out['er'] = P.solid(e * low, r, origin, B['er'], sigma=ER_SIGMA, level=ER_LEVEL, min_area_nm2=0.6e6, label_nm3=float((e * low).sum() * r.prod()), cap_nm=CAP_NM, info=ie)
    m['er'] = dict(mesh=ie, label_volume_um3=float(erd.sum() * vox), label_volume_at_64nm_level_um3=float(((R4('er_seg') > 0) & cell).sum() * vox), volume_without_envelope_zone_um3=float(e.sum() * vox),
                   share_of_cell=float(e.sum() * vox / V), share_of_cytoplasm=float(e.sum() * vox / cyto), label_share_of_cell_with_envelope=float(erd.sum() * vox / V),
                   share_of_it_below_the_cut=float((e * low).sum() / max(e.sum(), 1e-9)), envelope_zone_nm=float(ER_ZONE * r[0]), envelope_label_um3=v16('ne_seg'),
                   note='the ER class includes the nuclear envelope; the zone within envelope_zone_nm of the nucleus is left out of the mesh and of the shares')
    m['mito'].update(volume_um3=v16('mito_seg'), volume_at_64nm_level_um3=m['mito']['volume_um3']); m['mito'].update(share_of_cell=m['mito']['volume_um3'] / V, share_of_cytoplasm=m['mito']['volume_um3'] / cyto)
    log(f'  {key} er {len(out["er"][1])} {time.time() - t0:.0f}s')
    # level s3 (32 nm) for the Golgi and the small organelles
    r3 = n5.res(dl, ds, 'labels/golgi_seg', 's3'); lo3, hi3 = lo * 2, hi * 2; o3 = (lo3 + 0.5) * r3; vox3 = r3.prod() / 1e9
    R3 = lambda c: n5.read(dl, ds, 'labels/' + c, 's3', lo3, hi3)
    g = R3('golgi_seg'); in3 = up2(inside, g.shape); g = (g > 0) & in3
    p = np.argwhere(g); a, b = np.maximum(p.min(0) - 4, 0), p.max(0) + 5; sub = tuple(slice(x, y) for x, y in zip(a, b))
    ig = {}; out['golgi'] = P.solid(g[sub], r3, o3 + a * r3, B['golgi'], sigma=1.0, level=0.45, min_area_nm2=0.15e6, label_nm3=float(g.sum() * r3.prod()), cap_nm=SMALL_CAP_NM, info=ig)
    lab, n = ndi.label(g[sub]); sz = np.sort(np.bincount(lab.ravel())[1:])[::-1] * vox3
    gv = v16('golgi_seg')
    m['golgi'] = dict(mesh=ig, volume_um3=gv, volume_at_32nm_level_um3=float(g.sum() * vox3), share_of_cell=gv / V, share_of_cytoplasm=gv / cyto, pieces_over_0p05_um3=[float(x) for x in sz[sz > 0.05]],
                      extent_um_data_x_y_z=[float(x) for x in (np.ptp(p, 0) + 1) * r3 / 1e3])
    log(f'  {key} golgi {len(out["golgi"][1])} {time.time() - t0:.0f}s')
    for name, c in (('endosomes', 'endo_seg'), ('lysosomes', 'lyso_seg'), ('lipid_droplets', 'ld_seg')):
        vol3 = R3(c)
        if name in B: out[name] = small_objects(vol3, in3, r3, o3, B[name], name, m)
        else:
            ids, vol = P.object_table(vol3, in3, vox3); m[name] = dict(labelled_objects=int(len(ids)), label_volume_um3=float(vol.sum()), counted=int((P.eq_diam_nm(vol) >= COUNT_NM).sum()), drawn=0)
        m[name].update(label_volume_at_32nm_level_um3=m[name]['label_volume_um3'], label_volume_um3=v16(c)); m[name].update(share_of_cell=m[name]['label_volume_um3'] / V, share_of_cytoplasm=m[name]['label_volume_um3'] / cyto)
        log(f'  {key} {name} {len(out[name][1]) if name in out else 0} {time.time() - t0:.0f}s')
    for c in ('nucleolus_seg', 'chrom_seg'):
        x = (R4(c) > 0) & nuc; m[c] = dict(volume_in_nucleus_um3=float(x.sum() * vox), share_of_nucleus=float(x.sum() / nuc.sum()))
    centre = np.array([origin[0] + (cell.shape[0] - 1) * r[0] / 2, y0, origin[2] + (cell.shape[2] - 1) * r[2] / 2])
    m['frame'] = dict(data_set=ds, centre_nm_data=[float(x) for x in centre], coverslip_y_nm=y0, top_y_nm=top, cut_y_nm=cut, crop_lo_vox_64nm=[int(x) for x in lo], crop_hi_vox_64nm=[int(x) for x in hi],
                      voxel_nm_used=[float(x) for x in r], voxel_nm_small_parts=[float(x) for x in r3])
    return out, m, centre


def build_ctl(dl, cache):
    """The killer T cell of jrc_ctl-id8-2 and the near part of the cancer cell: parts in data nanometres, and measurements."""
    ds, key = 'jrc_ctl-id8-2', 'ctl'; B = BUDGET[key]; t0 = time.time(); out, m = {}, {}
    A = lambda c, s, lo=None, hi=None: n5.read(dl, ds, 'labels/ariadne/' + c, f's{s}', lo, hi)
    cs = A('cell_seg', 3); r = n5.res(dl, ds, 'labels/ariadne/cell_seg', 's3'); vox = r.prod() / 1e9
    blo, bhi = cells.bbox(cs == cells.CTL)
    pad = np.ceil(np.array([TARGET_PAD[0], 0, TARGET_PAD[1]]) / r).astype(int)
    lo = np.maximum(blo - pad - 4, 0); hi = np.minimum(bhi + np.array([4, 4, pad[2] + 4]), cs.shape); lo[1] = 0; hi[1] = cs.shape[1]
    sl = tuple(slice(a, b) for a, b in zip(lo, hi)); origin = (lo + 0.5) * r
    cell = cs[sl] == cells.CTL; tgt = cs[sl] == cells.TARGET; others = (cs[sl] > 0) & ~cell & ~tgt
    R3 = lambda c: A(c, 3, lo, hi)
    env = (R3('nucleus_seg') > 0) & ndi.binary_dilation(cell, iterations=2)
    nuc, votes = cells.ctl_nucleus(env, cell)
    y0, top, cut = frame(cell, r, origin); m['cell'] = cell_measures(cell, nuc, r, y0, top)
    m['cell'].update(nucleus_note='the nucleus label is the envelope only and has holes; the nucleus is the space it encloses (cells.ctl_nucleus)', envelope_label_um3=float(env.sum() * vox),
                     touches_block_face=[bool(x) for x in list(blo <= 2) + list(bhi >= np.array(cs.shape) - 2)])
    v, f, a = P.shell(cell, r, origin, SHELL_NM, cut, B['membrane']); out['membrane'] = (v, f)
    phi = ndi.gaussian_filter(P.signed_distance(cell, r), 1.0, mode='nearest'); vs, fs = M.surface(phi, r, origin, level=0.0)
    # the contact with the cancer cell: the part of the killer cell's surface within 150 nm of the cancer cell
    dt = ndi.distance_transform_edt(~tgt, sampling=r); cen = vs[fs].mean(1); idx = np.clip(np.round((cen - origin) / r).astype(int), 0, np.array(cell.shape) - 1)
    near = dt[idx[:, 0], idx[:, 1], idx[:, 2]] <= 150.0
    tri = np.linalg.norm(np.cross(vs[fs[:, 1]].astype(np.float64) - vs[fs[:, 0]], vs[fs[:, 2]].astype(np.float64) - vs[fs[:, 0]]), axis=1) / 2
    m['membrane'] = dict(surface_area_whole_cell_um2=float(tri.sum() / 1e6), surface_area_below_cut_um2=a / 1e6, cut_height_um=(cut - y0) / 1e3, shell_nm=SHELL_NM,
                         contact_with_cancer_cell_um2=float(tri[near].sum() / 1e6), contact_share_of_surface=float(tri[near].sum() / tri.sum()))
    ccen = (cen[near] * tri[near][:, None]).sum(0) / tri[near].sum()
    out['nucleus'] = P.solid(nuc, r, origin, B['nucleus'], sigma=1.0)
    V = m['cell']['volume_um3']; cyto = m['cell']['cytoplasm_volume_um3']
    def pieces(mask, floor):
        lab, n = ndi.label(mask); sz = np.bincount(lab.ravel())[1:] * vox; return lab, sz, np.nonzero(sz >= floor)[0] + 1
    mito = (R3('mito_seg') > 0) & cell; lab, sz, ok = pieces(mito, 0.01)
    im = {}; out['mito'] = P.solid(np.isin(lab, ok), r, origin, B['mito'], sigma=0.7, per_object=True, min_tris=16, label_nm3=float(np.isin(lab, ok).sum() * r.prod()), cap_nm=CAP_NM, info=im)
    m['mito'] = dict(mesh=im, connected_pieces_at_least_0p01_um3=int(len(ok)), volume_um3=float(mito.sum() * vox), share_of_cell=float(mito.sum() * vox / V), share_of_cytoplasm=float(mito.sum() * vox / cyto),
                     piece_volume_um3_p50_max=[float(x) for x in np.percentile(sz[ok - 1], [50, 100])], in_cancer_cell_in_whole_block_um3=float(((A('mito_seg', 3) > 0) & (cs == cells.TARGET)).sum() * vox))
    gran = (R3('lyso_seg') > 0) & cell; lab, sz, ok = pieces(gran, 0.004)
    igr = {}; out['granules'] = P.solid(np.isin(lab, ok), r, origin, B['granules'], sigma=0.7, per_object=True, min_tris=24, label_nm3=float(np.isin(lab, ok).sum() * r.prod()), cap_nm=CAP_NM, info=igr)
    d = P.eq_diam_nm(sz[ok - 1]); gc = np.array(ndi.center_of_mass(gran, lab, ok)) * r + origin
    m['granules'] = dict(mesh=igr, connected_pieces=int(len(ok)), volume_um3=float(gran.sum() * vox), share_of_cell=float(gran.sum() * vox / V), share_of_cytoplasm=float(gran.sum() * vox / cyto),
                         equal_volume_diameter_nm_sorted=[float(x) for x in np.sort(d)[::-1]], distance_of_each_from_contact_centre_um=[float(x) for x in np.sort(np.linalg.norm(gc - ccen, axis=1)) / 1e3],
                         lyso_label_in_cancer_cell_um3=float(((R3('lyso_seg') > 0) & tgt).sum() * vox))
    yy = origin[1] + np.arange(cell.shape[1]) * r[1]; low = (yy < cut)[None, :, None]
    dens = lambda c: D.density(dl, cache, ds, 'labels/ariadne/' + c, 1, lo, hi, 4)   # share of each 64 nm voxel labelled at 16 nm
    v16 = lambda c: float(dens(c)[cell].sum() * vox)
    erd = dens('er_seg') * cell
    # not meshed: at the level used for the other cells its surface would be a few specks (0.3 um3 of the 4.4 below the cut): the label is in crumbs
    m['er'] = dict(drawn=False, label_volume_um3=float(erd.sum() * vox), label_volume_at_64nm_level_um3=float(((R3('er_seg') > 0) & cell).sum() * vox), share_of_cell=float(erd.sum() * vox / V), share_of_cytoplasm=float(erd.sum() * vox / cyto),
                   share_of_it_below_the_cut=float((erd * low).sum() / max(erd.sum(), 1e-9)))
    for k_, c_ in (('mito', 'mito_seg'), ('granules', 'lyso_seg')):
        x = v16(c_); m[k_].update(volume_at_64nm_level_um3=m[k_]['volume_um3'], volume_um3=x, share_of_cell=x / V, share_of_cytoplasm=x / cyto)
    # Golgi at 32 nm
    r2 = n5.res(dl, ds, 'labels/ariadne/golgi_seg', 's2'); g = A('golgi_seg', 2, lo * 2, hi * 2) > 0; g &= up2(cell, g.shape); o2 = (lo * 2 + 0.5) * r2; vox2 = r2.prod() / 1e9
    p = np.argwhere(g); a2, b2 = np.maximum(p.min(0) - 4, 0), p.max(0) + 5; sub = tuple(slice(x, y) for x, y in zip(a2, b2))
    ig = {}; out['golgi'] = P.solid(g[sub], r2, o2 + a2 * r2, B['golgi'], sigma=1.0, level=0.45, min_area_nm2=0.1e6, label_nm3=float(g.sum() * r2.prod()), cap_nm=SMALL_CAP_NM, info=ig)
    gcen = p.mean(0) * r2 + o2
    gv = v16('golgi_seg')
    m['golgi'] = dict(mesh=ig, volume_um3=gv, volume_at_32nm_level_um3=float(g.sum() * vox2), share_of_cell=gv / V, share_of_cytoplasm=gv / cyto, extent_um_data_x_y_z=[float(x) for x in (np.ptp(p, 0) + 1) * r2 / 1e3], distance_from_contact_centre_um=float(np.linalg.norm(gcen - ccen) / 1e3))
    cent = (R3('cent_seg') > 0) & cell
    if cent.any():
        cc = np.argwhere(cent).mean(0) * r + origin; m['centrosome'] = dict(label_volume_um3=float(cent.sum() * vox), distance_from_contact_centre_um=float(np.linalg.norm(cc - ccen) / 1e3), drawn=False)
    ncen = np.argwhere(nuc).mean(0) * r + origin; m['nucleus_centre_distance_from_contact_centre_um'] = float(np.linalg.norm(ncen - ccen) / 1e3)
    # the cancer cell inside the window, as a solid closed flat at the faces of the window
    out['target'] = P.solid(tgt & low, r, origin, B['target'], sigma=1.2)
    tw = cs == cells.TARGET; pw = np.argwhere(tw)
    m['target'] = dict(volume_in_whole_block_um3=float(tw.sum() * vox), bbox_in_block_um_data_x_y_z=[float(x) for x in (np.ptp(pw, 0) + 1) * r / 1e3], reaches_block_faces=True,
                       volume_in_window_um3=float(tgt.sum() * vox), volume_drawn_below_the_cut_um3=float((tgt & low).sum() * vox), window_um_data_x_y_z=[float(x) for x in (hi - lo) * r / 1e3], other_cells_in_window_um3=float(others.sum() * vox))
    centre = np.array([(blo[0] + bhi[0]) / 2 * r[0], y0, (blo[2] + bhi[2]) / 2 * r[2]])
    m['frame'] = dict(data_set=ds, centre_nm_data=[float(x) for x in centre], coverslip_y_nm=y0, top_y_nm=top, cut_y_nm=cut, crop_lo_vox_64nm=[int(x) for x in lo], crop_hi_vox_64nm=[int(x) for x in hi],
                      voxel_nm_used=[float(x) for x in r], voxel_nm_small_parts=[float(x) for x in r2], contact_centre_nm_data=[float(x) for x in ccen])
    log(f'  ctl done {time.time() - t0:.0f}s')
    return out, m, centre


def to_scene(v_nm, centre, turn_deg, at):
    """Data nanometres -> scene micrometres: x = data z, y = data x, z = data y (height above the coverslip), about the middle of
    the cell's footprint on the coverslip; then a turn about z and a move in the plane."""
    q = (np.asarray(v_nm, np.float64) - centre) / 1000.0; x, y, z = q[:, 2], q[:, 0], q[:, 1]
    a = np.radians(turn_deg); c, s = np.cos(a), np.sin(a)
    return np.stack([c * x - s * y + at[0], s * x + c * y + at[1], z], 1)


def main(dl, out):
    t0 = time.time(); os.makedirs(os.path.join(out, 'cache'), exist_ok=True); meas, scene = {}, {}
    cache = os.path.join(out, 'cache')
    for key, fn in (('jurkat', lambda: build_cosem(dl, 'jrc_jurkat-1', 'jurkat', cache)), ('macrophage', lambda: build_cosem(dl, 'jrc_macrophage-2', 'macrophage', cache)), ('ctl', lambda: build_ctl(dl, cache))):
        cp = os.path.join(out, 'cache', key + '.npz'); cj = os.path.join(out, 'cache', key + '.json')
        if os.path.exists(cp) and os.path.exists(cj) and '--fresh' not in sys.argv:
            z = np.load(cp); m = json.load(open(cj)); pr = {n[:-2]: (z[n], z[n[:-2] + '_f']) for n in z.files if n.endswith('_v')}; centre = np.array(m['frame']['centre_nm_data'])
        else:
            log(key); pr, m, centre = fn()
            np.savez(cp, **{n + '_v': v for n, (v, f) in pr.items()}, **{n + '_f': f for n, (v, f) in pr.items()}); json.dump(m, open(cj, 'w'))
        turn, at = PLACE[key]; m['frame'].update(turn_about_z_deg=turn, placed_at_um=list(at)); meas[key] = m
        for n, (v, f) in pr.items():
            if len(f) == 0: continue
            v, f = M.weld(v, f, 1.0); name = ('target_cell' if n == 'target' else f'{key}_{n}')
            scene[name] = (to_scene(v, centre, turn, at), f)
    # centre the whole scene
    allv = np.concatenate([v for v, f in scene.values()]); mid = (allv.min(0) + allv.max(0)) / 2
    final = {}
    for n, (v, f) in scene.items():
        final[n] = ((v - mid).astype(np.float32), f.astype(np.uint32))
        k, part = (n.split('_', 1) if n != 'target_cell' else ('ctl', 'target'))
        meas[k].setdefault('triangles', {})[part] = int(len(f))
        if part not in ('membrane',): assert M.signed_volume(*final[n]) > 0, n
    meas['scene'] = dict(unit='micrometre', axes='x = data z, y = data x, z = data y (height above the coverslip); each cell turned about z and moved; no mirroring, no resizing',
                         shift_um=[float(x) for x in mid], size_um=[float(x) for x in np.ptp(allv, 0)], total_triangles=int(sum(len(f) for v, f in final.values())),
                         nodes={n: int(len(f)) for n, (v, f) in final.items()}, shell_nm=SHELL_NM, cut_share_of_height=CUT)
    for k in PLACE: meas[k]['frame']['placed_centre_in_file_um'] = [float(PLACE[k][1][0] - mid[0]), float(PLACE[k][1][1] - mid[1]), float(-mid[2])]
    from common import save
    save(os.path.join(out, 'micro-whitecells.glb'), final)
    json.dump(meas, open(os.path.join(out, 'measurements.json'), 'w'), indent=1)
    log('total triangles', meas['scene']['total_triangles'], 'size um', meas['scene']['size_um'], f'{time.time() - t0:.0f}s')
    for n, c in meas['scene']['nodes'].items(): log(f'  {n:28s} {c:7d}')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
