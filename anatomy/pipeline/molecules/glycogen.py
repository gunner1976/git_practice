"""Glycogen: the small molecules of its synthesis and breakdown, and a real piece of glycogen with a branch point.

    python3 glycogen.py <work dir> <entry dir>
        work dir    holds, or receives, the dictionary files of the small molecules (see small.py)
        entry dir   holds, or receives, 3L2L.cif (https://files.rcsb.org/download/3L2L.cif)
        writes ../../web/public/assets/micro-glycogen.glb and small-glycogen.json, and prints what was measured

  3L2L  pig pancreatic alpha-amylase with the carbohydrate found in its crystals; X-ray, 2.11 A (Larson, Day and
        McPherson 2010, Biochemistry 49:3101). The enzyme was purified by letting it digest glycogen, and its
        substrate-binding cleft holds what it could not cut: a limit dextrin of six glucoses (chain C of the entry,
        branched entity 3). Five are joined alpha-1,4 in a row (residues 1 to 5, residue 1 at the reducing end) and the
        sixth is joined alpha-1,6 to the middle one (residue 3), which is a branch point of the glycogen it came from.
        The linkages (which atoms, and that each is alpha) are checked here in the coordinates, and agree with the
        entry's own record (https://data.rcsb.org/rest/v1/core/branched_entity/3L2L/3). The dextrin was refined at
        occupancies of 0.6 to 0.9.

The small molecules are made by small.py's own functions (dictionary coordinates). The piece of glycogen is made the
same way from the entry's atoms: hydrogens left out, a ball on each atom, a rod between any two atoms closer than
0.165 nm, centred and turned so that its longest direction lies along x and its flattest side faces the viewer.
Nothing else is done to the coordinates. Nodes chain__C (carbons and all the bonds) and chain__O. In nanometres.
"""
import json, os, subprocess, sys
import numpy as np
from common import read_cif, balls, sticks, join, save
from small import molecule, meshes, read_ccd, R_ATOM

HERE = os.path.dirname(os.path.abspath(__file__))
ENTRY, CHAIN, BOND_MAX = '3L2L', 'C', 0.165
SMALL = [('glucose', 'GLC'), ('g6p', 'G6P'), ('g1p', 'G1P'), ('udpg', 'UPG'), ('utp', 'UTP'), ('udp', 'UDP'), ('pi', 'PO4')]


def chain(work, entries):
    path = os.path.join(entries, ENTRY + '.cif')
    if not os.path.exists(path): subprocess.run(['curl', '-s', '-m', '120', '-o', path, f'https://files.rcsb.org/download/{ENTRY}.cif'], check=True)
    a = read_cif(path)
    m = (a['group'] == 'HETATM') & np.isin(a['res'], ['GLC', 'BGC']) & (a['chain'] == CHAIN) & ~np.isin(a['el'], ['H', 'D'])
    xyz, el, name, seq = a['xyz'][m], [e.capitalize() for e in a['el'][m]], a['name'][m], a['seq'][m]
    c = xyz.mean(0); _, _, vt = np.linalg.svd(xyz - c, full_matrices=False)
    xyz = (xyz - c) @ np.stack([vt[0], vt[1], np.cross(vt[0], vt[1])]).T
    d = np.linalg.norm(xyz[:, None] - xyz[None], axis=2)
    pairs = [(i, j) for i in range(len(xyz)) for j in range(i + 1, len(xyz)) if d[i, j] < BOND_MAX]
    # what joins the sugars: every bond between atoms of two different residues
    links = sorted((int(seq[j]), str(name[j]), int(seq[i]), str(name[i]), round(float(d[i, j]), 3)) if name[j].startswith('C') else (int(seq[i]), str(name[i]), int(seq[j]), str(name[j]), round(float(d[i, j]), 3)) for i, j in pairs if seq[i] != seq[j])
    assert all(l[1] == 'C1' and l[3] in ('O4', 'O6') for l in links), links
    # each sugar must be a whole ring with its side group: 6 carbons, 5 oxygens (6 at the reducing end, which keeps O1)
    for s in sorted(set(seq)): assert sorted(name[seq == s]) in (sorted(['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'O2', 'O3', 'O4', 'O5', 'O6']), sorted(['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'O1', 'O2', 'O3', 'O4', 'O5', 'O6'])), (s, list(name[seq == s]))
    # alpha or beta at each link: the handedness of C1 (its ring oxygen, C2, and the oxygen it is linked through), against
    # the same three atoms of alpha-D-glucose in the dictionary record GLC (a turn does not change the handedness)
    hand = lambda g, o: float(np.dot(np.cross(g['O5'] - g['C1'], g['C2'] - g['C1']), o - g['C1']))
    ref = {r['atom_id']: np.array([float(r['model_Cartn_x']), float(r['model_Cartn_y']), float(r['model_Cartn_z'])]) / 10.0 for r in read_ccd(os.path.join(work, 'GLC.cif'))[1] if r['type_symbol'] != 'H'}
    at = {(int(s), str(n)): p for s, n, p in zip(seq, name, xyz)}; sugar = lambda s: {n: p for (q, n), p in at.items() if q == s}
    anomer = ['alpha' if np.sign(hand(sugar(l[0]), at[(l[2], l[3])])) == np.sign(hand(ref, ref['O1'])) else 'beta' for l in links]
    assert all(x == 'alpha' for x in anomer), anomer
    main = [l for l in links if l[3] == 'O4']; o4 = [at[(s, 'O4')] for s in sorted({l[2] for l in main} | {l[0] for l in main})]
    step = [float(np.linalg.norm(o4[k + 1] - o4[k])) for k in range(len(o4) - 1)]
    cc = [float(d[i, j]) for i, j in pairs if el[i] == 'C' and el[j] == 'C']
    out = {}
    for e in sorted(set(el)):
        out[f'chain__{e.upper() if e in R_ATOM else "X"}'] = [balls(xyz[np.array([x == e for x in el])], R_ATOM.get(e, 0.06), 1)]
    out['chain__C'].append(sticks([(xyz[i], xyz[j]) for i, j in pairs], 0.016))
    meta = {'ccd': 'GLC x ' + str(len(set(seq))), 'name': f'glycogen limit dextrin, chain {CHAIN} of PDB entry {ENTRY}', 'formula': f'C{el.count("C")} O{el.count("O")} (hydrogens not counted)', 'heavy_atoms': len(el),
            'coordinates': f'experimental, from PDB entry {ENTRY}', 'entry': ENTRY, 'size_nm': [round(float(v), 2) for v in xyz.max(0) - xyz.min(0)], 'elements': {e: el.count(e) for e in sorted(set(el))},
            'cc_single_nm': round(float(np.mean(cc)), 3), 'cc_single_n': len(cc), 'glucoses': len(set(seq)), 'bonds': len(pairs),
            'links': [f'{l[0]}:{l[1]}-{l[2]}:{l[3]} {a_} {l[4]} nm' for l, a_ in zip(links, anomer)],
            'alpha_1_4': sum(l[3] == 'O4' for l in links), 'alpha_1_6': sum(l[3] == 'O6' for l in links),
            'per_glucose_nm': round(float(np.mean(step)), 2), 'per_glucose_range_nm': [round(min(step), 2), round(max(step), 2)]}
    return {k: join(v) for k, v in out.items()}, meta


if __name__ == '__main__':
    work, entries = sys.argv[1], sys.argv[2]
    out, meta = {}, {}
    for key, ccd in SMALL:
        xyz, el, pairs, m = molecule(work, ccd); out.update(meshes(key, xyz, el, pairs)); meta[key] = m
    g, meta['chain'] = chain(work, entries); out.update(g)
    save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-glycogen.glb'), out)
    json.dump(meta, open(os.path.join(HERE, 'small-glycogen.json'), 'w'), indent=1)
    for k, m in meta.items(): print(f"{k:14s} {m['ccd']:7s} {m['name'][:44]:44s} {m['formula']:18s} {(m['entry'] or ('exp' if m['coordinates'].startswith('exp') else 'IDEAL')):6s} {m['size_nm']} C-C {m['cc_single_nm']}")
    c = meta['chain']; print(f"chain: {c['glucoses']} glucoses, {c['heavy_atoms']} atoms, {c['bonds']} bonds; {c['alpha_1_4']} links to O4, {c['alpha_1_6']} to O6; from one glycosidic oxygen to the next along the row {c['per_glucose_nm']} nm ({c['per_glucose_range_nm'][0]} to {c['per_glucose_range_nm'][1]})")
    for l in c['links']: print('   ', l)
