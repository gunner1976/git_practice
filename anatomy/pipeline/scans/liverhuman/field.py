"""Stage 1: the whole deposited stack of EMPIAR-13356 on a grid of 256 x 256 nm and 200 nm between slices (every fourth
slice). Finds the single hepatocytes, the nuclei, and measures cells, nuclei, the marked capillary, the endothelial
cells, the bile ductule and the portal vein branch. Usage: python3 -I field.py <reduced dir> <out dir>

HOW THE CELLS ARE FOUND. The hepatocyte mask is one binary mask for all hepatocytes; in each slice the cells are
separated by an unmarked band 1 to 2 um wide (the 'cell boundary' mask lies there), but through the stack the masks of
neighbouring cells touch. So: the distance of every marked voxel from the nearest unmarked one is computed; each region
deeper than 2.5 um is a seed; the seeds are grown by a watershed on the distance until they meet. A WHOLE hepatocyte is
a region that does not touch the first or last slice nor the edge of the imaged field, holds at least one nucleus and
has between 2,500 and 12,000 cubic um.
All sizes use the voxel the authors use in their own annotation files: 8 x 8 nm pixels, 50 nm from slice to slice."""
import sys, os, json, time
import numpy as np
from scipy import ndimage as ndi
from skimage.segmentation import watershed
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
from vol import edt, load256, crop_box

HX, HZ = 0.256, 0.2; S = (HZ, HX, HX); VOX = HX * HX * HZ
def pct(a, q): return [round(float(x), 3) for x in np.percentile(np.asarray(a, float), q)]


def main(red, out):
    t0 = time.time(); M = {}
    hepo, zs = load256(red, 'hepatocyte'); h = hepo > 127
    nz, ny, nx = h.shape
    # the imaged field: the box round everything that is marked in any class
    anyc = h.any(0)
    for k in ('portalvein', 'cholangiocyte', 'endothelial', 'sinusoid', 'bileduct'):
        a, _ = load256(red, k); anyc |= (a > 127).any(0); del a
    ys, xs = np.where(anyc); field = [int(ys.min()), int(ys.max()) + 1, int(xs.min()), int(xs.max()) + 1]
    fvol = (field[1] - field[0]) * (field[3] - field[2]) * HX * HX * nz * HZ
    M['stack'] = dict(slices_deposited=597, slice_nm=50, pixel_nm=8, canvas_pixels=[20000, 20000], depth_um=round(597 * 0.05, 2),
                      marked_field_um=[round((field[3] - field[2]) * HX, 1), round((field[1] - field[0]) * HX, 1)], marked_field_box_um_x0_x1_y0_y1=[round(field[2] * HX, 1), round(field[3] * HX, 1), round(field[0] * HX, 1), round(field[1] * HX, 1)],
                      field_volume_um3=round(fvol), survey_grid_nm=[256, 256, 200])
    share = dict(hepatocyte=float(h.sum() * VOX / fvol))
    # --- cells
    d = edt(h, S)
    seeds, ns = ndi.label(d > 2.5)
    np.negative(d, out=d); lab = watershed(d, seeds, mask=h).astype(np.uint16); del d, seeds, h, hepo
    n = int(lab.max()) + 1; vol = np.bincount(lab.ravel(), minlength=n) * VOX
    zedge = np.zeros(n, bool); zedge[np.unique(lab[0])] = True; zedge[np.unique(lab[-1])] = True
    obj = ndi.find_objects(lab); fedge = np.zeros(n, bool); m3 = 3      # within 0.8 um of the edge of the marked field
    for c in range(1, n):
        sl = obj[c - 1]
        if sl is None: continue
        fedge[c] = sl[1].start < field[0] + m3 or sl[1].stop > field[1] - m3 or sl[2].start < field[2] + m3 or sl[2].stop > field[3] - m3
    print('cells', ns, round(time.time() - t0), 's, peak', round(lowmem.peak_mb()), 'MB', flush=True)
    # the territory of each cell: its mask grown by up to 0.8 um into the unmarked band round it (for the mitochondria that lie in that band)
    dout, idx = ndi.distance_transform_edt(lab[::2, ::2, ::2] == 0, sampling=(2 * HZ, 2 * HX, 2 * HX), return_indices=True)
    terr2 = lab[::2, ::2, ::2][idx[0], idx[1], idx[2]]; terr2[dout > 0.8] = 0; del dout, idx
    # --- mitochondria: share of each cell
    mito, _ = load256(red, 'mito'); share['mitochondria'] = float(mito.sum() / 255.0 * VOX / fvol)
    msum = np.bincount(lab.ravel(), mito.ravel(), n) / 255.0 * VOX
    tv = np.bincount(terr2.ravel(), minlength=n) * VOX * 8; tm = np.bincount(terr2.ravel(), mito[::2, ::2, ::2].ravel(), n) / 255.0 * VOX * 8
    mito_in_hep = float(msum[1:].sum() / (mito.sum() / 255.0 * VOX)); del mito, terr2
    # --- nuclei
    nuco, _ = load256(red, 'nucleus'); share['nucleus'] = float(nuco.sum() / 255.0 * VOX / fvol)
    nsum = np.bincount(lab.ravel(), nuco.ravel(), n) / 255.0 * VOX
    nb = nuco > 127; del nuco
    nlab, nn = ndi.label(nb); nlab = nlab.astype(np.uint16); nobj = ndi.find_objects(nlab); nrows = []
    for i in range(1, nn + 1):
        sl = nobj[i - 1]; m = nlab[sl] == i; v = float(m.sum() * VOX)
        if v < 20: continue
        p = np.argwhere(m).astype(float) * S; c = p.mean(0) + [s.start * q for s, q in zip(sl, S)]
        q = p - p.mean(0); ax = np.sqrt(np.maximum(np.linalg.eigvalsh(q[:, 1:].T @ q[:, 1:] / len(q)), 0)) * 4        # in the slice plane: axes of the ellipse with the same moments
        height = (sl[0].stop - sl[0].start) * HZ
        # two nuclei that touch: along its longest axis the piece has a neck (a cross-section under 0.6 of the fuller one on each side)
        w3, v3 = np.linalg.eigh(q.T @ q / len(q)); hist = np.histogram(q @ v3[:, -1], bins=14)[0].astype(float)
        parts = 2 if any(hist[k] < 0.6 * min(hist[:k].max(), hist[k + 1:].max()) for k in range(2, 12)) else 1
        ls, cs = np.unique(lab[sl][m], return_counts=True); cell = int(ls[np.argmax(cs)]); inside = float(cs.max() / cs.sum())
        nrows.append(dict(piece=i, volume_um3=round(v, 1), centre_um_zyx=[round(float(x), 2) for x in c], centre_slice=int(round(c[0] / 0.05)), width_um=[round(float(ax[1]), 2), round(float(ax[0]), 2)], height_um=round(height, 2),
                          widest_section_um2=round(float(m.sum((1, 2)).max() * HX * HX), 1), nuclei=max(1, int(parts)), cell=cell, fraction_in_cell=round(inside, 3),
                          cut_by_stack_face=bool(sl[0].start == 0 or sl[0].stop == nz)))
    del nb
    per_cell = {}
    for r in nrows:
        if r['cell'] > 0 and r['fraction_in_cell'] > 0.6: per_cell.setdefault(r['cell'], []).append(r)
    wn = [r for r in nrows if not r['cut_by_stack_face']]
    single = [r for r in wn if r['nuclei'] == 1]
    M['nuclei'] = dict(pieces_over_20_um3=len(nrows), whole_pieces=len(wn), whole_pieces_that_are_two_touching_nuclei=int(sum(r['nuclei'] == 2 for r in wn)),
                       single_whole_nuclei=len(single), volume_um3_p10_p50_p90=pct([r['volume_um3'] for r in single], [10, 50, 90]), volume_um3_min_max=[min(r['volume_um3'] for r in single), max(r['volume_um3'] for r in single)],
                       width_in_the_slice_plane_um_p50=float(np.median([np.mean(r['width_um']) for r in single])), height_along_the_stack_um_p50=float(np.median([r['height_um'] for r in single])),
                       ball_of_median_volume_um=float((6 * np.median([r['volume_um3'] for r in single]) / np.pi) ** (1 / 3)),
                       rule='a piece of the nucleus mask over 20 um3; it counts as two touching nuclei if it has a neck: along its longest axis a cross-section under 0.6 of the fuller one on each side')
    # --- the marked capillary ("sinusoid" mask), endothelial cells, bile duct lumen, cholangiocytes, portal vein
    sin, _ = load256(red, 'sinusoid'); lum = sin > 127; share['capillary_lumen'] = float(sin.sum() / 255.0 * VOX / fvol); del sin
    cbx = crop_box(lum, 4); din = edt(lum[cbx], S, halo=40, core=30)
    ridge = (din == ndi.maximum_filter(din, footprint=np.ones((5, 5, 5), bool))) & (din > 0.6)
    width = 2 * din[ridge].astype(np.float64); del din, ridge
    ll, ln = ndi.label(lum); lsz = np.bincount(ll.ravel())[1:] * VOX; del ll
    # distance of every hepatocyte voxel to the nearest marked lumen, on a grid twice as coarse (exact, no cap)
    dfar = ndi.distance_transform_edt(~lum[::2, ::2, ::2], sampling=(2 * HZ, 2 * HX, 2 * HX)).astype(np.float32)
    lab2 = lab[::2, ::2, ::2]
    end, _ = load256(red, 'endothelial'); eb = end > 127; share['endothelial_cells'] = float(end.sum() / 255.0 * VOX / fvol); del end
    el, en = ndi.label(eb); esz = np.bincount(el.ravel())[1:] * VOX; del el
    # how much of the lumen's wall has a marked endothelial cell within 0.8 um
    shell = ndi.binary_dilation(lum[cbx], iterations=1) & ~lum[cbx]
    de = edt(~eb[cbx], S, halo=8, core=40)
    cover = float((de[shell] < 0.8).mean()); del de, shell
    M['capillary'] = dict(mask='humanliver_sinusoid_mask ("Sinusoidal capillary mask")', lumen_share_of_marked_field=share['capillary_lumen'], lumen_volume_um3=float(lum.sum() * VOX),
                          pieces_over_5_um3=int((lsz > 5).sum()), largest_piece_share=float(lsz.max() / lsz.sum()),
                          width_um_p10_p50_p90=pct(width, [10, 50, 90]), width_rule='twice the distance to the wall at the local maxima of that distance (the widest ball that fits there); distances with 50 nm slices',
                          wall_with_a_marked_endothelial_cell_within_0p8_um=cover)
    M['endothelial_cells'] = dict(pieces_over_5_um3=int((esz > 5).sum()), volume_um3_p10_p50_p90=pct(esz[esz > 5], [10, 50, 90]), total_um3=float(esz.sum()))
    del eb
    bd, _ = load256(red, 'bileduct'); bb = bd > 127; share['bile_duct_lumen'] = float(bd.sum() / 255.0 * VOX / fvol); del bd
    q = np.argwhere(bb) * S; bb0 = bb; bb = bb[crop_box(bb, 4)]
    dbd = edt(bb, S, halo=30, core=30); rb = (dbd == ndi.maximum_filter(dbd, footprint=np.ones((5, 5, 5), bool))) & (dbd > 0.4)
    M['bile_ductule'] = dict(lumen_volume_um3=float(bb.sum() * VOX), lumen_width_um_p10_p50_p90=pct(2 * dbd[rb], [10, 50, 90]), lumen_extent_um_zyx=[round(float(x), 1) for x in (q.max(0) - q.min(0))])
    del dbd, rb, bb, bb0
    ch, _ = load256(red, 'cholangiocyte'); cb = ch > 127; share['cholangiocytes'] = float(ch.sum() / 255.0 * VOX / fvol); del ch
    cl, cn = ndi.label(cb); csz = np.bincount(cl.ravel())[1:] * VOX; del cl, cb
    M['bile_ductule'].update(cholangiocyte_pieces_over_20_um3=int((csz > 20).sum()), cholangiocyte_piece_volume_um3_p10_p50_p90=pct(csz[csz > 20], [10, 50, 90]), cholangiocyte_total_um3=float(csz.sum()))
    pv, _ = load256(red, 'portalvein'); pb = pv > 127; share['portal_vein_lumen'] = float(pv.sum() / 255.0 * VOX / fvol); del pv
    area = pb.sum((1, 2)) * HX * HX; q = np.argwhere(pb.any(0)) * HX
    M['portal_vein'] = dict(lumen_volume_um3=float(pb.sum() * VOX), cross_section_um2_min_mean_max=[round(float(area.min())), round(float(area.mean())), round(float(area.max()))],
                            extent_in_the_slice_plane_um_yx=[round(float(x), 1) for x in (q.max(0) - q.min(0))], reaches_the_edge_of_the_field=True)
    del pb
    M['stack']['class_share_of_marked_field'] = {k: round(v, 4) for k, v in share.items()}
    M['stack']['share_of_the_mitochondria_mask_inside_the_hepatocyte_mask'] = round(mito_in_hep, 3)
    # --- hepatocytes
    hep = vol > 500; hep[0] = False
    rows = []
    for c in range(1, n):
        if not hep[c]: continue
        sl = obj[c - 1]; m = lab[sl] == c; p = np.argwhere(m).astype(float) * S; ctr = p.mean(0) + [s.start * q for s, q in zip(sl, S)]
        dd = dfar[lab2 == c]
        nuc = per_cell.get(c, [])
        rows.append(dict(cell=c, volume_um3=round(float(vol[c])), whole=bool(not zedge[c] and not fedge[c] and len(nuc) > 0 and 2500 < vol[c] < 12000), cut_by_stack_face=bool(zedge[c]), at_edge_of_field=bool(fedge[c]),
                         centre_um_zyx=[round(float(x), 1) for x in ctr], slices=[int(sl[0].start * 4), int(sl[0].stop * 4 - 4)], extent_um_zyx=[round((s.stop - s.start) * q, 1) for s, q in zip(sl, S)],
                         box_um_y0_y1_x0_x1=[round(sl[1].start * HX, 1), round(sl[1].stop * HX, 1), round(sl[2].start * HX, 1), round(sl[2].stop * HX, 1)],
                         equivalent_diameter_um=round(float((6 * vol[c] / np.pi) ** (1 / 3)), 1),
                         nuclei=int(sum(r['nuclei'] for r in nuc)), nucleus_pieces=[r['piece'] for r in nuc], nuclear_volume_um3=round(float(nsum[c])), nucleus_cut=bool(any(r['cut_by_stack_face'] for r in nuc)),
                         mito_share_of_mask=round(float(msum[c] / vol[c]), 4), mito_share_of_territory=round(float(tm[c] / max(tv[c], 1e-9)), 4), territory_um3=round(float(tv[c])),
                         distance_to_marked_capillary_um_p50_p95_max=pct(dd, [50, 95, 100]) if len(dd) else None))
    whole = [r for r in rows if r['whole']]
    W = lambda k: [r[k] for r in whole]
    allh = dfar[lab2 > 0]
    M['hepatocytes'] = dict(regions_over_500_um3=len(rows), whole=len(whole), whole_with_one_nucleus=int(sum(r['nuclei'] == 1 for r in whole)), whole_with_two_nuclei=int(sum(r['nuclei'] == 2 for r in whole)),
                            volume_um3_min_mean_max=[min(W('volume_um3')), round(float(np.mean(W('volume_um3')))), max(W('volume_um3'))] if whole else None,
                            territory_um3_min_mean_max=[min(W('territory_um3')), round(float(np.mean(W('territory_um3')))), max(W('territory_um3'))] if whole else None,
                            extent_um_mean_zyx=[round(float(np.mean([r['extent_um_zyx'][k] for r in whole])), 1) for k in range(3)] if whole else None,
                            mito_share_of_mask_min_mean_max=[min(W('mito_share_of_mask')), round(float(np.mean(W('mito_share_of_mask'))), 4), max(W('mito_share_of_mask'))] if whole else None,
                            mito_share_of_territory_mean=round(float(np.mean(W('mito_share_of_territory'))), 4) if whole else None,
                            mito_share_of_mask_all_regions=round(float(msum[1:].sum() / vol[1:].sum()), 4), mito_share_of_territory_all_regions=round(float(tm[1:].sum() / tv[1:].sum()), 4),
                            regions_with_two_nuclei=int(sum(r['nuclei'] == 2 for r in rows)), regions_with_one_nucleus=int(sum(r['nuclei'] == 1 for r in rows)), regions_with_no_nucleus_in_the_stack=int(sum(r['nuclei'] == 0 for r in rows)),
                            distance_from_a_hepatocyte_voxel_to_the_marked_capillary_um_p5_p50_p95_max=pct(allh, [5, 50, 95, 100]),
                            hepatocyte_share_of_marked_field=share['hepatocyte'], cells=rows)
    np.savez_compressed(os.path.join(out, 'field_256.npz'), lab=lab.astype(np.uint16), nlab=nlab.astype(np.uint16), field=np.array(field))
    json.dump(dict(M=M, nuclei=nrows), open(os.path.join(out, 'field.json'), 'w'), indent=1)
    print(json.dumps({k: {a: b for a, b in v.items() if a != 'cells'} for k, v in M.items()}, indent=1))
    for r in rows: print({k: r[k] for k in ('cell', 'volume_um3', 'whole', 'cut_by_stack_face', 'at_edge_of_field', 'slices', 'box_um_y0_y1_x0_x1', 'nuclei', 'nucleus_pieces', 'nucleus_cut', 'mito_share_of_mask', 'mito_share_of_territory')})
    for r in nrows: print(r)
    print(round(time.time() - t0), 's, peak memory', round(lowmem.peak_mb()), 'MB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
