"""The molecules of the scene "Amino acids and the urea cycle", from real coordinates, turned so that they can be compared.

    python3 nitrogen.py <work dir>
        work dir holds, or receives, the dictionary files (<ID>.cif, as for small.py)
        writes ../../web/public/assets/micro-nitrogen.glb and small-nitrogen.json, and prints the same table as small.py

The atoms come from small.py unchanged (the wwPDB Chemical Component Dictionary's experimental coordinates, CC0;
hydrogens left out). small.py lays every molecule along its own longest direction, so a keto acid and the amino acid
made from it, or the four forms of the carrier of the urea cycle, come out turned differently. Here each molecule is
only TURNED, as a rigid body (never reflected, so the L amino acids stay L; nothing is reshaped):
  - pyruvate and alpha-ketoglutarate lie as small.py lays them, turned over if need be so that the carboxyl group next
    to the keto carbon is on the left and the keto oxygen on top; alanine and glutamate are then laid on them by the
    best rigid fit of the atoms the two share (the carbon chain, and the nitrogen on the oxygen it replaces), exactly
    as in aminoacids.py, so that the amino group can be seen to take the place of the keto oxygen;
  - ornithine, citrulline, argininosuccinate and arginine lie as small.py lays them, turned over if need be so that
    all four have their amino acid end (the alpha carboxyl group) on the left and the alpha amino group on top: the
    end of the side chain, where the cycle does its work, is then on the right in each;
  - aspartate likewise has its alpha carboxyl group on the left and its amino group on top; carbamoyl phosphate has
    its nitrogen on the left and its phosphate on the right, the oxygen that joins the two on top; urea is turned in
    its own plane so that its oxygen points straight up; fumarate lies as small.py lays it.
Ammonium is one nitrogen atom once its hydrogens are left out, with no bond to draw, which small.py cannot write. Its
atom is written here as the mesh ammonium__C (the mesh that kit.ts makes a molecule's own part from), not as
ammonium__N, so that the free ion is a part of its own in the scene and is not gathered with the nitrogens bound in
molecules. It is the same ball, of the same size, as every other nitrogen.
Otherwise the file holds the same meshes as small.py makes (<key>__C with the bonds, <key>__O, <key>__N, <key>__P).
"""
import json, os, sys
import numpy as np
from small import read_ccd, molecule, meshes, R_ATOM
from common import balls, save

HERE = os.path.dirname(os.path.abspath(__file__))


def names_of(work, ccd):
    """The names of a record's atoms, in the order molecule() gives them."""
    return [a['atom_id'] for a in read_ccd(os.path.join(work, ccd + '.cif'))[1] if a['type_symbol'] not in ('H', 'D')]


def turned(xyz, names, left, up):
    """Of the four ways to lay a molecule along the same axes (half turns about them), the one with atom `left` on the left and atom `up` on top."""
    q = xyz - xyz.mean(0); sx = -1.0 if q[names.index(left), 0] > 0 else 1.0; sy = -1.0 if q[names.index(up), 1] < 0 else 1.0
    return q * [sx, sy, sx * sy]


def pointing(xyz, names, tail, head):
    """Turn a molecule in the plane of the picture, about the viewer's line of sight, so that the bond from atom `tail` to atom `head` points straight up."""
    q = xyz - xyz.mean(0); d = q[names.index(head)] - q[names.index(tail)]; a = np.pi / 2 - np.arctan2(d[1], d[0]); c, s = np.cos(a), np.sin(a)
    return np.stack([q[:, 0] * c - q[:, 1] * s, q[:, 0] * s + q[:, 1] * c, q[:, 2]], 1)


def laid_on(xyz, names, ref, ref_names, pairs):
    """Lay a molecule on one already placed: the best rigid fit (Kabsch, no reflection) of the atoms named in `pairs` (mine, its)."""
    a = xyz[[names.index(m) for m, _ in pairs]]; b = ref[[ref_names.index(r) for _, r in pairs]]
    u, _, vt = np.linalg.svd((a - a.mean(0)).T @ (b - b.mean(0))); d = np.sign(np.linalg.det(vt.T @ u.T)); R = vt.T @ np.diag([1, 1, d]) @ u.T
    out = (xyz - a.mean(0)) @ R.T + b.mean(0); fit = float(np.sqrt(np.mean(np.sum((out[[names.index(m) for m, _ in pairs]] - b) ** 2, axis=1))))
    return out - out.mean(0), fit


# key, dictionary id, how it is turned
PLAN = [
    ('keto', 'PYR', ('turned', 'C', 'O3')),
    ('amino', 'ALA', ('on', 'keto', [('C', 'C'), ('CA', 'CA'), ('N', 'O3'), ('CB', 'CB')])),
    ('akg', 'AKG', ('turned', 'C1', 'O5')),
    ('glu', 'GLU', ('on', 'akg', [('C', 'C1'), ('CA', 'C2'), ('N', 'O5'), ('CB', 'C3'), ('CG', 'C4'), ('CD', 'C5')])),
    ('ammonium', 'NH4', ('atom',)),
    ('cp', 'CP', ('turned', 'N', 'O4P')),
    ('orn', 'ORN', ('turned', 'C', 'N')),
    ('cit', 'CIR', ('turned', 'C', 'N')),
    ('asp', 'ASP', ('turned', 'C', 'N')),
    ('asu', 'AS1', ('turned', 'C5', 'N4')),
    ('fum', 'FUM', ('as it is',)),
    ('arg', 'ARG', ('turned', 'C', 'N')),
    ('urea', 'URE', ('pointing', 'C', 'O')),
]


def place(work):
    """Every molecule of the scene, turned: {key: (coordinates, elements, bonds, what the record says and what was done, atom names)}."""
    placed = {}
    for key, ccd, how in PLAN:
        xyz, el, pairs, m = molecule(work, ccd); names = names_of(work, ccd); before = np.linalg.norm(xyz[:, None] - xyz[None], axis=2); hand = np.linalg.det(xyz[1:4] - xyz[0]) if len(xyz) > 3 else 0
        if how[0] == 'turned': xyz = turned(xyz, names, how[1], how[2]); m['turned'] = f'as small.py lays it, {how[1]} on the left and {how[2]} on top'
        elif how[0] == 'pointing': xyz = pointing(xyz, names, how[1], how[2]); m['turned'] = f'as small.py lays it, turned in the plane of the picture so that the bond from {how[1]} to {how[2]} points up'
        elif how[0] == 'on':
            ref, ref_names = placed[how[1]][0], placed[how[1]][4]; xyz, fit = laid_on(xyz, names, ref, ref_names, how[2])
            m['turned'] = f'laid on {how[1]} by the best rigid fit of {len(how[2])} shared atoms (root mean square distance {fit:.3f} nm)'
        elif how[0] == 'atom': assert len(xyz) == 1 and el == ['N']; m['turned'] = 'a single atom (the hydrogens are left out); written as the mesh of a part of its own'
        else: m['turned'] = 'as small.py lays it'
        assert np.allclose(before, np.linalg.norm(xyz[:, None] - xyz[None], axis=2), atol=1e-9), 'a turn must not change any distance'
        assert len(xyz) < 4 or np.isclose(hand, np.linalg.det(xyz[1:4] - xyz[0]), atol=1e-9), 'a turn must not reflect'
        m['principal_nm'] = m['size_nm']; m['size_nm'] = [round(float(v), 2) for v in xyz.max(0) - xyz.min(0)]
        placed[key] = (xyz, el, pairs, m, names)
    return placed


if __name__ == '__main__':
    placed = place(sys.argv[1]); out, meta = {}, {}
    for key, (xyz, el, pairs, m, _) in placed.items():
        if len(xyz) == 1: out[f'{key}__C'] = balls(xyz, R_ATOM[el[0]], 1)      # ammonium: see the note at the top
        else: out.update(meshes(key, xyz, el, pairs))
        meta[key] = m
    save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-nitrogen.glb'), out)
    json.dump(meta, open(os.path.join(HERE, 'small-nitrogen.json'), 'w'), indent=1)
    for k, m in meta.items(): print(f"{k:9s} {m['ccd']:4s} {m['name'][:36]:36s} {m['formula']:14s} {(m['entry'] or ('exp' if m['coordinates'].startswith('exp') else 'IDEAL')):6s} {str(m['principal_nm']):19s} C-C {str(m['cc_single_nm']):6s} shown {str(m['size_nm']):19s} {m['turned']}")
