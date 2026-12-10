"""The ribosome and translation from real structures (Protein Data Bank, CC0), for the scene of that name.

    python3 -I ribosome.py <work dir>
        work dir holds 9SPI.cif, 7K00.cif and 1EHZ.cif (https://files.rcsb.org/download/<ID>.cif)
        writes ../../web/public/assets/micro-ribosome.glb and ribosome.json (what was used, left out and measured)

  9SPI  human 80S ribosome with tRNAs in its A, P and E sites and a short synthetic mRNA (ordinary uridine);
        cryo-electron microscopy, 2.4 Å (Rozman, Broennimann, Rajan et al. 2026, Nature 651:533). Every chain is
        recorded as Homo sapiens. One complex: nothing from another entry is fitted into it.
  7K00  Escherichia coli 70S ribosome with mRNA, tRNAs in its A and P sites and the aminoglycoside paromomycin;
        cryo-EM, 1.98 Å (Watson et al. 2020, eLife 9:e60482). Only the two subunits are drawn.
  1EHZ  yeast (Saccharomyces cerevisiae) phenylalanine tRNA, free; X-ray, 1.93 Å (Shi and Moore 2000, RNA 6:1091)

Nothing is modelled by hand. A surface is the level set of a density made by putting a small Gaussian on every atom
(common.surface), computed for one group of chains at a time and thinned; the level is the peak density of one lone
atom, which puts the surface 0.3 to 0.5 nm outside the centres of the outermost atoms (measured for every mesh and
recorded). The atoms of the free tRNA's anticodon and 3' end are balls at their coordinates. Water, ions, polyamines
and the two antibiotics (hygromycin B in 9SPI, paromomycin in 7K00) are left out; modified nucleotides and amino acids
are kept as part of their chains. The peptidyl transferase centre is the nucleotides of 28S rRNA with an atom within
1 nm of the point midway between the 3' ends (O3' of A76) of the A-site and P-site tRNAs; they are a mesh of their own
and are taken out of the mesh of 28S rRNA. The anticodons (34-36) and 3' ends (74-76) of the bound tRNAs likewise.

Frames (rigid motions only, lengths in nanometres):
  80S   x from the middle of the small subunit to the middle of the large one; y the direction from the A-site tRNA to
        the E-site tRNA, made perpendicular to x; z = x cross y (the elbows of the tRNAs point along +z); origin at the
        middle of the box round the whole complex. Every mesh of 9SPI is in this one frame, so the complex is as found.
  70S   the same recipe (y from its A-site tRNA to its P-site tRNA), so that it is seen from the same side.
  tRNA  the L laid flat facing +z, the anticodon down, the 3' end to the right.

The exit tunnel is not drawn: it is traced and measured. A grid of 0.1 nm is laid over the large subunit behind the
peptidyl transferase centre, each cell is given its distance to the nearest atom centre, and the cheapest path is
found from the point between the 3' ends of the A-site and P-site tRNAs to open solvent, where a cell is dear if it
is close to atoms and forbidden under 0.3 nm (skimage.graph.MCP_Geometric), and open solvent is a cell 1.8 nm or more
from every atom. The path may not turn back toward the subunit interface. Its end is where fewer than half of 36 rays
cast sideways from it meet an atom within 3 nm. The trace is checked by what lines it: 28S rRNA, then proteins uL4
(chain LC) and uL22 (LP), which Dao Duc et al. 2019 (Nucleic Acids Res 47:4198) give as the tunnel's constriction,
then eL39 (Ll); it ends beside uL24 (LY) and uL29 (Lh).

Memory: every stage runs under the 3 GB cap of ../scans/liver/lowmem.py; the peak is printed and recorded.
"""
import json, os, sys
sys.dont_write_bytecode = True                                   # leave no cache files beside the modules that are borrowed
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', 'scans', 'liver'))
import lowmem                                                    # noqa: E402  (one thread, 3 GB cap)
import numpy as np                                               # noqa: E402
from scipy import ndimage                                        # noqa: E402
from scipy.spatial import cKDTree, ConvexHull                    # noqa: E402
from skimage.graph import MCP_Geometric                          # noqa: E402
from common import read_cif, surface, balls, save                # noqa: E402

work = sys.argv[1]
NOT_CHAIN = ['HOH', 'MG', 'K', 'ZN', 'NA', 'MN', 'SPD', 'SPM', 'PUT', 'HYG', 'PAR']       # water, ions, polyamines, antibiotics
MASS = {'C': 12.011, 'N': 14.007, 'O': 15.999, 'P': 30.974, 'S': 32.06}                   # hydrogen is not in the files
out, meas = {}, {}
r1 = lambda v: round(float(v), 1)
r2 = lambda v: round(float(v), 2)
note = lambda k, v: (meas.setdefault(k, {}).update(v), print(k, json.dumps(v)))


def load(i):
    """The atoms of an entry: (the chains' own atoms, everything else that is not water)."""
    a = read_cif(os.path.join(work, i + '.cif')); heavy = a['el'] != 'H'; chain = heavy & ~np.isin(a['res'], NOT_CHAIN)
    # every residue kept must be a nucleotide or an amino acid: it has a C1' or a CA atom
    key = np.char.add(np.char.add(a['chain'], ':'), a['seq'].astype(str)); has = set(key[chain & np.isin(a['name'], ["C1'", 'CA'])].tolist())
    stray = sorted(set(a['res'][chain][~np.isin(key[chain], list(has))].tolist()))
    if stray: raise SystemExit(f'{i}: residues that are neither nucleotide nor amino acid were kept: {stray}')
    rest = heavy & ~chain & (a['res'] != 'HOH')
    return {k: v[chain] for k, v in a.items()}, {k: v[rest] for k, v in a.items()}


def residues(a, m):
    """How many residues of the selection have coordinates."""
    return len(set(zip(a['chain'][m].tolist(), a['seq'][m].tolist())))


def kda(a, m): return float(np.array([MASS[e] for e in a['el'][m]]).sum() / 1000)


def frame(a, small, large, t_from, t_to):
    """The rigid motion described at the top of the file."""
    X = a['xyz']; x = X[large].mean(0) - X[small].mean(0); apart = float(np.linalg.norm(x)); x /= apart
    s = X[t_to].mean(0) - X[t_from].mean(0); y = s - (s @ x) * x; y /= np.linalg.norm(y); z = np.cross(x, y); R = np.stack([x, y, z])
    q = X @ R.T; o = (q.max(0) + q.min(0)) / 2
    return (lambda p: np.asarray(p) @ R.T - o), apart


def widest(P):
    """The greatest distance between two atom centres."""
    h = P[ConvexHull(P).vertices]; return float(np.sqrt(((h[:, None] - h[None]) ** 2).sum(2)).max())


def wrap(P, tris, spacing, sigma, level=1.0):
    """A smoothed surface of these atoms, and how far outside the atom centres it lies on average."""
    v, f = surface(P, tris, spacing=spacing, sigma=sigma, level=level); d = cKDTree(P).query(v)[0]
    return (v, f), r2(d.mean())


def at(a, chain, seq, name): return a['xyz'][(a['chain'] == chain) & (a['seq'] == seq) & (a['name'] == name)][0]


def tunnel(P, start, toward, spacing=0.1, reach=16.0, half=6.0):
    """The exit tunnel, traced (see the top of the file). P: every atom of the complex. Returns the path and its figures."""
    u = toward - start; u /= np.linalg.norm(u); w = np.cross(u, [0.0, 0.0, 1.0]); w /= np.linalg.norm(w); R = np.stack([u, w, np.cross(u, w)])
    Q = (P - start) @ R.T; near = (Q[:, 0] > -3) & (Q[:, 0] < reach + 3) & (np.abs(Q[:, 1]) < half + 3) & (np.abs(Q[:, 2]) < half + 3); Q = Q[near]
    lo = np.array([-0.5, -half, -half]); n = np.ceil((np.array([reach, half, half]) - lo) / spacing).astype(int) + 1
    idx = np.round((Q - lo) / spacing).astype(int); ok = ((idx >= 0) & (idx < n)).all(1); empty = np.ones(n, bool); empty[tuple(idx[ok].T)] = False
    D = ndimage.distance_transform_edt(empty, sampling=spacing).astype(np.float32)        # to the nearest cell that holds an atom centre
    cost = np.where(D >= 0.3, 1.0 + (0.7 / np.maximum(D, 0.3)) ** 4, -1.0)
    s0 = np.round((np.zeros(3) - lo) / spacing).astype(int); box = tuple(slice(max(0, c - 6), c + 7) for c in s0); sub = D[box]
    s = np.array(np.unravel_index(int(np.argmax(sub)), sub.shape)) + [b.start for b in box]                     # the roomiest cell within 0.6 nm of the start
    mcp = MCP_Geometric(cost, fully_connected=True); total, _ = mcp.find_costs([tuple(s)])
    open_water = (D >= 1.8) & np.isfinite(total); end = np.array(np.unravel_index(int(np.argmin(np.where(open_water, total, np.inf))), D.shape))
    path = np.array(mcp.traceback(tuple(end)), float) * spacing + lo
    k = 5; pad = np.vstack([np.repeat(path[:1], k, 0), path, np.repeat(path[-1:], k, 0)]); smooth = np.stack([np.convolve(pad[:, c], np.ones(2 * k + 1) / (2 * k + 1), 'valid') for c in range(3)], 1)
    step = np.linalg.norm(np.diff(smooth, axis=0), axis=1); along = np.concatenate([[0], np.cumsum(step)]) + float(np.linalg.norm(smooth[0]))
    tree = cKDTree(Q); clear = tree.query(smooth)[0]                                       # from the path to the nearest atom centre
    # where the wall stops: rays cast sideways from the path
    walled = np.zeros(len(smooth))
    for i in range(len(smooth)):
        t = smooth[min(i + 5, len(smooth) - 1)] - smooth[max(i - 5, 0)]; t /= max(np.linalg.norm(t), 1e-9); e1 = np.cross(t, [0.3, 0.5, 0.8]); e1 /= np.linalg.norm(e1); e2 = np.cross(t, e1)
        ang = np.arange(36) * (2 * np.pi / 36); rays = np.cos(ang)[:, None] * e1 + np.sin(ang)[:, None] * e2
        pts = smooth[i] + rays[:, None, :] * np.arange(0.2, 3.01, 0.2)[None, :, None]; walled[i] = float((tree.query(pts.reshape(-1, 3))[0].reshape(36, -1) < 0.35).any(1).mean())
    inside = np.nonzero(walled >= 0.5)[0]; last = int(inside.max()) if len(inside) else 0
    return dict(path=smooth @ R + start, along=along, clear=clear, walled=walled, last=last)


# ================================================================ the human 80S ribosome with its three tRNAs (9SPI)
a, rest = load('9SPI'); ch = a['chain']; first = np.array([c[0] for c in ch]); X0 = a['xyz']
rna18 = ch == 'S2'; rna28 = ch == 'L5'; rna5 = ch == 'L7'; rna58 = ch == 'L8'
p40 = (first == 'S') & ~rna18; p60 = (first == 'L') & ~rna28 & ~rna5 & ~rna58
tA, tP, tE, mr = (ch == 'At'), (ch == 'Pt'), (ch == 'Et'), (ch == 'Mr')
small = rna18 | p40; large = rna28 | rna5 | rna58 | p60
assert (small | large | tA | tP | tE | mr).all()
f, apart = frame(a, small, large, tA, tE); P = f(X0)
# ---- the peptidyl transferase centre: the nucleotides of 28S rRNA round the point where the two 3' ends meet
endA, endP, endE = (f(at(a, c, 76, "O3'")[None])[0] for c in ('At', 'Pt', 'Et')); meet = (endA + endP) / 2
tree28 = cKDTree(P[rna28]); hit = tree28.query_ball_point(meet, 1.0); ptc_res = sorted(set(a['seq'][rna28][hit].tolist())); ptc = rna28 & np.isin(a['seq'], ptc_res)
prot = p40 | p60; d, i = cKDTree(P[prot]).query(meet); dP, iP = cKDTree(P[prot]).query(endP)
# ---- anticodons and 3' ends of the bound tRNAs (the anticodon loop of the E-site tRNA has no coordinates)
anti = (tA | tP) & np.isin(a['seq'], [34, 35, 36]); cca = (tA | tP | tE) & np.isin(a['seq'], [74, 75, 76])
offs = {}
for key, m, tris, spacing, sigma in (('ssu_rna', rna18, 9500, 0.2, 0.25), ('ssu_protein', p40, 7500, 0.2, 0.25), ('lsu_rna', rna28 & ~ptc, 15000, 0.2, 0.25), ('lsu_rna_small', rna5 | rna58, 2200, 0.2, 0.25),
                                     ('lsu_protein', p60, 10000, 0.2, 0.25), ('ptc', ptc, 500, 0.12, 0.2), ('mrna', mr, 500, 0.1, 0.18), ('trna_a', tA & ~anti & ~cca, 1700, 0.12, 0.2), ('trna_p', tP & ~anti & ~cca, 1700, 0.12, 0.2),
                                     ('trna_e', tE & ~cca, 1500, 0.12, 0.2), ('anticodons', anti, 500, 0.1, 0.18), ('cca', cca, 700, 0.1, 0.18)):
    out[key], offs[key] = wrap(P[m], tris, spacing, sigma)
ext = lambda m: [r1(v) for v in P[m].max(0) - P[m].min(0)]
box = lambda m: [[r1(v) for v in P[m].min(0)], [r1(v) for v in P[m].max(0)]]
rr = rna18 | rna28 | rna5 | rna58; w_r, w_p = kda(a, rr), kda(a, prot)
anticodon = lambda t: P[t & np.isin(a['seq'], [34, 35, 36])].mean(0)
pair = lambda c1, s1, n1, c2, s2, n2: r2(np.linalg.norm(at(a, c1, s1, n1) - at(a, c2, s2, n2)))
hyg = rest['res'] == 'HYG'; codonA = P[mr & np.isin(a['seq'], [5, 6, 7])].mean(0)
note('80S', {
    'whole_x_y_z': ext(small | large | tA | tP | tE | mr), 'greatest_distance_between_two_atoms': r1(widest(P)), 'small_subunit_x_y_z': ext(small), 'large_subunit_x_y_z': ext(large),
    'boxes': {'small': box(small), 'large': box(large), 'tRNAs_and_mRNA': box(tA | tP | tE | mr), 'ptc': box(ptc)}, 'subunit_middles_apart': r1(apart),
    'chains': {'small_subunit_proteins': len(set(ch[p40])), 'large_subunit_proteins': len(set(ch[p60])), 'all': len(set(ch))},
    'residues_with_coordinates': {'18S': residues(a, rna18), '28S': residues(a, rna28), '5.8S': residues(a, rna58), '5S': residues(a, rna5), 'A_tRNA': residues(a, tA), 'P_tRNA': residues(a, tP), 'E_tRNA': residues(a, tE), 'mRNA': residues(a, mr),
                                  'small_subunit_proteins': residues(a, p40), 'large_subunit_proteins': residues(a, p60)},
    'atoms': {'rRNA': int(rr.sum()), 'protein': int(prot.sum()), 'tRNA': int((tA | tP | tE).sum()), 'mRNA': int(mr.sum()), 'left_out_not_water': int(len(rest['res']))},
    'mass_of_the_atoms_with_coordinates_kDa_no_hydrogen': {'rRNA': round(w_r), 'protein': round(w_p), 'rRNA_share': r2(w_r / (w_r + w_p)), 'small_subunit_rRNA_share': r2(kda(a, rna18) / kda(a, small)), 'large_subunit_rRNA_share': r2(kda(a, large & rr) / kda(a, large))},
    'rRNA_share_of_atoms': r2(rr.sum() / (rr.sum() + prot.sum())),
    'mRNA': {'sequence_5_to_3': ''.join(a['res'][mr & (a['name'] == "C1'")].tolist()), 'P_site_codon': 'CGU (2-4)', 'A_site_codon': 'AUC (5-7)', 'length_end_to_end': r1(np.linalg.norm(P[mr & (a['seq'] == 2) & (a['name'] == 'P')][0] - P[mr & (a['seq'] == 8) & (a['name'] == "O3'")][0]))},
    'tRNA': {'anticodon_to_3_end_A': r1(np.linalg.norm(anticodon(tA) - endA)), 'anticodon_to_3_end_P': r1(np.linalg.norm(anticodon(tP) - endP)), 'ends_apart_A_P': r2(np.linalg.norm(endA - endP)), 'ends_apart_P_E': r1(np.linalg.norm(endP - endE)),
             'middles_apart_A_P': r1(np.linalg.norm(P[tA].mean(0) - P[tP].mean(0))), 'middles_apart_P_E': r1(np.linalg.norm(P[tP].mean(0) - P[tE].mean(0))),
             'anticodon_A': '-'.join(a['res'][tA & np.isin(a['seq'], [34, 35, 36]) & (a['name'] == "C1'")].tolist()), 'anticodon_P': '-'.join(a['res'][tP & np.isin(a['seq'], [34, 35, 36]) & (a['name'] == "C1'")].tolist()),
             'E_site_tRNA_nucleotides_without_coordinates': [n for n in range(1, 77) if n not in set(a['seq'][tE].tolist())], 'E_site_note': 'the entry gives it 75 nucleotides; its anticodon (34-36) is among those without coordinates'},
    'base_pairs_codon_anticodon': {'P_C2_G36_N3_N1': pair('Mr', 2, 'N3', 'Pt', 36, 'N1'), 'P_G3_C35_N1_N3': pair('Mr', 3, 'N1', 'Pt', 35, 'N3'), 'P_U4_I34_N3_O6': pair('Mr', 4, 'N3', 'Pt', 34, 'O6'), 'P_U4_I34_O2_N1': pair('Mr', 4, 'O2', 'Pt', 34, 'N1'),
                                   'A_A5_U36_N1_N3': pair('Mr', 5, 'N1', 'At', 36, 'N3'), 'A_U6_A35_N3_N1': pair('Mr', 6, 'N3', 'At', 35, 'N1'), 'A_C7_I34_N3_N1': pair('Mr', 7, 'N3', 'At', 34, 'N1'), 'A_C7_I34_N4_O6': pair('Mr', 7, 'N4', 'At', 34, 'O6')},
    'peptidyl_transferase_centre': {'nucleotides_of_28S_within_1nm_of_where_the_3_ends_meet': ptc_res, 'atoms': int(ptc.sum()), 'nearest_protein_atom_to_that_point': r2(d), 'it_belongs_to': f"{a['chain'][prot][i]} {a['res'][prot][i]}{a['seq'][prot][i]}",
                                    'nearest_protein_atom_to_the_P_site_3_end': r2(dP), 'protein_atoms_within_1nm': int(len(cKDTree(P[prot]).query_ball_point(meet, 1.0))), 'rRNA_atoms_within_1nm': int(len(hit))},
    'hygromycin_B_left_out': {'atoms': int(hyg.sum()), 'on_chain': sorted(set(rest['chain'][hyg].tolist())), 'from_the_A_site_codon': r1(np.linalg.norm(f(rest['xyz'][hyg]).mean(0) - codonA))},
    'surface_outside_the_atom_centres': offs})
# ---- the exit tunnel, traced from where the 3' ends meet toward the proteins round its mouth (uL23: chain LX; uL29: chain Lh)
mouth = P[np.isin(ch, ['LX', 'Lh'])].mean(0); T = tunnel(P, meet, mouth); k = T['last']; inside = slice(0, k + 1)
lining = cKDTree(P); near = lining.query_ball_point(T['path'][inside], 0.8); by = {}
for j, hits in enumerate(near):
    for c in set(ch[hits].tolist()): by.setdefault(c, []).append(T['along'][j])
narrow = int(np.argmin(np.where((T['along'] > 1.5) & (np.arange(len(T['along'])) <= k), T['clear'], 9)))
note('exit_tunnel', {'length_from_where_the_3_ends_meet_to_where_the_wall_stops': r1(T['along'][k]), 'path_runs_on_to_open_solvent_at': r1(T['along'][-1]),
                     'narrowest_from_path_to_atom_centre': r2(T['clear'][narrow]), 'narrowest_at': r1(T['along'][narrow]), 'median_from_path_to_atom_centre': r2(np.median(T['clear'][inside])),
                     'straight_line_start_to_end': r1(np.linalg.norm(T['path'][k] - T['path'][0])), 'direction_in_frame': [r2(v) for v in (T['path'][k] - T['path'][0]) / np.linalg.norm(T['path'][k] - T['path'][0])],
                     'chains_within_0.8nm_of_the_path_from_to': {c: [r1(min(v)), r1(max(v))] for c, v in sorted(by.items(), key=lambda kv: min(kv[1]))},
                     'chains_within_2nm_of_its_end': sorted(set(ch[lining.query_ball_point(T['path'][k], 2.0)].tolist())), 'path_in_frame_every_tenth_point': [[r1(v) for v in T['path'][j]] for j in range(0, k + 1, 10)],
                     'profile_at_every_tenth_point_distance_along_clearance_share_of_sideways_rays_that_meet_an_atom': [[r1(T['along'][j]), r2(T['clear'][j]), r2(T['walled'][j])] for j in range(0, len(T['along']), 10)]})

# ================================================================ a bacterial 70S ribosome (7K00), seen from the same side
b, brest = load('7K00'); bc = b['chain']; r16 = bc == 'A'; r23 = bc == 'a'; b5 = bc == 'b'; bt = np.isin(bc, ['X', 'Y', 'Z', '5'])
s30 = r16 | np.isin(bc, list('BCDEFGHIJKLMNOPQRSTU')); s50 = ~s30 & ~bt
fb, bapart = frame(b, s30, s50, bc == 'Y', bc == 'Z'); B = fb(b['xyz'])
out['b_small'], o1 = wrap(B[s30], 7000, 0.2, 0.25); out['b_large'], o2 = wrap(B[s50], 10000, 0.2, 0.25)
brr = r16 | r23 | b5; bp = (s30 | s50) & ~brr; par = brest['res'] == 'PAR'
note('70S', {'whole_x_y_z': [r1(v) for v in B.max(0) - B.min(0)], 'greatest_distance_between_two_atoms': r1(widest(B)), 'small_subunit_x_y_z': [r1(v) for v in B[s30].max(0) - B[s30].min(0)], 'large_subunit_x_y_z': [r1(v) for v in B[s50].max(0) - B[s50].min(0)],
             'chains': {'small_subunit_proteins': len(set(bc[s30 & ~r16])), 'large_subunit_proteins': len(set(bc[s50 & ~r23 & ~b5]))},
             'residues_with_coordinates': {'16S': residues(b, r16), '23S': residues(b, r23), '5S': residues(b, b5), 'mRNA': residues(b, bc == 'X'), 'A_tRNA': residues(b, bc == 'Y'), 'P_tRNA': residues(b, bc == 'Z'), 'E_tRNA': residues(b, bc == '5')},
             'mass_of_the_atoms_with_coordinates_kDa_no_hydrogen': {'rRNA': round(kda(b, brr)), 'protein': round(kda(b, bp)), 'rRNA_share': r2(kda(b, brr) / (kda(b, brr) + kda(b, bp)))},
             'mRNA': {'sequence_5_to_3': ''.join(b['res'][(bc == 'X') & (b['name'] == "C1'")].tolist()), 'P_site_codon': 'AUG (16-18), the start codon, paired with the initiator tRNA-fMet (anticodon CAU)', 'A_site_codon': 'GUA (19-21), with tRNA-Val'},
             'paromomycin_left_out': {'atoms': int(par.sum()), 'on_chain': sorted(set(brest['chain'][par].tolist())), 'from_the_A_site_codon': r1(np.linalg.norm(fb(brest['xyz'][par]).mean(0) - B[(bc == 'X') & np.isin(b['seq'], [19, 20, 21])].mean(0)))},
             'not_drawn': 'its mRNA and tRNAs', 'surface_outside_the_atom_centres': {'b_small': o1, 'b_large': o2}})

# ================================================================ a free tRNA (1EHZ): yeast phenylalanine tRNA
t, _ = load('1EHZ'); T0 = t['xyz']; c = T0.mean(0); _, _, vt = np.linalg.svd(T0 - c, full_matrices=False); normal = vt[2]
an = T0[np.isin(t['seq'], [34, 35, 36])].mean(0); elbow = T0[np.isin(t['seq'], [18, 19, 55, 56])].mean(0); end = T0[(t['seq'] == 76) & (t['name'] == "O3'")][0]
y = elbow - an; y -= normal * (y @ normal); y /= np.linalg.norm(y); x = np.cross(y, normal)
if (end - c) @ x < 0: x = -x
R = np.stack([x, y, np.cross(x, y)]); Q = (T0 - c) @ R.T; Q -= (Q.max(0) + Q.min(0)) / 2
t_anti = np.isin(t['seq'], [34, 35, 36]); t_cca = np.isin(t['seq'], [74, 75, 76])
out['free_trna'], o3 = wrap(Q[~t_anti & ~t_cca], 5000, 0.1, 0.18); out['free_anticodon'] = balls(Q[t_anti], 0.17, 1); out['free_cca'] = balls(Q[t_cca], 0.17, 1)
qa = Q[t_anti].mean(0); qe = Q[(t['seq'] == 76) & (t['name'] == "O3'")][0]; qel = Q[np.isin(t['seq'], [18, 19, 55, 56])].mean(0)
note('free_tRNA', {'x_y_z': [r1(v) for v in Q.max(0) - Q.min(0)], 'residues': residues(t, np.ones(len(Q), bool)), 'atoms': int(len(Q)), 'anticodon_to_3_end': r1(np.linalg.norm(qa - qe)), 'anticodon_to_elbow': r1(np.linalg.norm(qa - qel)), 'elbow_to_3_end': r1(np.linalg.norm(qel - qe)),
                   'anticodon': '-'.join(t['res'][t_anti & (t['name'] == "C1'")].tolist()) + ' (OMG is guanosine methylated on its ribose)', 'end': '-'.join(t['res'][t_cca & (t['name'] == "C1'")].tolist()),
                   'anticodon_atoms': int(t_anti.sum()), 'end_atoms': int(t_cca.sum()), 'mass_kDa_no_hydrogen': r1(kda(t, np.ones(len(Q), bool))), 'ball_radius': 0.17, 'surface_outside_the_atom_centres': o3,
                   'labels': {'anticodon': [r2(v) for v in qa], 'end': [r2(v) for v in qe]}})

# what the records say (read 2026-12-10 at https://data.rcsb.org/rest/v1/core/entry/<ID>, and through https://data.rcsb.org/graphql for every entity)
ENTRIES = {
 '9SPI': {'what': 'human 80S ribosome with tRNAs in its A, P and E sites and a short mRNA: 18S rRNA (chain S2) and 33 proteins of the small subunit (SA-Sg; Sg is RACK1); 28S (L5), 5S (L7) and 5.8S (L8) rRNA and 42 proteins of the large subunit (LA-Lr); A-site tRNA-Ile (At, anticodon IAU), P-site tRNA-Arg (Pt, anticodon ICG), E-site tRNA (Et); mRNA (Mr)',
          'title_on_the_record': 'Cryo-EM structure of human 80S ribosome with A/P/E-site tRNA and mRNA containing uridine',
          'species': 'Homo sapiens (every one of the 83 entities; the mRNA is synthetic; the sample is recorded as from a natural source, the cell line is not recorded)',
          'method': 'cryo-EM, single particle, 2.4 A, 94,974 particles (EMD-55091); released 2026-01-21',
          'citation': 'Rozman B, Broennimann K, Rajan KS, et al. (2026) N1-Methylpseudouridine directly modulates translation dynamics. Nature 651:533-541. doi:10.1038/s41586-025-09945-5',
          'weights_of_the_full_sequences_kDa': {'28S': 1640.9, '18S': 603.6, '5.8S': 50.2, '5S': 38.7, 'rRNA': 2333.3, 'proteins_small_subunit': 627.0, 'proteins_large_subunit': 828.7, 'proteins': 1455.7, 'tRNAs_and_mRNA': 75.8, 'rRNA_share_of_rRNA_plus_protein': 0.62,
                                                'small_subunit': 1231, 'small_subunit_rRNA_share': 0.49, 'large_subunit': 2558, 'large_subunit_rRNA_share': 0.68, 'entry_total_on_the_record': 3876.76,
                                                'note': 'sums of the formula weights of the entities; the sequences of three proteins include the ubiquitin-like part that is cut off in the cell; five proteins of the large subunit are not in the entry'},
          'left_out': 'water (9,946 molecules), magnesium, potassium and zinc ions, spermidine, putrescine and one molecule of the antibiotic hygromycin B (on 18S rRNA beside the A-site codon)',
          'not_in_the_entry': 'about a third of 28S rRNA (mostly its mobile expansion segments) and a sixth of 18S rRNA; five proteins of the large subunit (uL1, uL10 or P0, uL11, P1, P2: the two mobile stalks); most of the mRNA; the amino acids on the tRNAs and the growing chain; about a quarter of the E-site tRNA; every translation factor'},
 '7K00': {'what': 'Escherichia coli 70S ribosome: 16S rRNA (chain A) and 20 proteins of the small subunit (B-U); 23S (a) and 5S (b) rRNA and 29 proteins of the large subunit (c-z, 0-4); mRNA (X), A-site tRNA-Val (Y), P-site tRNA-fMet (Z), two nucleotides of an E-site tRNA (5); paromomycin',
          'title_on_the_record': 'Structure of the bacterial ribosome at 2 Angstrom resolution', 'species': 'Escherichia coli (all 56 entities)', 'method': 'cryo-EM, 1.98 A (EMD-22586); released 2020-09-23',
          'citation': 'Watson ZL, Ward FR, Meheust R, et al. (2020) Structure of the bacterial ribosome at 2 A resolution. eLife 9:e60482. doi:10.7554/eLife.60482',
          'weights_of_the_full_sequences_kDa': {'16S': 499.9, '23S': 941.8, '5S': 38.8, 'rRNA': 1480.5, 'proteins_small_subunit': 289.9, 'proteins_large_subunit': 370.2, 'proteins': 660.1, 'tRNAs_and_mRNA': 58.7, 'rRNA_share_of_rRNA_plus_protein': 0.69, 'small_subunit': 790, 'large_subunit': 1351, 'entry_total_on_the_record': 2209.99},
          'left_out': 'its mRNA and tRNAs (not drawn), water, magnesium and zinc ions, spermidine, spermine, and the aminoglycoside antibiotic paromomycin (on 16S rRNA beside the A-site codon)',
          'not_in_the_entry': 'proteins bS1, uL1, uL10, uL11 and bL12 (four of the 33 names of the large subunit and one of the 21 of the small one in Ban et al. 2014)'},
 '1EHZ': {'what': 'phenylalanine tRNA of yeast, free: one chain (A) of 76 nucleotides, 14 of them modified; anticodon Gm-A-A (34-36), 3\' end C-C-A (74-76)', 'title_on_the_record': 'The crystal structure of yeast phenylalanine tRNA at 1.93 A resolution',
          'species': 'Saccharomyces cerevisiae', 'method': 'X-ray, 1.93 A; released 2000-10-02',
          'citation': 'Shi H, Moore PB (2000) The crystal structure of yeast phenylalanine tRNA at 1.93 A resolution: a classic structure revisited. RNA 6:1091-1105. doi:10.1017/S1355838200000364', 'left_out': 'water, magnesium and manganese ions', 'not_in_the_entry': 'an amino acid: the tRNA is not charged'},
}
save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-ribosome.glb'), out)
peak = round(lowmem.peak_mb()); print('peak memory', peak, 'MB')
json.dump({'licence': 'CC0 1.0: "Data files contained in the PDB archive are available under the CC0 1.0 Universal (CC0 1.0) Public Domain Dedication" (https://www.wwpdb.org/about/usage-policies)',
           'download': 'https://files.rcsb.org/download/<ID>.cif',
           'verified': 'entry records https://data.rcsb.org/rest/v1/core/entry/<ID> (title, method, resolution, citation) and, through https://data.rcsb.org/graphql, the description, species, chains and weight of every entity; read 2026-12-10',
           'units': 'nanometres; distances are between atom centres', 'entries': ENTRIES, 'triangles': {k: int(len(v[1])) for k, v in out.items()}, 'measured_nm': meas, 'peak_memory_MB': peak, 'memory_cap_MB': round(lowmem.CAP / 2 ** 20)},
          open(os.path.join(HERE, 'ribosome.json'), 'w'), indent=1)
