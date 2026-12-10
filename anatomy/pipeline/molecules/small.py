"""Small molecules from real coordinates: the wwPDB Chemical Component Dictionary (part of the PDB archive, CC0).

    python3 small.py <work dir> <scene> <key=CCD id> [<key=CCD id> ...]
        work dir holds, or receives, the dictionary files (<ID>.cif from https://files.rcsb.org/ligands/download/<ID>.cif)
        writes ../../web/public/assets/micro-<scene>.glb and prints, for each molecule, what it is and what was measured

Each dictionary record gives a molecule's atoms and bonds with two sets of coordinates: one copied from an experimental
structure in the Protein Data Bank (the entry is named in the record) and an "ideal" computed set. The experimental set
is used wherever the record has one; the output says which was used. Hydrogens are left out (X-ray structures do not
show them). Each molecule is centred and turned so that its longest direction lies along x and its flattest side faces
the viewer; nothing else is done to the coordinates. In nanometres.

For each molecule the file holds one mesh per element: <key>__C (the carbon atoms, with every bond of the molecule as
a rod), <key>__O, <key>__N, <key>__P, <key>__S, and <key>__X for any other element.
"""
import json, os, shlex, subprocess, sys
import numpy as np
from common import balls, sticks, join, save

HERE = os.path.dirname(os.path.abspath(__file__))
R_ATOM = {'C': 0.045, 'O': 0.048, 'N': 0.048, 'P': 0.06, 'S': 0.06}


def read_ccd(path):
    """A dictionary record: its descriptive fields, atoms and bonds."""
    lines = open(path).read().split('\n'); info, atoms, bonds = {}, [], []; i = 0
    def table(i, prefix):
        cols = []
        while lines[i].startswith(prefix): cols.append(lines[i].split('.')[1].strip()); i += 1
        rows = []
        while i < len(lines) and lines[i].strip() and not lines[i].startswith(('#', '_')) and lines[i].strip() != 'loop_':
            rows.append(dict(zip(cols, shlex.split(lines[i])))); i += 1
        return rows, i
    while i < len(lines):
        s = lines[i]
        if s.startswith('_chem_comp.'):
            p = s.split(None, 1); key = p[0].split('.')[1]
            if len(p) > 1: info[key] = shlex.split(p[1])[0] if p[1].strip() else ''
            elif i + 1 < len(lines) and lines[i + 1].startswith(';'): info[key] = lines[i + 1][1:].strip()
            i += 1; continue
        if s.strip() == 'loop_' and i + 1 < len(lines) and lines[i + 1].startswith('_chem_comp_atom.'): atoms, i = table(i + 1, '_chem_comp_atom.'); continue
        if s.strip() == 'loop_' and i + 1 < len(lines) and lines[i + 1].startswith('_chem_comp_bond.'): bonds, i = table(i + 1, '_chem_comp_bond.'); continue
        if s.startswith('_chem_comp_bond.') and not bonds:                      # a molecule with a single bond: key-value form
            rec = {}
            while lines[i].startswith('_chem_comp_bond.'): p = lines[i].split(None, 1); rec[p[0].split('.')[1]] = p[1].strip(); i += 1
            bonds = [rec]; continue
        i += 1
    return info, atoms, bonds


def molecule(work, ccd):
    ideal = ccd.endswith(':ideal'); ccd = ccd.split(':')[0]    # <id>:ideal takes the computed coordinates (for a record whose measured set is of an altered, bound form)
    path = os.path.join(work, ccd + '.cif')
    if not os.path.exists(path): subprocess.run(['curl', '-s', '-m', '60', '-o', path, f'https://files.rcsb.org/ligands/download/{ccd}.cif'], check=True)
    info, atoms, bonds = read_ccd(path)
    heavy = [a for a in atoms if a['type_symbol'] not in ('H', 'D')]
    num = lambda a, k: [a[k + '_x'], a[k + '_y'], a[k + '_z']]
    real = not ideal and all('?' not in num(a, 'model_Cartn') for a in heavy) and info.get('pdbx_model_coordinates_missing_flag', 'N') == 'N'
    xyz = np.array([[float(v) for v in num(a, 'model_Cartn' if real else 'pdbx_model_Cartn')] if real else [float(a['pdbx_model_Cartn_x_ideal']), float(a['pdbx_model_Cartn_y_ideal']), float(a['pdbx_model_Cartn_z_ideal'])] for a in heavy]) / 10.0
    ids = [a['atom_id'] for a in heavy]; el = [a['type_symbol'].capitalize() for a in heavy]
    c = xyz.mean(0)
    if len(xyz) > 2:
        _, _, vt = np.linalg.svd(xyz - c, full_matrices=False); R = np.stack([vt[0], vt[1], np.cross(vt[0], vt[1])]); xyz = (xyz - c) @ R.T
    else: xyz = xyz - c
    pairs = [(ids.index(b['atom_id_1']), ids.index(b['atom_id_2']), b.get('value_order', 'SING')) for b in bonds if b['atom_id_1'] in ids and b['atom_id_2'] in ids]
    cc = [float(np.linalg.norm(xyz[i] - xyz[j])) for i, j, o in pairs if el[i] == 'C' and el[j] == 'C' and o == 'SING']
    meta = {'ccd': ccd, 'name': info.get('name', ''), 'formula': info.get('formula', ''), 'heavy_atoms': len(heavy), 'coordinates': (('experimental, from PDB entry ' + info['pdbx_model_coordinates_db_code']) if info.get('pdbx_model_coordinates_db_code', '?') not in ('?', '') else 'experimental (the record does not name the entry)') if real else 'ideal (computed)',
            'entry': info.get('pdbx_model_coordinates_db_code', '').replace('?', '') if real else '', 'size_nm': [round(float(v), 2) for v in xyz.max(0) - xyz.min(0)], 'elements': {e: el.count(e) for e in sorted(set(el))},
            'cc_single_nm': round(float(np.mean(cc)), 3) if cc else None, 'cc_single_n': len(cc)}
    return xyz, el, pairs, meta


def meshes(key, xyz, el, pairs):
    out = {}
    rods = sticks([(xyz[i], xyz[j]) for i, j, _ in pairs], 0.016)
    for e in sorted(set(el)):
        m = np.array([x == e for x in el]); name = e.upper() if e in R_ATOM else 'X'
        b = balls(xyz[m], R_ATOM.get(e, 0.06), 1)
        out.setdefault(f'{key}__{name}', []).append(b)
    out.setdefault(f'{key}__C', []).append(rods)
    return {k: join(v) for k, v in out.items()}


if __name__ == '__main__':
    work, scene, spec = sys.argv[1], sys.argv[2], [a.split('=') for a in sys.argv[3:]]
    out, meta = {}, {}
    for key, ccd in spec:
        xyz, el, pairs, m = molecule(work, ccd); out.update(meshes(key, xyz, el, pairs)); meta[key] = m
    save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', f'micro-{scene}.glb'), out)
    json.dump(meta, open(os.path.join(HERE, f'small-{scene}.json'), 'w'), indent=1)
    for k, m in meta.items(): print(f"{k:14s} {m['ccd']:4s} {m['name'][:44]:44s} {m['formula']:18s} {(m['entry'] or ('exp' if m['coordinates'].startswith('exp') else 'IDEAL')):6s} {m['size_nm']} C-C {m['cc_single_nm']}")
