"""Is the release's grid squeezed along x, and by how much? Four tests on the downloads, and what the paper's
correction would do to the scene's numbers. Not part of the build; writes <out>/compression_check.json.
Usage: python3 -I check_compression.py <downloads dir> <output dir>

Paper (Shapson-Coe et al. 2024, Methods): "Because cutting these sections caused compression by 28% in the cutting
direction, we adjusted for this by correcting the pixel size to 5.55 x 4 nm". The release keeps 4 x 4 nm (8 x 8 nm
here); the paper does not say which dataset axis is the cutting direction. K = 5.55 / 4 below.
"""
import sys, os, csv, glob, json, collections
import numpy as np
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import h01, neurite, vessels, build

dl, out = sys.argv[1], sys.argv[2]
K = 5.55 / 4.0
R = collections.OrderedDict(paper_factor=K)
rows = list(csv.DictReader(open(os.path.join(dl, 'somas.csv'))))
typ_of = {int(r['soma_id']): r['celltype'] for r in rows}
P = np.array([[float(r['x']) * 8 / 1000, float(r['y']) * 8 / 1000, float(r['z']) * 33 / 1000] for r in rows])
typ = np.array([r['celltype'] for r in rows])

# 1. shape of the cell-body masks: standard deviation of each mask along x, y, z (voxel width removed) -----------
res = np.array([1.024, 1.024, 2.112])
acc = {}
for tf in sorted(glob.glob(os.path.join(dl, 'labels', 'cell_bodies', 'tile_mip3_*.npz'))):
    a, b = [int(x) for x in os.path.basename(tf)[:-4].split('_')[2:]]
    t = np.load(tf)['t']
    idx = np.argwhere(t > 0)
    if not len(idx):
        continue
    ids, inv, cnt = np.unique(t[tuple(idx.T)], return_inverse=True, return_counts=True)
    g = (idx + np.array([a * 256, b * 256, 0]) + 0.5) * res
    s1 = np.stack([np.bincount(inv, weights=g[:, k], minlength=len(ids)) for k in range(3)], 1)
    s2 = np.stack([np.bincount(inv, weights=g[:, k] ** 2, minlength=len(ids)) for k in range(3)], 1)
    zlo = np.full(len(ids), 10 ** 6); np.minimum.at(zlo, inv, idx[:, 2])
    zhi = np.full(len(ids), -1); np.maximum.at(zhi, inv, idx[:, 2])
    for j, i in enumerate(ids.tolist()):
        n0, a1, a2, lo, hi = acc.get(i, (0, np.zeros(3), np.zeros(3), 10 ** 6, -1))
        acc[i] = (n0 + int(cnt[j]), a1 + s1[j], a2 + s2[j], min(lo, int(zlo[j])), max(hi, int(zhi[j])))
sd = collections.defaultdict(list)
for i, (n, a1, a2, lo, hi) in acc.items():
    var = a2 / n - (a1 / n) ** 2 - res ** 2 / 12
    if n >= 40 and lo > 0 and hi < 82 and (var > 0).all():      # whole masks only (not cut by a slab face or a tile)
        sd[typ_of.get(i, '?')].append(np.sqrt(var))
R['cell_body_width_ratio_by_class'] = {k: dict(n=len(v), x_over_y=round(float(np.median(np.array(v)[:, 0] / np.array(v)[:, 1])), 3),
                                               x_over_z=round(float(np.median(np.array(v)[:, 0] / np.array(v)[:, 2])), 3),
                                               z_over_y=round(float(np.median(np.array(v)[:, 2] / np.array(v)[:, 1])), 3)) for k, v in sorted(sd.items()) if len(v) >= 80}

# 2. capillary directions in the box: length-weighted orientation tensor on the release grid ---------------------
grid, origin, sp = vessels.fetch_mask(dl)
nodes, e, r, mask = vessels.centre_lines(grid > 0, origin, sp)
e = vessels.thin_cliques(nodes, e)
nodes, e, r = neurite.prune_twigs(nodes, e, r, 10.0)
paths, deg = neurite.branches(nodes, e)
T = np.zeros((3, 3)); L = 0.0; Lk = 0.0
for p in paths:
    if len(p) < 8:
        continue
    k = neurite.rdp(nodes[p], 1.5)
    S = np.diff(nodes[p][k], axis=0)
    d = np.column_stack([-S[:, 0:1] * h01.E_T + S[:, 1:2] * h01.E_R, -S[:, 2]])      # scene -> release-grid axes
    ln = np.linalg.norm(d, axis=1)
    ok = ln > 3
    d, ln = d[ok], ln[ok]
    T += np.einsum('i,ij,ik->jk', 1 / ln, d, d); L += ln.sum()
    Lk += np.linalg.norm(d * np.array([K, 1, 1]), axis=1).sum()
T /= L
w, vec = np.linalg.eigh(T[:2, :2])
rng = np.random.default_rng(0)
u = rng.normal(size=(300000, 3)); u /= np.linalg.norm(u, axis=1)[:, None]
cal = {}
for s in (0.72, 0.80, 0.85, 0.88, 0.90, 0.95, 1.0):
    d = u * np.array([s, 1, 1]); ln = np.linalg.norm(d, axis=1)
    Tc = np.einsum('i,ij,ik->jk', 1 / ln, d, d) / ln.sum()
    cal[s] = round(float(np.sqrt(Tc[0, 0] / Tc[1, 1])), 3)
R['capillary_directions'] = dict(length_mm=round(L / 1000, 1), tensor_xx_yy_zz=[round(float(T[k, k]), 3) for k in range(3)], tensor_xy=round(float(T[0, 1]), 3),
                                 in_plane_principal_axes_deg=[round(float(np.degrees(np.arctan2(vec[1, k], vec[0, k])) % 180), 1) for k in range(2)],
                                 rms_length_ratio_x_over_y=round(float(np.sqrt(T[0, 0] / T[1, 1])), 3), rms_length_ratio_x_over_z=round(float(np.sqrt(T[0, 0] / T[2, 2])), 3),
                                 rms_length_ratio_y_over_z=round(float(np.sqrt(T[1, 1] / T[2, 2])), 3),
                                 same_ratio_for_isotropic_directions_squeezed_by=cal, length_factor_under_paper_correction=round(Lk / L, 3))

# 3. are the layers perpendicular to the apical dendrites? -------------------------------------------------------
q = h01.to_column(P)
xs = np.arange(-280, 281, 80.0)
m = (typ == 'PYRAMIDAL') & (np.abs(q[:, 0]) < 320) & (q[:, 1] > 500)
top = [np.percentile(q[m & (np.abs(q[:, 0] - x) < 40), 1], 97) for x in xs]
R['tilt_of_pyramidal_onset_across_box_deg_release_grid'] = round(float(np.degrees(np.arctan(np.polyfit(xs, top, 1)[0]))), 1)
R['height_of_pyramidal_onset_by_x_um'] = dict(zip([int(x) for x in xs], [round(float(t)) for t in top]))
M = json.load(open(os.path.join(out, 'measurements.json')))
table = {r['proofread_104_rep']: r for r in rows if r['proofread_104_rep'] != 'NULL' and r['celltype'] not in ('OLIGO', 'MG_OPC')}
C = np.array([1154.0, 2435.0])                  # centre of the upper layer-border circles (release grid)


def leans(c):
    o = []
    for a in M['apical_dendrites_all_proofread_pyramidal']:
        if a['apical_rise_um'] < 300 or a['layer'] in ('L5', 'L6', 'WM'):
            continue
        sid = str(a['segment_id'])
        v, e2, r2 = neurite.fetch_skeleton(dl, 'proofread', int(sid))
        s = np.array([float(table[sid]['x']) * 8 / 1000, float(table[sid]['y']) * 8 / 1000])
        rad = np.hypot(v[:, 0] - C[0], v[:, 1] - C[1]); rs = np.hypot(*(s - C))
        mm = (rad - rs > 150) & (rad - rs < 300) & (np.hypot(v[:, 0] - s[0], v[:, 1] - s[1]) < 400)
        if mm.sum() < 50:
            continue
        d = (v[mm, :2].mean(0) - s) * np.array([c, 1.0])         # the dendrite, as a vector
        rhat = (s - C) / rs
        n = np.array([rhat[0] / c, rhat[1]])                      # the layer normal, transformed as a normal
        o.append(np.degrees(np.arctan2(n[0] * d[1] - n[1] * d[0], n @ d)))
    return np.array(o)


for c, name in ((1.0, 'release_grid'), (K, 'paper_correction')):
    l = leans(c)
    R['apical_dendrite_lean_from_layer_normal_deg_' + name] = dict(n=int(len(l)), median=round(float(np.median(l)), 1), sd=round(float(l.std()), 1))

# 4. the paper's volume ------------------------------------------------------------------------------------------
tis, tres = h01.tissue_mask(dl)
cov = ndimage.gaussian_filter(tis[:, :, 3:39].mean(2), 4)
foot = float((cov > 0.3).sum() * tres[0] * tres[1] / 1e6)
R['tissue_footprint_mm2_release_grid'] = round(foot, 2)
R['tissue_volume_mm3'] = dict(release_grid_175um=round(foot * 0.1747, 3), paper_correction_175um=round(foot * 0.1747 * K, 3), paper_correction_170um=round(foot * 0.170 * K, 3), paper_says=1.05)
R['neurons_per_mm3_whole_dataset'] = dict(release_grid=round(16087 / (foot * 0.1747)), paper_correction=round(16087 / (foot * 0.1747 * K)), paper_says='~16,000')

# 5. what the paper's correction would do to the scene's own numbers (computed by scaling, nothing rebuilt) -------
F = json.load(open(os.path.join(out, 'build_facts.json')))
sc = collections.OrderedDict()
tb = build.soma_table(dl)
cells = []
for name in ('pyramidal', 'interneurons'):
    for cfac in F[name]:
        v, e2, r2 = neurite.fetch_skeleton(dl, 'proofread', cfac['segment_id'])
        e2 = neurite.link_gaps(v, e2, 1.0)
        v, e2, r2 = neurite.prune_twigs(v, e2, r2, 5.0)
        el = np.linalg.norm(v[e2[:, 0]] - v[e2[:, 1]], axis=1)
        elk = np.linalg.norm((v[e2[:, 0]] - v[e2[:, 1]]) * np.array([K, 1, 1]), axis=1)
        row = dict(segment_id=cfac['segment_id'], cable_whole_cell_um=[round(float(el.sum())), round(float(elk.sum()))])
        if 'apical_rise_um' in cfac:
            qs = h01.to_column(v)
            k0 = int(np.linalg.norm(qs - np.array(cfac['soma_xyz_scene']), axis=1).argmin())
            top_i = int(np.abs(qs[:, 1] - cfac['apical_top_y_scene']).argmin())
            d = v[top_i] - v[k0]
            row['soma_to_apical_tip_straight_um'] = [round(float(np.linalg.norm(d))), round(float(np.linalg.norm(d * np.array([K, 1, 1]))))]
        cells.append(row)
sc['neurons_old_new'] = cells
sc['every_volume_and_volume_density'] = 'volumes x %.4f, densities per mm3 / %.4f, equal-volume diameters x %.4f' % (K, K, K ** (1 / 3))
V = F['capillaries']
sc['capillaries_old_new'] = dict(length_density_mm_per_mm3=[V['length_density_mm_per_mm3'], round(V['length_density_mm_per_mm3'] * (Lk / L) / K)],
                                 mean_equal_area_diameter_um=[V['mean_equal_area_diameter_um'], round(V['mean_equal_area_diameter_um'] * float(np.sqrt(K / (Lk / L))), 2)],
                                 volume_fraction_percent=[V['vessel_volume_fraction_percent'], V['vessel_volume_fraction_percent']])
n_up = np.array([np.cos(h01.THETA), np.sin(h01.THETA)])
sc['length_factors_at_the_box'] = dict(along_the_apical_dendrites=round(float(np.linalg.norm(n_up * np.array([K, 1]))), 3),
                                       thickness_measured_square_to_the_layers=round(float(1 / np.linalg.norm(n_up / np.array([K, 1]))), 3),
                                       across_the_column_in_the_section_plane=round(float(np.linalg.norm(h01.E_T * np.array([K, 1]))), 3), through_the_slab=1.0)
R['under_the_paper_correction'] = sc
json.dump(R, open(os.path.join(out, 'compression_check.json'), 'w'), indent=1)
print(json.dumps(R, indent=1))
