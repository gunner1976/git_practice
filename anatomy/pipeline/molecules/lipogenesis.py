"""Fatty acid synthesis: its small molecules from real coordinates, and the outer surface of the real enzyme.

    python3 lipogenesis.py <ccd work dir> <pdb work dir>
        ccd work dir holds, or receives, the dictionary files (as for small.py)
        pdb work dir holds 2VZ8.cif (https://files.rcsb.org/download/2VZ8.cif)
        writes ../../web/public/assets/micro-lipogenesis.glb and small-lipogenesis.json, and prints what was measured

The molecules are made exactly as small.py makes them (wwPDB Chemical Component Dictionary, CC0; experimental
coordinates; no hydrogens).

  2VZ8  fatty acid synthase of the pig (Sus scrofa), the whole dimer; X-ray, 3.2 Å (Maier, Leibundgut & Ban 2008,
        Science 321:1315). Two chains of 2512 residues; the crystal shows 1962 and 2004 of them: the acyl carrier
        protein and the thioesterase at the end of each chain are too mobile to be seen and are not in the file.

The enzyme's mesh, `fas`, is the molecular surface computed from all the deposited protein atoms (both chains), turned
so that its widest direction lies along x, its flattest side faces the viewer and the condensing part (the
ketosynthase, at the start of each chain) is at the bottom; centred; nothing is reshaped. In nanometres, the same
units as the molecules.
"""
import json, os, sys
import numpy as np
from small import molecule, meshes
from common import read_cif, surface, save

HERE = os.path.dirname(os.path.abspath(__file__))
MOLS = [('citrate', 'CIT'), ('acetylcoa', 'ACO'), ('bicarbonate', 'BCT'), ('atp', 'ATP'), ('biotin', 'BTN'), ('malonylcoa', 'MLC'), ('nadph', 'NDP'),
        ('butyrylcoa', 'BCO'), ('palmitate', 'PLM'), ('g3p', 'G3P'), ('triglyceride', 'TGL')]
TRIS = 24000

if __name__ == '__main__':
    ccd, work = sys.argv[1], sys.argv[2]
    out, meta = {}, {}
    for key, cid in MOLS:
        xyz, el, pairs, m = molecule(ccd, cid); out.update(meshes(key, xyz, el, pairs)); meta[key] = m
    a = read_cif(os.path.join(work, '2VZ8.cif'))
    prot = a['group'] == 'ATOM'; p = a['xyz'][prot]
    c = p.mean(0); _, _, vt = np.linalg.svd(p - c, full_matrices=False)
    R = np.stack([vt[0], vt[1], np.cross(vt[0], vt[1])])          # a rotation (never a mirror image)
    q = (p - c) @ R.T
    seq = a['seq'][prot]; ks = q[(seq >= 1) & (seq <= 400)].mean(0); kr = q[(seq >= 1880) & (seq <= 2110)].mean(0)
    if ks[1] > kr[1]: q = q * np.array([-1.0, -1.0, 1.0])            # half a turn in the plane: the condensing part at the bottom
    ks = q[(seq >= 1) & (seq <= 400)].mean(0); kr = q[(seq >= 1880) & (seq <= 2110)].mean(0)
    mid = (q.max(0) + q.min(0)) / 2; q = q - mid
    v, f = surface(q, TRIS, spacing=0.15, sigma=0.25)
    out['fas'] = (v, f)
    chains = sorted(set(a['chain'][prot]))
    meta['enzyme'] = {'pdb': '2VZ8', 'what': 'fatty acid synthase, Sus scrofa, the dimer; X-ray diffraction, 3.2 Å', 'mesh': 'fas', 'atoms': int(prot.sum()),
                      'residues_seen': {ch: int(((a['chain'] == ch) & prot & (a['name'] == 'CA')).sum()) for ch in chains}, 'residues_in_chain': 2512,
                      'size_nm': [round(float(x), 1) for x in q.max(0) - q.min(0)], 'surface_size_nm': [round(float(x), 1) for x in v.max(0) - v.min(0)], 'triangles': int(len(f)),
                      'condensing_part_below_modifying_part_nm': round(float(kr[1] - ks[1]), 1)}
    save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-lipogenesis.glb'), out)
    json.dump(meta, open(os.path.join(HERE, 'small-lipogenesis.json'), 'w'), indent=1)
    for k, m in meta.items():
        if k == 'enzyme': print(json.dumps(m)); continue
        print(f"{k:14s} {m['ccd']:4s} {m['name'][:44]:44s} {m['formula']:18s} {(m['entry'] or ('exp' if m['coordinates'].startswith('exp') else 'IDEAL')):6s} {m['size_nm']} C-C {m['cc_single_nm']}")
    n = sum(m['cc_single_n'] for k, m in meta.items() if k != 'enzyme' and m['cc_single_nm']); s = sum(m['cc_single_n'] * m['cc_single_nm'] for k, m in meta.items() if k != 'enzyme' and m['cc_single_nm'])
    print('carbon-carbon single bonds:', n, 'mean', round(s / n, 3), 'nm; by molecule', min(m['cc_single_nm'] for k, m in meta.items() if k != 'enzyme' and m['cc_single_nm']), 'to', max(m['cc_single_nm'] for k, m in meta.items() if k != 'enzyme' and m['cc_single_nm']))
