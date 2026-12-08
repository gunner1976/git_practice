"""DNA on a nucleosome, from a real one: a human chromatosome (Protein Data Bank, CC0).

    python3 dna.py <work dir>     work dir holds 7K5X.cif
                                  writes ../../web/public/assets/micro-dna.glb and prints what was measured

  7K5X  chromatosome with human linker histone H1.0: human histone octamer, 197 base pairs of DNA, the globular
        domain of H1.0; cryo-electron microscopy, 2.93 Å (Zhou et al. 2021, Mol Cell). The two antibody fragments
        (chains M, N) that were bound to the nucleosome to help the microscopy are left out.

Surfaces are computed from the deposited atoms: each strand's sugars and phosphates, the bases of the A-T pairs and
of the G-C pairs, the eight histones, and H1. The whole is turned to face the viewer and centred; nothing is reshaped.
"""
import json, os, sys
import numpy as np
from common import read_cif, surface, join, save

work = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__))
a = read_cif(os.path.join(work, '7K5X.cif'))
keep = ~np.isin(a['chain'], ['M', 'N']); a = {k: v[keep] for k, v in a.items()}
dna = np.isin(a['chain'], ['I', 'J']); back = dna & (np.char.endswith(a['name'], "'") | np.isin(a['name'], ['P', 'OP1', 'OP2', 'OP3'])); base = dna & ~back
hist = np.isin(a['chain'], list('ABCDEFGH')); h1 = a['chain'] == 'U'
# face the viewer: the axis the DNA is wound round (the thinnest direction of the wound part) along z, the linker arms up
core = dna & (a['seq'] >= 26) & (a['seq'] <= 172)
c = a['xyz'][hist].mean(0); _, _, vt = np.linalg.svd(a['xyz'][core] - c, full_matrices=False)
z = vt[2]; arms = a['xyz'][dna & ~core].mean(0) - c; y = arms - z * np.dot(arms, z); y /= np.linalg.norm(y); x = np.cross(y, z)
f = lambda p: (np.asarray(p) - c) @ np.stack([x, y, z]).T
out = {
    'strand1': surface(f(a['xyz'][back & (a['chain'] == 'I')]), 16000, spacing=0.12),
    'strand2': surface(f(a['xyz'][back & (a['chain'] == 'J')]), 16000, spacing=0.12),
    'at': surface(f(a['xyz'][base & np.isin(a['res'], ['DA', 'DT'])]), 14000, spacing=0.12),
    'gc': surface(f(a['xyz'][base & np.isin(a['res'], ['DG', 'DC'])]), 14000, spacing=0.12),
    'octamer': surface(f(a['xyz'][hist]), 22000, spacing=0.14),
    'h1': surface(f(a['xyz'][h1]), 5000, spacing=0.12),
}
meas = {}
P = {ch: {int(s): p for s, p in zip(a['seq'][(a['chain'] == ch) & (a['name'] == 'P')], a['xyz'][(a['chain'] == ch) & (a['name'] == 'P')])} for ch in 'IJ'}
C1 = {ch: {int(s): p for s, p in zip(a['seq'][(a['chain'] == ch) & (a['name'] == "C1'")], a['xyz'][(a['chain'] == ch) & (a['name'] == "C1'")])} for ch in 'IJ'}
n = max(C1['I']); pairs = [(i, n + 1 - i) for i in range(1, n + 1) if i in C1['I'] and (n + 1 - i) in C1['J']]
mid = np.array([(C1['I'][i] + C1['J'][j]) / 2 for i, j in pairs])
meas['base_pairs'] = len(pairs)
# rise: along the straight linker arms, from one pair to the pair two turns (21 pairs) on, so that the wobble of the mid-points round the axis cancels
rs = [np.linalg.norm(mid[i + 21] - mid[i]) / 21 for i in list(range(0, 4)) + list(range(len(mid) - 25, len(mid) - 21))]
meas['rise_nm'] = round(float(np.mean(rs)), 3)
meas['c1_c1_nm'] = round(float(np.mean([np.linalg.norm(C1['I'][i] - C1['J'][j]) for i, j in pairs])), 2)
pp = [np.linalg.norm(P['I'][i] - P['J'][j]) for i, j in pairs if i in P['I'] and j in P['J']]
meas['p_p_across_nm'] = round(float(np.max(pp)), 2); meas['width_with_atoms_nm'] = round(float(np.max(pp)) + 0.36, 1)
fc = f(a['xyz'][core]); r = np.linalg.norm(fc[:, :2], axis=1)
meas['disc_across_nm'] = round(float(2 * np.percentile(r, 99.5)), 1); meas['disc_thick_nm'] = round(float(np.percentile(fc[:, 2], 99.5) - np.percentile(fc[:, 2], 0.5)), 1)
res = a['res'][(a['chain'] == 'I') & (a['name'] == "C1'")]; meas['gc_share'] = round(float(np.isin(res, ['DG', 'DC']).mean()), 2)
meas['histone_residues_modelled'] = int((hist & (a['name'] == 'CA')).sum()); meas['h1_residues_modelled'] = int((h1 & (a['name'] == 'CA')).sum())
ext = f(a['xyz']); meas['whole_nm'] = [round(float(v), 1) for v in ext.max(0) - ext.min(0)]
save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-dna.glb'), out)
print(json.dumps(meas, indent=1))
