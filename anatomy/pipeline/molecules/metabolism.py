"""The molecules of the scene "Glycolysis and the citric acid cycle" (metabolism), from real coordinates.

    python3 metabolism.py <work dir> <entry dir>
        work dir    holds, or receives, the dictionary files (<ID>.cif, as for small.py)
        entry dir   holds, or receives, 3D92.cif (https://files.rcsb.org/download/3D92.cif)
        writes ../../web/public/assets/micro-metabolism.glb and small-metabolism.json, and prints the same table as
        small.py

The atoms come from small.py unchanged (the wwPDB Chemical Component Dictionary's experimental coordinates, CC0;
hydrogens left out), each molecule laid as small.py lays it: longest direction along x, flattest side to the viewer.
Five things are done here that small.py alone does not do. None of them changes a distance within a molecule, and
none reflects one (both are checked):
  - carbon dioxide is NOT taken from the dictionary. The dictionary's record CO2 copies its coordinates from PDB
    entry 1KRC (a urease), where the three atoms are the carbamate on a lysine of the enzyme: bent, 121 degrees at
    the carbon, with bonds of 0.124 and 0.125 nm (measured here, printed below). That is not the shape of the free
    gas. The atoms are taken instead from
      3D92  human carbonic anhydrase II with its substrate carbon dioxide caught in the active site; X-ray, 1.1 A
            (Domsic and others 2008, J. Biol. Chem. 283:30766). Residue CO2 301 of chain A, the one in the active
            site (fully occupied); the entry has a second, poorly ordered one (302) at the surface, not used.
    and laid as small.py would lay them: centred, the longest direction along x. Straight, as the gas is;
  - acetyl-CoA is stood on end (a quarter turn in the plane of the picture) with its acetyl group at the bottom, so
    that in the scene the two carbons point at the cycle they are handed to;
  - the two electron carriers, NADH and FADH2, are each turned so that the ring that carries the electrons faces the
    viewer (the nicotinamide ring of NADH, the three rings of the flavin of FADH2; small.py's own pose shows the
    flavin on edge), with that ring on the left and the amino group of the adenine toward the top, so that the two
    can be compared; the rest of each molecule then lies where it really is in that structure;
  - the two carriers are put into ONE set of meshes (key `nadh`), NADH above and FADH2 below, because the scene shows
    them as one part. How far apart they stand is a matter of the diagram, like every position in the scene: GAP
    nanometres between the lowest atom centre of the one and the highest of the other;
  - the one sulphur atom of acetyl-CoA is written into the mesh of that molecule's nitrogens (acetyl__N) and not into
    a mesh of its own (acetyl__S), so that the scene, which may have only 18 parts, shows the nitrogens and the
    sulphur as one part ("Nitrogen and sulphur atoms"). It keeps its place and the larger ball small.py gives sulphur.
The file otherwise holds the same meshes as small.py makes (<key>__C with the bonds, <key>__O, <key>__N, <key>__P).
"""
import json, os, sys
import numpy as np
import subprocess
from small import read_ccd, molecule, meshes
from common import read_cif, join, save

HERE = os.path.dirname(os.path.abspath(__file__))
GAP = 0.3
CO2_ENTRY, CO2_CHAIN, CO2_RESIDUE = '3D92', 'A', 301
# key, dictionary id, how it is turned
PLAN = [
    ('glucose', 'GLC', ('as it is',)),
    ('fbp', 'FBP', ('as it is',)),
    ('g3p', 'G3H', ('as it is',)),
    ('pyr', 'PYR', ('as it is',)),
    ('acetyl', 'ACO', ('upright', 'CH3')),
    ('oaa', 'OAA', ('as it is',)),
    ('cit', 'CIT', ('as it is',)),
    ('akg', 'AKG', ('as it is',)),
    ('suc', 'SIN', ('as it is',)),
    ('mal', 'LMR', ('as it is',)),
]
# from the top down, in the one set of meshes `nadh`: key, dictionary id, the ring turned to face the viewer, the atom on the left, the atom toward the top
CARRIERS = [('nadh', 'NAI', ['N1N', 'C2N', 'C3N', 'C4N', 'C5N', 'C6N'], 'C4N', 'N6A', 'the nicotinamide ring'),
            ('fadh2', 'FDA', ['N1', 'C2', 'N3', 'C4', 'C4X', 'N5', 'C5X', 'C6', 'C7', 'C8', 'C9', 'C9A', 'N10', 'C10'], 'N5', 'N6A', 'the three rings of the flavin')]


def names_of(work, ccd):
    """The names of a record's atoms, in the order molecule() gives them."""
    return [a['atom_id'] for a in read_ccd(os.path.join(work, ccd + '.cif'))[1] if a['type_symbol'] not in ('H', 'D')]


def upright(xyz, names, bottom):
    """A quarter turn in the plane of the picture, so that the molecule stands on end with atom `bottom` at the bottom."""
    q = xyz - xyz.mean(0); s = 1.0 if q[names.index(bottom), 0] < 0 else -1.0
    return np.stack([-s * q[:, 1], s * q[:, 0], q[:, 2]], 1)


def facing(xyz, names, ring):
    """Turn a molecule so that the plane of its ring faces the viewer, its longest direction in that plane along x."""
    p = xyz[[names.index(n) for n in ring]]; n = np.linalg.svd(p - p.mean(0))[2][2]
    q = xyz - xyz.mean(0); flat = q - np.outer(q @ n, n); x = np.linalg.svd(flat, full_matrices=False)[2][0]; x -= n * (x @ n); x /= np.linalg.norm(x)
    return q @ np.stack([x, np.cross(n, x), n]).T


def turned(xyz, names, left, up):
    """Of the four ways to lay a molecule along the same axes (half turns about them), the one with atom `left` to the left of the middle and atom `up` above it."""
    q = xyz - xyz.mean(0); sx = -1.0 if q[names.index(left), 0] > 0 else 1.0; sy = -1.0 if q[names.index(up), 1] < 0 else 1.0
    return q * [sx, sy, sx * sy]


def same_shape(before, xyz):
    """A molecule may be turned and moved, never reshaped or reflected."""
    assert np.allclose(np.linalg.norm(before[:, None] - before[None], axis=2), np.linalg.norm(xyz[:, None] - xyz[None], axis=2), atol=1e-9), 'a turn must not change any distance'
    hand = lambda p: np.linalg.det(p[1:4] - p[0]) if len(p) > 3 else 0.0
    assert np.isclose(hand(before), hand(xyz), atol=1e-9), 'a turn must not reflect'


def carbon_dioxide(work, entries):
    """Free carbon dioxide as it lies in the active site of carbonic anhydrase (see the note at the top), and what the dictionary's own record would have given."""
    path = os.path.join(entries, CO2_ENTRY + '.cif')
    if not os.path.exists(path): subprocess.run(['curl', '-s', '-m', '120', '-o', path, f'https://files.rcsb.org/download/{CO2_ENTRY}.cif'], check=True)
    a = read_cif(path); m = (a['group'] == 'HETATM') & (a['res'] == 'CO2') & (a['chain'] == CO2_CHAIN) & (a['seq'] == CO2_RESIDUE)
    xyz, name = a['xyz'][m], [str(n) for n in a['name'][m]]
    assert sorted(name) == ['C', 'O1', 'O2'], name
    c, o1, o2 = (xyz[name.index(n)] for n in ('C', 'O1', 'O2'))
    shape = lambda c, o1, o2: (round(float(np.linalg.norm(o1 - c)), 3), round(float(np.linalg.norm(o2 - c)), 3), round(float(np.degrees(np.arccos((o1 - c) @ (o2 - c) / np.linalg.norm(o1 - c) / np.linalg.norm(o2 - c)))), 1))
    d1, d2, angle = shape(c, o1, o2)
    assert angle > 175, angle
    before = xyz.copy(); mid = xyz.mean(0); x = (o2 - o1) / np.linalg.norm(o2 - o1); y = np.cross([0.0, 0.0, 1.0], x); y /= np.linalg.norm(y)
    xyz = (xyz - mid) @ np.stack([x, y, np.cross(x, y)]).T; same_shape(before, xyz)
    el = ['C' if n == 'C' else 'O' for n in name]; pairs = [(name.index('C'), name.index('O1'), 'DOUB'), (name.index('C'), name.index('O2'), 'DOUB')]
    rec = {r['atom_id']: np.array([float(r['model_Cartn_x']), float(r['model_Cartn_y']), float(r['model_Cartn_z'])]) / 10.0 for r in read_ccd(os.path.join(work, 'CO2.cif'))[1]} if os.path.exists(os.path.join(work, 'CO2.cif')) else None
    meta = {'ccd': 'CO2', 'name': f'CARBON DIOXIDE, residue {CO2_RESIDUE} of chain {CO2_CHAIN} of PDB entry {CO2_ENTRY}', 'formula': 'C O2', 'heavy_atoms': 3, 'coordinates': f'experimental, from PDB entry {CO2_ENTRY} (not through the dictionary)', 'entry': CO2_ENTRY,
            'size_nm': [round(float(v), 2) for v in xyz.max(0) - xyz.min(0)], 'elements': {'C': 1, 'O': 2}, 'cc_single_nm': None, 'cc_single_n': 0, 'carbon_oxygen_nm': [d1, d2], 'angle_at_carbon_deg': angle,
            'turned': 'centred, its length along x', 'dictionary_record_not_used': None if rec is None else dict(zip(('carbon_oxygen_nm_1', 'carbon_oxygen_nm_2', 'angle_at_carbon_deg'), shape(rec['C'], rec['O1'], rec['O2'])), entry='1KRC')}
    return xyz, el, pairs, meta


def place(work, entries):
    """Every molecule of the scene: {key: (coordinates, elements, bonds, what the record says and what was done)}; the two carriers under `nadh` as a list of two."""
    placed = {}
    for key, ccd, how in PLAN:
        xyz, el, pairs, m = molecule(work, ccd); before = xyz.copy()
        if how[0] == 'upright': xyz = upright(xyz, names_of(work, ccd), how[1]); m['turned'] = f'as small.py lays it, stood on end with {how[1]} (the acetyl group) at the bottom'
        else: m['turned'] = 'as small.py lays it'
        same_shape(before, xyz)
        m['principal_nm'] = m['size_nm']; m['size_nm'] = [round(float(v), 2) for v in xyz.max(0) - xyz.min(0)]
        placed[key] = (xyz, el, pairs, m)
    placed['co2'] = carbon_dioxide(work, entries)
    two = []
    for key, ccd, ring, left, up, what in CARRIERS:
        xyz, el, pairs, m = molecule(work, ccd); before = xyz.copy(); names = names_of(work, ccd)
        xyz = turned(facing(xyz, names, ring), names, left, up); same_shape(before, xyz)
        flat = xyz[[names.index(n) for n in ring]]; m['ring_out_of_plane_nm'] = round(float(np.abs(flat[:, 2] - flat[:, 2].mean()).max()), 3)
        xyz = xyz - (xyz.max(0) + xyz.min(0)) / 2 * [1, 1, 0]; m['turned'] = f'{what} facing the viewer, {left} on the left and {up} toward the top'
        m['principal_nm'] = m['size_nm']; m['size_nm'] = [round(float(v), 2) for v in xyz.max(0) - xyz.min(0)]; two.append([key, xyz, el, pairs, m])
    h = [t[1][:, 1].max() - t[1][:, 1].min() for t in two]; total = h[0] + GAP + h[1]
    for t, dy in zip(two, [total / 2 - h[0] / 2, -total / 2 + h[1] / 2]):
        before = t[1].copy(); t[1] = t[1] + [0.0, dy, 0.0]; same_shape(before, t[1]); t[4]['moved_nm'] = [0.0, round(float(dy), 3), 0.0]
    placed['nadh'] = two
    return placed


if __name__ == '__main__':
    placed = place(sys.argv[1], sys.argv[2]); out, meta = {}, {}
    for key, v in placed.items():
        if key == 'nadh': continue
        xyz, el, pairs, m = v; out.update(meshes(key, xyz, el, pairs)); meta[key] = m
    # the sulphur of acetyl-CoA goes with its nitrogens (see the note at the top)
    out['acetyl__N'] = join([out['acetyl__N'], out.pop('acetyl__S')]); meta['acetyl']['sulphur'] = 'its ball is in the mesh acetyl__N'
    # the two carriers, one set of meshes
    both = {}
    for sub, xyz, el, pairs, m in placed['nadh']:
        for name, mesh in meshes('nadh', xyz, el, pairs).items(): both.setdefault(name, []).append(mesh)
    out.update({k: join(v) for k, v in both.items()})
    allxyz = np.vstack([t[1] for t in placed['nadh']]); subs = {t[0]: t[4] for t in placed['nadh']}
    meta['nadh'] = {'ccd': ' + '.join(m['ccd'] for m in subs.values()), 'name': 'NADH above, FADH2 below: two molecules in one set of meshes', 'formula': ' + '.join(m['formula'] for m in subs.values()),
                    'heavy_atoms': sum(m['heavy_atoms'] for m in subs.values()), 'coordinates': '; '.join(m['coordinates'] for m in subs.values()), 'entry': ' + '.join(m['entry'] for m in subs.values()),
                    'size_nm': [round(float(v), 2) for v in allxyz.max(0) - allxyz.min(0)], 'gap_nm': GAP, 'molecules': subs,
                    'elements': {e: sum(m['elements'].get(e, 0) for m in subs.values()) for e in sorted({e for m in subs.values() for e in m['elements']})},
                    'cc_single_n': sum(m['cc_single_n'] for m in subs.values()), 'cc_single_nm': round(sum(m['cc_single_n'] * m['cc_single_nm'] for m in subs.values()) / sum(m['cc_single_n'] for m in subs.values()), 3)}
    save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-metabolism.glb'), out)
    json.dump(meta, open(os.path.join(HERE, 'small-metabolism.json'), 'w'), indent=1)
    rows = [(k, m) for k, m in meta.items() if k != 'nadh'] + [('nadh:' + k, m) for k, m in subs.items()]
    for k, m in rows: print(f"{k:11s} {m['ccd']:4s} {m['name'][:44]:44s} {m['formula']:20s} {(m['entry'] or ('exp' if m['coordinates'].startswith('exp') else 'IDEAL')):6s} {str(m.get('principal_nm', m['size_nm'])):19s} C-C {str(m['cc_single_nm']):6s} shown {str(m['size_nm']):19s} {m['turned']}")
    c = meta['co2']; print(f"co2: carbon to oxygen {c['carbon_oxygen_nm']} nm, {c['angle_at_carbon_deg']} degrees at the carbon; the dictionary's record (not used): {c['dictionary_record_not_used']}")
    print(f"nadh (both carriers together): shown {meta['nadh']['size_nm']} nm, {GAP} nm between them")
    cc = [(m['cc_single_n'], m['cc_single_nm']) for k, m in rows if m['cc_single_nm']]
    print('carbon-carbon single bonds:', sum(n for n, _ in cc), 'in', len(cc), 'molecules; mean', round(sum(n * v for n, v in cc) / sum(n for n, _ in cc), 3), 'nm; by molecule', min(v for _, v in cc), 'to', max(v for _, v in cc))
