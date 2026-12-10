"""The molecules of the scene "Making amino acids", from real coordinates, turned so that each family can be compared.

    python3 aminoacids.py <work dir>
        work dir holds, or receives, the dictionary files (<ID>.cif, as for small.py)
        writes ../../web/public/assets/micro-aminoacids.glb and small-aminoacids.json, and prints the same table as small.py

The atoms come from small.py unchanged (the wwPDB Chemical Component Dictionary's experimental coordinates, CC0;
hydrogens left out). small.py lays every molecule along its own longest direction, so a keto acid and the amino acid
made from it come out turned differently, and a ring may be seen on edge. Here each molecule is only TURNED, as a rigid
body (never reflected, so the L amino acids stay L; nothing is reshaped):
  - the first of each family lies as small.py lays it, turned over if need be so that the carboxyl group next to the
    keto (or hydroxyl) carbon is on the left and that carbon's oxygen is on top;
  - each amino acid is then laid on the molecule it is made from by the best rigid fit of the atoms the two share
    (the carbon chain, and the nitrogen on the oxygen it replaces), so that the two can be compared atom for atom;
  - phenylalanine and tyrosine are turned so that the ring faces the viewer, the amino acid end on the left.
The file holds the same meshes as small.py makes (<key>__C with the bonds, <key>__O, <key>__N, <key>__P).
"""
import json, os, sys
import numpy as np
from small import read_ccd, molecule, meshes
from common import save

HERE = os.path.dirname(os.path.abspath(__file__))


def names_of(work, ccd):
    """The names of a record's atoms, in the order molecule() gives them."""
    return [a['atom_id'] for a in read_ccd(os.path.join(work, ccd + '.cif'))[1] if a['type_symbol'] not in ('H', 'D')]


def turned(xyz, names, left, up):
    """Of the four ways to lay a molecule along the same axes (half turns about them), the one with atom `left` on the left and atom `up` on top."""
    q = xyz - xyz.mean(0); sx = -1.0 if q[names.index(left), 0] > 0 else 1.0; sy = -1.0 if q[names.index(up), 1] < 0 else 1.0
    return q * [sx, sy, sx * sy]


def facing(xyz, names, ring):
    """Turn a molecule so that the plane of its ring faces the viewer, its longest direction in that plane along x."""
    p = xyz[[names.index(n) for n in ring]]; n = np.linalg.svd(p - p.mean(0))[2][2]
    q = xyz - xyz.mean(0); flat = q - np.outer(q @ n, n); x = np.linalg.svd(flat, full_matrices=False)[2][0]; x -= n * (x @ n); x /= np.linalg.norm(x)
    return q @ np.stack([x, np.cross(n, x), n]).T


def laid_on(xyz, names, ref, ref_names, pairs):
    """Lay a molecule on one already placed: the best rigid fit (Kabsch, no reflection) of the atoms named in `pairs` (mine, its)."""
    a = xyz[[names.index(m) for m, _ in pairs]]; b = ref[[ref_names.index(r) for _, r in pairs]]
    u, _, vt = np.linalg.svd((a - a.mean(0)).T @ (b - b.mean(0))); d = np.sign(np.linalg.det(vt.T @ u.T)); R = vt.T @ np.diag([1, 1, d]) @ u.T
    out = (xyz - a.mean(0)) @ R.T + b.mean(0); fit = float(np.sqrt(np.mean(np.sum((out[[names.index(m) for m, _ in pairs]] - b) ** 2, axis=1))))
    return out - out.mean(0), fit


RING = ['CG', 'CD1', 'CD2', 'CE1', 'CE2', 'CZ']
same = lambda *l: [(n, n) for n in l]
# key, dictionary id, how it is turned
PLAN = [
    ('akg', 'AKG', ('turned', 'C1', 'O5')),
    ('glu', 'GLU', ('on', 'akg', [('C', 'C1'), ('CA', 'C2'), ('N', 'O5'), ('CB', 'C3'), ('CG', 'C4'), ('CD', 'C5')])),
    ('gln', 'GLN', ('on', 'glu', same('N', 'CA', 'C', 'CB', 'CG', 'CD'))),
    ('pyr', 'PYR', ('turned', 'C', 'O3')),
    ('ala', 'ALA', ('on', 'pyr', [('C', 'C'), ('CA', 'CA'), ('N', 'O3'), ('CB', 'CB')])),
    ('oaa', 'OAA', ('turned', 'C4', 'O3')),
    ('asp', 'ASP', ('on', 'oaa', [('C', 'C4'), ('CA', 'C3'), ('N', 'O3'), ('CB', 'C2'), ('CG', 'C1')])),
    ('asn', 'ASN', ('on', 'asp', same('N', 'CA', 'C', 'CB', 'CG'))),
    ('pg3', '3PG', ('turned', 'C1', 'O3')),
    ('ser', 'SER', ('on', 'pg3', [('C', 'C1'), ('CA', 'C2'), ('N', 'O3'), ('CB', 'C3'), ('OG', 'O1P')])),
    ('gly', 'GLY', ('turned', 'C', 'N')),
    ('phe', 'PHE', ('facing', RING, 'CA', 'N')),
    ('tyr', 'TYR', ('facing', RING, 'CA', 'N')),
]

def place(work):
    """Every molecule of the scene, turned: {key: (coordinates, elements, bonds, what the record says and what was done)}."""
    placed = {}
    for key, ccd, how in PLAN:
        xyz, el, pairs, m = molecule(work, ccd); names = names_of(work, ccd); before = np.linalg.norm(xyz[:, None] - xyz[None], axis=2); hand = np.linalg.det(xyz[1:4] - xyz[0])
        if how[0] == 'turned': xyz = turned(xyz, names, how[1], how[2]); m['turned'] = f'as small.py lays it, {how[1]} on the left and {how[2]} on top'
        elif how[0] == 'facing': xyz = turned(facing(xyz, names, how[1]), names, how[2], how[3]); m['turned'] = f'ring facing the viewer, {how[2]} on the left and {how[3]} on top'
        else:
            ref, ref_names = placed[how[1]][0], placed[how[1]][4]; xyz, fit = laid_on(xyz, names, ref, ref_names, how[2])
            m['turned'] = f'laid on {how[1]} by the best rigid fit of {len(how[2])} shared atoms (root mean square distance {fit:.3f} nm)'
        assert np.allclose(before, np.linalg.norm(xyz[:, None] - xyz[None], axis=2), atol=1e-9), 'a turn must not change any distance'
        assert np.isclose(hand, np.linalg.det(xyz[1:4] - xyz[0]), atol=1e-9), 'a turn must not reflect'
        m['principal_nm'] = m['size_nm']; m['size_nm'] = [round(float(v), 2) for v in xyz.max(0) - xyz.min(0)]
        placed[key] = (xyz, el, pairs, m, names)
    return placed


if __name__ == '__main__':
    placed = place(sys.argv[1]); out, meta = {}, {}
    for key, (xyz, el, pairs, m, _) in placed.items(): out.update(meshes(key, xyz, el, pairs)); meta[key] = m
    save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-aminoacids.glb'), out)
    json.dump(meta, open(os.path.join(HERE, 'small-aminoacids.json'), 'w'), indent=1)
    for k, m in meta.items(): print(f"{k:5s} {m['ccd']:4s} {m['name'][:26]:26s} {m['formula']:14s} {(m['entry'] or ('exp' if m['coordinates'].startswith('exp') else 'IDEAL')):6s} {str(m['principal_nm']):19s} C-C {str(m['cc_single_nm']):6s} shown {str(m['size_nm']):19s} {m['turned']}")
