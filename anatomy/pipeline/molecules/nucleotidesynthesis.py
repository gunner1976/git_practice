"""The molecules of the scene "Making nucleotides", from real coordinates, turned so that they can be compared.

    python3 nucleotidesynthesis.py <work dir>
        work dir holds, or receives, the dictionary files (<ID>.cif, as for small.py)
        writes ../../web/public/assets/micro-nucleotidesynthesis.glb and small-nucleotidesynthesis.json, and prints the
        same table as small.py

The atoms come from small.py unchanged (the wwPDB Chemical Component Dictionary's experimental coordinates, CC0;
hydrogens left out). small.py lays every molecule along its own longest direction, which leaves the nucleotides lying
every which way and some bases seen on edge. Here each molecule is only TURNED, as a rigid body (never reflected;
nothing is reshaped):
  - each nucleotide is turned so that the plane of its base faces the viewer, with the nitrogen that holds the sugar at
    the bottom, its bond to the sugar pointing straight down, and a named atom of the base on the left (the same atom
    for each purine and for each pyrimidine), so that every purine base, and every pyrimidine base, is seen the same
    way round; the sugar and phosphate then hang where they really are in that structure, in some toward the viewer;
  - PRPP stands with the phosphate of carbon 5 at the bottom and the pyrophosphate at the top, and ribose 5-phosphate
    is laid on it by the best rigid fit of the atoms the two share;
  - the free bases are laid in the same way on the base of the nucleotide they belong with: hypoxanthine and uric acid
    on the base of IMP, orotate on the base of UMP;
  - aspartate and carbamoyl phosphate lie as small.py lays them.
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


def standing(xyz, names, ring, small, bottom, left):
    """Turn a nucleotide so that the plane of its base (the atoms `ring`) faces the viewer, the nitrogen that holds the sugar (`bottom`) at the
    bottom with its bond to the sugar pointing straight down (away from the middle of the ring `small` it belongs to), and atom `left` on the left."""
    idx = [names.index(n) for n in ring]; c = xyz[idx].mean(0); n = np.linalg.svd(xyz[idx] - c)[2][2]
    y = xyz[[names.index(a) for a in small]].mean(0) - xyz[names.index(bottom)]; y -= n * (y @ n); y /= np.linalg.norm(y); x = np.cross(y, n)
    if (xyz[names.index(left)] - c) @ x > 0: x, n = -x, -n
    q = xyz @ np.stack([x, y, n]).T
    return q - q.mean(0)


def upright(xyz, names, bottom):
    """A quarter turn in the plane of the picture, so that the molecule stands on end with atom `bottom` at the bottom."""
    q = xyz - xyz.mean(0); s = 1.0 if q[names.index(bottom), 0] < 0 else -1.0
    return np.stack([-s * q[:, 1], s * q[:, 0], q[:, 2]], 1)


def laid_on(xyz, names, ref, ref_names, pairs):
    """Lay a molecule on one already placed: the best rigid fit (Kabsch, no reflection) of the atoms named in `pairs` (mine, its)."""
    a = xyz[[names.index(m) for m, _ in pairs]]; b = ref[[ref_names.index(r) for _, r in pairs]]
    u, _, vt = np.linalg.svd((a - a.mean(0)).T @ (b - b.mean(0))); d = np.sign(np.linalg.det(vt.T @ u.T)); R = vt.T @ np.diag([1, 1, d]) @ u.T
    out = (xyz - a.mean(0)) @ R.T + b.mean(0); fit = float(np.sqrt(np.mean(np.sum((out[[names.index(m) for m, _ in pairs]] - b) ** 2, axis=1))))
    return out - out.mean(0), fit


PURINE = ['N9', 'C8', 'N7', 'C5', 'C6', 'N1', 'C2', 'N3', 'C4']
PYRIMIDINE = ['N1', 'C2', 'N3', 'C4', 'C5', 'C6']
FIVE = ['N9', 'C8', 'N7', 'C5', 'C4']
same = lambda *l: [(n, n) for n in l]
# key, dictionary id, how it is turned
PLAN = [
    ('prpp', 'PRP', ('upright', 'P')),
    ('r5p', 'HSX', ('on', 'prpp', same('C1', 'C2', 'C3', 'C4', 'C5', 'O1', 'O2', 'O3', 'O4', 'O5') + [("P'", 'P')])),
    ('imp', 'IMP', ('standing', PURINE, FIVE, 'N9', 'N1')),
    ('amp', 'AMP', ('standing', PURINE, FIVE, 'N9', 'N1')),
    ('gmp', '5GP', ('standing', PURINE, FIVE, 'N9', 'N1')),
    ('hpa', 'HPA', ('on', 'imp', same(*PURINE, 'O6'))),
    ('urc', 'URC', ('on', 'imp', same(*PURINE))),
    ('asp', 'ASP', ('as it is',)),
    ('cp', 'CP', ('as it is',)),
    ('ump', 'U5P', ('standing', PYRIMIDINE, PYRIMIDINE, 'N1', 'O2')),
    ('oro', 'ORO', ('on', 'ump', same(*PYRIMIDINE, 'O2', 'O4'))),
    ('dump', 'UMP', ('standing', PYRIMIDINE, PYRIMIDINE, 'N1', 'O2')),
    ('dtmp', 'TMP', ('standing', PYRIMIDINE, PYRIMIDINE, 'N1', 'O2')),
]


def place(work):
    """Every molecule of the scene, turned: {key: (coordinates, elements, bonds, what the record says and what was done, atom names)}."""
    placed = {}
    for key, ccd, how in PLAN:
        xyz, el, pairs, m = molecule(work, ccd); names = names_of(work, ccd); before = np.linalg.norm(xyz[:, None] - xyz[None], axis=2); hand = np.linalg.det(xyz[1:4] - xyz[0]) if len(xyz) > 3 else 0
        if how[0] == 'standing': xyz = standing(xyz, names, *how[1:]); m['turned'] = f'base facing the viewer, {how[3]} at the bottom with its bond to the sugar pointing down, {how[4]} on the left'
        elif how[0] == 'upright': xyz = upright(xyz, names, how[1]); m['turned'] = f'as small.py lays it, stood on end with {how[1]} at the bottom'
        elif how[0] == 'on':
            ref, ref_names = placed[how[1]][0], placed[how[1]][4]; xyz, fit = laid_on(xyz, names, ref, ref_names, how[2])
            m['turned'] = f'laid on {how[1]} by the best rigid fit of {len(how[2])} shared atoms (root mean square distance {fit:.3f} nm)'
        else: m['turned'] = 'as small.py lays it'
        assert np.allclose(before, np.linalg.norm(xyz[:, None] - xyz[None], axis=2), atol=1e-9), 'a turn must not change any distance'
        assert len(xyz) < 4 or np.isclose(hand, np.linalg.det(xyz[1:4] - xyz[0]), atol=1e-9), 'a turn must not reflect'
        m['principal_nm'] = m['size_nm']; m['size_nm'] = [round(float(v), 2) for v in xyz.max(0) - xyz.min(0)]
        placed[key] = (xyz, el, pairs, m, names)
    return placed


if __name__ == '__main__':
    placed = place(sys.argv[1]); out, meta = {}, {}
    for key, (xyz, el, pairs, m, _) in placed.items(): out.update(meshes(key, xyz, el, pairs)); meta[key] = m
    save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-nucleotidesynthesis.glb'), out)
    json.dump(meta, open(os.path.join(HERE, 'small-nucleotidesynthesis.json'), 'w'), indent=1)
    for k, m in meta.items(): print(f"{k:5s} {m['ccd']:4s} {m['name'][:30]:30s} {m['formula']:17s} {(m['entry'] or ('exp' if m['coordinates'].startswith('exp') else 'IDEAL')):6s} {str(m['principal_nm']):19s} C-C {str(m['cc_single_nm']):6s} shown {str(m['size_nm']):19s} {m['turned']}")
