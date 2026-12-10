"""The molecules of the scene "Burning fat: beta-oxidation" (web/src/micro/fat.ts), from real coordinates.

    python3 fat.py <work dir>
        work dir holds, or receives, the dictionary files (<ID>.cif, as for small.py)
        writes ../../web/public/assets/micro-fat.glb and small-fat.json, and prints the same table as small.py

The atoms come from small.py unchanged (the wwPDB Chemical Component Dictionary's experimental coordinates, CC0;
hydrogens left out). The sixteen records, and the Protein Data Bank entry each takes its coordinates from:

  4RF    tripalmitoylglycerol         4ZRA  lipoprotein LprG of Mycobacterium tuberculosis with a triglyceride; X-ray, 1.83 A
  GOL    glycerol                     1BXO  penicillopepsin of Penicillium janthinellum with an inhibitor; X-ray, 0.95 A
  PLM    palmitic acid                1LIE  adipocyte lipid-binding protein of the mouse with palmitate; X-ray, 1.6 A
  OCB    octanoylcarnitine            1XL8  carnitine octanoyltransferase of the mouse; X-ray, 2.2 A
  152    carnitine (L, that is R)     1NDF  carnitine acetyltransferase of the mouse; X-ray, 1.9 A
  PKZ    palmitoyl-CoA                5DV5  the fatty acid sensing repressor FadR of Vibrio alginolyticus; X-ray, 2.4 A
  BCO    butyryl-CoA                  4XC7  isobutyryl-CoA mutase (IcmF) of Ralstonia metallidurans; X-ray, 3.45 A
  A1D88  crotonyl-CoA                 8ZRY  human mitochondrial enoyl-CoA hydratase (ECHS1); electron microscopy, 2.23 A
  3HC    3-hydroxybutanoyl-CoA (S)    1F12  human L-3-hydroxyacyl-CoA dehydrogenase; X-ray, 2.4 A
  CAA    acetoacetyl-CoA              1DUB  enoyl-CoA hydratase of the rat; X-ray, 2.5 A
  ACO    acetyl-CoA                   4CSC  citrate synthase of the chicken; X-ray, 1.9 A
  FDA    FADH2                        1FNC  ferredoxin-NADP+ reductase of spinach, reduced; X-ray, 2.0 A
  NAI    NADH                         1EK6  human UDP-galactose 4-epimerase; X-ray, 1.5 A
  AAE    acetoacetic acid             1E3W  3-hydroxyacyl-CoA dehydrogenase (type II) of the rat; X-ray, 2.0 A
  3HR    (3R)-3-hydroxybutanoic acid  3VDR  D-3-hydroxybutyrate dehydrogenase of Alcaligenes faecalis; X-ray, 3.0 A
  ACN    acetone                      1A2Q  subtilisin BPN'; X-ray, 1.8 A

Why these: tripalmitin has the three sixteen-carbon chains of the scene's fatty acid. The dictionary has no
palmitoylcarnitine (searched by formula and by substructure), so the carnitine ester shown is the octanoyl one. Of
palmitoyl-CoA's own round of beta-oxidation the dictionary has experimental coordinates only for palmitoyl-CoA (the
trans-2-enoyl-CoA, TH3, has computed coordinates only; the 3-hydroxy and 3-keto compounds are absent); the one chain
length with experimental coordinates for all four molecules of a round is four carbons (BCO, A1D88, 3HC, CAA), so the
last round is the one shown. Crotonyl-CoA also exists as COO (computed coordinates only) and CO7 (by its systematic
name a 2'-phosphate isomer); A1D88 is the one with the true structure and measured coordinates.

small.py lays every molecule along its own longest direction with its flattest side to the viewer, which leaves the
molecules built on coenzyme A lying every which way round, and shows the flavin of FADH2 on edge. Here some molecules
are TURNED, as rigid bodies (never reflected; nothing is reshaped):
  - each molecule on coenzyme A lies as small.py lays it, but turned over if need be (half turns about the axes of the
    picture) so that its adenine is in the upper half and the sulphur that holds the fatty chain is on a chosen side:
    on the right for palmitoyl-CoA, butyryl-CoA, 3-hydroxybutyryl-CoA, acetoacetyl-CoA and acetyl-CoA, which stand on
    the left of the diagram, and on the left for crotonyl-CoA, which stands on its right, so that the ends where the
    chemistry happens meet in the middle;
  - FADH2 is turned so that the plane of its three-ring flavin faces the viewer, the flavin on the left and the
    adenine in the upper half;
  - everything else lies exactly as small.py lays it.
Checked in the coordinates here: that every turn keeps every distance and does not reflect; that the hydroxyl carbon of
the 3-hydroxybutyryl-CoA is S (the L form that beta-oxidation makes) and that of the 3-hydroxybutyrate is R (the D
form, the ketone body); that carnitine and octanoylcarnitine are R (L-carnitine).
The file holds the same meshes as small.py makes (<key>__C with the bonds, <key>__O, <key>__N, <key>__P, <key>__S).
The scene file folds some of them into one part: carnitine with freecarnitine (Carnitine shuttle), acyl with butyryl
(Fatty acyl-CoA), nadh with fadh2 (NADH and FADH2), ketone with hydroxybutyrate and acetone (Ketone bodies).
"""
import json, os, sys
import numpy as np
from small import read_ccd, molecule, meshes
from common import save

HERE = os.path.dirname(os.path.abspath(__file__))


def names_of(work, ccd):
    """The names of a record's atoms, in the order molecule() gives them."""
    return [a['atom_id'] for a in read_ccd(os.path.join(work, ccd + '.cif'))[1] if a['type_symbol'] not in ('H', 'D')]


def turned(xyz, names, atom, side, up):
    """Of the four ways to lay a molecule along the same axes (half turns about them), the one with `atom` on the given side ('left' or 'right') and atom `up` in the upper half."""
    q = xyz - xyz.mean(0); want = -1.0 if side == 'left' else 1.0
    sx = 1.0 if q[names.index(atom), 0] * want > 0 else -1.0; sy = -1.0 if q[names.index(up), 1] < 0 else 1.0
    return q * [sx, sy, sx * sy]


def facing(xyz, names, ring):
    """Turn a molecule so that the plane of its ring faces the viewer, its longest direction in that plane along x."""
    p = xyz[[names.index(n) for n in ring]]; n = np.linalg.svd(p - p.mean(0))[2][2]
    q = xyz - xyz.mean(0); flat = q - np.outer(q @ n, n); x = np.linalg.svd(flat, full_matrices=False)[2][0]; x -= n * (x @ n); x /= np.linalg.norm(x)
    return q @ np.stack([x, np.cross(n, x), n]).T


def hand(xyz, names, centre, a, b, c):
    """The handedness of a carbon with three heavy neighbours given in order of priority (its hydrogen is the fourth): 'R' or 'S'."""
    p = lambda n: xyz[names.index(n)] - xyz[names.index(centre)]
    return 'R' if float(np.dot(p(a), np.cross(p(b), p(c)))) < 0 else 'S'


FLAVIN = ['N1', 'C2', 'N3', 'C4', 'C4X', 'N5', 'C5X', 'C6', 'C7', 'C8', 'C9', 'C9A', 'N10', 'C10']
# key, dictionary id, how it is turned: ('as it is',) | ('turned', atom, side, atom to be in the upper half) | ('facing', ring, atom, side, upper atom)
PLAN = [
    ('tri', '4RF', ('as it is',)),
    ('glycerol', 'GOL', ('as it is',)),
    ('acid', 'PLM', ('as it is',)),
    ('carnitine', 'OCB', ('as it is',)),
    ('freecarnitine', '152', ('as it is',)),
    ('acyl', 'PKZ', ('turned', 'S1P', 'right', 'N9A')),
    ('butyryl', 'BCO', ('turned', 'S1', 'right', 'N1')),
    ('enoyl', 'A1D88', ('turned', 'S06', 'left', 'N37')),
    ('hydroxy', '3HC', ('turned', 'S1P', 'right', 'N9A')),
    ('keto', 'CAA', ('turned', 'S1P', 'right', 'N9A')),
    ('acetyl', 'ACO', ('turned', 'S1P', 'right', 'N9A')),
    ('fadh2', 'FDA', ('facing', FLAVIN, 'N5', 'left', 'N9A')),
    ('nadh', 'NAI', ('as it is',)),
    ('ketone', 'AAE', ('as it is',)),
    ('hydroxybutyrate', '3HR', ('as it is',)),
    ('acetone', 'ACN', ('as it is',)),
]
# the carbons whose handedness matters: key, the carbon, its three heavy neighbours in order of priority, what it must be
HANDS = [('hydroxy', 'C3', 'O3', 'C2', 'C4', 'S'), ('hydroxybutyrate', 'C3', 'O3', 'C2', 'C4', 'R'),
         ('freecarnitine', 'C3', 'O3', 'C4', 'C2', 'R'), ('carnitine', 'CAP', 'OAK', 'CAO', 'CAQ', 'R')]


def place(work):
    """Every molecule of the scene, turned: {key: (coordinates, elements, bonds, what the record says and what was done, atom names)}."""
    placed = {}
    for key, ccd, how in PLAN:
        xyz, el, pairs, m = molecule(work, ccd); names = names_of(work, ccd); before = np.linalg.norm(xyz[:, None] - xyz[None], axis=2); vol = np.linalg.det(xyz[1:4] - xyz[0])
        if how[0] == 'turned': xyz = turned(xyz, names, how[1], how[2], how[3]); m['turned'] = f'as small.py lays it, {how[1]} on the {how[2]} and {how[3]} in the upper half'
        elif how[0] == 'facing': xyz = turned(facing(xyz, names, how[1]), names, how[2], how[3], how[4]); m['turned'] = f'flavin facing the viewer, {how[2]} on the {how[3]} and {how[4]} in the upper half'
        else: m['turned'] = 'as small.py lays it'
        assert np.allclose(before, np.linalg.norm(xyz[:, None] - xyz[None], axis=2), atol=1e-9), 'a turn must not change any distance'
        assert np.isclose(vol, np.linalg.det(xyz[1:4] - xyz[0]), atol=1e-9), 'a turn must not reflect'
        m['principal_nm'] = m['size_nm']; m['size_nm'] = [round(float(v), 2) for v in xyz.max(0) - xyz.min(0)]
        m['box_nm'] = [[round(float(v), 2) for v in xyz.min(0)[:2]], [round(float(v), 2) for v in xyz.max(0)[:2]]]
        placed[key] = (xyz, el, pairs, m, names)
    for key, c, a, b, d, must in HANDS:
        xyz, _, _, m, names = placed[key]; h = hand(xyz, names, c, a, b, d); m['handedness'] = f'{c} is {h}'
        assert h == must, f'{key}: {c} is {h}, not {must}'
    return placed


if __name__ == '__main__':
    placed = place(sys.argv[1]); out, meta = {}, {}
    for key, (xyz, el, pairs, m, _) in placed.items(): out.update(meshes(key, xyz, el, pairs)); meta[key] = m
    save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-fat.glb'), out)
    json.dump(meta, open(os.path.join(HERE, 'small-fat.json'), 'w'), indent=1)
    for k, m in meta.items(): print(f"{k:15s} {m['ccd']:5s} {m['name'][:28]:28s} {m['formula']:20s} {(m['entry'] or ('exp' if m['coordinates'].startswith('exp') else 'IDEAL')):6s} {str(m['principal_nm']):19s} C-C {str(m['cc_single_nm']):6s} shown {str(m['size_nm']):19s} {m['turned']}{' · ' + m['handedness'] if 'handedness' in m else ''}")
    n = sum(m['cc_single_n'] for m in meta.values() if m['cc_single_nm']); s = sum(m['cc_single_n'] * m['cc_single_nm'] for m in meta.values() if m['cc_single_nm'])
    print('carbon-carbon single bonds:', n, 'mean', round(s / n, 3), 'nm; by molecule', min(m['cc_single_nm'] for m in meta.values() if m['cc_single_nm']), 'to', max(m['cc_single_nm'] for m in meta.values() if m['cc_single_nm']))
