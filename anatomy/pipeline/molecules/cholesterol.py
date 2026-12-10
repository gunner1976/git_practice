"""Cholesterol synthesis: its small molecules from real coordinates, and the surface of the real rate-limiting enzyme.

    python3 cholesterol.py <ccd work dir> <pdb work dir>
        ccd work dir holds, or receives, the dictionary files (as for small.py)
        pdb work dir holds 1HW9.cif (https://files.rcsb.org/download/1HW9.cif)
        writes ../../web/public/assets/micro-cholesterol.glb and small-cholesterol.json, and prints what was measured

The molecules are made exactly as small.py makes them (wwPDB Chemical Component Dictionary, CC0; experimental
coordinates; no hydrogens).

  1HW9  the catalytic portion of human HMG-CoA reductase with simvastatin bound; X-ray, 2.33 Å (Istvan & Deisenhofer
        2001, Science 292:1160). Four chains of 467 residues (a tetramer: two dimers), 388 to 408 of each seen. The
        part of the enzyme that crosses the membrane of the endoplasmic reticulum was not in the crystallized protein.

The enzyme's mesh, `reductase`, is the molecular surface computed from the deposited protein atoms of all four chains
(the bound simvastatin, ADP and water are left out), turned so that its longest direction lies along x and its
flattest side faces the viewer; centred; nothing is reshaped. In nanometres, the same units as the molecules.
"""
import json, os, sys
import numpy as np
from small import molecule, meshes
from common import read_cif, surface, save

HERE = os.path.dirname(os.path.abspath(__file__))
MOLS = [('acetylcoa', 'ACO'), ('hmgcoa', 'HMG'), ('statin', 'SIM'), ('nadph', 'NDP'), ('mevalonate', 'MEV'), ('ipp', 'IPE'), ('fpp', 'FPP'), ('squalene', 'SQL'),
        ('lanosterol', 'LAN'), ('cholesterol', 'CLR'), ('cholate', 'CHD')]
TRIS = 19000

if __name__ == '__main__':
    ccd, work = sys.argv[1], sys.argv[2]
    out, meta = {}, {}
    for key, cid in MOLS:
        xyz, el, pairs, m = molecule(ccd, cid); out.update(meshes(key, xyz, el, pairs)); meta[key] = m
    a = read_cif(os.path.join(work, '1HW9.cif'))
    prot = a['group'] == 'ATOM'; p = a['xyz'][prot]
    c = p.mean(0); _, _, vt = np.linalg.svd(p - c, full_matrices=False)
    R = np.stack([vt[0], vt[1], np.cross(vt[0], vt[1])])          # a rotation (never a mirror image)
    q = (p - c) @ R.T; mid = (q.max(0) + q.min(0)) / 2; q = q - mid
    v, f = surface(q, TRIS, spacing=0.12, sigma=0.2)
    out['reductase'] = (v, f)
    chains = sorted(set(a['chain'][prot])); het = a['group'] == 'HETATM'
    meta['enzyme'] = {'pdb': '1HW9', 'what': 'catalytic portion of human HMG-CoA reductase with simvastatin; X-ray diffraction, 2.33 Å', 'mesh': 'reductase', 'atoms': int(prot.sum()),
                      'residues_seen': {ch: int(((a['chain'] == ch) & prot & (a['name'] == 'CA')).sum()) for ch in chains}, 'residues_in_chain': 467,
                      'first_and_last_residue_seen': [int(a['seq'][prot].min()), int(a['seq'][prot].max())],
                      'left_out': {r: int(len(set(zip(a['lchain'][het & (a['res'] == r)], a['seq'][het & (a['res'] == r)])))) for r in sorted(set(a['res'][het]))},
                      'size_nm': [round(float(x), 1) for x in q.max(0) - q.min(0)], 'surface_size_nm': [round(float(x), 1) for x in v.max(0) - v.min(0)], 'triangles': int(len(f))}
    save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-cholesterol.glb'), out)
    json.dump(meta, open(os.path.join(HERE, 'small-cholesterol.json'), 'w'), indent=1)
    for k, m in meta.items():
        if k == 'enzyme': print(json.dumps(m)); continue
        print(f"{k:14s} {m['ccd']:4s} {m['name'][:44]:44s} {m['formula']:18s} {(m['entry'] or ('exp' if m['coordinates'].startswith('exp') else 'IDEAL')):6s} {m['size_nm']} C-C {m['cc_single_nm']}")
    n = sum(m['cc_single_n'] for k, m in meta.items() if k != 'enzyme' and m['cc_single_nm']); s = sum(m['cc_single_n'] * m['cc_single_nm'] for k, m in meta.items() if k != 'enzyme' and m['cc_single_nm'])
    print('carbon-carbon single bonds:', n, 'mean', round(s / n, 3), 'nm; by molecule', min(m['cc_single_nm'] for k, m in meta.items() if k != 'enzyme' and m['cc_single_nm']), 'to', max(m['cc_single_nm'] for k, m in meta.items() if k != 'enzyme' and m['cc_single_nm']))
