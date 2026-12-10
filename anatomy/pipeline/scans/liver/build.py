"""micro-liverreal.glb: a block of real mouse liver, from the OpenOrganelle data set jrc_mus-liver.

THE DATA. jrc_mus-liver (HHMI Janelia Research Campus, FIB-SEM Technology Group and CellMap Project Team) is a piece
of the liver of a wild-type C57BL/6 mouse, 8 weeks old: fixed by perfusion with glutaraldehyde, stained (reduced
osmium-thiocarbohydrazide-osmium), embedded in Durcupan resin and imaged by enhanced focused-ion-beam scanning electron
microscopy at 8 x 8 x 8 nm voxels over 102.0 x 101.8 x 71.5 um. Label volumes made by trained networks (not proofread
by hand) are published with it for six classes: plasma membrane (pm_seg), extracellular space (ecs_seg), nucleus
(nucleus_seg), mitochondria (mito_seg, one id for each mitochondrion), mitochondrial membrane (mito-mem_seg) and
endoplasmic reticulum (er_seg). There is NO label for single cells, lipid droplets, glycogen, peroxisomes, the Golgi
apparatus, lysosomes, the endothelium, Kupffer cells or stellate cells.
Licence CC BY 4.0, stated on the data set's own figshare records https://doi.org/10.25378/janelia.16913047 (images) and
https://doi.org/10.25378/janelia.20133356 (segmentations of a part by ariadne.ai; not used here), and in DataCite's
copies of both. Read from the public bucket s3://janelia-cosem-datasets/jrc_mus-liver/jrc_mus-liver.n5/labels/<class>/s<level>
(N5 pyramids, blosc-compressed); only coarse levels are read (64 and 128 nm; 16 nm in one small window for the ER).

WHAT IS BUILT. A block 71.7 x 46.1 x 44.0 um, turned so that its front face is the plane through the centres of three
nuclei (frame.py): the two nuclei of one hepatocyte (A) and the single nucleus of its neighbour (B). Both cells are cut
open at that plane; behind them lie two whole hepatocytes (C, D) and the sinusoids of the block.
  1. field.py finds the cells of the whole imaged volume at 256 nm by a watershed on the distance from the labelled
     membranes and extracellular space (the data set has no cell label), and measures cells, nuclei and sinusoids;
     mitocount.py counts the mitochondria of each whole cell.
  2. This file resamples the labels onto grids turned with the block (linear for occupancy, nearest for ids): the whole
     block at 256 nm (sinusoids, the two whole cells, nuclei) and its front 14 um at 128 nm (the two opened cells with
     their mitochondria, the wall of the sinusoids, the bile canaliculi); there the watershed is repeated at 128 nm.
     One window of 6 x 5 x 1 um on the cut face is read at 16 nm for the endoplasmic reticulum.
  3. Each structure becomes a surface by marching cubes on the lightly blurred occupancy, closed flat where the block
     or the cut plane passes through it (the two opened cells are left open instead), welded and thinned (quadric edge
     collapse; small objects one at a time). The GLB is in micrometres: scene X, Y, Z = the turned frame, the cut
     plane at Z = +22 um facing +Z, the block centred on the origin.
Nothing is modelled by hand. The rule by which each structure is told from the others is in the measurements file and
in SOURCES.json. Every stage runs under a 3 GB cap on its memory (lowmem.py).

Usage: python3 -I field.py <dl> <out>;  python3 -I mitocount.py <dl> <out>;  python3 -I build.py <dl> <out>
(missing chunks are downloaded into <dl>/n5; see fetch.sh)
"""
import os, sys, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules')
import lowmem
import numpy as np
from scipy import ndimage as ndi
from skimage import measure
from skimage.segmentation import watershed
import n5, meshutil as M
from frame import *
from vol import edt, ball, largest, crop_box

H2, H1 = 0.256, 0.128
A, B, C, D = 1008, 1299, 1031, 640                       # the four hepatocytes shown (ids of field.py's watershed)
BUDGET = dict(hepatocyte_a=9000, hepatocyte_b=9000, hepatocytes_whole=12000, nuclei=3200, lining_nuclei=2600, mitochondria=38000, er=26000,
              sinusoid=15000, sinusoid_wall=19000, canaliculi=12000)
WALL_DEPTH = 4.096                                       # the wall of the sinusoids is shown in the front 4 um of the block only
WALL_REACH = 2.5                                         # um from the lumen within which what is neither lumen nor hepatocyte body counts as wall
ER_WIN = dict(x=(-9.504, -3.504), y=(-12.0, -7.008), depth=1.008, h=0.016)     # the window of ER on the cut face of cell A (um)
def pct(a, q): return [round(float(x), 3) for x in np.percentile(np.asarray(a, float), q)]


def surface(G, field, i0=(0, 0, 0), level=0.5, open_top=False):
    """Marching cubes of a field on (part of) grid G, closed at the faces of the array (open at its top-Z face if asked);
    vertices in the turned frame (um), faces wound outward."""
    f = np.pad(np.asarray(field, np.float32), ((1, 1), (1, 1), (1, 0 if open_top else 1)))
    if f.max() <= level: return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.int64)
    v, t, _, _ = measure.marching_cubes(f, level)
    return G.verts(v - 1 + np.asarray(i0, float)).astype(np.float32), t[:, ::-1].astype(np.int64)


def data_box(G, name, s, k=1, margin_um=1.0):
    """Voxel range (multiples of k) at level s of `name` covering grid G, the nm centre of its first voxel after a k-fold reduction, and the spacing."""
    sp, of = level_nm(name, s); lo, hi = G.data_box_nm(margin_um)
    a = np.maximum((np.floor((lo - of) / sp).astype(int) // k) * k, 0); b = (np.ceil((hi - of) / sp).astype(int) // k + 1) * k
    return a, b, of + sp * a + sp * (k - 1) / 2, sp * k


def from_levels(dl, G, name, s, k=1, how='mask', order=1, margin_um=1.0):
    """One label class read at level s over the box of grid G (and nowhere else) and resampled onto G."""
    a, b, org, sp = data_box(G, name, s, k, margin_um)
    if k > 1: arr = n5.read_down(dl, 'labels/' + name, f's{s}', k, 'frac', a, b)
    elif how == 'ids': arr = n5.read(dl, 'labels/' + name, f's{s}', a, b)
    else: arr = n5.read(dl, 'labels/' + name, f's{s}', a, b, out_dtype=np.uint8, func=lambda x: x != 0)
    return G.sample(arr, org, sp, order=order)


def er_samples(dl, lab256, per_cell=12):
    """The share of the cell that is ER cannot be read off the coarse levels (thin sheets vanish when the labels are
    reduced), so it is measured at 16 nm in sample cubes: chunks of er_seg/s2 (4.1 um on a side) that lie wholly in
    cell A or B, evenly picked. In each the ER label is counted, and for comparison the same from the 128 nm level."""
    S256 = lambda k: np.load(os.path.join(dl, 'survey_256', k + '.npy')); er2, mi2, nu2 = S256('er'), S256('mito'), S256('nuc'); rows = []
    for c in (A, B):
        m = lab256 == c; n = [d // 16 for d in m.shape]; frac = m[:n[0] * 16, :n[1] * 16, :n[2] * 16].reshape(n[0], 16, n[1], 16, n[2], 16).mean((1, 3, 5))
        full = np.argwhere(frac >= 0.999); pick = full[np.linspace(0, len(full) - 1, min(per_cell, len(full))).round().astype(int)] if len(full) else full
        for ch in pick:
            lo = ch * 256; e = n5.read(dl, 'labels/er_seg', 's2', lo, lo + 256) != 0; sl = tuple(slice(int(x) * 16, int(x) * 16 + 16) for x in ch)
            rows.append(dict(cell=c, chunk=[int(x) for x in ch], er_share_16nm=float(e.mean()), er_share_128nm_level=float(er2[sl].mean()), mito_share=float(mi2[sl].mean()), nucleus_share=float(nu2[sl].mean())))
    e16 = np.mean([r['er_share_16nm'] for r in rows]); e128 = np.mean([r['er_share_128nm_level'] for r in rows]); nu = np.mean([r['nucleus_share'] for r in rows])
    return dict(cubes=len(rows), cube_um=4.096, er_share_at_16_nm_mean=float(e16), er_share_at_16_nm_min_max=[float(min(r['er_share_16nm'] for r in rows)), float(max(r['er_share_16nm'] for r in rows))],
                the_same_cubes_from_the_128_nm_level=float(e128), ratio_16_nm_over_128_nm=float(e16 / e128), er_share_of_cytoplasm_at_16_nm=float(e16 / (1 - nu)),
                mito_share_in_the_cubes=float(np.mean([r['mito_share'] for r in rows])), nucleus_share_in_the_cubes=float(nu), rows=rows,
                note='the er_seg label includes the nuclear envelope and marks the membrane together with the space inside it')


def main(dl, out):
    t0 = time.time(); parts, meas = {}, {}
    def add(name, v, t, m=None, per_object=False, min_tris=10):
        raw = len(t); v, t = M.weld(v, t, 1e-3)
        v, t = (M.decimate_objects(v, t, BUDGET[name], min_tris, tol=1e-3) if per_object else M.decimate(v, t, BUDGET[name], tol=1e-3))
        parts[name] = (v, t); meas[name] = dict(m or {}, raw_triangles=int(raw), triangles=int(len(t)))
        print(f'{name:18s} {raw:8d} -> {len(t):6d}  {time.time() - t0:5.0f}s  peak {lowmem.peak_mb():5.0f} MB', flush=True)
    fld = json.load(open(os.path.join(out, 'field.json'))); mj = json.load(open(os.path.join(out, 'mito.json')))
    hep_ids = np.array([int(c) for c, v in fld['region_volume_um3'].items() if v > 1500]); cellrow = {r['cell']: r for r in fld['M']['hepatocytes']['cells']}
    F = np.load(os.path.join(dl, 'field_256.npz')); fl = lambda k: F[k]
    S256 = lambda k: np.load(os.path.join(dl, 'survey_256', k + '.npy'))

    # ================= the whole block at 256 nm =================
    G2 = Grid(H2); kc2 = G2.kcut; V2 = H2 ** 3
    lab2 = G2.sample(fl('lab'), [126.0] * 3, 256.0, order=0); inside2 = G2.sample(np.ones(lab2.shape and (398, 397, 279), np.uint8), [126.0] * 3, 256.0, order=0) > 0
    lum2 = G2.sample(fl('lum'), [126.0] * 3, 256.0, order=0) > 0; dlum2 = G2.sample(fl('dout').astype(np.float32), [126.0] * 3, 256.0, order=1)
    ecs2 = G2.sample(S256('ecs'), [126.0] * 3, 256.0); nuc2 = G2.sample(S256('nuc'), [120.0] * 3, 256.0)
    meas['block'] = dict(size_um=[round(X1 - X0, 2), round(Y1 - Y0, 2), round(-Z0, 2)], volume_um3=float((X1 - X0) * (Y1 - Y0) * -Z0), grids_nm=[256, 128, 16],
                         share_inside_the_imaged_volume=float(inside2[:, :, :kc2].mean()),
                         cut_plane_normal_in_data_axes=[round(float(x), 4) for x in N], x_axis_in_data_axes=[round(float(x), 4) for x in U], y_axis_in_data_axes=[round(float(x), 4) for x in V],
                         origin_of_the_cut_plane_in_data_um=[round(float(x), 2) for x in CENTRE], nuclei_that_define_the_plane_um=NUCLEI.tolist())
    # ---- sinusoid lumen (the rule is field.py's: extracellular label opened by 0.5 um, pieces over 100 um3 in the whole volume)
    f = ndi.gaussian_filter(np.where(ndi.binary_dilation(lum2, iterations=1), ecs2, 0), 0.8)
    v, t = surface(G2, f[:, :, :kc2]); k, _ = M.components(v, t); lb = lum2[:, :, :kc2]
    din = ndi.distance_transform_edt(lb) * H2; ridge = (din == ndi.maximum_filter(din, size=5)) & (din > 1.0)
    add('sinusoid', v, t, dict(lumen_volume_um3=float(lb.sum() * V2), share_of_block=float(lb.sum() / inside2[:, :, :kc2].sum()), surface_um2=M.area(v, t), separate_pieces=int(k),
                               width_um_p10_p50_p90=pct(2 * din[ridge], [10, 50, 90])))
    del din, ridge, f
    # ---- the two whole hepatocytes behind: the watershed cell opened by 0.5 um (takes off thin sheets stuck to it), blurred by 0.3 um
    vs = []
    for c in (C, D):
        sl = crop_box(lab2 == c, 6); b = largest(ndi.binary_opening(lab2[sl] == c, iterations=2)); i0 = [s.start for s in sl]
        f = ndi.gaussian_filter(b.astype(np.float32), 1.2); v, t = surface(G2, f[:, :, :max(kc2 - i0[2], 1)], i0); vs.append((v, t)); r = cellrow[c]
        meas[f'whole_cell_{c}'] = dict(volume_um3=r['volume_um3'], nuclei=r['nuclei'], nuclear_volume_um3=r['nuclear_volume_um3'], equivalent_diameter_um=r['equivalent_diameter_um'], axes_um=r['axes_um'],
                                       mito_share_of_cell=r['mito_share'], er_share_of_cell=r['er_share'], mitochondria=mj['per_cell'][str(c)]['mitochondria'],
                                       mesh_volume_um3=M.signed_volume(v, t), mesh_area_um2=M.area(v, t), extent_um=[round(float(x), 1) for x in np.ptp(v, axis=0)])
    v, t = M.merge(vs); add('hepatocytes_whole', v, t, dict(cells=[C, D]))
    # ---- nuclei: those of the four hepatocytes (whole, also in front of the cut); the other, smaller nuclei near the lumens, behind the cut
    nl, nn = ndi.label(nuc2 > 0.5); obj = ndi.find_objects(nl); hv, lv, hrows, lrows = [], [], [], []
    for i in range(1, nn + 1):
        sl = obj[i - 1]; m = nl[sl] == i; vol = m.sum() * V2
        if vol < 20: continue
        ls, cs = np.unique(lab2[sl][m], return_counts=True); cell = int(ls[np.argmax(cs)]); q = np.argwhere(m) * H2; qq = q - q.mean(0)
        ax = np.sqrt(np.maximum(np.linalg.eigvalsh(qq.T @ qq / len(qq)), 0)) * 2 * np.sqrt(5); hepsize = vol >= 190 and ax[0] >= 5.5
        s2 = tuple(slice(max(s.start - 4, 0), min(s.stop + 4, d)) for s, d in zip(sl, nl.shape)); i0 = [s.start for s in s2]
        f = ndi.gaussian_filter(np.where(nl[s2] == i, nuc2[s2], 0), 0.8)
        if hepsize and cell in (A, B, C, D):
            v, t = surface(G2, f, i0); hv.append((v, t))
            hrows.append(dict(cell=cell, volume_um3=float(vol), axes_um=[round(float(x), 2) for x in ax[::-1]], two_touching=bool(ax[2] / ax[0] > 1.9 and vol > 380), mesh_volume_um3=M.signed_volume(v, t)))
        elif not hepsize and sl[2].start < kc2 - 2 and dlum2[sl][m].min() < WALL_REACH:
            v, t = surface(G2, f[:, :, :kc2 - i0[2]], i0)
            if len(t): lv.append((v, t)); lrows.append(dict(volume_um3=float(vol), axes_um=[round(float(x), 2) for x in ax[::-1]], cut_by_the_plane=bool(sl[2].stop > kc2), touches_block_face=bool(any(s.start == 0 for s in sl) or sl[0].stop == nl.shape[0] or sl[1].stop == nl.shape[1])))
    v, t = M.merge(hv); add('nuclei', v, t, dict(pieces=len(hrows), nuclei=hrows), per_object=True, min_tris=200)
    v, t = M.merge(lv); add('lining_nuclei', v, t, dict(count=len(lrows), volume_um3_p10_p50_p90=pct([r['volume_um3'] for r in lrows], [10, 50, 90]),
                                                        axes_um_p50=[float(np.median([r['axes_um'][k] for r in lrows])) for k in range(3)], nuclei=lrows,
                                                        rule='nucleus pieces of 20 um3 or more that are not of hepatocyte size (under 190 um3 or thinner than 5.5 um) with a point within 2.5 um of a lumen'), per_object=True, min_tris=60)
    del lab2, lum2, dlum2, ecs2, nuc2, nl, inside2

    # ================= the front slab at 128 nm =================
    GS = Grid(H1, z=(SLAB, 1.024)); kc = GS.kcut; V1 = H1 ** 3
    lab = GS.sample(fl('lab'), [126.0] * 3, 256.0, order=0); lumc = GS.sample(fl('lum'), [126.0] * 3, 256.0, order=0) > 0
    dlum = GS.sample(fl('dout').astype(np.float32), [126.0] * 3, 256.0, order=1); inside = GS.sample(np.ones((398, 397, 279), np.uint8), [126.0] * 3, 256.0, order=0) > 0
    ecs = from_levels(dl, GS, 'ecs_seg', 4, k=2); pmb = from_levels(dl, GS, 'pm_seg', 5) > 0.4
    print('slab', GS.shape, f'{time.time() - t0:.0f}s peak {lowmem.peak_mb():.0f} MB', flush=True)
    # ---- the cells again at 128 nm round A and B: the same watershed, seeded with the 256 nm cells shrunk by 0.5 um
    cb = crop_box((lab == A) | (lab == B), 16); L = lab[cb].astype(np.int32); eo = ecs[cb] > 0.5; barrier = pmb[cb] | eo
    dist = edt(~barrier); core = (ndi.minimum_filter(L, size=9) == ndi.maximum_filter(L, size=9)) & (L > 0) & ~barrier
    np.negative(dist, out=dist); fine = watershed(dist, np.where(core, L, 0), mask=~eo & inside[cb]); del dist, core, barrier, eo
    lab[cb] = fine.astype(lab.dtype); del fine, L, pmb
    print('cells at 128 nm', f'{time.time() - t0:.0f}s peak {lowmem.peak_mb():.0f} MB', flush=True)
    # ---- the two opened hepatocytes: the cell opened by a ball of 0.38 um, blurred by 0.15 um, open at the cut plane
    for name, c in (('hepatocyte_a', A), ('hepatocyte_b', B)):
        sl = crop_box(lab == c, 6); b = largest(ndi.binary_opening(lab[sl] == c, structure=ball(3))); i0 = [s.start for s in sl]; kk = kc - i0[2]
        f = ndi.gaussian_filter(b.astype(np.float32), 1.2); v, t = surface(GS, f[:, :, :kk], i0, open_top=True); r = cellrow[c]
        add(name, v, t, dict(cell=c, volume_whole_cell_um3=r['volume_um3'], volume_behind_the_cut_um3=float(b[:, :, :kk].sum() * V1), nuclei=r['nuclei'], nuclear_volume_um3=r['nuclear_volume_um3'],
                             equivalent_diameter_um=r['equivalent_diameter_um'], axes_um=r['axes_um'], mito_share_of_cell=r['mito_share'], er_share_of_cell=r['er_share'], nucleus_share_of_cell=r['nucleus_share'],
                             mitochondria_whole_cell=mj['per_cell'][str(c)]['mitochondria'], distance_to_lumen_um_p50_p95_max=r['distance_to_lumen_um_p50_p95_max'],
                             extent_of_the_opened_part_um=[round(float(x), 1) for x in np.ptp(v, axis=0)], area_of_the_opened_part_um2=M.area(v, t)))
    # ---- mitochondria of the two opened cells behind the cut: one surface for each id of mito_seg (128 nm)
    G6 = Grid(H1, x=(GS.lo[0] + cb[0].start * H1, GS.lo[0] + cb[0].stop * H1), y=(GS.lo[1] + cb[1].start * H1, GS.lo[1] + cb[1].stop * H1), z=(SLAB, 1.024))
    ids = from_levels(dl, G6, 'mito_seg', 3, how='ids', order=0); Lc = lab[cb]
    u, inv = np.unique(ids, return_inverse=True); inv = inv.reshape(ids.shape).astype(np.int32); del ids
    beh = np.zeros(inv.shape, bool); beh[:, :, :kc] = True
    cnt = np.bincount(inv[beh], minlength=len(u)); inA = np.bincount(inv[beh & (Lc == A)], minlength=len(u)); inB = np.bincount(inv[beh & (Lc == B)], minlength=len(u)); del beh
    ok = (u > 0) & (cnt >= 10) & ((inA + inB) >= 0.5 * cnt); mobj = ndi.find_objects(inv); mv = []; vols = []
    for j in np.nonzero(ok)[0]:
        sl = mobj[j - 1]; s2 = tuple(slice(max(s.start - 3, 0), min(s.stop + 3, d)) for s, d in zip(sl, inv.shape)); i0 = [s.start for s in s2]; kk = kc - i0[2]
        f = ndi.gaussian_filter((inv[s2] == j).astype(np.float32), 0.6); v, t = surface(G6, f[:, :, :kk], i0)
        if len(t) >= 8: mv.append((v, t)); vols.append(cnt[j] * V1)
    v, t = M.merge(mv); cytoA = float(((Lc == A)[:, :, :kc]).sum() * V1); cytoB = float(((Lc == B)[:, :, :kc]).sum() * V1)
    add('mitochondria', v, t, dict(shown=len(mv), in_cell_a=int((ok & (inA >= inB)).sum()), in_cell_b=int((ok & (inB > inA)).sum()), volume_shown_um3=float(np.sum(vols)), surface_um2=M.area(v, t),
                                   share_of_the_opened_parts=float(np.sum(vols) / (cytoA + cytoB)), volume_um3_p10_p50_p90=pct(vols, [10, 50, 90]),
                                   whole_cell_a=mj['per_cell'][str(A)], whole_cell_b=mj['per_cell'][str(B)],
                                   rule='ids of mito_seg at 128 nm with at least half of their voxels behind the cut in cell A or B; each id its own closed surface, cut flat at the plane'), per_object=True, min_tris=16)
    del inv, Lc, mobj
    # ---- lumen at 128 nm: the extracellular label opened by 0.38 um, where the 256 nm lumen (grown by 0.5 um) is
    eo = ecs > 0.5; lum = ndi.binary_opening(eo, iterations=3) & ndi.binary_dilation(lumc, iterations=4); del lumc
    # ---- the wall of the sinusoids: neither lumen nor hepatocyte body, within 2.5 um of a lumen and connected to it; front 8 um only
    hbody = ndi.binary_opening(np.isin(lab, hep_ids), iterations=3)
    wall = (~lum) & (~hbody) & (dlum < WALL_REACH) & inside
    wl, wn = ndi.label(wall | lum); keep = np.zeros(wn + 1, bool); keep[np.unique(wl[lum])] = True; keep[0] = False; wall &= keep[wl]; del wl
    k0 = kc - int(round(WALL_DEPTH / H1)); drawn = wall[:, :, k0 - 4:] & ~ndi.binary_dilation(hbody[:, :, k0 - 4:], iterations=1)       # drawn one voxel (0.13 um) clear of the hepatocytes, so that the two surfaces do not lie in each other
    f = ndi.gaussian_filter(drawn.astype(np.float32), 0.8)[:, :, 4:4 + kc - k0]; del drawn
    v, t = surface(GS, f, (0, 0, k0), level=0.45); v, t = M.weld(v, t, 1e-3); v, t = M.drop_small(v, t, min_area=1.0)
    shell = ndi.binary_dilation(wall, iterations=1) & hbody; shell[:, :, kc:] = False; dl128 = edt(~lum) * np.float32(H1); th = dl128[shell] - H1; del shell, dl128
    wb = wall[:, :, :kc]; pm1 = from_levels(dl, GS, 'pm_seg', 5) > 0.5
    add('sinusoid_wall', v, t, dict(depth_shown_um=WALL_DEPTH, volume_shown_um3=float(wall[:, :, k0:kc].sum() * V1), wall_volume_per_lumen_volume_in_slab=float(wb.sum() / lum[:, :, :kc].sum()),
                                    thickness_um_p10_p50_p90=pct(th, [10, 50, 90]), share_labelled_extracellular=float(eo[:, :, :kc][wb].mean()), share_labelled_plasma_membrane=float(pm1[:, :, :kc][wb].mean()),
                                    rule='what is neither lumen nor hepatocyte body (hepatocyte regions opened by 0.38 um) within 2.5 um of a lumen and connected to it; thickness = distance to the lumen from the hepatocyte bodies that border the wall (front 14 um of the block, at 128 nm)'))
    # ---- bile canaliculi at 64 nm, round the two opened cells: extracellular label further than 2.5 um from any lumen, at least 0.2 um
    #      thick (opened by one voxel), 0.05 um3 or more, not wider than 1.5 um, with two or more hepatocytes at its sides
    far = (dlum >= WALL_REACH) & inside; heplab = np.where(np.isin(lab, hep_ids), lab, 0).astype(np.uint16); del eo, lum, dlum, ecs, hbody, wall, wb, pm1
    G4 = Grid(0.064, x=(G6.lo[0], G6.hi[0]), y=(G6.lo[1], G6.hi[1]), z=(SLAB, 0.512)); kc4 = G4.kcut; V4 = 0.064 ** 3
    e4 = from_levels(dl, G4, 'ecs_seg', 4, order=0) > 0
    up = lambda a: a[cb][:, :, :kc + 4].repeat(2, 0).repeat(2, 1).repeat(2, 2)[:G4.shape[0], :G4.shape[1], :G4.shape[2]]
    can = ndi.binary_opening(e4 & up(far), iterations=1); can[:, :, kc4:] = False; del far
    h4 = up(heplab); del heplab; cl, cn = ndi.label(can); del can; cobj = ndi.find_objects(cl); crow = []; cv = []
    for i in range(1, cn + 1):
        sl = cobj[i - 1]; s2 = tuple(slice(max(s.start - 6, 0), min(s.stop + 6, d)) for s, d in zip(sl, cl.shape)); m = cl[s2] == i; vol = m.sum() * V4
        if vol < 0.05: continue
        near = ndi.binary_dilation(m, iterations=6) & ~m; ls, cs = np.unique(h4[s2][near], return_counts=True); okc = ls[(ls > 0) & (cs >= 40)]
        wide = 2 * ndi.distance_transform_edt(np.pad(m, 1)).max() * 0.064
        if len(okc) < 2 or wide > 1.5 or not (set(int(x) for x in okc) & {A, B}): continue
        i0 = [s.start for s in s2]; f = ndi.gaussian_filter(m.astype(np.float32), 0.8); v, t = surface(G4, f[:, :, :kc4 - i0[2]], i0, level=0.45)
        if len(t) < 8: continue
        Vc, Ac = M.signed_volume(v, t), M.area(v, t); ext = np.sort(np.ptp(v, axis=0))[::-1]
        cv.append((v, t)); crow.append(dict(volume_um3=float(vol), widest_ball_um=float(wide), width_um_4V_over_A=float(4 * Vc / Ac), longest_extent_um=float(ext[0]), between_cells=[int(x) for x in okc]))
    v, t = M.merge(cv); wd = [r['width_um_4V_over_A'] for r in crow]; wt = [r['volume_um3'] for r in crow]
    add('canaliculi', v, t, dict(pieces_shown=len(crow), volume_shown_um3=float(sum(wt)), surface_shown_um2=M.area(v, t), width_um_4V_over_A_all=float(4 * M.signed_volume(v, t) / M.area(v, t)),
                                 width_um_4V_over_A_p10_p50_p90=pct(wd, [10, 50, 90]), widest_ball_um_p10_p50_p90=pct([r['widest_ball_um'] for r in crow], [10, 50, 90]),
                                 longest_piece_um=float(max(r['longest_extent_um'] for r in crow)), pieces=sorted(crow, key=lambda r: -r['volume_um3'])[:12],
                                 rule='pieces of the extracellular label (64 nm) further than 2.5 um from any sinusoid lumen, opened by one voxel (takes off sheets thinner than 0.2 um), of 0.05 um3 or more, not wider than 1.5 um, with two or more hepatocytes within 0.4 um, one of them cell A or B; behind the cut, to a depth of 14 um'), per_object=True, min_tris=24)
    del cl, e4, h4, lab, inside

    # ================= the ER: one window on the cut face of cell A, at 16 nm =================
    w = ER_WIN; G1 = Grid(w['h'], x=w['x'], y=w['y'], z=(-w['depth'], 0.0)); wv = (w['x'][1] - w['x'][0]) * (w['y'][1] - w['y'][0]) * w['depth']
    er = from_levels(dl, G1, 'er_seg', 2, margin_um=0.3); mt = from_levels(dl, G1, 'mito_seg', 0, margin_um=0.3); nu = from_levels(dl, G1, 'nucleus_seg', 0, margin_um=0.3)
    er128 = from_levels(dl, G1, 'er_seg', 5, margin_um=0.5)
    mt128 = from_levels(dl, G1, 'mito_seg', 3, margin_um=0.5)
    f = ndi.gaussian_filter(er, 0.6); v, t = surface(G1, f); v, t = M.weld(v, t, 1e-4); v, t = M.drop_small(v, t, min_area=0.02)
    erv = float((er > 0.5).mean()); cyto = float(1 - (nu > 0.5).mean())
    add('er', v, t, dict(window_um=[round(w['x'][1] - w['x'][0], 3), round(w['y'][1] - w['y'][0], 3), w['depth']], window_x_um=list(w['x']), window_y_um=list(w['y']), grid_nm=16,
                         er_share_of_window=erv, the_same_from_the_128_nm_level=float((er128 > 0.5).mean()), mito_share_of_window=float((mt > 0.5).mean()), mito_share_of_window_from_the_128_nm_level=float((mt128 > 0.5).mean()), nucleus_share_of_window=float((nu > 0.5).mean()),
                         er_share_of_window_cytoplasm=erv / cyto, surface_um2=M.area(v, t), surface_um2_per_um3_of_window=M.area(v, t) / wv, pieces=int(M.components(v, t)[0])))

    meas['er_sampled_at_16_nm'] = er_samples(dl, fl('lab')); del er, mt, nu, er128, mt128
    print('er samples', f'{time.time() - t0:.0f}s peak {lowmem.peak_mb():.0f} MB', flush=True)

    # ================= write =================
    order = ['hepatocyte_a', 'hepatocyte_b', 'hepatocytes_whole', 'nuclei', 'mitochondria', 'er', 'sinusoid', 'sinusoid_wall', 'lining_nuclei', 'canaliculi']
    scene = {}
    for n in order:
        v, t = parts[n]; scene[n] = (to_scene(v), t.astype(np.uint32)); b = scene[n][0]
        meas[n]['bbox_scene_um'] = [[round(float(x), 2) for x in b.min(0)], [round(float(x), 2) for x in b.max(0)]]
        if n not in ('hepatocyte_a', 'hepatocyte_b'): assert M.signed_volume(*scene[n]) > 0, n          # closed parts wind outward
    meas['total_triangles'] = int(sum(len(t) for _, t in scene.values()))
    meas['whole_field'] = fld['M']; meas['whole_field']['mitochondria'] = {k: v for k, v in mj.items() if k != 'per_cell'}
    from common import save
    os.makedirs(out, exist_ok=True); save(os.path.join(out, 'micro-liverreal.glb'), scene)
    meas['peak_memory_mb_of_build'] = round(lowmem.peak_mb()); json.dump(meas, open(os.path.join(out, 'measurements.json'), 'w'), indent=1)
    print('total triangles', meas['total_triangles'], f'{time.time() - t0:.0f}s, peak memory {lowmem.peak_mb():.0f} MB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
