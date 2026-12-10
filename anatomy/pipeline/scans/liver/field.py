"""Stage 1: the whole imaged volume of jrc_mus-liver at 256 nm. Finds the cells, the nuclei and the sinusoids, measures
them, and saves the cell labels for the block. Usage: python3 -I field.py <dl dir> <out dir>

HOW THE CELLS ARE FOUND (the data set has no label for single cells). A barrier is made of the plasma-membrane label and
the extracellular-space label; the distance of every other voxel from the barrier is computed; each region further than
1.5 um from any barrier is a seed; the seeds are grown by a watershed on the distance until they meet. A hepatocyte is a
region of more than 1,500 cubic um; a WHOLE hepatocyte is one that does not touch the border of the volume, holds at
least one nucleus of hepatocyte size and has a volume between 3,500 and 9,000 cubic um.
"""
import sys, os, json, time
import numpy as np
from scipy import ndimage as ndi
from skimage.segmentation import watershed
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem, n5
from vol import edt

H = 0.256; VOX = H ** 3
def pct(a, q): return [round(float(x), 3) for x in np.percentile(np.asarray(a, float), q)]


def survey(dl):
    """The label sets reduced to 256 nm: occupancy (the labelled fraction of each 256 nm voxel) of each class. Each is
    saved on its own, so that only the ones in use are in memory."""
    d = os.path.join(dl, 'survey_256'); os.makedirs(d, exist_ok=True)
    spec = dict(pm=('pm_seg', 's5', 2), er=('er_seg', 's5', 2), nuc=('nucleus_seg', 's2', 4), mito=('mito_seg', 's3', 2), ecs=('ecs_seg', 's4', 4))
    def get(k):
        p = os.path.join(d, k + '.npy')
        if not os.path.exists(p):
            name, s, f = spec[k]; a = n5.read_down(dl, 'labels/' + name, s, f, 'frac'); np.save(p, a[:398, :397, :279]); del a
        return np.load(p)
    return get


def nuclei(nuc, lab):
    """Connected pieces of the nucleus label over 20 cubic um, with shape. A piece of hepatocyte size that is more than
    1.9 times as long as it is thick is two touching nuclei (the label joins them)."""
    nlab, nn = ndi.label(nuc > 0.5); obj = ndi.find_objects(nlab); rows = []
    for i in range(1, nn + 1):
        sl = obj[i - 1]; m = nlab[sl] == i; vol = float(m.sum() * VOX)
        if vol < 20: continue
        p = np.argwhere(m).astype(float) * H; c = p.mean(0) + [s.start * H for s in sl] + H / 2; q = p - p.mean(0)
        ax = np.sqrt(np.maximum(np.linalg.eigvalsh(q.T @ q / len(q)), 0)) * 2 * np.sqrt(5)          # axes of the ellipsoid with the same moments
        ls, cs = np.unique(lab[sl][m], return_counts=True); cell = int(ls[np.argmax(cs)]); inside = float(cs.max() / cs.sum())
        edge = any(s.start == 0 or s.stop == d for s, d in zip(sl, nlab.shape))
        rows.append(dict(piece=i, volume_um3=vol, centre_um=[round(float(x), 2) for x in c], axes_um=[round(float(x), 2) for x in ax[::-1]],
                         elongation=float(ax[2] / max(ax[0], 1e-6)), cell=cell, fraction_in_cell=inside, touches_border=bool(edge)))
    for r in rows:
        r['hepatocyte_size'] = bool(r['volume_um3'] >= 190 and r['axes_um'][2] >= 5.5)
        r['nuclei'] = 2 if (r['hepatocyte_size'] and r['elongation'] > 1.9 and r['volume_um3'] > 380) else 1
    return nlab, rows


def main(dl, out):
    t0 = time.time(); get = survey(dl); M = {}
    pm, ecs = get('pm'), get('ecs'); total = pm.size * VOX; share = dict(plasma_membrane=float(pm.mean()), extracellular_space=float(ecs.mean()))
    # --- cells
    barrier = (pm > 0.15) | (ecs > 0.5); del pm
    dist = edt(~barrier); del barrier
    seeds, ns = ndi.label(dist > 6); open_space = ecs > 0.5; del ecs
    np.negative(dist, out=dist)
    lab = watershed(dist, seeds, mask=~open_space); del dist, seeds
    lab = lab.astype(np.int32); n = int(lab.max()) + 1; vol = np.bincount(lab.ravel(), minlength=n) * VOX
    edge = np.zeros(n, bool)
    for a in (lab[0], lab[-1], lab[:, 0], lab[:, -1], lab[:, :, 0], lab[:, :, -1]): edge[np.unique(a)] = True
    print('cells', ns, round(time.time() - t0), 's, peak', round(lowmem.peak_mb()), 'MB', flush=True)
    sums = {}
    for k in ('mito', 'er', 'nuc'):
        a = get(k); share[dict(mito='mitochondria', er='endoplasmic_reticulum', nuc='nucleus')[k]] = float(a.mean())
        sums[k] = np.zeros(n)
        for x0 in range(0, lab.shape[0], 64): sums[k] += np.bincount(lab[x0:x0 + 64].ravel(), a[x0:x0 + 64].ravel(), n) * VOX
        if k != 'nuc': del a
    msum, esum, nsum, nuc = sums['mito'], sums['er'], sums['nuc'], a
    M['imaged_volume'] = dict(size_um=[round(s * H, 1) for s in lab.shape], volume_um3=round(total), survey_voxel_nm=256, label_share_of_volume=share)
    # --- nuclei
    nlab, nrows = nuclei(nuc, lab); del nuc
    hep_n = [r for r in nrows if r['hepatocyte_size']]; small = [r for r in nrows if not r['hepatocyte_size']]
    per_cell = {}
    for r in hep_n:
        if r['fraction_in_cell'] > 0.8: per_cell.setdefault(r['cell'], []).append(r)
    single = [r for r in hep_n if r['nuclei'] == 1 and not r['touches_border']]
    v1 = np.array([r['volume_um3'] for r in single]); pair = np.array([r['volume_um3'] / 2 for r in hep_n if r['nuclei'] == 2 and not r['touches_border']])
    eachv = np.concatenate([v1, pair, pair])
    cls = lambda v: 'about 215 um3' if v < 320 else 'about 430 um3' if v < 640 else 'about 850 um3'
    counts = {}
    for v in eachv: counts[cls(v)] = counts.get(cls(v), 0) + 1
    M['nuclei'] = dict(pieces_over_20_um3=len(nrows), hepatocyte_size_pieces=len(hep_n), pieces_that_are_two_touching_nuclei=int(sum(r['nuclei'] == 2 for r in hep_n)),
                       hepatocyte_nuclei_counted=int(sum(r['nuclei'] for r in hep_n)), hepatocyte_nuclei_by_volume_class=counts,
                       volume_um3_of_small_class_p10_p50_p90=pct(eachv[eachv < 320], [10, 50, 90]), volume_um3_of_middle_class_p10_p50_p90=pct(eachv[(eachv >= 320) & (eachv < 640)], [10, 50, 90]),
                       diameter_um_of_small_class_p50=float((6 * np.median(eachv[eachv < 320]) / np.pi) ** (1 / 3)), diameter_um_of_middle_class_p50=float((6 * np.median(eachv[(eachv >= 320) & (eachv < 640)]) / np.pi) ** (1 / 3)),
                       other_nuclei=len(small), other_nuclei_volume_um3_p10_p50_p90=pct([r['volume_um3'] for r in small], [10, 50, 90]),
                       other_nuclei_axes_um_p50=[float(np.median([r['axes_um'][k] for r in small])) for k in range(3)],
                       rule='hepatocyte size: at least 190 um3 and at least 5.5 um thick; two touching nuclei: over 380 um3 and more than 1.9 times as long as thick')
    # --- sinusoid lumen: the extracellular label opened by 0.5 um (drops the space of Disse, canaliculi and clefts), pieces over 100 um3
    lum = ndi.binary_opening(open_space, iterations=2); del open_space; ll, ln = ndi.label(lum); lsz = np.bincount(ll.ravel()) * VOX
    big = lsz > 100; big[0] = False; lum = big[ll]; del ll
    din = edt(lum) * np.float32(H)
    ridge = (din == ndi.maximum_filter(din, size=5)) & (din > 1.0)             # the middle of the lumen: local maxima of the distance to its wall
    width = 2 * din[ridge].astype(np.float64); del din, ridge
    dout = edt(~lum) * np.float32(H)      # exact up to 16.4 um, capped there
    M['sinusoids'] = dict(lumen_share_of_volume=float(lum.mean()), lumen_volume_um3=float(lum.sum() * VOX), separate_pieces=int((lsz[1:] > 100).sum()),
                          width_um_p10_p50_p90=pct(width, [10, 50, 90]), width_um_volume_weighted_mean=float(np.average(width, weights=width ** 2)),
                          rule='lumen = extracellular label opened by 0.5 um, pieces over 100 um3; width = twice the distance to the wall at the local maxima of that distance (the widest ball that fits there)')
    # --- hepatocytes
    hep = (vol > 1500) & (msum / np.maximum(vol, 1) > 0.08); hep[0] = False
    whole = [c for c in range(1, n) if hep[c] and not edge[c] and 3500 < vol[c] < 9000 and c in per_cell]
    rows = []
    obj = ndi.find_objects(lab)
    for c in whole:
        sl = obj[c - 1]; m = lab[sl] == c; p = np.argwhere(m).astype(float) * H; q = p - p.mean(0); ax = np.sqrt(np.linalg.eigvalsh(q.T @ q / len(q))) * 2 * np.sqrt(5)
        d = dout[sl][m]; nn = int(sum(r['nuclei'] for r in per_cell[c])); nv = float(sum(r['volume_um3'] for r in per_cell[c]))
        rows.append(dict(cell=c, volume_um3=round(float(vol[c])), equivalent_diameter_um=float((6 * vol[c] / np.pi) ** (1 / 3)), axes_um=[round(float(x), 1) for x in ax[::-1]],
                         centre_um=[round(float(x), 1) for x in (p.mean(0) + [s.start * H for s in sl] + H / 2)],
                         nuclei=nn, nuclear_volume_um3=round(nv), mito_share=float(msum[c] / vol[c]), mito_share_of_cytoplasm=float(msum[c] / (vol[c] - nsum[c])),
                         er_share=float(esum[c] / vol[c]), er_share_of_cytoplasm=float(esum[c] / (vol[c] - nsum[c])), nucleus_share=float(nsum[c] / vol[c]),
                         distance_to_lumen_um_p50_p95_max=pct(d, [50, 95, 100]), touches_lumen=bool(d.min() < 1.5)))
    W = lambda k: [r[k] for r in rows]
    alld = np.concatenate([dout[obj[c - 1]][lab[obj[c - 1]] == c] for c in whole])
    hepvox = hep[lab]
    M['hepatocytes'] = dict(regions_over_1500_um3=int(hep.sum()), whole=len(rows), whole_with_one_nucleus=int(sum(r['nuclei'] == 1 for r in rows)), whole_with_two_nuclei=int(sum(r['nuclei'] == 2 for r in rows)),
                            volume_um3_min_mean_max=[min(W('volume_um3')), round(float(np.mean(W('volume_um3')))), max(W('volume_um3'))],
                            equivalent_diameter_um_min_mean_max=[round(min(W('equivalent_diameter_um')), 1), round(float(np.mean(W('equivalent_diameter_um'))), 1), round(max(W('equivalent_diameter_um')), 1)],
                            axes_um_mean=[round(float(np.mean([r['axes_um'][k] for r in rows])), 1) for k in range(3)],
                            mito_share_of_cell_min_mean_max=[round(min(W('mito_share')), 3), round(float(np.mean(W('mito_share'))), 3), round(max(W('mito_share')), 3)],
                            mito_share_of_cytoplasm_mean=round(float(np.mean(W('mito_share_of_cytoplasm'))), 3),
                            er_share_of_cell_min_mean_max=[round(min(W('er_share')), 3), round(float(np.mean(W('er_share'))), 3), round(max(W('er_share')), 3)],
                            er_share_of_cytoplasm_mean=round(float(np.mean(W('er_share_of_cytoplasm'))), 3),
                            nucleus_share_of_cell_mean=round(float(np.mean(W('nucleus_share'))), 3),
                            whole_cells_touching_a_lumen=int(sum(W('touches_lumen'))),
                            distance_from_a_point_of_a_whole_hepatocyte_to_the_nearest_lumen_um_p50_p95_max=pct(alld, [50, 95, 100]),
                            the_same_for_all_hepatocyte_voxels_um_p50_p95=pct(dout[hepvox], [50, 95]),
                            hepatocyte_share_of_volume=float(hepvox.mean()), cells=rows)
    np.savez_compressed(os.path.join(dl, 'field_256.npz'), lab=lab.astype(np.uint16), lum=lum, hep=hep, dout=dout.astype(np.float16))
    json.dump(dict(M=M, nuclei=nrows, region_volume_um3={int(c): round(float(vol[c])) for c in range(1, n) if vol[c] > 20}), open(os.path.join(out, 'field.json'), 'w'), indent=1)
    print(json.dumps({k: {a: b for a, b in v.items() if a != 'cells'} for k, v in M.items()}, indent=1)); print(round(time.time() - t0), 's, peak memory', round(lowmem.peak_mb()), 'MB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
