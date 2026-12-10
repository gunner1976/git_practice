"""The molecules of the scene "Nucleotides: the bases and ATP" (web/src/micro/nucleotide.ts), from real coordinates.

    python3 nucleotide.py <work dir> <entry dir>
        work dir    holds, or receives, the dictionary files (<ID>.cif, as for small.py)
        entry dir   holds, or receives, 1FQ2.cif (https://files.rcsb.org/download/1FQ2.cif)
        writes ../../web/public/assets/micro-nucleotide.glb and small-nucleotide.json, and prints what was measured

Two kinds of source, both from the Protein Data Bank archive (CC0). Hydrogens are left out: the crystal structures do
not locate them (1FQ2 has none; those in the dictionary's records are computed).

THE TWO BASE PAIRS come straight from one crystal structure of B-DNA, each pair as one rigid unit:

  1FQ2  the Dickerson-Drew dodecamer d(CGCGAATTCGCG)2, the potassium form; X-ray, 1.2 A, 100 K, refined with SHELXL
        (Sines, McFail-Isom, Howerton, VanDerveer and Williams 2000, J. Am. Chem. Soc. 122:11048).

  Why this entry. The dodecamer is the first B-DNA ever seen in a single crystal (1BNA, 1981, 1.9 A) and still the
  reference for the B form. 1FQ2 is the same molecule at 1.2 A: both strands are in the file (no symmetry operation is
  needed to make a pair), every nucleotide is an ordinary one, no atom of the DNA has an alternative position, and
  nothing is bound but water, one magnesium ion and part of a spermine from the crystallization (both more than
  0.5 nm from the four nucleotides used). The entries of the dodecamer that are better resolved all carry a modified
  nucleotide or a drug (436D, 1.1 A, and 1DPN, 0.95 A: a fluorinated sugar on a thymine; 2DYW, 1.13 A: a platinum
  compound on the backbone); 1JGR (also 1.2 A) has thallium ions in it. Other B-DNA at about 1 A or better was looked at
  and not used: 1D8G (0.74 A) and 1EN3 (0.99 A) have one strand in the file and alternative positions in most of
  their nucleotides, in 1D8G in a base; 1ENN (0.89 A) is not a plain duplex (an unpaired guanine at each end); 1SK5
  (0.89 A) has its only G-C pairs at the very ends; 1ZF7 (1.05 A) is, by its own record, not fully refined (R 0.28).

  Which pairs. Thymine 8 of strand A with adenine 5 of strand B, and next to it cytosine 9 of strand A with guanine 4
  of strand B: neighbouring pairs beside the centre of the twelve, in the half of the duplex that is the better
  ordered (the lower temperature factors, printed below). Each nucleotide is taken whole (phosphate, deoxyribose,
  base: all the atoms of its residue), and with it the one oxygen that completes its phosphate group: the O3' of the
  nucleotide before it in the strand. The rest of the duplex is left out.

  What is done to a pair: it is moved and turned, as ONE rigid body, so that the middle of the line between the two
  C1' atoms is at the origin, the plane that fits the atoms of both bases best faces the viewer, the pyrimidine is on
  the left and the major groove on top. Never reflected, nothing reshaped (both are checked). The two bases of a
  real pair do not lie in one plane (propeller twist): the angle between them is printed.

  Measured in the entry's coordinates and written to the JSON file: the hydrogen bonds, as the distance from the heavy
  atom that gives the hydrogen to the one that accepts it (two for A-T, three for G-C); the distance between the
  two C1' atoms of each pair; and the mean length of a bond in the rings of the four bases and in the rings of the
  four sugars (at this resolution bond lengths are held close to standard values when the model is refined, so
  these two say little that is new). The hydrogen bonds are also written as meshes (<pair>__h): a row of short
  thin rods on the straight line between the two real atom positions. That is a drawing: there is nothing in the
  file there.

URACIL, ATP AND dATP come from the wwPDB Chemical Component Dictionary through small.py, unchanged (experimental
coordinates; the dictionary names the entry each was copied from):

  URA  uracil  5EUG  uracil-DNA glycosylase of Escherichia coli (the H187Q variant) with uracil, the base it cuts
                     out of DNA, in its pocket; X-ray, 1.6 A
  ATP  ATP     1B0U  the ATP-binding subunit of the histidine permease of Salmonella typhimurium; X-ray, 1.5 A
  DTP  dATP    1CR2  the helicase domain of the gene 4 protein of bacteriophage T7; X-ray, 2.3 A

  Each is only turned, as a rigid body (never reflected; nothing reshaped; both are checked):
  - ATP lies as small.py lays it (which shows its adenine nearly flat and its ribose nearly on edge), turned over so
    that the phosphates are on the left and the adenine on top: the two hydroxyl groups of the ribose then point
    down, as a textbook draws them. It is then tipped TIP degrees about the horizontal axis of the picture, so that
    the ring of the ribose is seen at a slant and not on edge (the angles of the two rings to the viewer are printed);
  - dATP is laid on that ATP by the best rigid fit of the atoms of the sugar ring and its two neighbours (C1', C2',
    C3', C4', O4', C5', N9), so that the two sugars are seen the same way round and the carbon that has lost its
    oxygen can be found; the adenine and the phosphates of each then lie where they really are in its structure;
  - uracil is laid on the thymine of the A-T pair by the best rigid fit of the eight atoms the two share (the ring
    and its two oxygens), so that it is seen as thymine without the methyl group.

THE MESHES. Not one mesh per element as small.py writes, because the scene's parts are the bases, the sugars, the
phosphate groups and one hydroxyl group. For each of the five molecules (at, gc, ura, atp, datp):
  <mol>__a, __t, __g, __c, __u   the carbon atoms of that base and the bonds within it
  <mol>__sugar                   the carbon atoms of the sugar, the bonds within it (to O4' and O3' too) and the bond
                                 from C1' to the base
  <mol>__n                       every nitrogen
  <mol>__o                       the oxygens of the bases, and O4' and O3' of the sugar
  <mol>__oh                      (ATP only) O2' and its bond to C2': the 2' hydroxyl group
  <mol>__p                       each phosphorus, the oxygens round it (O5' among them) and their bonds, and the bond
                                 from O5' to C5'
  <mol>__h                       (the pairs only) the hydrogen bonds, drawn
Atoms are balls of the sizes small.py uses (more finely faceted, as there are few of them), bonds rods of the same
thickness.
"""
import json, os, subprocess, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from small import read_ccd, molecule, R_ATOM   # noqa: E402
from common import read_cif, balls, sticks, tube, join, save   # noqa: E402

ENTRY = '1FQ2'
# pair key: (pyrimidine: chain, residue number, residue name), (purine: the same), the hydrogen bonds as (atom that gives the hydrogen, atom that accepts it), each written base:atom
PAIRS = {
    'at': (('A', 8, 'DT'), ('B', 5, 'DA'), [('DA:N6', 'DT:O4'), ('DT:N3', 'DA:N1')]),
    'gc': (('A', 9, 'DC'), ('B', 4, 'DG'), [('DC:N4', 'DG:O6'), ('DG:N1', 'DC:N3'), ('DG:N2', 'DC:O2')]),
}
LETTER = {'DA': 'a', 'DT': 't', 'DG': 'g', 'DC': 'c'}
HEAVY = {'DA': 21, 'DT': 20, 'DG': 22, 'DC': 19}
SUGAR = ["C1'", "C2'", "C3'", "C4'", "C5'", "O4'", "O3'", "O2'"]
PHOSPHATE = ['P', 'OP1', 'OP2', 'OP3', "O5'", 'PA', 'O1A', 'O2A', 'O3A', 'PB', 'O1B', 'O2B', 'O3B', 'PG', 'O1G', 'O2G', 'O3G', 'O3x']   # O3x: the O3' of the nucleotide before
R_BOND, R_DASH, DASHES = 0.016, 0.009, 4
BALL = 2          # how finely a ball is faceted (320 triangles): finer than small.py's, because this scene has few atoms and they are seen from close by
TIP = 25.0
BASE_RING = ['N1', 'C2', 'N3', 'C4', 'C5', 'C6', 'N7', 'C8', 'N9']
SUGAR_RING = ["C1'", "C2'", "C3'", "C4'", "O4'"]
FIT_SUGAR = ["C1'", "C2'", "C3'", "C4'", "O4'", "C5'", 'N9']
FIT_URACIL = ['N1', 'C2', 'O2', 'N3', 'C4', 'O4', 'C5', 'C6']


def fetch(path, url):
    if not os.path.exists(path): subprocess.run(['curl', '-s', '-m', '120', '-o', path, url], check=True)
    return path


def same_shape(before, xyz):
    """A molecule, or a pair, may be turned and moved, never reshaped or reflected."""
    assert np.allclose(np.linalg.norm(before[:, None] - before[None], axis=2), np.linalg.norm(xyz[:, None] - xyz[None], axis=2), atol=1e-9), 'a turn must not change any distance'
    a = before - before.mean(0); b = xyz - xyz.mean(0)      # a.T @ b is (a positive matrix) times the turn: its determinant has the sign of the turn's, and is zero only for a flat molecule, which cannot be told from its mirror image
    assert np.linalg.det(a.T @ b) > -1e-9 * np.trace(a.T @ a) ** 3, 'a turn must not reflect'


def plane(p):
    """The plane that fits points best: its normal, and the root mean square distance of the points from it."""
    q = p - p.mean(0); n = np.linalg.svd(q)[2][2]
    return n, float(np.sqrt(np.mean((q @ n) ** 2)))


def group_of(name, base):
    """Which part of a nucleotide an atom belongs to: its phosphate, its sugar, or its base (the base's letter)."""
    return 'p' if name in PHOSPHATE else 'sugar' if name in SUGAR else base


def nucleotide_meshes(mol, xyz, el, names, bonds, base):
    """The meshes of a molecule made of nucleotides (see the note at the top). `base`: for each atom, the letter of the base of its nucleotide."""
    out = {}
    add = lambda key, mesh: out.setdefault(f'{mol}__{key}', []).append(mesh)
    for i, (p, e, n) in enumerate(zip(xyz, el, names)):
        g = group_of(n, base[i])
        key = 'p' if g == 'p' else 'oh' if n == "O2'" else 'n' if e == 'N' else 'o' if e == 'O' else g
        assert e in ('C', 'N', 'O', 'P') and (e == 'C') == (key in ('sugar', 'a', 't', 'g', 'c', 'u')), (n, e, key)
        add(key, balls(p[None], R_ATOM[e], BALL))
    for i, j in bonds:
        gi, gj = group_of(names[i], base[i]), group_of(names[j], base[j])
        key = 'oh' if "O2'" in (names[i], names[j]) else 'p' if 'p' in (gi, gj) else 'sugar' if 'sugar' in (gi, gj) else gi
        assert key in ('oh', 'p', 'sugar') or gi == gj, (names[i], names[j])
        add(key, sticks([(xyz[i], xyz[j])], R_BOND))
    return out


def dashes(p, q, r_p, r_q):
    """A hydrogen bond, drawn: short thin rods on the straight line from one atom to the other, between the two balls."""
    u = (q - p) / np.linalg.norm(q - p); a = p + u * (r_p + 0.012); b = q - u * (r_q + 0.012); step = (b - a) / (2 * DASHES - 1)
    return join([tube([a + step * 2 * k, a + step * (2 * k + 1)], R_DASH, 6, 1) for k in range(DASHES)])


def b_factors(path):
    """The mean temperature factor of each residue of the DNA: {(chain, number): B}."""
    cols, rows = [], []
    for line in open(path):
        s = line.strip()
        if s.startswith('_atom_site.'): cols.append(s.split('.')[1]); continue
        if cols and s.startswith('ATOM'): rows.append(s.split())
    c = {k: i for i, k in enumerate(cols)}; out = {}
    for r in rows: out.setdefault((r[c['auth_asym_id']], int(r[c['auth_seq_id']])), []).append(float(r[c['B_iso_or_equiv']]))
    return {k: round(float(np.mean(v)), 1) for k, v in out.items()}


def dna_bonds(work):
    """The bonds within each kind of nucleotide of DNA, by atom names, from the dictionary's own records for them."""
    out = {}
    for res in LETTER:
        fetch(os.path.join(work, res + '.cif'), f'https://files.rcsb.org/ligands/download/{res}.cif')
        _, atoms, bonds = read_ccd(os.path.join(work, res + '.cif')); heavy = {a['atom_id'] for a in atoms if a['type_symbol'] not in ('H', 'D')}
        out[res] = [(b['atom_id_1'], b['atom_id_2']) for b in bonds if b['atom_id_1'] in heavy and b['atom_id_2'] in heavy]
    return out


def base_pairs(work, entries):
    """The two pairs, each turned as one rigid body: {key: (coordinates, elements, atom names, bonds, base letter of each atom, where the hydrogen bonds run, what was measured)}."""
    path = fetch(os.path.join(entries, ENTRY + '.cif'), f'https://files.rcsb.org/download/{ENTRY}.cif')
    a = read_cif(path); B = b_factors(path); bonds_of = dna_bonds(work); out = {}
    assert set(a['res'][a['group'] == 'ATOM']) == set(LETTER), 'every nucleotide of the duplex is an ordinary one'
    def residue(chain, seq, res):
        m = (a['group'] == 'ATOM') & (a['chain'] == chain) & (a['seq'] == seq)
        assert set(a['res'][m]) == {res} and m.sum() == HEAVY[res], (chain, seq, res, m.sum())
        before = (a['group'] == 'ATOM') & (a['chain'] == chain) & (a['seq'] == seq - 1) & (a['name'] == "O3'"); assert before.sum() == 1
        names = [str(n) for n in a['name'][m]] + ['O3x']; xyz = np.vstack([a['xyz'][m], a['xyz'][before]]); el = [str(e) for e in a['el'][m]] + ['O']
        bonds = [(names.index(p), names.index(q)) for p, q in bonds_of[res] if p in names and q in names] + [(names.index('O3x'), names.index('P'))]
        assert len(bonds) == len(bonds_of[res]) - 1 + 1, 'every bond of the record but the one to OP3, and the one to the nucleotide before'
        for i, j in bonds: assert 0.115 < np.linalg.norm(xyz[i] - xyz[j]) < 0.17, (res, names[i], names[j])
        return xyz, el, names, bonds
    for key, (py, pu, hb) in PAIRS.items():
        parts = [residue(*py), residue(*pu)]; n0 = len(parts[0][0])
        xyz = np.vstack([p[0] for p in parts]); el = parts[0][1] + parts[1][1]; names = parts[0][2] + parts[1][2]
        bonds = parts[0][3] + [(i + n0, j + n0) for i, j in parts[1][3]]; base = [LETTER[py[2]]] * n0 + [LETTER[pu[2]]] * len(parts[1][0])
        at = lambda spec: [i for i in range(len(names)) if names[i] == spec.split(':')[1] and base[i] == LETTER[spec.split(':')[0]]][0]
        inbase = np.array([group_of(n, 'base') == 'base' for n in names]); c1 = [at(py[2] + ":C1'"), at(pu[2] + ":C1'")]
        # the frame of the pair: the plane of its two bases faces the viewer, the line from the pyrimidine's C1' to the purine's lies along x, the major groove (the side of the purine's N7) is on top
        z, off = plane(xyz[inbase]); o = (xyz[c1[0]] + xyz[c1[1]]) / 2; x = xyz[c1[1]] - xyz[c1[0]]; x -= z * (x @ z); x /= np.linalg.norm(x)
        if np.cross(z, x) @ (xyz[at(pu[2] + ':N7')] - o) < 0: z = -z
        before = xyz.copy(); xyz = (xyz - o) @ np.stack([x, np.cross(z, x), z]).T; same_shape(before, xyz)
        d = lambda p, q: round(float(np.linalg.norm(before[at(p)] - before[at(q)])), 4)
        n_py, off_py = plane(before[inbase & (np.arange(len(names)) < n0)]); n_pu, off_pu = plane(before[inbase & (np.arange(len(names)) >= n0)])
        m = {'entry': ENTRY, 'pyrimidine': f'{py[2]} {py[1]} of strand {py[0]}', 'purine': f'{pu[2]} {pu[1]} of strand {pu[0]}', 'heavy_atoms': len(xyz), 'coordinates': f'experimental, from PDB entry {ENTRY} (not through the dictionary)',
             'hydrogen_bonds_nm': {f'{p} to {q}': d(p, q) for p, q in hb}, 'c1_c1_nm': round(float(np.linalg.norm(before[c1[0]] - before[c1[1]])), 4),
             'angle_between_the_two_bases_deg': round(float(np.degrees(np.arccos(abs(n_py @ n_pu)))), 1), 'atoms_out_of_their_base_plane_rms_nm': [round(off_py, 4), round(off_pu, 4)], 'atoms_out_of_the_plane_of_the_pair_rms_nm': round(off, 4),
             'mean_temperature_factor_A2': [B[(py[0], py[1])], B[(pu[0], pu[1])]], 'size_nm': [round(float(v), 2) for v in xyz.max(0) - xyz.min(0)], 'elements': {e: el.count(e) for e in sorted(set(el))},
             'turned': 'as one rigid body: the plane of the two bases facing the viewer, the pyrimidine on the left, the major groove on top'}
        assert all(0.26 < v < 0.33 for v in m['hydrogen_bonds_nm'].values()), m['hydrogen_bonds_nm']
        length = lambda ring: [float(np.linalg.norm(before[i] - before[j])) for i, j in bonds if names[i] in ring and names[j] in ring]
        m['ring_bonds_nm'] = {'bases': [len(length(BASE_RING)), round(float(np.mean(length(BASE_RING))), 4)], 'sugars': [len(length(SUGAR_RING)), round(float(np.mean(length(SUGAR_RING))), 4)]}
        out[key] = (xyz, el, names, bonds, base, [(at(p), at(q)) for p, q in hb], m)
    out['temperature_factors'] = {f'{k[0]}{k[1]}': v for k, v in sorted(B.items())}
    return out


def names_of(work, ccd):
    """The names of a record's atoms, in the order molecule() gives them."""
    return [a['atom_id'] for a in read_ccd(os.path.join(work, ccd + '.cif'))[1] if a['type_symbol'] not in ('H', 'D')]


def turned(xyz, names, left, up):
    """Of the four ways to lay a molecule along the same axes (half turns about them), the one with atom `left` to the left of the middle and atom `up` above it."""
    q = xyz - xyz.mean(0); sx = -1.0 if q[names.index(left), 0] > 0 else 1.0; sy = -1.0 if q[names.index(up), 1] < 0 else 1.0
    return q * [sx, sy, sx * sy]


def tipped(xyz, degrees):
    """Turn a molecule about the horizontal axis of the picture (x): a positive angle brings its top toward the viewer."""
    t = np.radians(degrees); c, s = np.cos(t), np.sin(t)
    return xyz @ np.array([[1, 0, 0], [0, c, -s], [0, s, c]]).T


def facing(xyz, names, ring):
    """How far a ring is turned away from the viewer: 0 degrees is flat to the viewer, 90 is on edge."""
    return round(float(np.degrees(np.arccos(abs(plane(xyz[[names.index(n) for n in ring]])[0][2])))), 0)


def laid_on(xyz, names, ref, ref_names, shared):
    """Lay a molecule on one already placed: the best rigid fit (Kabsch, no reflection) of the atoms named in `shared`. Returns it where the fit puts it, and how well the atoms then agree."""
    a = xyz[[names.index(n) for n in shared]]; b = ref[[ref_names.index(n) for n in shared]]
    u, _, vt = np.linalg.svd((a - a.mean(0)).T @ (b - b.mean(0))); d = np.sign(np.linalg.det(vt.T @ u.T)); R = vt.T @ np.diag([1, 1, d]) @ u.T
    out = (xyz - a.mean(0)) @ R.T + b.mean(0)
    return out, float(np.sqrt(np.mean(np.sum((out[[names.index(n) for n in shared]] - b) ** 2, axis=1))))


def small_molecules(work, pairs):
    """Uracil, ATP and dATP from the dictionary, turned: {key: (coordinates, elements, atom names, bonds, base letter of each atom, what the record says and what was done)}."""
    out = {}
    xyz, el, bonds, m = molecule(work, 'ATP'); names = names_of(work, 'ATP'); before = xyz.copy()
    xyz = tipped(turned(xyz, names, 'PG', 'N6'), TIP); same_shape(before, xyz); m['turned'] = f'as small.py lays it, turned over so that the phosphates are on the left and the adenine on top, then tipped {TIP:g} degrees about the horizontal axis'
    out['atp'] = [xyz, el, names, bonds, ['a'] * len(xyz), m]
    xyz, el, bonds, m = molecule(work, 'DTP'); names = names_of(work, 'DTP'); before = xyz.copy(); assert "O2'" not in names
    xyz, fit = laid_on(xyz, names, out['atp'][0], out['atp'][2], FIT_SUGAR); xyz -= xyz.mean(0); same_shape(before, xyz)
    m['turned'] = f"laid on the ATP by the best rigid fit of {len(FIT_SUGAR)} atoms of the sugar and its neighbours (root mean square distance {fit:.3f} nm)"
    out['datp'] = [xyz, el, names, bonds, ['a'] * len(xyz), m]
    xyz, el, bonds, m = molecule(work, 'URA'); names = names_of(work, 'URA'); before = xyz.copy()
    T = pairs['at']; keep = [i for i in range(len(T[2])) if T[4][i] == 't']
    xyz, fit = laid_on(xyz, names, T[0][keep], [T[2][i] for i in keep], FIT_URACIL); xyz -= xyz.mean(0); same_shape(before, xyz)
    m['turned'] = f'laid on the thymine of the A-T pair by the best rigid fit of the {len(FIT_URACIL)} atoms the two share (root mean square distance {fit:.3f} nm)'
    out['ura'] = [xyz, el, names, bonds, ['u'] * len(xyz), m]
    for k, v in out.items():
        v[3] = [(i, j) for i, j, _ in v[3]]; v[5]['principal_nm'] = v[5]['size_nm']; v[5]['size_nm'] = [round(float(x), 2) for x in v[0].max(0) - v[0].min(0)]
        if k != 'ura': v[5]['rings_turned_from_the_viewer_deg'] = {'adenine': facing(v[0], v[2], BASE_RING), 'sugar': facing(v[0], v[2], SUGAR_RING)}
    return out


if __name__ == '__main__':
    work, entries = sys.argv[1], sys.argv[2]
    pairs = base_pairs(work, entries); temperature = pairs.pop('temperature_factors'); mols = small_molecules(work, pairs); out, meta = {}, {}
    for key, (xyz, el, names, bonds, base, hb, m) in pairs.items():
        ms = nucleotide_meshes(key, xyz, el, names, bonds, base)
        ms[f'{key}__h'] = [dashes(xyz[i], xyz[j], R_ATOM[el[i]], R_ATOM[el[j]]) for i, j in hb]
        out.update({k: join(v) for k, v in ms.items()}); meta[key] = m
    for key, (xyz, el, names, bonds, base, m) in mols.items():
        out.update({k: join(v) for k, v in nucleotide_meshes(key, xyz, el, names, bonds, base).items()}); meta[key] = m
    a = mols['atp']; meta['atp']['c2_o2_nm'] = round(float(np.linalg.norm(a[0][a[2].index("O2'")] - a[0][a[2].index("C2'")])), 3)
    ring = {k: [sum(meta[p]['ring_bonds_nm'][k][0] for p in pairs), round(sum(meta[p]['ring_bonds_nm'][k][0] * meta[p]['ring_bonds_nm'][k][1] for p in pairs) / sum(meta[p]['ring_bonds_nm'][k][0] for p in pairs), 4)] for k in ('bases', 'sugars')}
    meta['dna'] = {'entry': ENTRY, 'ring_bonds_nm': ring, 'mean_temperature_factor_of_each_nucleotide_A2': temperature}
    save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-nucleotide.glb'), out)
    json.dump(meta, open(os.path.join(HERE, 'small-nucleotide.json'), 'w'), indent=1)
    for k in pairs:
        m = meta[k]; print(f"{k:5s} {ENTRY}  {m['pyrimidine']} with {m['purine']}: {m['heavy_atoms']} atoms, shown {m['size_nm']} nm; C1' to C1' {m['c1_c1_nm']} nm; hydrogen bonds {m['hydrogen_bonds_nm']}; "
                          f"{m['angle_between_the_two_bases_deg']} degrees between the two bases; temperature factors {m['mean_temperature_factor_A2']}")
    for k in mols:
        m = meta[k]; print(f"{k:5s} {m['ccd']:4s} {m['name'][:36]:36s} {m['formula']:20s} {(m['entry'] or ('exp' if m['coordinates'].startswith('exp') else 'IDEAL')):6s} {str(m['principal_nm']):19s} C-C {str(m['cc_single_nm']):6s} shown {str(m['size_nm']):19s} {m['turned']}")
    print(f"ring bonds in the two pairs: {ring['bases'][0]} in the bases, mean {ring['bases'][1]} nm; {ring['sugars'][0]} in the sugars, mean {ring['sugars'][1]} nm; C2' to O2' in ATP {meta['atp']['c2_o2_nm']} nm")
    print('rings turned from the viewer (degrees):', {k: meta[k]['rings_turned_from_the_viewer_deg'] for k in ('atp', 'datp')})
    print('temperature factors of the nucleotides (mean, square angstroms):', temperature)
