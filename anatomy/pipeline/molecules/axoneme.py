"""The 9 + 2 axoneme of cilia and of the sperm tail from real structures (Protein Data Bank and Electron Microscopy
Data Bank, both CC0), for the scene of that name.

    python3 -I axoneme.py <work dir>
        work dir holds dl/8J07.cif.gz (https://files.rcsb.org/download/8J07.cif.gz) and dl/emd_<n>.map.gz for
        n = 27464 27465 27466 27467 27468 27469 27470 27471 27473 27463
        (https://ftp.ebi.ac.uk/pub/databases/emdb/structures/EMD-<n>/map/emd_<n>.map.gz)
        writes ../../web/public/assets/micro-axoneme.glb and axoneme.json (what was used, left out and measured)

  8J07       one 96-nm repeat of a doublet microtubule of a human airway cilium with its inner proteins, outer and inner
             dynein arms, radial spokes and nexin-dynein regulatory complex: an atomic model of 3.16 million atoms in
             974 chains, built into single-particle cryo-EM maps (EMD-35888, 4.1 A; Walton, Gui, Velkova et al. 2023,
             Nature 618:625). The cilia grew on nasal cells of a healthy volunteer cultured at an air-liquid interface.
             It is an INTEGRATIVE model: tubulin and the inner proteins are built into density at near-atomic
             resolution; the dynein arms, radial spokes and regulatory complex are predicted (AlphaFold2) and homology
             models placed in maps of lower local resolution, the dynein motors all in one state (after the power
             stroke), and their microtubule-binding tips are included although no density was seen for them.
  EMD-27464 to 27471 and 27473
             the nine doublets (1 to 9) of the axoneme of human sperm tails, each the average of 632 to 704 pieces of
             cryo-electron tomograms of whole frozen sperm (34 to 35 A; Chen, Greenan, Shiozaki et al. 2023, Nat Struct
             Mol Biol 30:360). DENSITY MAPS, not models: drawn as the surface at the depositors' own contour level (0.1).
  EMD-27463  the central pair of the same sperm tails, a 32-nm repeat (31 A), likewise a map at its contour level (0.1).

Nothing is modelled by hand. For the atomic model a surface is the level set of a density made by putting a Gaussian
on every atom (common.surface), computed for one group of chains at a time on a coarse grid and thinned; how far it
lies outside the atom centres is measured for every mesh and recorded. For the maps a surface is the level set of the
map itself.

The mmCIF file (282 MB unpacked) is read as a stream, one line at a time; only coordinates and four small labels are
kept for each atom. Chains are sorted into parts by what the entry says each entity is (lists below); the light
chains that several complexes share (DYNLL1, roadblock, Tctex, calmodulin) and four more go with the part most of
their neighbours within 0.8 nm belong to. Protofilaments are found, not assumed: tubulin chains are clustered by where
they lie across the doublet, and the circle through the most clusters is the A tubule.

Frames (rigid motions only, nanometres):
  doublet   z toward the plus end (the tip of the cilium): the side of each tubulin on which its nucleotide lies;
            x from the middle of the A tubule to the middle of the B tubule; y = z cross x; origin on the axis of the A
            tubule, halfway along the tubulin of the model.
  maps      the atomic model is fitted as one rigid body into each of the nine doublet maps (most density under its
            alpha carbons: a search over turns about the axis, both polarities and all shifts on projections, then a
            scan along the axis, then a free refinement of all six freedoms); each map is then resampled (linear) in
            the frame of the model fitted to it and cut to one repeat about the model's middle: four periods of its
            outer arms, the period being the lag at which the map best matches itself along its axis (24.9 nm). Which end of a map is
            the tip is therefore decided by the fit (and stands on the maps having been deposited with the right hand).
  ring      every doublet map also holds a piece of the next doublet round. The tubulin of the model, turned by 40
            degrees, is slid over the projection of each map to find it. Both senses of turn are tried, and the one kept
            is the one for which the spokes of the fitted model point at the middle of the ring; the median of
            the nine offsets is the side of a regular nine-sided ring, which gives its radius and how each doublet is
            turned in it. The nine maps are set on that ring, doublet 1 at -x, numbers rising the way the arms point;
            the piece of the neighbour in each map (density within 3 nm of the model set where the neighbour is) and
            specks under 150 nm3 are removed. The file's axes: y toward the tip, the ring in the plane of x and z.
  model     stored where its fit puts it on the map of sperm doublet 1 (the scene moves it straight out to stand
            beside the ring). A fit of an airway doublet to a sperm doublet: they share the tubules, arms and spokes.
  central   the axis of the central-pair map is the direction along which its projection is sharpest; its two
            microtubules are found in that projection; its repeat is the lag at which it best matches itself (33.3 nm)
            and the middle repeat is drawn three times end to end (the map is an average of such repeats cut by a
            round mask, so its ends are not whole). It is set in the
            middle of the ring with the line through its two microtubules at right angles to the line from the centre
            to doublet 1 (the classical arrangement). NOT in the data, and so choices: which of its ends points to the
            tip, which microtubule lies toward doublet 3, and how far along it stands against the doublets.
  Likewise not in the data: how far along each doublet stands against its neighbours (all nine are set level).

Memory: every stage runs under the 3 GB cap of ../scans/liver/lowmem.py; the peak is printed and recorded.
"""
import array, gzip, json, os, struct, sys
sys.dont_write_bytecode = True                                   # leave no cache files beside the modules that are borrowed
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', 'scans', 'liver'))
import lowmem                                                    # noqa: E402  (one thread, 3 GB cap)
import numpy as np                                               # noqa: E402
from scipy import ndimage, optimize                              # noqa: E402
from scipy.spatial import cKDTree                                # noqa: E402
from scipy.spatial.transform import Rotation                     # noqa: E402
from skimage import measure                                      # noqa: E402
import fast_simplification                                       # noqa: E402
from common import surface, balls, save                          # noqa: E402

work = sys.argv[1]; DL = os.path.join(work, 'dl')
out, meas = {}, {}
r1 = lambda v: round(float(v), 1)
r2 = lambda v: round(float(v), 2)
l1 = lambda a: [r1(v) for v in a]
note = lambda k, v: (meas.setdefault(k, {}).update(v), print(k, json.dumps(v)))

# what each entity of 8J07 is (its number in the entry: read 2026-12-10 through https://data.rcsb.org/graphql)
PARTS = {
    'tubulin': [42, 43],                                                                 # alpha-1A, beta-4B
    'mip': [6, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17, 19, 20, 21, 22, 23, 24, 25, 26, 28, 29, 30, 31, 32, 33, 34, 36, 37, 38, 39],
    'junction': [54, 55],                                                                # CFAP20, PACRG
    'ndrc': [1, 2, 3, 4, 5, 12, 18, 27, 35, 40],                                         # DRC1-5, 7-11
    'spoke': [41, 44, 45, 46, 47, 48, 49, 50, 51, 53, 56, 59, 60, 61, 62, 63, 64],       # heads, stalks, and the base of the third spoke (CFAP61, 91, 251)
    'oda': [103, 104, 96, 97, 98, 105],                                                  # DNAH5, DNAH9, DNAI1, DNAI2, DNAL1, TXNDC6
    'dock': [99, 100, 101, 102, 95],                                                     # ODAD1-4, calaxin
    'ida': [70, 71, 72, 73, 74, 67, 68, 69, 86, 87, 88, 91, 92, 65, 66],                 # DNAH12, 7, 3, 6, 1; actin, DNALI1, centrin; DNAI3, 4, 7, DNAH10, DNAH2; TTC29, ZMYND12
    'ruler': [75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85],                               # CCDC39, CCDC40; CCDC96, CCDC113, CFAP299, CFAP57, CFAP43, CFAP44, CFAP58, CFAP73, CFAP100
}
SHARED = [52, 57, 58, 89, 90, 93, 94, 106]                                               # calmodulin, an unnamed chain, DYNLL1, roadblock 1 and 2, Tctex 2B and 1, LRRC34: by their neighbours
MIP_NAMES = 'EFHB, CFAP45, CFAP52, CFAP53, CFAP95, CFAP107, Flattop (CFAP126), CFAP141, CFAP161, CFAP210, CFAP276, EFHC1, EFHC2, enkurin, MNS1, FAM166B, NME7, Pierce1, Pierce2, RIBC2, RIBC1, SPAG8, CFAP68, CFAP77, CFAP90, SPACA9, FAM166C, CFAP144, tektin-1, tektin-2'


# ================================================================ reading
def read_model(path):
    """The atoms of the entry, streamed: coordinates (nm), entity, chain, residue number, and whether it is an alpha carbon, a hetero atom."""
    xs = array.array('f'); ent = array.array('h'); ch = array.array('i'); seq = array.array('i'); kind = array.array('b'); comp = array.array('h'); chains, comps, hyd = {}, {}, 0
    with gzip.open(path, 'rt') as f:
        for line in f:
            if not (line.startswith('ATOM') or line.startswith('HETATM')): continue
            p = line.split()
            if p[2] == 'H': hyd += 1; continue
            if p[4] not in ('.', 'A') or p[20] != '1': continue
            xs.append(float(p[10])); xs.append(float(p[11])); xs.append(float(p[12])); ent.append(int(p[7])); ch.append(chains.setdefault(p[18], len(chains)))
            seq.append(int(p[16])); kind.append((1 if p[3] == 'CA' else 0) + (2 if p[0] == 'HETATM' else 0)); comp.append(comps.setdefault(p[5], len(comps)))
    kind = np.frombuffer(kind, 'i1')
    return dict(xyz=np.frombuffer(xs, 'f4').reshape(-1, 3).astype(np.float64) / 10.0, ent=np.frombuffer(ent, 'i2').astype(int), ch=np.frombuffer(ch, 'i4').astype(int), seq=np.frombuffer(seq, 'i4').astype(int),
                ca=(kind & 1) > 0, het=(kind & 2) > 0, comp=np.frombuffer(comp, 'i2').astype(int), chains=list(chains), comps=list(comps), hydrogens=hyd)


def read_map(n):
    """An EMDB map (MRC mode 2): the array indexed [x, y, z], the size of a voxel in nm."""
    b = gzip.open(os.path.join(DL, f'emd_{n}.map.gz')).read(); nx, ny, nz, mode = struct.unpack('<4i', b[:16]); mx = struct.unpack('<i', b[28:32])[0]; cell = struct.unpack('<f', b[40:44])[0]; axes = struct.unpack('<3i', b[64:76]); ext = struct.unpack('<i', b[92:96])[0]
    assert mode == 2 and axes == (1, 2, 3)
    return np.ascontiguousarray(np.frombuffer(b, '<f4', nx * ny * nz, 1024 + ext).reshape(nz, ny, nx).transpose(2, 1, 0)), cell / mx / 10.0


def per_chain(values, ch, n, mask=None):
    """The mean of `values` (N x 3) over the atoms of each chain."""
    if mask is not None: values, ch = values[mask], ch[mask]
    c = np.bincount(ch, minlength=n).astype(float); return np.stack([np.bincount(ch, values[:, k], n) for k in range(3)], 1) / np.maximum(c, 1)[:, None], c


def wrap(P, tris, spacing, sigma, rho):
    """The surface where the smoothed density of these atoms is `rho` atoms per nm3, thinned, and how far outside the atom centres it lies on average."""
    v, f = surface(P, tris, spacing=spacing, sigma=sigma, level=rho * (2 * np.pi) ** 1.5 * sigma ** 3); d = cKDTree(P).query(v[::3])[0]
    return (v, f), r2(d.mean())


# ================================================================ the doublet of a human airway cilium (8J07)
a = read_model(os.path.join(DL, '8J07.cif.gz')); X0, ch, ent, het, ca = a['xyz'], a['ch'], a['ent'], a['het'], a['ca']; chains = a['chains']; nch = len(chains)
print('atoms', len(X0), 'chains', nch, 'peak MB', round(lowmem.peak_mb()))
ce = np.zeros(nch, int); ce[ch[~het]] = ent[~het]                                        # the entity of each chain
e2p = {e: p for p, l in PARTS.items() for e in l}; cp = np.array([e2p.get(int(e), '?') for e in ce], dtype=object)
assert sorted(set(ce[cp == '?'].tolist())) == sorted(SHARED), sorted(set(ce[cp == '?'].tolist()))
third = np.arange(len(X0)) % 3 == 0; known = (cp[ch] != '?') & ~het & third; tree = cKDTree(X0[known]); kp = cp[ch][known]; shared = {}
for k in np.nonzero(cp == '?')[0]:
    d, i = tree.query(X0[(ch == k) & ~het][::2], distance_upper_bound=0.8); u, c = np.unique(kp[i[np.isfinite(d)]], return_counts=True); shared[k] = u[np.argmax(c)]
for k, p in shared.items(): cp[k] = p
del tree
# nucleotides and ions go with the tubulin chain nearest to them; magnesium is left out
GTP, GDP, MG = (a['comps'].index(c) for c in ('GTP', 'GDP', 'MG')); nuc = het & np.isin(a['comp'], [GTP, GDP]); assert (het == (nuc | (a['comp'] == MG))).all()
tub_atom = ~het & np.isin(ent, [42, 43]); is_alpha = ce == 42; is_beta = ce == 43; tubc = is_alpha | is_beta; tc, _ = per_chain(X0, ch, nch, tub_atom)
# ---- the axis and its direction: the nucleotide of each tubulin lies on its plus-end side. The sign is taken from the
# nucleotides filed under the chain name of a tubulin (most are); then every nucleotide goes with the tubulin on whose plus-end side it lies
_, _, vt = np.linalg.svd(X0[tub_atom & ca][::5] - X0[tub_atom & ca].mean(0), full_matrices=False); zhat = vt[0]
own = nuc & tubc[ch]; nc0, n0 = per_chain(X0, ch, nch, own); filed = tubc & (n0 > 0)
if ((nc0 - tc)[filed] @ zhat).mean() < 0: zhat = -zhat
ni = np.nonzero(nuc)[0]; res = np.concatenate([[0], np.cumsum((np.diff(ch[ni]) != 0) | (np.diff(a['seq'][ni]) != 0) | (np.diff(a['comp'][ni]) != 0))]); rc, _ = per_chain(X0[ni], res, res.max() + 1)
tidx = np.nonzero(tubc)[0]; dd, ii = cKDTree(tc[tidx]).query(rc, k=4); relv = rc[:, None, :] - tc[tidx][ii]; along_z = relv @ zhat; okk = (along_z > 0) & (along_z < 3.0) & (np.linalg.norm(relv - along_z[..., None] * zhat, axis=2) < 2.5)
assert okk.any(1).all(); res_chain = tidx[ii[np.arange(len(rc)), np.argmax(okk, 1)]]; chn = ch.copy(); chn[ni] = res_chain[res]                # the chain each atom is drawn with
nc, nn = per_chain(X0, chn, nch, nuc); assert (np.bincount(res_chain, minlength=nch)[tubc] == 1).all(); side = (nc - tc)[tubc] @ zhat
# ---- protofilaments: clusters of tubulin chains across the doublet
e1 = np.cross(zhat, [1.0, 0.0, 0.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(zhat, e1); idx = np.nonzero(tubc)[0]; q = np.stack([tc[idx] @ e1, tc[idx] @ e2], 1)
pairs = cKDTree(q).query_pairs(2.0, output_type='ndarray'); lab = np.arange(len(q))
for _ in range(60):
    m = np.minimum(lab[pairs[:, 0]], lab[pairs[:, 1]]); np.minimum.at(lab, pairs[:, 0], m); np.minimum.at(lab, pairs[:, 1], m)
ids, pf = np.unique(lab, return_inverse=True); pfc = np.stack([q[pf == k].mean(0) for k in range(len(ids))]); spread = max(float(np.linalg.norm(q[pf == k] - pfc[k], axis=1).max()) for k in range(len(ids)))
best = (0, None)
for i in range(len(pfc)):
    for j in range(i + 1, len(pfc)):
        for k in range(j + 1, len(pfc)):
            A = np.array([[2 * (pfc[j] - pfc[i])[0], 2 * (pfc[j] - pfc[i])[1]], [2 * (pfc[k] - pfc[i])[0], 2 * (pfc[k] - pfc[i])[1]]]); b = np.array([pfc[j] @ pfc[j] - pfc[i] @ pfc[i], pfc[k] @ pfc[k] - pfc[i] @ pfc[i]])
            if abs(np.linalg.det(A)) < 1e-6: continue
            c = np.linalg.solve(A, b); r = np.linalg.norm(pfc[i] - c)
            if not 8 < r < 14: continue
            on = np.abs(np.linalg.norm(pfc - c, axis=1) - r) < 1.0
            if on.sum() > best[0]: best = (int(on.sum()), on)
inA = best[1]; circle = lambda P: optimize.least_squares(lambda p: np.linalg.norm(P - p[:2], axis=1) - p[2], [*P.mean(0), 10.0]).x
cA = circle(pfc[inA]); cB = circle(pfc[~inA]); gapsA = np.sort(np.diff(np.sort(np.arctan2(*(pfc[inA] - cA[:2]).T[::-1]))))
# ---- the frame of the doublet
xhat = (cB[0] - cA[0]) * e1 + (cB[1] - cA[1]) * e2; between = float(np.linalg.norm(xhat)); xhat /= between; yhat = np.cross(zhat, xhat); Rm = np.stack([xhat, yhat, zhat])
zt = X0[tub_atom] @ zhat; origin = (cA[0] * e1 + cA[1] * e2) + zhat * (zt.min() + zt.max()) / 2
P = (X0 - origin) @ Rm.T; del X0                                                        # every atom in the frame of the doublet
chainA = np.zeros(nch, bool); chainA[idx[inA[pf]]] = True; chainB = tubc & ~chainA
part = cp[chn]; part[a['comp'] == MG] = 'left out'; tubA = (part == 'tubulin') & chainA[chn]; tubB = (part == 'tubulin') & chainB[chn]
# ---- one dimer set apart: an alpha tubulin of the A tubule on the side away from the B tubule and the spokes, and the beta tubulin on its plus side
pc, _ = per_chain(P, ch, nch, ~het); cand = np.nonzero(is_alpha & chainA)[0]; outward = pc[cand] @ np.array([-0.5, 0.87, 0.0]) - 3 * np.abs(pc[cand][:, 2]) / 50.0; d_alpha = int(cand[np.argmax(outward)])
betas = np.nonzero(is_beta & chainA)[0]; dz = pc[betas] - pc[d_alpha]; ok = (np.hypot(dz[:, 0], dz[:, 1]) < 1.5) & (dz[:, 2] > 0); d_beta = int(betas[ok][np.argmin(dz[ok][:, 2])])
dimer_nuc = nuc & np.isin(chn, [d_alpha, d_beta]); gtp_d = dimer_nuc & (a['comp'] == GTP); gdp_d = dimer_nuc & (a['comp'] == GDP)
# ---- measurements of the model
pfA = int(inA.sum()); pfB = int((~inA).sum()); rad = lambda m, c: np.hypot(P[m][:, 0] - c[0], P[m][:, 1] - c[1]); cBf = np.array([between, 0.0])
rA = rad(tubA & ca, [0, 0]); rB = rad(tubB & ca, cBf); TA = P[part == 'tubulin']
alpha_z = []; mono_z = []
for k in range(len(ids)):
    members = idx[pf == k]; al = np.sort(pc[members[is_alpha[members]]][:, 2]); alpha_z += np.diff(al).tolist(); mono_z += np.diff(np.sort(pc[members][:, 2])).tolist()
alpha_z = np.array(alpha_z); mono_z = np.array(mono_z); dimer_rise = float(np.median(alpha_z[alpha_z < 12]))
cname = {c: i for i, c in enumerate(chains)}; zc = lambda names: np.array([pc[cname[n]][2] for n in names])
catoms = np.bincount(ch[~het], minlength=nch); whole = lambda e: [chains[k] for k in np.nonzero(ce == e)[0] if catoms[k] > 0.9 * catoms[ce == e].max()]
oda_z = np.sort(zc(whole(103))); oda9_z = np.sort(zc(whole(104))); dock_z = np.sort(zc(whole(100)))
rs1 = np.isin(chn, [cname[c] for c in 'ABCDEFGHIJKLMNOP']); rs2 = np.isin(chn, [cname[c] for c in 'abcdefghijklmnop']); rs3 = np.isin(chn, [cname[c] for c in ('d0', 'd1', 'd2')]); head = np.isin(ent, [41, 45, 47]); h1 = rs1 & head; h2 = rs2 & head
heads = {'outer_arm_heavy_chains': int(np.isin(ce, [103, 104]).sum()), 'inner_arm_single_headed_heavy_chains': int(np.isin(ce, [70, 71, 72, 73, 74]).sum()), 'inner_arm_two_headed_heavy_chains': int(np.isin(ce, [91, 92]).sum())}
ruler = np.isin(ent, [75, 76]) & ~het; mip = part == 'mip'
count = lambda p: {'chains': int((cp == p).sum()), 'different_proteins': len(set(ce[cp == p].tolist())), 'atoms': int((part == p).sum())}
nuc_on = lambda comp, which: int(len(set(chn[nuc & (a['comp'] == comp) & which[chn]].tolist())))
note('doublet_8J07', {
    'atoms_without_hydrogen': int(len(P)), 'hydrogen_atoms_in_the_file': a['hydrogens'], 'chains': nch, 'whole_model_x_y_z': l1(P.max(0) - P.min(0)), 'tubulin_x_y_z': l1(TA.max(0) - TA.min(0)),
    'tubulin_chains': {'alpha': int(is_alpha.sum()), 'beta': int(is_beta.sum()), 'in_A_tubule': int(chainA.sum()), 'in_B_tubule': int(chainB.sum())},
    'protofilaments': {'A_tubule': pfA, 'B_tubule': pfB, 'clusters_found': len(ids), 'largest_spread_of_a_cluster': r2(spread), 'A_gaps_between_neighbours_degrees_smallest_largest': [r1(np.degrees(gapsA[0])), r1(np.degrees(gapsA[-1]))],
                       'ring_through_their_middles_radius_A': r2(cA[2]), 'radius_B': r2(cB[2]), 'spacing_in_A': r2(2 * cA[2] * np.sin(np.pi / pfA))},
    'A_tubule_alpha_carbons_from_its_axis_1st_and_99th_percentile': [r1(np.percentile(rA, 1)), r1(np.percentile(rA, 99))], 'B_tubule_alpha_carbons_from_its_axis_1st_and_99th_percentile': [r1(np.percentile(rB, 1)), r1(np.percentile(rB, 99))],
    'A_axis_to_B_axis': r1(between), 'tubulin_dimer_repeat_along_a_protofilament': r2(dimer_rise), 'monomer_repeat': r2(np.median(mono_z[mono_z < 6])), 'twelve_dimers': r1(12 * dimer_rise),
    'nucleotide_lies_toward_plus_end_of_its_tubulin_by': r2(side.mean()), 'share_of_tubulins_where_it_does': r2((side > 0).mean()),
    'nucleotides': {'GTP': int((a['comp'] == GTP).sum() // 32), 'GDP': int((a['comp'] == GDP).sum() // 28), 'alpha_chains_with_GTP': nuc_on(GTP, is_alpha), 'alpha_chains_with_GDP': nuc_on(GDP, is_alpha), 'beta_chains_with_GTP': nuc_on(GTP, is_beta), 'beta_chains_with_GDP': nuc_on(GDP, is_beta), 'magnesium_left_out': int((a['comp'] == MG).sum())},
    'outer_arms': {'whole_DNAH5_chains': len(oda_z), 'whole_DNAH9_chains': len(oda9_z), 'DNAH5_chains_in_all': int((ce == 103).sum()), 'the_partial_DNAH5_chain_has_atoms': int(catoms[ce == 103].min()), 'of': int(catoms[ce == 103].max()), 'DNAH5_middles_along_axis': l1(oda_z), 'spacing': l1(np.diff(oda_z)), 'DNAH9_spacing': l1(np.diff(oda9_z)),
                   'docking_complex_ODAD2_copies': len(dock_z), 'ODAD2_spacing': l1(np.diff(dock_z)), 'mean_spacing': r2(np.concatenate([np.diff(oda_z), np.diff(oda9_z), np.diff(dock_z)]).mean()), 'in_tubulin_dimers': r2(np.concatenate([np.diff(oda_z), np.diff(oda9_z), np.diff(dock_z)]).mean() / dimer_rise), 'reach_from_A_axis': r1(np.hypot(P[part == 'oda'][:, 0], P[part == 'oda'][:, 1]).max())},
    'dynein_heavy_chains': heads,
    'radial_spokes': {'spoke1_middle_along_axis': r1(P[rs1][:, 2].mean()), 'spoke2': r1(P[rs2][:, 2].mean()), 'spoke3_base': r1(P[rs3][:, 2].mean()), 'spoke1_to_spoke2': r1(abs(P[rs2][:, 2].mean() - P[rs1][:, 2].mean())), 'head1_to_head2_RSPH1_RSPH4A_RSPH9_only': r1(abs(P[h2][:, 2].mean() - P[h1][:, 2].mean())), 'head_across_along_axis': r1(np.ptp(P[h1][:, 2])), 'spoke2_to_spoke3_base': r1(abs(P[rs3][:, 2].mean() - P[rs2][:, 2].mean())),
                      'head_reaches_from_A_axis': r1(np.hypot(P[rs1 | rs2][:, 0], P[rs1 | rs2][:, 1]).max()), 'direction_of_spokes_degrees_from_x': r1(np.degrees(np.arctan2(P[rs1 | rs2][:, 1].mean(), P[rs1 | rs2][:, 0].mean())))},
    'ndrc': {'middle_along_axis': r1(P[part == 'ndrc'][:, 2].mean()), 'reach_from_A_axis': r1(np.hypot(P[part == 'ndrc'][:, 0], P[part == 'ndrc'][:, 1]).max())},
    'CCDC39_CCDC40_span_along_axis': r1(P[ruler][:, 2].max() - P[ruler][:, 2].min()),
    'inner_proteins': {'in_A_tubule_atoms': int((mip & (np.hypot(P[:, 0], P[:, 1]) < np.hypot(P[:, 0] - between, P[:, 1]))).sum()), 'in_B_tubule_atoms': int((mip & (np.hypot(P[:, 0], P[:, 1]) >= np.hypot(P[:, 0] - between, P[:, 1]))).sum()),
                       'share_of_their_atoms_within_the_rings_of_protofilament_middles': r2(((np.hypot(P[mip][:, 0], P[mip][:, 1]) < cA[2]) | (np.hypot(P[mip][:, 0] - between, P[mip][:, 1]) < cB[2])).mean())},
    'parts': {p: count(p) for p in PARTS}, 'shared_chains_went_to': {chains[k]: f'{p} (entity {ce[k]})' for k, p in shared.items()},
    'dimer_set_apart': {'alpha_chain': chains[d_alpha], 'beta_chain': chains[d_beta], 'middles_apart': r2(np.linalg.norm(pc[d_beta] - pc[d_alpha])), 'GTP_atoms': int(gtp_d.sum()), 'GDP_atoms': int(gdp_d.sum()),
                        'long_wide': l1([P[np.isin(chn, [d_alpha, d_beta])][:, 2].max() - P[np.isin(chn, [d_alpha, d_beta])][:, 2].min(), np.ptp(P[np.isin(chn, [d_alpha, d_beta])][:, 0])]),
                        'GTP_middle_from_alpha_middle_along_axis': r2((P[gtp_d].mean(0) - pc[d_alpha])[2]), 'GDP_middle_from_beta_middle_along_axis': r2((P[gdp_d].mean(0) - pc[d_beta])[2])}})

# ---- its surfaces, one part at a time (in the frame of the doublet; set in the ring further down)
offs = {}
for key, m, tris, spacing, sigma in (('a_tubule', tubA, 15000, 0.35, 0.4), ('b_tubule', tubB, 11000, 0.35, 0.4), ('mips', part == 'mip', 11000, 0.35, 0.4), ('inner_junction', part == 'junction', 2000, 0.3, 0.35),
                                     ('outer_arms', part == 'oda', 17000, 0.4, 0.45), ('docking', part == 'dock', 4000, 0.3, 0.35), ('inner_arms', part == 'ida', 14000, 0.4, 0.45), ('spokes', part == 'spoke', 12000, 0.4, 0.45),
                                     ('ndrc', part == 'ndrc', 5000, 0.3, 0.35), ('ruler', part == 'ruler', 7000, 0.3, 0.35)):
    out[key], offs[key] = wrap(P[m], tris, spacing, sigma, 12.0); print(key, int(m.sum()), 'atoms', len(out[key][1]), 'triangles, surface', offs[key], 'nm outside the atom centres; peak MB', round(lowmem.peak_mb()))
for key, m in (('dimer_alpha', (chn == d_alpha) & ~nuc), ('dimer_beta', (chn == d_beta) & ~nuc)):
    out[key], offs[key] = wrap(P[m], 1500, 0.12, 0.2, 12.0)
BALL = 0.2; out['dimer_gtp'] = balls(P[gtp_d], BALL, 1); out['dimer_gdp'] = balls(P[gdp_d], BALL, 1)
note('doublet_8J07', {'surface_outside_the_atom_centres': offs, 'ball_radius_of_nucleotide_atoms': BALL})
CA = P[ca & ~het]; TUB_CA = P[ca & (part == 'tubulin')]; ALL = P[::4].copy(); SPOKE_ANGLE = float(np.arctan2(P[rs1 | rs2][:, 1].mean(), P[rs1 | rs2][:, 0].mean())); NDRC_ANGLE = float(np.arctan2(P[part == 'ndrc'][:, 1].mean(), P[part == 'ndrc'][:, 0].mean()))
del P, a, part, chn, ch, ent

# ================================================================ the nine doublets of a human sperm tail (maps)
DOUBLETS = [27464, 27465, 27466, 27467, 27468, 27469, 27470, 27471, 27473]; LEVEL = 0.1; FLIP = np.diag([1.0, -1.0, -1.0])
STEP = 1.0; HALF = 72; LONG = 56                                                         # the grid each map is resampled on, in the frame of its fitted model


def fit(m, vx, atoms):
    """The rigid motion (R, t: model frame to map, nm) that puts the most density under these atoms; tried for both polarities."""
    n = m.shape[0]; mz = m.mean(2); mz = mz - mz.mean(); fm = np.conj(np.fft.rfft2(mz)); mid = n * vx / 2; res = []; sample = atoms[::6]
    under = lambda R, t, pts=sample: float(ndimage.map_coordinates(m, ((pts @ R.T + t) / vx).T, order=1, mode='constant').mean())
    for flip in (np.eye(3), FLIP):
        q0 = atoms[::3] @ flip.T; top = (-1, 0, 0, 0)
        for phi in np.arange(0, 360, 3.0):
            c, s = np.cos(np.radians(phi)), np.sin(np.radians(phi)); x = q0[:, 0] * c - q0[:, 1] * s + mid; y = q0[:, 0] * s + q0[:, 1] * c + mid
            h = np.histogram2d(x, y, bins=n, range=[[0, n * vx], [0, n * vx]])[0]; h = ndimage.gaussian_filter(h, 1.4); h -= h.mean()
            cc = np.fft.irfft2(np.fft.rfft2(h) * fm, s=(n, n)) / np.linalg.norm(h); k = np.unravel_index(np.argmax(cc), cc.shape)    # the map shifted by -k lies on the model: the model must move by -k
            if cc[k] > top[0]: top = (float(cc[k]), phi, *[(-(v if v < n / 2 else v - n)) * vx for v in k])
        _, phi, sx, sy = top; R = Rotation.from_euler('z', phi, degrees=True).as_matrix() @ flip
        zs = np.arange(-60, 60.01, 0.5); sc = [under(R, np.array([mid + sx, mid + sy, mid + z])) for z in zs]; t = np.array([mid + sx, mid + sy, mid + zs[int(np.argmax(sc))]])
        cost = lambda p: -under(Rotation.from_rotvec(p[:3]).as_matrix() @ R, t + p[3:] * 10)
        o = optimize.minimize(cost, np.zeros(6), method='Powell', options={'xtol': 1e-3, 'ftol': 1e-6}); o = optimize.minimize(cost, o.x, method='Powell', options={'xtol': 1e-4, 'ftol': 1e-7})
        Rf = Rotation.from_rotvec(o.x[:3]).as_matrix() @ R; tf = t + o.x[3:] * 10; res.append((under(Rf, tf, atoms[::2]), Rf, tf, top[0]))
    return res


def resample(m, vx, R, t, gz):
    """The map on a grid in the frame of the model fitted to it; `gz`: where along the axis."""
    g = np.arange(-HALF, HALF + 0.01, STEP); xx, yy, zz = np.meshgrid(g, g, gz, indexing='ij'); pts = np.stack([xx.ravel(), yy.ravel(), zz.ravel()], 1)
    return ndimage.map_coordinates(m, ((pts @ R.T + t) / vx).T, order=1, mode='constant').reshape(xx.shape).astype(np.float32)


def period(vol, lo, hi, step=STEP):
    """The lag along z, between lo and hi nm, at which a volume best matches itself (a parabola through the best three lags)."""
    b = vol - vol.mean(2, keepdims=True); L = np.arange(int(round(lo / step)), int(round(hi / step)) + 1); ac = np.array([(b[:, :, :-k] * b[:, :, k:]).sum() / np.sqrt((b[:, :, :-k] ** 2).sum() * (b[:, :, k:] ** 2).sum()) for k in L]); k = int(np.clip(np.argmax(ac), 1, len(L) - 2))
    y0, y1, y2 = ac[k - 1], ac[k], ac[k + 1]; return float((L[k] + 0.5 * (y0 - y2) / (y0 - 2 * y1 + y2)) * step), float(y1)


def neighbour(vol):
    """Where the next doublet round lies in a resampled map: the tubulin of the model turned by 40 degrees either way and slid over the projection. Returns for each sense (score, dx, dy)."""
    pz = vol.mean(2); n = pz.shape[0]; N = 2 * n; big = np.zeros((N, N)); big[:n, :n] = pz - pz[pz != 0].mean() * (pz != 0); fm = np.fft.rfft2(big); res = {}
    sx = np.fft.fftfreq(N, 1.0 / N) * STEP; dist = np.hypot(*np.meshgrid(sx, sx, indexing='ij'))
    for sense in (1, -1):
        c, s = np.cos(np.radians(40 * sense)), np.sin(np.radians(40 * sense)); x = TUB_CA[::2, 0] * c - TUB_CA[::2, 1] * s; y = TUB_CA[::2, 0] * s + TUB_CA[::2, 1] * c
        h = np.histogram2d(x, y, bins=N, range=[[-HALF - STEP / 2, -HALF - STEP / 2 + N * STEP]] * 2)[0]; h = ndimage.gaussian_filter(h, 1.5 / STEP); h /= h.sum()
        cc = np.fft.irfft2(fm * np.conj(np.fft.rfft2(h)), s=(N, N)); cc[(dist < 45) | (dist > 85)] = -np.inf; k = np.unravel_index(np.argmax(cc), cc.shape)
        # refine to a tenth of a step with a parabola through the neighbours of the peak
        sub = []
        for ax in (0, 1):
            lo = list(k); hi = list(k); lo[ax] = (k[ax] - 1) % N; hi[ax] = (k[ax] + 1) % N; y0, y1, y2 = cc[tuple(lo)], cc[k], cc[tuple(hi)]; den = y0 - 2 * y1 + y2
            sub.append(sx[k[ax]] + (0.5 * (y0 - y2) / den * STEP if np.isfinite(den) and den < 0 else 0.0))
        fin = cc[np.isfinite(cc)]; res[sense] = (float(cc[k]), sub[0], sub[1], float((cc[k] - np.median(fin)) / fin.std()))
    return res


poses, fits, nb = [], [], []; GZ0 = np.arange(-LONG, LONG + 0.01, STEP)
for n in DOUBLETS:
    m, vx = read_map(n); both = fit(m, vx, CA); pick = int(np.argmax([b[0] for b in both])); score, R, t, cc2 = both[pick]; vol = resample(m, vx, R, t, GZ0); poses.append((R, t)); nbr = neighbour(vol); nb.append(nbr); per = period(vol, 20, 30)
    tilt = np.degrees(np.arccos(abs((R @ np.array([0, 0, 1.0]))[2])))
    fits.append({'map': f'EMD-{n}', 'voxel_nm': r2(vx) if abs(vx - round(vx, 2)) < 1e-6 else round(vx, 4), 'box_nm': r1(m.shape[0] * vx), 'voxels_above_contour': int((m > LEVEL).sum()), 'mean_density_under_alpha_carbons': round(score, 4), 'the_other_polarity': round(both[1 - pick][0], 4),
                 'plus_end_of_the_map_is_toward': '+z' if (R @ np.array([0, 0, 1.0]))[2] > 0 else '-z', 'axis_of_doublet_from_z_of_map_degrees': r2(tilt), 'model_middle_in_map_nm': l1(t), 'share_of_alpha_carbons_in_density_above_contour': r2((ndimage.map_coordinates(m, ((CA[::4] @ R.T + t) / vx).T, order=1) > LEVEL).mean()),
                 'best_match_with_itself_along_the_axis_between_20_and_30_nm': {'lag': r2(per[0]), 'correlation': r2(per[1])}, 'neighbour_sense_+40': {'score': round(nbr[1][0], 4), 'offset': l1(nbr[1][1:3]), 'above_median_in_sd': r1(nbr[1][3])}, 'neighbour_sense_-40': {'score': round(nbr[-1][0], 4), 'offset': l1(nbr[-1][1:3]), 'above_median_in_sd': r1(nbr[-1][3])}})
    print(json.dumps(fits[-1])); del m, vol
DELTA = np.radians(40); wrap180 = lambda v: float((np.degrees(v) + 180) % 360 - 180); trial = {}
for sn in (1, -1):                                                                       # the sense in which the numbers rise: the one for which the spokes of the model point at the middle of the ring
    Dn = np.array([b[sn][1:3] for b in nb]); dn = np.median(Dn, 0); al = sn * (DELTA / 2 + np.pi / 2) - np.arctan2(dn[1], dn[0]); trial[sn] = (Dn, dn, al, abs(wrap180(SPOKE_ANGLE - (np.pi - al))), float(sum(b[sn][0] for b in nb)))
sense = 1 if trial[1][3] < trial[-1][3] else -1; D, d, alpha = trial[sense][:3]; side_nm = float(np.linalg.norm(d)); RING = side_nm / (2 * np.sin(DELTA / 2))
ARM = float(np.median([f['best_match_with_itself_along_the_axis_between_20_and_30_nm']['lag'] for f in fits])); REPEAT = 4 * ARM; GZ = np.linspace(-REPEAT / 2, REPEAT / 2, int(round(REPEAT / STEP)) + 1); STEPS = np.array([STEP, STEP, GZ[1] - GZ[0]])     # each map is drawn for one repeat: four periods of its outer arms


def pose(k):
    """Doublet k (0 for doublet 1) of the ring: the motion from the frame of a doublet to the file's axes (x, y up toward the tip, z)."""
    th = np.pi + sense * k * DELTA; psi = alpha + th; c, s = np.cos(psi), np.sin(psi)
    M = np.array([[c, -s, 0], [0, 0, 1], [-s, -c, 0]]); return M, np.array([RING * np.cos(th), 0.0, -RING * np.sin(th)])


def thin(v, f, tris):
    if len(f) > tris: v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(tris))
    return v.astype(np.float32), f.astype(np.uint32)


def map_surface(vol, lo, tris, drop=None, least=150, steps=np.array([STEP, STEP, STEP])):
    """The surface of a resampled map at the contour level, without what lies within 3 nm of `drop` (points) and without specks."""
    v = np.pad(vol, 1); mask = v > LEVEL; removed = 0
    if drop is not None:
        ii = np.argwhere(mask); near = cKDTree(drop).query((ii - 1) * steps + lo, distance_upper_bound=3.0)[0] < np.inf; v[tuple(ii[near].T)] = 0; removed = int(near.sum()); mask = v > LEVEL
    lab, n = ndimage.label(mask); cell = float(np.prod(steps)); size = ndimage.sum(mask, lab, np.arange(1, n + 1)); small = np.isin(lab, np.nonzero(size < least / cell)[0] + 1); v[small] = 0
    vv, ff, _, _ = measure.marching_cubes(v, LEVEL); vv = (vv - 1) * steps + lo; ff = ff[:, ::-1]
    return thin(vv, ff, tris), {'volume_above_contour_nm3': int(mask.sum() * cell), 'removed_as_neighbour_nm3': int(removed * cell), 'pieces': int(n), 'removed_as_specks_nm3': int(small.sum() * cell), 'triangles_before_thinning': int(len(ff))}


M0, T0 = pose(0); M1, T1 = pose(1); rel = M0.T @ M1; relt = M0.T @ (T1 - T0)             # the next doublet round, in the frame of this one
next_atoms = ALL @ rel.T + relt; lo = np.array([-HALF, -HALF, GZ[0]], float); kept = []
for k, n in enumerate(DOUBLETS):
    m, vx = read_map(n); (v, f), info = map_surface(resample(m, vx, *poses[k], GZ), lo, 3600, next_atoms, steps=STEPS); del m; M, T = pose(k); out[f'sperm_doublet_{k + 1}'] = ((v @ M.T + T).astype(np.float32), f); fits[k]['surface'] = info; kept.append(info['volume_above_contour_nm3'] - info['removed_as_neighbour_nm3'] - info['removed_as_specks_nm3'])
# the model, where its fit puts it on doublet 1
for key in ('a_tubule', 'b_tubule', 'mips', 'inner_junction', 'outer_arms', 'docking', 'inner_arms', 'spokes', 'ndrc', 'ruler', 'dimer_alpha', 'dimer_beta', 'dimer_gtp', 'dimer_gdp'):
    v, f = out[key]; out[key] = ((v @ M0.T + T0).astype(np.float32), f)
spk = np.concatenate([out['spokes'][0]]); inward = -T0 / np.linalg.norm(T0); sd = spk.mean(0) - T0; sd[1] = 0; sd /= np.linalg.norm(sd)
arm = out['outer_arms'][0].mean(0) - T0; arm[1] = 0; nxt = T1 - T0
ring_r = lambda key: np.hypot(out[key][0][:, 0], out[key][0][:, 2])
note('ring', {
    'sense': 'seen from the tip, the doublet numbers rise counter-clockwise (clockwise seen from the base)' if sense == 1 else 'seen from the tip, the doublet numbers rise clockwise',
    'the_two_senses_tried': {('+40' if sn == 1 else '-40'): {'spokes_of_the_model_off_the_line_to_the_centre_degrees': r1(trial[sn][3]), 'summed_score': round(trial[sn][4], 4), 'median_offset': l1(trial[sn][1])} for sn in (1, -1)},
    'outer_arm_period_in_the_nine_maps': [f['best_match_with_itself_along_the_axis_between_20_and_30_nm']['lag'] for f in fits], 'median': r2(ARM), 'four_of_them': r1(REPEAT), 'length_of_each_map_drawn': r1(GZ[-1] - GZ[0]), 'in_tubulin_dimers_of_the_model': r2(REPEAT / dimer_rise),
    'angle_between_regulatory_complex_of_the_model_and_the_line_to_the_next_doublet_degrees': r1(abs(wrap180(NDRC_ANGLE - np.arctan2(d[1], d[0])))), 'offset_to_next_doublet_in_each_map_x_y': [l1(v) for v in D], 'median_offset': l1(d), 'spread_sd': l1(D.std(0)),
    'side_of_the_nine_sided_ring_A_axis_to_A_axis': r1(side_nm), 'sides_measured_in_each_map': l1(np.linalg.norm(D, axis=1)), 'radius_to_the_A_axes': r1(RING), 'radius_if_sides_were_smallest_and_largest': l1(np.sort(np.linalg.norm(D, axis=1))[[0, -1]] / (2 * np.sin(DELTA / 2))),
    'turn_of_each_doublet_x_axis_from_outward_degrees': r1(np.degrees(alpha) % 360), 'angle_between_spokes_of_the_model_and_the_line_to_the_centre_degrees': r1(np.degrees(np.arccos(np.clip(sd @ inward, -1, 1)))),
    'angle_between_outer_arms_of_the_model_and_the_line_to_the_next_doublet_degrees': r1(np.degrees(np.arccos((arm @ nxt) / np.linalg.norm(arm) / np.linalg.norm(nxt)))),
    'model_on_doublet_1': {'tubulin_atoms_from_centre_least_most': l1([min(ring_r('a_tubule').min(), ring_r('b_tubule').min()), max(ring_r('a_tubule').max(), ring_r('b_tubule').max())]), 'outer_arms_reach': r1(ring_r('outer_arms').max()), 'spoke_heads_come_within': r1(ring_r('spokes').min())},
    'maps_surface_from_centre_least_most': l1([min(ring_r(f'sperm_doublet_{k + 1}').min() for k in range(9)), max(ring_r(f'sperm_doublet_{k + 1}').max() for k in range(9))]),
    'diameter_over_the_tubulin_of_nine_models': r1(2 * max(ring_r('a_tubule').max(), ring_r('b_tubule').max())), 'diameter_over_the_map_surfaces': r1(2 * max(ring_r(f'sperm_doublet_{k + 1}').max() for k in range(9))), 'volume_drawn_for_each_doublet_nm3': kept, 'fits': fits})

# ================================================================ the central pair of the same sperm tails (map)
m, vx = read_map(27463); n = m.shape[0]; g = (np.arange(n) - (n - 1) / 2) * vx; ball = np.add.outer(np.add.outer(g ** 2, g ** 2), g ** 2) < (0.42 * n * vx) ** 2; pts = np.argwhere(ball & (m > LEVEL)) * vx; c0 = pts.mean(0)
_, _, vt = np.linalg.svd(pts[::3] - c0, full_matrices=False); S = 40; gs = np.arange(-S, S + 0.01, 1.0)


def project(ax):
    """The map summed along `ax` through a ball about its middle, and the two directions across."""
    ax = ax / np.linalg.norm(ax); u = np.cross(ax, [0.3, 0.5, 0.8]); u /= np.linalg.norm(u); w = np.cross(ax, u); xx, yy, zz = np.meshgrid(gs, gs, gs, indexing='ij'); inside = (xx ** 2 + yy ** 2 + zz ** 2) < S ** 2
    p = c0 + xx[..., None] * u + yy[..., None] * w + zz[..., None] * ax; val = ndimage.map_coordinates(m, (p.reshape(-1, 3) / vx).T, order=1).reshape(xx.shape) * inside
    return val.sum(2) / np.maximum(inside.sum(2), 1), u, w


sharp = lambda p: -float(project(Rotation.from_rotvec(vt[1] * p[0] + vt[2] * p[1]).as_matrix() @ vt[0])[0].var())
o = optimize.minimize(sharp, [0, 0], method='Nelder-Mead', options={'xatol': 1e-3, 'fatol': 1e-9}); axis = Rotation.from_rotvec(vt[1] * o.x[0] + vt[2] * o.x[1]).as_matrix() @ vt[0]; img, u, w = project(axis)
# its two microtubules: where a ring of the size of a 13-protofilament microtubule fits the projection best
rr = np.hypot(*np.meshgrid(gs, gs, indexing='ij')); found = []
for rad in np.arange(9.0, 13.01, 0.5):
    ker = np.exp(-(rr - rad) ** 2 / 2 / 1.5 ** 2); ker /= ker.sum(); sc = ndimage.correlate(img, ker, mode='constant'); k1 = np.unravel_index(np.argmax(sc), sc.shape); sc2 = sc.copy(); sc2[np.hypot(gs[:, None] - gs[k1[0]], gs[None, :] - gs[k1[1]]) < 15] = -np.inf; k2 = np.unravel_index(np.argmax(sc2), sc2.shape)
    found.append((float(sc[k1] + sc2[k2]), rad, np.array([gs[k1[0]], gs[k1[1]]]), np.array([gs[k2[0]], gs[k2[1]]])))
_, mt_r, m1, m2 = max(found, key=lambda t: t[0]); cmid = (m1 + m2) / 2; apart = float(np.linalg.norm(m2 - m1)); line = (m2 - m1) / apart
centre = c0 + cmid[0] * u + cmid[1] * w; v1 = line[0] * u + line[1] * w; v2 = np.cross(axis, v1); Rc = np.stack([v1, v2, axis])     # central-pair frame: x through the two microtubules, z its axis
# how it repeats along its axis: the map resampled about its axis (not yet repeated), matched with itself
fz = np.arange(-30, 30.01, 0.5); fx = np.arange(-28, 28.01, 1.0); xx, yy, zz = np.meshgrid(fx, fx, fz, indexing='ij'); core = ndimage.map_coordinates(m, ((centre + np.stack([xx.ravel(), yy.ravel(), zz.ravel()], 1) @ Rc) / vx).T, order=1, mode='constant').reshape(xx.shape)
P16 = period(core, 12, 21, 0.5); P32 = period(core, 28, 38, 0.5); CP_REPEAT = P32[0]
# three repeats: the middle one, three times
gx = np.arange(-44, 44.01, STEP); CPL = round(1.5 * CP_REPEAT); gz = np.arange(-CPL, CPL + 0.01, STEP); xx, yy, zz = np.meshgrid(gx, gx, gz, indexing='ij'); zw = ((zz + CP_REPEAT / 2) % CP_REPEAT) - CP_REPEAT / 2
cvol = ndimage.map_coordinates(m, ((centre + np.stack([xx.ravel(), yy.ravel(), zw.ravel()], 1) @ Rc) / vx).T, order=1, mode='constant').reshape(xx.shape).astype(np.float32); cvol[np.hypot(xx, yy) > 42] = 0
jump = np.abs(np.diff(cvol, axis=2)).mean((0, 1)); wrapped = np.nonzero(np.abs(np.diff(zw[0, 0])) > 2)[0]; seam = float(jump[wrapped].mean() / np.median(jump))
(v, f), info = map_surface(cvol, np.array([-44.0, -44.0, -float(CPL)]), 9000)
# in the ring: its axis up, the line through its microtubules (its x) along the file's z, at right angles to the line to doublet 1 (the file's x)
out['central_pair'] = (np.stack([v[:, 1], v[:, 2], v[:, 0]], 1).astype(np.float32), f); cr = np.hypot(v[:, 0], v[:, 1])
note('central_pair', {'map': 'EMD-27463', 'voxel_nm': round(vx, 4), 'box_nm': r1(n * vx), 'axis_in_map': [r2(t) for t in axis], 'axis_from_x_of_map_degrees': r1(np.degrees(np.arccos(abs(axis[0])))), 'microtubules_apart_axis_to_axis': r1(apart), 'ring_radius_that_fits_best': r1(mt_r),
                      'best_match_with_itself_along_its_axis_between_12_and_21_nm': {'lag': r2(P16[0]), 'correlation': r2(P16[1])}, 'between_28_and_38_nm': {'lag': r2(P32[0]), 'correlation': r2(P32[1])}, 'repeat_used': r2(CP_REPEAT), 'length_drawn_three_repeats': r1(2 * CPL), 'step_in_density_across_a_join_against_an_ordinary_step': r2(seam),
                      'surface_x_through_microtubules_y_z_axis': l1(v.max(0) - v.min(0)), 'reaches_from_centre': r1(cr.max()), 'surface': info, 'gap_to_spoke_heads_of_the_model_on_doublet_1': r1(ring_r('spokes').min() - cr.max()),
                      'nearest_approach_of_each_doublet_map_surface_to_its_surface': l1([cKDTree(out['central_pair'][0]).query(out[f'sperm_doublet_{k + 1}'][0])[0].min() for k in range(9)])})
del m, cvol

# what the records say (read 2026-12-10 at https://data.rcsb.org/rest/v1/core/entry/8J07, through https://data.rcsb.org/graphql for every entity, and at https://www.ebi.ac.uk/emdb/api/entry/EMD-<n>)
ENTRIES = {
 '8J07': {'what': 'one 96-nm repeat of a doublet microtubule of a human airway cilium: 285 alpha-tubulin (TUBA1A) and 289 beta-tubulin (TUBB4B) chains with their GTP and GDP; 30 kinds of microtubule inner protein; the inner junction (CFAP20, PACRG); three whole outer dynein arms (heavy chains DNAH5 and DNAH9) and the tails of a fourth, on four copies of their docking complex (ODAD1-4, calaxin); six single-headed inner dynein arms (DNAH12, DNAH7 twice, DNAH3, DNAH6, DNAH1) and the two-headed one (DNAH10, DNAH2); radial spokes 1 and 2 and the base of spoke 3; the nexin-dynein regulatory complex (DRC1-5, 7-11); CCDC39 and CCDC40 and other proteins on the outer surface',
          'title_on_the_record': '96nm repeat of human respiratory doublet microtubule and associated axonemal complexes', 'species': 'Homo sapiens (all 106 polymer entities); sample recorded as from a natural source',
          'sample_by_the_paper': 'doublets from cilia of nasal epithelial cells of a healthy volunteer, grown at an air-liquid interface; the axonemes were splayed on the grid, so the dynein arms had lost their hold on the next doublet',
          'method': 'cryo-EM, single particle, 4.1 A, 90,482 particles (EMD-35888, a composite map); released 2023-07-26', 'how_built_by_the_paper': 'an integrative model: previous structures, AlphaFold2 predictions and homology models of the dynein motors (in the state after the power stroke) placed in the maps and refined; the microtubule-binding domains of the dyneins were included although no density was seen for them',
          'citation': 'Walton T, Gui M, Velkova S, Fassad MR, Hirst RA, Haarman E, et al. (2023) Axonemal structures reveal mechanoregulatory and disease mechanisms. Nature 618:625-633. doi:10.1038/s41586-023-06140-2 (PMC10266980)',
          'ethics_by_the_paper': '"respiratory epithelial cells, collected from the inferior nasal turbinate by nasal-scrape brushing, were obtained from affected individuals and healthy volunteers under ethical approval granted through the Health Research Authority London Bloomsbury Research Ethics Committee (REC 08/H0713/82; IRAS 103488) and Living Airway Biobank, administered through the UCL Great Ormond Street Institute of Child Health (REC 19/NW/0171, IRAS 261511, Health Research Authority North West Liverpool East Research Ethics Committee). Informed written consent was obtained from all participants before enrolment in the study."',
          'left_out': '285 magnesium ions', 'not_in_the_entry': 'the motor domains of the fourth outer arm of the repeat (only the first 836 and 718 residues of its two heavy chains are there); the head and most of the stalk of radial spoke 3; the membrane; the next doublet; nucleotide in the motors'},
 'EMD-27464 to EMD-27471 and EMD-27473': {'what': 'doublets 1 to 9 of the axoneme of human sperm tails, one map each ("96-nm repeating structure of microtubule doublet N from human sperm"); EMD-27472 is withdrawn and doublet 9 is EMD-27473',
          'species': 'Homo sapiens (organism field of all nine)', 'method': 'cryo-electron tomography of whole frozen sperm (the principal piece of the tail), subtomogram averaging; 34 to 35 A; 632 to 704 subtomograms each; voxel 1.064 nm, box 120 voxels; released 2023-01-18',
          'contour_level': '0.1, recommended by the depositors (primary contour of each record)', 'citation': 'Chen Z, Greenan GA, Shiozaki M, Liu Y, Skinner WM, Zhao X, et al. (2023) In situ cryo-electron tomography reveals the asymmetric architecture of mammalian sperm axonemes. Nat Struct Mol Biol 30:360-369. doi:10.1038/s41594-022-00861-0 (PMC10023559)',
          'ethics_by_the_paper': '"Human sperm cells were collected by masturbation from healthy donors and visually inspected for normal morphology and motility before use." "All experimental procedures using human-derived samples were approved by the Committee on Human Research at the University of California, Berkeley, under IRB protocol number 2013-06-5395." The word consent does not occur in the article.',
          'not_in_the_maps': 'atoms: at 3.5 nm a map shows shapes, not chains; the outer dense fibres and sheath of the sperm tail; the membrane'},
 'EMD-27463': {'what': 'the central pair of the same sperm tails ("32-nm repeating structure of central pair complex from human sperm")', 'species': 'Homo sapiens (organism field)', 'method': 'subtomogram averaging, 31 A; voxel 1.064 nm, box 100 voxels; released 2023-01-18', 'contour_level': '0.1 (depositors)',
          'doubt_on_the_record': 'the record gives 6,613 subtomograms, which is the number the paper gives for the consensus doublet; the paper gives 2,365 for the human central pair. A second entry, EMD-27457, has the same title, 2,365 subtomograms and the organism Mus musculus (strain C57Bl/6J); the consensus doublet EMD-27462 is likewise titled human and recorded as mouse. The paper lists EMD-27462 to 27473 as human and does not list EMD-27457. Neither EMD-27457 nor EMD-27462 is used here.',
          'citation': 'Chen et al. 2023, as above', 'ethics_by_the_paper': 'as above'},
}
save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-axoneme.glb'), out)
peak = round(lowmem.peak_mb()); print('peak memory', peak, 'MB')
json.dump({'licence': 'CC0 1.0. PDB: "Data files contained in the PDB archive are available under the CC0 1.0 Universal (CC0 1.0) Public Domain Dedication" (https://www.wwpdb.org/about/usage-policies). EMDB: "Data files contained in the EMDB are free of all copyright restrictions and made fully and freely available for both non-commercial and commercial use. Users of the data should attribute the original authors of the structural data and the EMDB accession id." (https://www.ebi.ac.uk/emdb/documentation/faq); "Since EMDB is a Worldwide Protein Data Bank (wwPDB) core archive" and "Upon release, EM data and metadata of an EMDB entry are distributed publicly without restriction." (https://www.ebi.ac.uk/emdb/documentation/policies). Read 2026-12-10. The EMDB pages do not themselves name CC0.',
           'download': 'https://files.rcsb.org/download/8J07.cif.gz ; https://ftp.ebi.ac.uk/pub/databases/emdb/structures/EMD-<n>/map/emd_<n>.map.gz',
           'verified': 'entry records https://data.rcsb.org/rest/v1/core/entry/8J07 and https://www.ebi.ac.uk/emdb/api/entry/EMD-<n> (title, organism, method, resolution, contour level, citation), every entity of 8J07 through https://data.rcsb.org/graphql, and the two papers in full text at Europe PMC (PMC10266980, PMC10023559); read 2026-12-10',
           'units': 'nanometres; distances in the model are between atom centres; the file has y toward the tip of the cilium (the plus end) and the ring in the plane of x and z, its centre at the origin',
           'entries': ENTRIES, 'triangles': {k: int(len(v[1])) for k, v in out.items()}, 'triangles_in_all': int(sum(len(v[1]) for v in out.values())), 'measured_nm': meas, 'peak_memory_MB': peak, 'memory_cap_MB': round(lowmem.CAP / 2 ** 20)},
          open(os.path.join(HERE, 'axoneme.json'), 'w'), indent=1)
