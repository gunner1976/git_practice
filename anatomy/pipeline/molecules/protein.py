"""Protein structure from real proteins: human haemoglobin and human transthyretin (Protein Data Bank, CC0).

    python3 protein.py <work dir>     work dir holds 2HHB.cif and 1F41.cif (see sources.json)
                                      writes ../../web/public/assets/micro-protein.glb and prints what was measured

  2HHB  human deoxyhaemoglobin, X-ray, 1.74 Å (Fermi, Perutz, Shaanan and Fourme 1984)
  1F41  human transthyretin, X-ray, 1.3 Å (Hörnberg et al. 2000): a protein of beta sheets, for the sheet

Every mesh is made from the deposited coordinates: surfaces of the chains, a tube through the alpha carbons, balls on
atoms, rods between hydrogen-bonded atoms (backbone N and O closer than 0.35 nm). Each group is turned to face the
viewer (its thinnest direction along z) and centred; nothing is reshaped.
"""
import json, os, sys
import numpy as np
from common import read_cif, ranges, surface, tube, balls, sticks, join, save

work = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__))
hb, ttr = read_cif(os.path.join(work, '2HHB.cif')), read_cif(os.path.join(work, '1F41.cif'))


def frame(xyz, tall=True):
    """Centre and turn: the longest direction up (y), the thinnest toward the viewer (z)."""
    c = xyz.mean(0); u, s, vt = np.linalg.svd(xyz - c, full_matrices=False)
    R = np.stack([vt[1], vt[0], vt[2]]) if tall else np.stack([vt[0], vt[1], vt[2]])
    if np.linalg.det(R) < 0: R[2] *= -1
    return lambda p: (np.asarray(p) - c) @ R.T


def backbone(a, chain, first, last):
    """The backbone atoms N, CA, C of a run of residues, in order, with the carbonyl O and amide N for hydrogen bonds."""
    m = (a['chain'] == chain) & (a['group'] == 'ATOM') & (a['seq'] >= first) & (a['seq'] <= last)
    order, ca, N, O = [], [], {}, {}
    for r in range(first, last + 1):
        for nm in ('N', 'CA', 'C'):
            k = np.where(m & (a['seq'] == r) & (a['name'] == nm))[0]
            if len(k): order.append(a['xyz'][k[0]]); ca.append(a['xyz'][k[0]]) if nm == 'CA' else None
        for nm, d in (('N', N), ('O', O)):
            k = np.where(m & (a['seq'] == r) & (a['name'] == nm))[0]
            if len(k): d[r] = a['xyz'][k[0]]
    return np.array(order), np.array(ca), N, O


out, meas = {}, {}
# ---- an alpha helix: helix E of the beta chain (residues 57 to 76)
H = (57, 76); line, ca, N, O = backbone(hb, 'B', *H)
bonds = [(O[i], N[i + 4]) for i in range(H[0], H[1] - 3) if i in O and i + 4 in N and np.linalg.norm(O[i] - N[i + 4]) < 0.35]
f = frame(line)
out['helix'] = join([tube(f(line), 0.035, 6, 3), balls(f(ca), 0.075)])
out['helix_bonds'] = sticks([(f(a), f(b)) for a, b in bonds], 0.02)
axis = np.linalg.svd(ca - ca.mean(0))[2][0]; along = (ca - ca.mean(0)) @ axis
meas['helix_rise_nm'] = round(float(abs(np.polyfit(np.arange(len(along)), along, 1)[0])), 3)
meas['helix_bond_nm'] = round(float(np.mean([np.linalg.norm(a - b) for a, b in bonds])), 3); meas['helix_bonds'] = len(bonds); meas['helix_residues'] = len(ca)
rad = ca - ca.mean(0); rad = rad - np.outer(rad @ axis, axis); meas['helix_radius_nm'] = round(float(np.linalg.norm(rad, axis=1).mean()), 3)
turn = np.degrees(np.arccos(np.clip([np.dot(rad[i], rad[i + 1]) / (np.linalg.norm(rad[i]) * np.linalg.norm(rad[i + 1])) for i in range(len(rad) - 1)], -1, 1))).mean()
meas['helix_residues_per_turn'] = round(float(360 / turn), 2)
# ---- a beta sheet: four strands of transthyretin (sheet B of chain A)
strands = [r for r in ranges(os.path.join(work, '1F41.cif'), 'sheet') if r[0] == 'B' and r[1] == 'A']
S = [backbone(ttr, 'A', r[2], r[3]) for r in strands]; allp = np.vstack([s[0] for s in S]); f = frame(allp)
sb = []
for i in range(len(S)):
    for j in range(len(S)):
        if i == j: continue
        for ro, o in S[i][3].items():
            for rn, n in S[j][2].items():
                if np.linalg.norm(o - n) < 0.35: sb.append((o, n))
out['sheet'] = join([p for s in S for p in (tube(f(s[0]), 0.035, 6, 3), balls(f(s[1]), 0.075))])
out['sheet_bonds'] = sticks([(f(a), f(b)) for a, b in sb], 0.02)
rises = [np.linalg.norm(s[1][2:] - s[1][:-2], axis=1).mean() / 2 for s in S if len(s[1]) > 2]
meas['sheet_rise_nm'] = round(float(np.mean(rises)), 3); meas['sheet_bond_nm'] = round(float(np.mean([np.linalg.norm(a - b) for a, b in sb])), 3); meas['sheet_bonds'] = len(sb); meas['sheet_strands'] = len(S)
cen = [s[1].mean(0) for s in S]; d = sorted(np.linalg.norm(cen[i] - cen[j]) for i in range(len(S)) for j in range(i + 1, len(S)))
meas['sheet_strand_spacing_nm'] = round(float(np.mean(d[:len(S) - 1])), 3)
# ---- tertiary structure: one beta chain, the path of its backbone, with its haem
B = (hb['chain'] == 'B'); prot = hb['group'] == 'ATOM'; haem = hb['res'] == 'HEM'
cab = hb['xyz'][B & prot & (hb['name'] == 'CA')]; hB = hb['xyz'][B & haem]; fe = hb['xyz'][B & haem & (hb['el'] == 'FE')]
f0 = frame(hb['xyz'][B & prot], tall=False)
flip = np.array([1, 1, 1.0]) if f0(hB).mean(0)[2] > 0 else np.array([-1, 1, -1.0])     # the haem toward the viewer
f = lambda p: f0(p) * flip
out['globin'] = tube(f(cab), 0.11, 8, 5)
out['globin_haem'] = balls(f(hB[hb['el'][B & haem] != 'FE']), 0.085)
out['globin_iron'] = balls(f(fe), 0.13, 2)
ext = f(hb['xyz'][B & prot]); meas['globin_nm'] = [round(float(x), 1) for x in sorted(ext.max(0) - ext.min(0), reverse=True)]
meas['globin_residues'] = int(len(cab)); meas['globin_helices'] = len([h for h in ranges(os.path.join(work, '2HHB.cif'), 'helix') if h[1] == 'B'])
# ---- quaternary structure: the four chains as surfaces, the haems and their irons
f = frame(hb['xyz'][prot], tall=False)
for name, chains in (('alpha', ('A', 'C')), ('beta', ('B', 'D'))):
    out[name] = join([surface(f(hb['xyz'][prot & (hb['chain'] == c)]), 9000) for c in chains])
out['haems'] = balls(f(hb['xyz'][haem & (hb['el'] != 'FE')]), 0.085)
out['irons'] = balls(f(hb['xyz'][haem & (hb['el'] == 'FE')]), 0.13, 2)
ext = f(hb['xyz'][prot]); meas['tetramer_nm'] = [round(float(x), 1) for x in sorted(ext.max(0) - ext.min(0), reverse=True)]
fes = hb['xyz'][haem & (hb['el'] == 'FE')]; meas['iron_iron_nm'] = [round(float(np.linalg.norm(fes[i] - fes[j])), 2) for i in range(4) for j in range(i + 1, 4)]
ring = hB[np.isin(hb['name'][B & haem], ['CHA', 'CHB', 'CHC', 'CHD'])]; meas['haem_ring_nm'] = round(float(max(np.linalg.norm(ring[i] - ring[j]) for i in range(4) for j in range(4))), 2)
hx = hB - hB.mean(0); meas['haem_across_nm'] = round(float(2 * np.linalg.norm(hx, axis=1).max()), 2)
meas['sequence_start'] = [str(x) for x in hb['res'][B & prot & (hb['name'] == 'CA')][:12]]
save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-protein.glb'), out)
print(json.dumps(meas, indent=1))
