"""Measurements for the report, all computed from the H01 downloads: cell counts by type, the geometry of the layer
annotation and the depth of each border along the column, the outer surface of the tissue, cell-body sizes by type
(from soma_sizes.csv, written by measure_somas.py) and the apical dendrites of every proofread pyramidal neuron.
Usage: python3 measure.py <downloads dir> <output dir>   -> <output dir>/measurements.json"""
import sys, os, csv, json, collections
import numpy as np
from scipy import optimize, ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import h01, neurite, build       # noqa: E402

dl, out = sys.argv[1], sys.argv[2]
M = {}
rows = list(csv.DictReader(open(os.path.join(dl, 'somas.csv'))))

# 1. counts ----------------------------------------------------------------------------------------------------------
ct = collections.Counter(r['celltype'] for r in rows)
M['cells_in_table'] = len(rows)
M['count_by_type'] = dict(ct.most_common())
neurons = sum(ct[k] for k in ('PYRAMIDAL', 'INTERNEURON', 'SPINY_ATYPICAL', 'SPINY_STELLATE', 'UNCLASSIFIED_NEURON'))
gl = sum(ct[k] for k in ('OLIGO', 'ASTROCYTE', 'MG_OPC', 'C_SHAPED'))
M['neurons'] = neurons; M['glia'] = gl; M['glia_per_neuron'] = round(gl / neurons, 2)
by = collections.defaultdict(collections.Counter)
for r in rows:
    by[r['layer']][r['celltype']] += 1
M['count_by_layer_and_type'] = {k: dict(v.most_common()) for k, v in sorted(by.items())}

# 2. the layer annotation --------------------------------------------------------------------------------------------
lab, res = h01.layer_labels(dl)
sl = lab[:, :, lab.shape[2] // 2].astype(int)
M['layer_annotation_same_in_every_section'] = bool(all((lab[:, :, k] == lab[:, :, 20]).mean() > 0.9999 for k in range(1, lab.shape[2])))
fits = {}
for a in range(1, 7):
    b = a + 1
    m1 = ((sl[:-1, :] == a) & (sl[1:, :] == b)) | ((sl[:-1, :] == b) & (sl[1:, :] == a))
    m2 = ((sl[:, :-1] == a) & (sl[:, 1:] == b)) | ((sl[:, :-1] == b) & (sl[:, 1:] == a))
    p = np.vstack([np.argwhere(m1), np.argwhere(m2)]) * res[:2] + res[:2] / 2
    f = lambda c: np.hypot(p[:, 0] - c[0], p[:, 1] - c[1]) - c[2]
    c = optimize.least_squares(f, [900, 2300, 1000]).x
    fits['L%d/L%d' % (a, b) if b < 7 else 'L6/white matter'] = dict(centre_um=[round(float(c[0])), round(float(c[1]))], radius_um=round(float(c[2])), rms_um=round(float(np.sqrt((f(c) ** 2).mean())), 1))
M['border_circle_fits_dataset_frame'] = fits

# 3. depth of each border and of the tissue surface along the column ------------------------------------------------
tis, tres = h01.tissue_mask(dl)
half = build.BOX
ys = np.arange(-half[1] - 100, half[1] + 100, 1.0)
prof = {}
for x0 in (-200, -100, 0, 100, 200):
    # borders on this line
    p = h01.from_column(np.column_stack([np.full(len(ys), float(x0)), ys, np.zeros(len(ys))]))
    line = lab[np.clip((p[:, 0] / res[0]).astype(int), 0, lab.shape[0] - 1), np.clip((p[:, 1] / res[1]).astype(int), 0, lab.shape[1] - 1), 20].astype(int)
    b = {}
    for k in range(1, 7):
        j = np.where((line[:-1] == k + 1) & (line[1:] == k))[0]
        if len(j):
            b[k] = float(ys[j[0]] + 0.5)
    # tissue coverage: mean over a strip 80 um wide and the whole slab
    cov = np.zeros(len(ys))
    n = 0
    for dx in np.arange(-40, 41, 8.0):
        p = h01.from_column(np.column_stack([np.full(len(ys), x0 + dx), ys, np.zeros(len(ys))]))
        ix = np.clip((p[:, 0] / tres[0]).astype(int), 0, tis.shape[0] - 1)
        iy = np.clip((p[:, 1] / tres[1]).astype(int), 0, tis.shape[1] - 1)
        cov += tis[ix, iy, 3:39].mean(1); n += 1
    cov = ndimage.uniform_filter1d(cov / n, 15)
    top_region = ys > b[1] + 100
    plateau = float(np.median(cov[(ys > b[1] + 50) & (ys < b[1] + 200)]))
    below = np.where(top_region & (cov < plateau / 2))[0]
    pia = float(ys[below[0]]) if len(below) else None
    prof[str(x0)] = dict(borders_y_scene_um={('L%d/L%d' % (k, k + 1) if k < 6 else 'L6/white matter'): round(v) for k, v in b.items()},
                         tissue_surface_y_scene_um=None if pia is None else round(pia), coverage_plateau_in_layer1=round(plateau, 2))
    if pia is not None and 6 in b:
        edges = [pia] + [b[k] for k in range(1, 7)]
        prof[str(x0)]['thickness_um'] = {('layer %d' % (k + 1)): round(edges[k] - edges[k + 1]) for k in range(6)}
        prof[str(x0)]['thickness_um']['pia to white matter'] = round(pia - b[6])
M['along_lines_parallel_to_column_axis_at_x_scene_um'] = prof
th = [v['thickness_um'] for v in prof.values() if 'thickness_um' in v]
M['thickness_um_mean_of_lines'] = {k: round(float(np.mean([t[k] for t in th]))) for k in th[0]}

# 4. cell-body sizes ------------------------------------------------------------------------------------------------
f = os.path.join(dl, 'soma_sizes.csv')
if os.path.exists(f):
    ss = [r for r in csv.DictReader(open(f)) if float(r['volume_um3']) > 0 and r['clipped'] == '0']
    seen, uniq = set(), []
    for r in ss:
        if r['soma_id'] not in seen:
            seen.add(r['soma_id']); uniq.append(r)
    res_s = {}
    for typ in ['PYRAMIDAL', 'INTERNEURON', 'SPINY_STELLATE', 'SPINY_ATYPICAL', 'ASTROCYTE', 'OLIGO', 'MG_OPC']:
        d = np.array([float(r['eq_diameter_um']) for r in uniq if r['celltype'] == typ])
        v = np.array([float(r['volume_um3']) for r in uniq if r['celltype'] == typ])
        if len(d):
            q = np.percentile(d, [25, 50, 75])
            res_s[typ] = dict(n=int(len(d)), equal_volume_diameter_um_q1_median_q3=[round(float(x), 1) for x in q], volume_um3_median=round(float(np.median(v))))
    M['cell_body_size_by_type'] = res_s
    pyr = [r for r in uniq if r['celltype'] == 'PYRAMIDAL']
    M['pyramidal_cell_body_diameter_um_median_by_layer'] = {k: [round(float(np.median([float(r['eq_diameter_um']) for r in pyr if r['layer'] == k])), 1), sum(1 for r in pyr if r['layer'] == k)]
                                                           for k in sorted(set(r['layer'] for r in pyr)) if sum(1 for r in pyr if r['layer'] == k) >= 5}
    M['cell_body_size_of_cells_used'] = {r['soma_id']: dict(type=r['celltype'], equal_volume_diameter_um=float(r['eq_diameter_um']), extent_um=[float(r['ext_x_um']), float(r['ext_y_um']), float(r['ext_z_um'])])
                                         for r in csv.DictReader(open(f)) if int(r['soma_id']) in {c[1] for c in build.PYRAMIDAL + build.INTERNEURONS + build.ASTROCYTES + build.OLIGODENDROCYTES + build.MICROGLIA}}

# 5. apical dendrites of all proofread pyramidal cells --------------------------------------------------------------
if '--no-apical' not in sys.argv:
    d = json.load(open(os.path.join(dl, 'proofread_segprops.json')))['inline']
    tags = d['properties'][0]['tags']
    tagv = dict(zip(d['ids'], d['properties'][0]['values']))
    M['proofread_cells'] = len(d['ids'])
    M['proofread_tag_counts'] = dict(collections.Counter(tags[i] for v in tagv.values() for i in v).most_common())
    table = {r['proofread_104_rep']: r for r in rows if r['proofread_104_rep'] != 'NULL' and r['celltype'] not in ('OLIGO', 'MG_OPC')}
    ap = []
    for sid, tv in tagv.items():
        t = [tags[i] for i in tv]
        if 'pyramidal' not in t or sid not in table:
            continue
        v, e, r = neurite.fetch_skeleton(dl, 'proofread', int(sid))
        e = neurite.link_gaps(v, e, 1.0)
        v, e, r = neurite.prune_twigs(v, e, r, 5.0)
        c0 = build.soma_xyz(table[sid])[0]
        k = int(np.where(np.linalg.norm(v - c0, axis=1) < 15, r, -1).argmax())
        el = np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1)
        dist = build.geodesic(len(v), e, el, k)
        rad = np.hypot(v[:, 0] - h01.CENTRE[0], v[:, 1] - h01.CENTRE[1])          # distance from the centre of the layer arcs
        top = int(np.where(np.isfinite(dist), rad, -1).argmax())
        ap.append(dict(segment_id=int(sid), layer=[x for x in t if x in ('L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'WM')][0], soma_radial_um=round(float(rad[k])),
                       apical_rise_um=round(float(rad[top] - rad[k])), apical_path_um=round(float(dist[top])),
                       ends_at_slab_face=bool(min(v[top, 2], h01.Z_MAX - v[top, 2]) < 3), cable_um=round(float(el.sum())),
                       soma_inscribed_radius_um=round(float(r[k]), 2)))
        print(len(ap), sid, ap[-1]['layer'], ap[-1]['apical_rise_um'], flush=True)
    M['apical_dendrites_all_proofread_pyramidal'] = ap
    summ = {}
    for L in ('L2', 'L3', 'L4', 'L5', 'L6', 'WM'):
        a = [x for x in ap if x['layer'] == L]
        if a:
            summ[L] = dict(n=len(a), apical_rise_um_median_min_max=[round(float(np.median([x['apical_rise_um'] for x in a]))), min(x['apical_rise_um'] for x in a), max(x['apical_rise_um'] for x in a)],
                           apical_path_um_median=round(float(np.median([x['apical_path_um'] for x in a]))), cut_by_slab_face=sum(x['ends_at_slab_face'] for x in a),
                           soma_inscribed_diameter_um_median=round(float(2 * np.median([x['soma_inscribed_radius_um'] for x in a])), 1))
    M['apical_dendrites_by_layer'] = summ
json.dump(M, open(os.path.join(out, 'measurements.json'), 'w'), indent=1)
print(json.dumps({k: v for k, v in M.items() if k not in ('apical_dendrites_all_proofread_pyramidal', 'count_by_layer_and_type', 'cell_body_size_of_cells_used')}, indent=1))
