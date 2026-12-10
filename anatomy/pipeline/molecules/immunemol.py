"""The molecules of immune recognition from real structures (Protein Data Bank, CC0), for the scene of that name.

    python3 -I immunemol.py <work dir> [<dir of OPM files>]
        work dir holds 1HZH.cif, 2NY7.cif, 8ES8.cif, 1AKJ.cif and 3T0E.cif (https://files.rcsb.org/download/<ID>.cif),
        which are drawn, and 7PHR.cif, 1AO7.cif and 1FYT.cif, which are only measured, as checks
        writes ../../web/public/assets/micro-immunemol.glb and immunemol.json (what was used, dropped and measured)

  1HZH  human antibody IgG1 b12, whole: two heavy chains (H, K), two light chains (L, M), the sugar chain on each
        heavy chain; X-ray, 2.7 Å (Saphire et al. 2001, Science). Made in hamster (CHO) cells from human genes
  2NY7  the antigen of that antibody, the core of gp120 of HIV-1 (chain G), held by the antibody's own arm (Fab b12,
        chains H, L); X-ray, 2.3 Å (Zhou et al. 2007, Nature). Only gp120 is drawn, set on one arm of 1HZH by
        fitting the variable domains the two crystals share
  8ES8  human T cell receptor (alpha A, beta B) with its CD3 chains (delta D, epsilon E and F, gamma G, zeta Y and Z)
        holding HLA-A2 (N), beta-2 microglobulin (M) and a peptide of ten residues from MAGE-A4 (P); cryo-EM, 2.65 Å
        (Saotome et al. 2023, Nat Commun). The cholesterol hemisuccinate of the detergent is left out
  1AKJ  human CD8 alpha-alpha (D, E) on HLA-A2 (A) with beta-2 microglobulin (B) and a peptide of nine residues from
        the reverse transcriptase of HIV-1 (C); X-ray, 2.65 Å (Gao et al. 1997, Nature)
  3T0E  human T cell receptor (C, D) on HLA-DR4 (alpha A, beta B) holding a peptide of myelin basic protein (the first
        13 residues of chain B, made joined to the beta chain by a linker), with CD4 (E); X-ray, 4.0 Å (Yin, Wang and
        Mariuzza 2012, PNAS). The three residues of the linker that have coordinates are left out
  checks only: 7PHR (another T cell receptor with CD3 on HLA-A2, by another laboratory; cryo-EM, 3.08 Å), 1AO7 (the
        A6 receptor on HLA-A2 with the Tax peptide; X-ray, 2.6 Å) and 1FYT (the HA1.7 receptor on HLA-DR1; X-ray, 2.6 Å)

Three frames, all rigid motions (nothing is reshaped):
  * the antibody: its thinnest direction toward the viewer (z), turned in the plane of the picture until the Fc points
    straight down from the hinge, and centred;
  * the receptor complexes: the frame of the T cell's membrane, found from the membrane-spanning helices of 8ES8 exactly
    as synapsemol.py does it (the functions are the same): y perpendicular to that membrane, the mid-plane at y = 0, the
    T cell below and the presenting cell above. 1AKJ is brought into this frame by fitting its HLA-A2 heavy chain on the
    one of 8ES8, and 3T0E by fitting the constant domains of its receptor on those of 8ES8: each then stands as if it
    were held by the membrane-bound receptor. Each of the three is then centred on its own middle and turned about y
    (a choice: see `upright`), so that the scene can set them side by side;
  * the presenting cell's membrane has no anchor in any of these entries (their MHC chains stop 9 or 10 residues short
    of the membrane); what is measured here is how high their last residues stand.
If a second directory is given, the membrane found for 8ES8 and 7PHR is compared with the Orientations of Proteins in
Membranes database (opm.phar.lsa.umich.edu; <id>.pdb): a check only, nothing is taken from it.
The groove of an MHC protein is measured on the helices usually taken for it (class I heavy chain 50-86 and 140-176;
class II alpha 46-78, beta 54-64 and 67-91): its long axis is the line that best fits their alpha carbons, and the docking
angle of a receptor is the angle between that line and the line from the disulfide bridge of V-alpha to that of V-beta.
Checked on 8ES8 (45.0 degrees; its authors give 45) and on 1AO7 (33.5). Touching means atoms within 0.4 nm; hidden
surface is by Shrake and Rupley's method with a 0.14 nm probe (for 7PHR 21.3 nm2, where its authors give 21.5).
Water, ions, detergent and crystallization chemicals are left out; sugar chains are kept. Lengths are nanometres.
"""
import difflib, json, os, sys
import numpy as np
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', 'scans', 'liver')); sys.dont_write_bytecode = True
import lowmem                                             # noqa: E402  (one thread, and no more than 3 GB)
from common import read_cif, surface, balls, save         # noqa: E402

work = sys.argv[1]; opm_dir = sys.argv[2] if len(sys.argv) > 2 else None
OILY = {'LEU': 1, 'ILE': 1, 'VAL': 1, 'PHE': 1, 'MET': 1, 'TRP': 1, 'ALA': 1, 'ASP': -2, 'GLU': -2, 'LYS': -2, 'ARG': -2}
SUGAR = ['NAG', 'BMA', 'MAN', 'FUC', 'GAL', 'SIA']
SLAB = 3.0                                             # the oily thickness looked for
THICK = 4.0                                            # the membrane drawn by the scene: its faces are 2 nm from the mid-plane
TOUCH = 0.4                                            # atoms closer than this are counted as touching
BALL = 0.2                                             # the radius of the ball drawn on each atom of a peptide
ONE = {'ALA': 'A', 'ARG': 'R', 'ASN': 'N', 'ASP': 'D', 'CYS': 'C', 'GLN': 'Q', 'GLU': 'E', 'GLY': 'G', 'HIS': 'H', 'ILE': 'I', 'LEU': 'L', 'LYS': 'K', 'MET': 'M', 'PHE': 'F',
       'PRO': 'P', 'SER': 'S', 'THR': 'T', 'TRP': 'W', 'TYR': 'Y', 'VAL': 'V', 'PCA': 'Q'}
RADIUS = {'C': 0.17, 'N': 0.155, 'O': 0.152, 'S': 0.18}  # van der Waals radii (Bondi 1964)


def load(i, drop=()):
    a = read_cif(os.path.join(work, i + '.cif')); keep = (a['el'] != 'H') & (a['res'] != 'HOH') & ~np.isin(a['chain'], list(drop))
    a = {k: v[keep] for k, v in a.items()}
    # the place of each residue in its chain, counted from 0: the entries' own numbers can repeat (1HZH has insertion letters)
    idx = np.zeros(len(a['xyz']), int); pr = a['group'] == 'ATOM'
    for c in set(a['chain'][pr]):
        m = pr & (a['chain'] == c); idx[m] = np.cumsum(a['name'][m] == 'N') - 1
    a['idx'] = idx; return a


prot = lambda a: a['group'] == 'ATOM'
chains = lambda a, *c: prot(a) & np.isin(a['chain'], list(c))
r1 = lambda v: round(float(v), 1); r2 = lambda v: round(float(v), 2)


def letters(a, c):
    m = chains(a, c) & (a['name'] == 'CA'); return ''.join(ONE.get(r, 'X') for r in a['res'][m]), a['idx'][m]


def spell(a, c, first, last=None):
    """The atoms of chain c whose residues spell `first` (or run from `first` to the end of `last`): found by sequence, not by number."""
    q, idx = letters(a, c); i = q.find(first); assert i >= 0 and q.find(first, i + 1) < 0, (c, first)
    j = i + len(first) - 1 if last is None else q.index(last, i) + len(last) - 1
    return chains(a, c) & (a['idx'] >= idx[i]) & (a['idx'] <= idx[j])


def with_sugars(a, sel):
    """The chosen protein atoms and the sugar chains that hang on them (a sugar belongs to the protein atom nearest to it)."""
    s = np.isin(a['res'], SUGAR)
    if not s.any(): return sel
    near = cKDTree(a['xyz'][prot(a)]).query(a['xyz'][s])[1]; out = sel.copy(); out[np.where(s)[0]] = sel[np.where(prot(a))[0][near]]; return out


# ---------------------------------------------------------------- the membrane, as in synapsemol.py
def alpha(a, sel):
    m = sel & (a['name'] == 'CA') & (a['group'] == 'ATOM'); return a['xyz'][m], a['seq'][m], a['res'][m], a['chain'][m]


def tm_helices(a, sel, length=19, least=8):
    """The membrane-spanning helices: (chain, first residue, last residue, middle, direction)."""
    ca, seq, res, ch = alpha(a, sel); out = []; n = len(ca); hel = np.zeros(n, bool)
    for i in range(n - 7):
        if ch[i + 7] == ch[i] and seq[i + 7] - seq[i] == 7 and abs(np.linalg.norm(ca[i + 7] - ca[i]) - 1.05) < 0.08: hel[i:i + 8] = True
    i = 0
    while i < n:
        if not hel[i]: i += 1; continue
        j = i
        while j + 1 < n and hel[j + 1] and ch[j + 1] == ch[i] and seq[j + 1] - seq[j] == 1: j += 1
        if j - i + 1 >= length:
            w = np.array([OILY.get(r, 0) for r in res[i:j + 1]]); s = np.convolve(w, np.ones(length), 'valid'); k = int(np.argmax(s))
            if s[k] >= least:
                p = ca[i + k:i + k + length]; _, _, vt = np.linalg.svd(p - p.mean(0), full_matrices=False)
                out.append((ch[i], int(seq[i + k]), int(seq[i + k + length - 1]), p.mean(0), vt[0]))
        i = j + 1
    return out


def exposed(a, sel, radius=1.3):
    """Which residues are at the surface: the half of them with the fewest alpha carbons in the half-ball on their side-chain side."""
    ca, seq, res, ch = alpha(a, sel); every = a['xyz'][(a['name'] == 'CA') & (a['group'] == 'ATOM')]; tree = cKDTree(every); count = np.zeros(len(ca), int)
    for i, near in enumerate(tree.query_ball_point(ca, radius)):
        j0 = i - 1 if i > 0 and ch[i - 1] == ch[i] else i; j1 = i + 1 if i + 1 < len(ca) and ch[i + 1] == ch[i] else i
        side = ca[i] - (ca[j0] + ca[j1]) / 2; side /= max(np.linalg.norm(side), 1e-9); count[i] = int((((every[near] - ca[i]) @ side) > 0.05).sum())
    return count <= np.percentile(count, 50)


def slab(p, w):
    """Where along p the slab SLAB thick with the greatest sum of w lies: its middle, and the sum."""
    step = 0.1; half = int(round(SLAB / step / 2)); lo = p.min() - SLAB; b = np.floor((p - lo) / step).astype(int)
    c = np.concatenate([[0], np.cumsum(np.bincount(b, weights=w, minlength=b.max() + 2 * half + 2))]); s = c[2 * half:] - c[:-2 * half]; k = int(np.argmax(s))
    return lo + (k + half) * step, float(s[k])


def cone(n0, degrees, count=60000):
    k = np.arange(count) + 0.5; y = 1 - 2 * k / count; r = np.sqrt(1 - y * y); t = k * 2.399963; d = np.stack([np.cos(t) * r, y, np.sin(t) * r], 1)
    return d[d @ n0 > np.cos(np.radians(degrees))]


def membrane(a, sel, away, entry=None):
    """The membrane a protein stands in (steps 1 to 3 of synapsemol.py): its normal n, pointing to the side of `away`,
    and the place c of its mid-plane along n; and what was found."""
    tm = tm_helices(a, sel); mid = np.array([t[3] for t in tm]); d = np.array([t[4] for t in tm])
    ca, seq, res, ch = alpha(a, sel); w = np.array([OILY.get(r, 0) for r in res], float); ws = w * exposed(a, sel)
    n1 = np.linalg.eigh((d[:, :, None] * d[:, None, :]).sum(0))[1][:, -1]                       # the direction the helices are gathered about
    best = (-1e9, n1)
    for n in cone(n1, 20):
        s = slab(ca @ n, ws)[1]
        if s > best[0]: best = (s, n)
    n2 = best[1]; spread = lambda n: float(np.std(mid @ n)) if len(mid) > 2 else 0.0
    n = n1 if spread(n1) <= spread(n2) else n2; c = slab(ca @ n, w)[0]
    if a['xyz'][away].mean(0) @ n - c < 0: n, c = -n, -c
    found = {'membrane_helices_found': [f'{t[0]} {t[1]}-{t[2]}' for t in tm], 'direction_kept': 'helix axis' if spread(n1) <= spread(n2) else 'oily slab',
             'the_two_directions_apart_deg': r1(np.degrees(np.arccos(min(1.0, abs(n1 @ n2))))), 'helix_middles_from_one_plane_nm': r2(spread(n))}
    if opm_dir and entry and os.path.exists(os.path.join(opm_dir, entry.lower() + '.pdb')): found['against_OPM'] = against_opm(a, entry, n, c)
    return n, c, found


def against_opm(a, entry, n, c):
    """How far our membrane is from the one the OPM database computes for the same entry: the angle between the two
    normals, and the distance between the two mid-planes where the protein crosses."""
    theirs = {}
    for l in open(os.path.join(opm_dir, entry.lower() + '.pdb')):
        if l.startswith('ATOM') and l[12:16].strip() == 'CA': theirs[(l[21], int(l[22:26]))] = np.array([float(l[30:38]), float(l[38:46]), float(l[46:54])]) / 10
    m = (a['name'] == 'CA') & (a['group'] == 'ATOM'); keys = list(zip(a['chain'][m], a['seq'][m].tolist())); X = a['xyz'][m]
    idx = [k for k, key in enumerate(keys) if key in theirs]
    if len(idx) < 30: return 'the entry is not in OPM'
    A = X[idx]; B = np.array([theirs[keys[k]] for k in idx]); R, t, rms = fit(A, B); nz = R.T @ np.array([0, 0, 1.0]); s = np.sign(n @ nz); crossing = np.abs(B[:, 2]) < 1.5
    return {'angle_deg': r1(np.degrees(np.arccos(min(1.0, abs(n @ nz))))), 'mid_plane_apart_nm': r2(np.mean((A[crossing] @ n - c) * s - B[crossing][:, 2])), 'alpha_carbons_matched': len(idx)}


def fit(A, B):
    """The rotation and shift that carry A on to B, and how well."""
    ca, cb = A.mean(0), B.mean(0); U, S, Vt = np.linalg.svd((A - ca).T @ (B - cb)); d = np.sign(np.linalg.det(Vt.T @ U.T)); R = Vt.T @ np.diag([1, 1, d]) @ U.T
    return R, cb - R @ ca, float(np.sqrt((((A @ R.T + (cb - R @ ca)) - B) ** 2).sum(1).mean()))


def same(a, ca, b, cb, a_from=None, b_from=None):
    """The alpha carbons of chain ca of a and of chain cb of b that stand at the same place in the same sequence: the
    blocks of six or more residues that the two sequences share, in order. With `a_from`, only from where chain ca first spells it."""
    sa, ia = letters(a, ca); sb, ib = letters(b, cb); xa = a['xyz'][chains(a, ca) & (a['name'] == 'CA')]; xb = b['xyz'][chains(b, cb) & (b['name'] == 'CA')]
    lo_a = sa.index(a_from) if a_from else 0; lo_b = sb.index(b_from) if b_from else 0; A, B = [], []
    for blk in difflib.SequenceMatcher(None, sa, sb, autojunk=False).get_matching_blocks():
        if blk.size < 6: continue
        for k in range(blk.size):
            if blk.a + k >= lo_a and blk.b + k >= lo_b: A.append(xa[blk.a + k]); B.append(xb[blk.b + k])
    return np.array(A), np.array(B)


def turned(P, flat=None):
    """Centred, longest direction along x and thinnest toward the viewer (z)."""
    c = P.mean(0); _, _, vt = np.linalg.svd(P[::max(1, len(P) // 20000)] - c, full_matrices=False); R = np.stack([vt[0], vt[1], np.cross(vt[0], vt[1])]); return lambda p: (np.asarray(p) - c) @ R.T


def upright(P, front=None, left=None):
    """For a complex already in the frame of the membrane: centred on its own middle in x and z (y is left alone), and
    turned about y so that its widest horizontal direction lies along x. Of the two ways round that leaves, the one that
    puts the atoms `front` nearer the viewer than the rest is taken (or the atoms `left` at the left). A choice."""
    c = (P.max(0) + P.min(0)) / 2; c[1] = 0; q = P[:, [0, 2]] - c[[0, 2]]; _, _, vt = np.linalg.svd(q[::max(1, len(q) // 20000)], full_matrices=False); x = np.array([vt[0][0], 0, vt[0][1]]); z = np.cross(x, [0, 1, 0])
    for _ in range(2):
        R = np.stack([x, [0, 1, 0], z]); f = lambda p, R=R: (np.asarray(p) - c) @ R.T
        if front is not None and f(front)[:, 2].mean() >= f(P)[:, 2].mean(): break
        if left is not None and f(left)[:, 0].mean() <= f(P)[:, 0].mean(): break
        if front is None and left is None: break
        x, z = -x, -z
    c2 = (f(P).max(0) + f(P).min(0)) / 2; c2[1] = 0
    return lambda p: f(p) - c2


def size(P): return [r1(v) for v in P.max(0) - P.min(0)]


def sasa(xyz, el, n=96, probe=0.14):
    """The area of each atom that a ball of water can reach (Shrake and Rupley 1973), in square nanometres."""
    k = np.arange(n) + 0.5; y = 1 - 2 * k / n; r = np.sqrt(1 - y * y); t = k * 2.399963; dots = np.stack([np.cos(t) * r, y, np.sin(t) * r], 1)
    rad = np.array([RADIUS.get(e, 0.17) for e in el]) + probe; tree = cKDTree(xyz); out = np.zeros(len(xyz))
    for i, near in enumerate(tree.query_ball_point(xyz, rad + rad.max())):
        near = [j for j in near if j != i]; p = xyz[i] + rad[i] * dots
        if near: free = (np.linalg.norm(p[:, None] - xyz[near][None], axis=2) >= rad[near][None]).all(1)
        else: free = np.ones(n, bool)
        out[i] = 4 * np.pi * rad[i] ** 2 * free.mean()
    return out


def buried(a, A, B):
    """The surface that two sets of atoms hide from water on each other (nm2): on A, on B."""
    sa, sb, sab = sasa(a['xyz'][A], a['el'][A]), sasa(a['xyz'][B], a['el'][B]), sasa(a['xyz'][A | B], a['el'][A | B]); ia = A[A | B]
    return sa - sab[ia], sb - sab[~ia]


def touching(a, A, B, d=TOUCH):
    """The atoms of A that lie within d of an atom of B."""
    out = np.zeros(len(A), bool); out[np.where(A)[0][cKDTree(a['xyz'][B]).query(a['xyz'][A])[0] < d]] = True; return out


def residues(a, m):
    """The residues these atoms belong to, as 'chain:name+number'."""
    return sorted({f'{c}:{r}{s}' for c, r, s in zip(a['chain'][m], a['res'][m], a['seq'][m])}, key=lambda s: (s[0], int(''.join(ch for ch in s[5:] if ch.isdigit() or ch == '-') or 0)))


def numbered(a, c, lo, hi, shift=0):
    """The residues of chain c that the entry numbers lo to hi (plus `shift`, where an entry numbers a chain from another start)."""
    return chains(a, c) & (a['seq'] >= lo + shift) & (a['seq'] <= hi + shift)


def groove(a, wall1, wall2, platform, pep, tcr=None, va=None, vb=None):
    """The peptide-binding groove of an MHC protein and the peptide in it. `wall1`, `wall2`: the two helices that wall it;
    `platform`: the two domains they belong to (the rest of them is the sheet that floors it); `pep`: the peptide; `va`,
    `vb`: the two variable domains of a T cell receptor on it. Returns the measurements and the frame of the groove (its
    middle, its long axis from the peptide's first residue to its last, and the direction it faces).
    The long axis is the line that best fits the alpha carbons of the two helices, and the docking angle is the angle
    between it and the line from the disulfide bridge of the receptor's V-alpha domain to that of its V-beta domain."""
    ca = a['name'] == 'CA'; W = a['xyz'][(wall1 | wall2) & ca]; mid = W.mean(0); _, _, vt = np.linalg.svd(W - mid, full_matrices=False)
    pca = a['xyz'][pep & ca]; axis = vt[0] * np.sign((pca[-1] - pca[0]) @ vt[0])
    floor = a['xyz'][platform & ~(wall1 | wall2) & ca]; face = vt[2] * np.sign((mid - floor.mean(0)) @ vt[2]); across = np.cross(face, axis)
    A1, A2 = a['xyz'][wall1 & ca], a['xyz'][wall2 & ca]; d12 = cKDTree(A2).query(A1)[0]; s = W @ axis; P = a['xyz'][pep]; ps = pca @ axis
    out = {'wall_helix_residues': [int(len(A1)), int(len(A2))], 'walls_long_nm': r1(s.max() - s.min()),
           'between_the_walls_nm': {'nearest_alpha_carbons': r2(d12.min()), 'between_the_two_helix_axes_at_the_middle': r2(abs((A1[np.abs((A1 - mid) @ axis) < 0.6].mean(0) - A2[np.abs((A2 - mid) @ axis) < 0.6].mean(0)) @ across))},
           'peptide': {'sequence': ''.join(ONE.get(r, 'X') for r in a['res'][pep & ca]), 'residues': int(len(pca)), 'atoms': int(pep.sum()),
                       'end_to_end_alpha_carbons_nm': r2(np.linalg.norm(pca[-1] - pca[0])), 'end_to_end_atoms_nm': r2(np.ptp(P @ axis)), 'along_its_backbone_nm': r2(np.linalg.norm(np.diff(pca, axis=0), axis=1).sum()),
                       'stretched_out_it_would_be_nm': r2(0.38 * (len(pca) - 1)), 'middle_bulges_above_its_ends_nm': r2(((pca - (pca[0] + pca[-1]) / 2) @ face).max()),
                       'alpha_carbons_beyond_the_ends_of_the_walls': [int((ps < s.min()).sum()), int((ps > s.max()).sum())], 'wide_and_deep_nm': [r2(np.ptp(P @ across)), r2(np.ptp(P @ face))]}}
    mhc = prot(a) & np.isin(a['chain'], sorted(set(a['chain'][platform]))) & ~pep
    ba, bb = buried(a, pep, mhc); alone = sasa(a['xyz'][pep], a['el'][pep]); pi = a['idx'][pep]
    out['peptide']['share_of_its_surface_hidden_by_the_MHC'] = r2(ba.sum() / alone.sum()); out['peptide']['share_hidden_residue_by_residue'] = [r2(ba[pi == k].sum() / alone[pi == k].sum()) for k in sorted(set(pi))]
    if tcr is not None:
        tp = touching(a, pep, tcr); tm = touching(a, mhc, tcr); w1 = touching(a, wall1, tcr); w2 = touching(a, wall2, tcr); tt = touching(a, tcr, mhc | pep)
        bp, bt = buried(a, mhc | pep, tcr); on_pep = bp[pep[mhc | pep]].sum(); F = a['xyz'][tp | tm]
        cys = lambda dom: a['xyz'][dom & (a['res'] == 'CYS') & (a['name'] == 'SG')]
        ss = lambda dom: (lambda q: q[np.unique(np.argwhere((np.linalg.norm(q[:, None] - q[None], axis=2) < 0.25) & ~np.eye(len(q), dtype=bool)))].mean(0))(cys(dom))
        v = ss(vb) - ss(va); vmid = (a['xyz'][va].mean(0) + a['xyz'][vb].mean(0)) / 2
        out['receptor'] = {'peptide_residues_touched': residues(a, tp), 'peptide_residues_touched_count': len(residues(a, tp)), 'MHC_residues_touched': len(residues(a, tm)), 'MHC_residues_touched_on_each_wall': [len(residues(a, w1)), len(residues(a, w2))],
                           'receptor_residues_touching': len(residues(a, tt)), 'receptor_residues_touching_by_chain': {c: len([x for x in residues(a, tt) if x[0] == c]) for c in sorted(set(a['chain'][tt]))},
                           'surface_hidden_nm2': {'on_MHC_and_peptide': r2(bp.sum()), 'on_receptor': r2(bt.sum()), 'both': r2(bp.sum() + bt.sum()), 'share_of_the_first_that_is_peptide': r2(on_pep / bp.sum())},
                           'footprint_along_and_across_the_groove_nm': [r1(np.ptp(F @ axis)), r1(np.ptp(F @ across))], 'docking_angle_deg': r1(np.degrees(np.arccos(v @ axis / np.linalg.norm(v)))),
                           'middle_of_the_variable_domains_from_the_middle_of_the_groove_nm': {'along': r2((vmid - mid) @ axis), 'across': r2((vmid - mid) @ across), 'above': r2((vmid - mid) @ face)}}
    return out, (a['xyz'][pep].mean(0), axis, face)


def class1(a, heavy, pep, tcr=None, va=None, vb=None):
    """HLA class I: the helices of the alpha-1 and alpha-2 domains, by the residues usually taken for the docking angle (50-86 and 140-176)."""
    return groove(a, numbered(a, heavy, 50, 86), numbered(a, heavy, 140, 176), numbered(a, heavy, 1, 180), chains(a, pep), tcr, va, vb)


def class2(a, al, be, pep, tcr, va, vb, shift=0):
    """HLA class II: the helix of the alpha-1 domain (46-78) and of the beta-1 domain (54-64 and 67-91); `shift`: what the entry adds to the usual numbers of the beta chain."""
    return groove(a, numbered(a, al, 46, 78), numbered(a, be, 54, 64, shift) | numbered(a, be, 67, 91, shift), numbered(a, al, 1, 84) | numbered(a, be, 1, 94, shift), pep, tcr, va, vb)


def holes(P, ch, pr):
    """Circles (x, z, radius) that cover each chain where it crosses the membrane (as membrane.py): lipids are left out of these."""
    out = []
    for c in sorted(set(ch[pr])):
        q = P[pr & (ch == c) & (np.abs(P[:, 1]) < 1.6)]
        if len(q) < 30: continue
        m = q[:, [0, 2]].mean(0); out.append([r2(m[0]), r2(m[1]), r2(np.percentile(np.linalg.norm(q[:, [0, 2]] - m, axis=1), 92))])
    return out


out, meas = {}, {}
note = lambda k, v: (meas.setdefault(k, {}).update(v), print(k, json.dumps(v)))
pep_balls = lambda P: balls(P, BALL, 1)

# ================================================================ the antibody: 1HZH, and its antigen from 2NY7
a = load('1HZH'); pr = prot(a); sug = np.isin(a['res'], SUGAR)
CDR = {'H1': 'NFVIH', 'H2': 'WINPYNGNKEFSAKFQD', 'H3': 'VGPYSWDDSPQDNYYMDV', 'L1': 'RSSHSIRSRRVA', 'L2': 'GVSNRAS', 'L3': 'QVYGASSYT'}      # the hypervariable loops by Kabat's rules, as they are spelt in this antibody
arms = {'1': ('H', 'L'), '2': ('K', 'M')}
cdr = {k: np.zeros(len(pr), bool) for k in arms}
for k, (h, l) in arms.items():
    for name, s in CDR.items(): cdr[k] |= spell(a, h if name[0] == 'H' else l, s)
allcdr = cdr['1'] | cdr['2']
hinge = {h: spell(a, h, 'EPKSCDK', 'CPPCP') for h in ('H', 'K')}; allhinge = hinge['H'] | hinge['K']
var = {k: (chains(a, h) & (a['idx'] <= letters(a, h)[0].index('VSSASTK') + 2)) | (chains(a, l) & (a['idx'] <= letters(a, l)[0].index('LERKRT') + 3)) for k, (h, l) in arms.items()}   # VH (to ...TVSS) and VL (to ...LERK) of each arm
fab = {k: (chains(a, h) & (a['idx'] < a['idx'][hinge[h]].min())) | chains(a, l) for k, (h, l) in arms.items()}
fc = chains(a, 'H', 'K') & ~fab['1'] & ~fab['2'] & ~allhinge
f0 = turned(a['xyz'][pr]); P = f0(a['xyz'])
v = (P[fc].mean(0) - P[allhinge].mean(0))[:2]; v /= np.linalg.norm(v); P = P @ np.array([[-v[1], -v[0], 0], [v[0], -v[1], 0], [0, 0, 1.0]])   # turned in the plane of the picture until the Fc points straight down from the hinge
c0 = (P[pr].max(0) + P[pr].min(0)) / 2; P = P - c0                                                                    # and centred on the middle of its extent
# the antigen, set on an arm by fitting the variable domains of the Fab that holds it in 2NY7 on that arm's own
b = load('2NY7'); gp = chains(b, 'G') | (np.isin(b['res'], SUGAR)); tries = {}
for k, (h, l) in arms.items():
    A1, B1 = same(b, 'H', a, h); vh = letters(a, h)[0].index('VSSASTK') + 3; vl = letters(a, l)[0].index('LERKRT') + 4
    A1, B1 = A1[:vh], B1[:vh]; A2, B2 = same(b, 'L', a, l); A2, B2 = A2[:vl], B2[:vl]
    R, t, rms = fit(np.vstack([A1, A2]), np.vstack([P[chains(a, h) & (a['name'] == 'CA')][:vh], P[chains(a, l) & (a['name'] == 'CA')][:vl]]))
    G = b['xyz'] @ R.T + t; rest = pr & ~(chains(a, h, l) & (fab[k] | allhinge)); d = cKDTree(P[pr | sug]).query(G[gp])[0]; d_other = cKDTree(P[rest | sug]).query(G[gp])[0]
    tries[k] = dict(R=R, t=t, rms=rms, n=len(A1) + len(A2), G=G, clash=int((d < 0.25).sum()), nearest_other=float(d_other.min()))
# measurements
tip = {k: P[cdr[k]].mean(0) for k in arms}; h3 = {k: P[spell(a, arms[k][0], CDR['H3'])] for k in arms}
far = max(((np.linalg.norm(p - q), 0) for p in h3['1'] for q in h3['2']), key=lambda t: t[0])[0]
axis = {k: P[var[k]].mean(0) - P[fab[k] & ~var[k]].mean(0) for k in arms}
arm = min(arms, key=lambda k: abs(axis[k][2]) / np.linalg.norm(axis[k])); T = tries[arm]; G = T['G']; h, l = arms[arm]                 # the antigen goes on the arm that lies flattest in the picture
cosang = axis['1'] @ axis['2'] / np.linalg.norm(axis['1']) / np.linalg.norm(axis['2'])
sg = np.where(pr & (a['res'] == 'CYS') & (a['name'] == 'SG'))[0]; D = np.linalg.norm(P[sg][:, None] - P[sg][None], axis=2); bridges = [(i, j) for i in range(len(sg)) for j in range(i + 1, len(sg)) if D[i, j] < 0.25]
kind = lambda i, j: 'within one chain' if a['chain'][sg[i]] == a['chain'][sg[j]] else ('heavy to heavy' if {a['chain'][sg[i]], a['chain'][sg[j]]} == {'H', 'K'} else 'heavy to light')
unpaired = [f"{a['chain'][sg[i]]}:{a['seq'][sg[i]]}" for i in range(len(sg)) if not any(i in br for br in bridges)]
near = cKDTree(P[pr]).query(P[sug & (a['res'] == 'NAG') & (a['name'] == 'C1')]); asn = [f"{a['chain'][i]}:{a['res'][i]}{a['seq'][i]} in {letters(a, a['chain'][i])[0][a['idx'][i] - 4:a['idx'][i] + 5]}" for i, d in zip(np.where(pr)[0][near[1]], near[0]) if d < 0.3]
open_pair = r2(np.linalg.norm(P[sg[[k for k in range(len(sg)) if a['chain'][sg[k]] == 'H' and not any(k in br for br in bridges)][0]]] - P[sg[[k for k in range(len(sg)) if a['chain'][sg[k]] == 'K' and not any(k in br for br in bridges)][0]]]))
fabsize = {k: size(turned(P[fab[k]])(P[fab[k]])) for k in arms}; fcsize = size(turned(P[fc | sug])(P[fc | sug]))
ch2 = {c: chains(a, c) & (a['idx'] > a['idx'][hinge[c]].max()) & (a['idx'] <= a['idx'][hinge[c]].max() + 110) for c in ('H', 'K')}                    # the second constant domain: the 110 residues after the hinge
c1, c2 = P[ch2['H']].mean(0), P[ch2['K']].mean(0); between = ((P[sug] - c1) @ (c2 - c1)) / ((c2 - c1) @ (c2 - c1))
gt = touching(b, gp & prot(b), chains(b, 'H', 'L')); ht = touching(b, chains(b, 'H'), gp & prot(b)); lt = touching(b, chains(b, 'L'), gp & prot(b)); bg, bh = buried(b, gp & prot(b), chains(b, 'H', 'L'))
loops2 = {name: len(residues(b, ht & spell(b, 'H', s))) if name[0] == 'H' else len(residues(b, lt & spell(b, 'L', s))) for name, s in CDR.items()}
note('igg', {'size_long_wide_deep': size(P[pr | sug]), 'size_protein_only': size(P[pr]), 'x': [r1(P[pr | sug][:, 0].min()), r1(P[pr | sug][:, 0].max())], 'y': [r1(P[pr | sug][:, 1].min()), r1(P[pr | sug][:, 1].max())],
             'residues_with_coordinates': {c: int((chains(a, c) & (a['name'] == 'CA')).sum()) for c in 'HKLM'}, 'residues_in_the_chain_made': {'heavy': 457, 'light': 215},
             'between_the_two_binding_sites_nm': {'middles_of_the_six_loops_of_each_arm': r1(np.linalg.norm(tip['1'] - tip['2'])), 'furthest_atoms_of_the_two_H3_loops': r1(far)},
             'angle_between_the_two_arms_deg': r1(np.degrees(np.arccos(cosang))), 'arm_long_wide_deep': fabsize, 'Fc_long_wide_deep_with_sugar': fcsize,
             'arm_tilt_out_of_the_picture_deg': {k: r1(np.degrees(np.arcsin(abs(axis[k][2]) / np.linalg.norm(axis[k])))) for k in arms},
             'hypervariable_loops_residues': {name: len(s) for name, s in CDR.items()}, 'hypervariable_loop_atoms_drawn': int(allcdr.sum()), 'hypervariable_residues_per_arm': sum(len(s) for s in CDR.values()),
             'binding_site_across_nm': {k: size(turned(P[cdr[k]])(P[cdr[k]])) for k in arms},
             'hinge_residues_with_coordinates': {c: letters(a, c)[0][a['idx'][hinge[c]].min():a['idx'][hinge[c]].max() + 1] for c in ('H', 'K')}, 'hinge_as_made': 'EPKSCDKTHTCPPCP', 'hinge_long_nm': {c: r1(np.linalg.norm(P[hinge[c] & (a['name'] == 'CA')][0] - P[hinge[c] & (a['name'] == 'CA')][-1])) for c in ('H', 'K')},
             'disulfide_bridges': {k2: sum(1 for i, j in bridges if kind(i, j) == k2) for k2 in ('within one chain', 'heavy to light', 'heavy to heavy')}, 'disulfide_bridges_all': len(bridges), 'cysteines': int(len(sg)), 'cysteines_not_in_a_bridge_in_the_crystal': unpaired, 'their_sulfur_atoms_apart_nm': open_pair,
             'heavy_to_heavy_bridges_at': [f"{a['seq'][sg[i]]}" for i, j in bridges if kind(i, j) == 'heavy to heavy'],
             'sugar_residues': {c: {r: int(((a['chain'] == c) & (a['res'] == r) & (a['name'] == 'C1')).sum()) for r in SUGAR if ((a['chain'] == c) & (a['res'] == r)).any()} for c in sorted(set(a['chain'][sug]))}, 'sugar_atoms': int(sug.sum()), 'sugar_hangs_on': asn,
             'share_of_sugar_atoms_between_the_middles_of_the_two_second_constant_domains': r2(((between > 0) & (between < 1)).mean()), 'those_two_domains_middles_apart_nm': r1(np.linalg.norm(c2 - c1))})
note('antigen', {'entry': '2NY7', 'x': [r1(G[gp][:, 0].min()), r1(G[gp][:, 0].max())], 'y': [r1(G[gp][:, 1].min()), r1(G[gp][:, 1].max())], 'z': [r1(G[gp][:, 2].min()), r1(G[gp][:, 2].max())], 'set_on_arm': f'{h}+{l}', 'fit_rms_nm': r2(T['rms']), 'alpha_carbons_fitted': T['n'], 'fit_on_the_other_arm_rms_nm': r2(tries['2' if arm == '1' else '1']['rms']),
                 'atoms_within_0.25nm_of_the_antibody_after_the_fit': T['clash'], 'atoms_within_0.25nm_on_the_other_arm': tries['2' if arm == '1' else '1']['clash'], 'nearest_atom_of_the_rest_of_the_antibody_nm': r2(T['nearest_other']),
                 'size': size(turned(G[gp])(G[gp])), 'residues_with_coordinates': int((chains(b, 'G') & (b['name'] == 'CA')).sum()), 'sugar_residues': int((np.isin(b['res'], SUGAR) & (b['name'] == 'C1')).sum()),
                 'in_its_own_crystal': {'gp120_residues_touching_the_antibody': len(residues(b, gt)), 'heavy_chain_residues_touching_gp120': len(residues(b, ht)), 'light_chain_residues_touching_gp120': len(residues(b, lt)),
                                        'heavy_chain_residues_touching_by_loop': loops2, 'heavy_chain_residues_touching_outside_the_loops': len(residues(b, ht)) - sum(v for k2, v in loops2.items() if k2[0] == 'H'),
                                        'surface_hidden_nm2': {'on_gp120': r2(bg.sum()), 'on_the_antibody': r2(bh.sum())}}})
body = pr & ~allcdr & ~allhinge
out['igg_heavy'] = surface(P[body & chains(a, 'H', 'K')], 15000, spacing=0.14, sigma=0.18); out['igg_light'] = surface(P[body & chains(a, 'L', 'M')], 7000, spacing=0.14, sigma=0.18)
out['igg_cdr'] = surface(P[allcdr], 3600, spacing=0.1, sigma=0.18); out['igg_hinge'] = surface(P[allhinge], 900, spacing=0.1, sigma=0.18); out['igg_sugar'] = surface(P[sug], 2400, spacing=0.1, sigma=0.18)
out['igg_antigen'] = surface(G[gp], 5500, spacing=0.14, sigma=0.18)
lab = {'igg_site': [r1(v) for v in tip['2' if arm == '1' else '1']], 'igg_hinge': [r1(v) for v in P[hinge['H']].mean(0)]}

# ================================================================ the T cell receptor with CD3 on HLA-A2: 8ES8 gives the membrane
a = load('8ES8'); pr = prot(a); tcr = chains(a, 'A', 'B'); cd3 = chains(a, 'D', 'E', 'F', 'G', 'Y', 'Z'); mhc = chains(a, 'N'); b2m = chains(a, 'M'); pep = chains(a, 'P')
n, c, found = membrane(a, tcr | cd3, mhc | b2m | pep, entry='8ES8'); o = a['xyz'][(tcr | cd3) & (np.abs(a['xyz'] @ n - c) < 1.6)].mean(0); o = o - n * (o @ n)
x0 = np.cross(n, [1.0, 0, 0]); x0 /= np.linalg.norm(x0); R0 = np.stack([x0, n, np.cross(x0, n)])
M = lambda p: (lambda q: q - np.array([0, c, 0]))((np.asarray(p) - o) @ R0.T)                                  # into the frame of the T cell's membrane
P0 = M(a['xyz']); va = tcr & (a['chain'] == 'A') & (a['idx'] < letters(a, 'A')[0].index('PNIQNP')); vb = tcr & (a['chain'] == 'B') & (a['idx'] < letters(a, 'B')[0].index('EDLNKVFPP'))
up = upright(P0[pr], front=P0[cd3 & (P0[:, 1] > 2.5)]); P = up(P0); a8, P8, M8 = a, P0, M
g1, gf = class1(a, 'N', 'P', tcr, va, vb)
last = lambda a, P, ch: float(P[chains(a, ch) & (a['name'] == 'CA')][-1][1])
ends = lambda a, P, chs: {ch: [r2(v) for v in P[chains(a, ch) & (a['name'] == 'CA')][-1]] for ch in chs}          # where the last residue seen of a chain stands
ecto = lambda m: [r1(P[m][:, 1].min()), r1(P[m][:, 1].max())]
pairs = {c: sorted(set(a['chain'][cd3 & (a['chain'] != c) & (P[:, 1] > 2.5) & touching(a, cd3 & (P[:, 1] > 2.5), chains(a, c) & (P[:, 1] > 2.5))])) for c in ('D', 'G')}
note('tcr', {**found, 'chains': {'receptor': 8, 'MHC_and_peptide': 3}, 'residues_with_coordinates': {ch: int((chains(a, ch) & (a['name'] == 'CA')).sum()) for ch in 'ABDEFGYZNMP'}, 'residues_in_the_chains_made': {'A': 278, 'B': 319, 'D': 174, 'E': 211, 'F': 211, 'G': 185, 'Y': 173, 'Z': 173, 'N': 277, 'M': 100, 'P': 10},
             'heights_above_the_mid_plane': {'receptor_alpha_beta': ecto(tcr), 'CD3': ecto(cd3), 'HLA_heavy_chain': ecto(mhc), 'beta2_microglobulin': ecto(b2m), 'peptide': ecto(pep)}, 'lowest_atom': r1(P[pr][:, 1].min()),
             'last_residue_of_the_HLA_heavy_chain': {'number': int(a['seq'][mhc & (a['name'] == 'CA')][-1]), 'height_above_the_mid_plane': r1(last(a, P, 'N')), 'above_the_face_of_the_T_cell_membrane': r1(last(a, P, 'N') - THICK / 2)},
             'highest_atom_above_the_face_of_the_T_cell_membrane': r1(P[pr][:, 1].max() - THICK / 2), 'receptor_top_above_the_face': r1(P[tcr][:, 1].max() - THICK / 2), 'CD3_top_above_the_face': r1(P[cd3][:, 1].max() - THICK / 2),
             'complex_tall_from_the_T_cell_face_to_the_last_HLA_residue': r1(last(a, P, 'N') - THICK / 2), 'size': size(P[with_sugars(a, pr)]), 'x': [r1(P[pr][:, 0].min()), r1(P[pr][:, 0].max())], 'z': [r1(P[pr][:, 2].min()), r1(P[pr][:, 2].max())],
             'outer_part_of_CD3_delta_touches_chains': pairs['D'], 'outer_part_of_CD3_gamma_touches_chains': pairs['G'], 'zeta_residues_seen': [int(a['seq'][chains(a, 'Z')].min()), int(a['seq'][chains(a, 'Z')].max())],
             'residues_below_the_inner_face': int((pr & (a['name'] == 'CA') & (P[:, 1] < -THICK / 2)).sum()), 'holes': holes(P, a['chain'], tcr | cd3), 'sugar_residues': int((np.isin(a['res'], SUGAR) & (a['name'] == 'C1')).sum()),
             'left_out': {'cholesterol_hemisuccinate_atoms': int((a['res'] == 'Y01').sum())}, 'last_residues_at': ends(a, P, 'N'), 'groove': g1})
out['tcr_tcr'] = surface(P[with_sugars(a, tcr)], 10500, spacing=0.14, sigma=0.18); out['tcr_cd3'] = surface(P[with_sugars(a, cd3)], 9500, spacing=0.14, sigma=0.18)
out['tcr_mhc1'] = surface(P[mhc], 5200, spacing=0.14, sigma=0.18); out['tcr_b2m'] = surface(P[b2m], 2200, spacing=0.14, sigma=0.18); out['tcr_peptide'] = pep_balls(P[pep])
lab['tcr_peptide'] = [r1(v) for v in P[pep].mean(0)]

# ================================================================ CD8 on HLA-A2: 1AKJ, stood as its HLA-A2 stands in 8ES8
b = load('1AKJ'); pb = prot(b); A, B = same(b, 'A', a8, 'N'); R, t, rms = fit(A, M8(B)); P0 = b['xyz'] @ R.T + t
cd8 = chains(b, 'D', 'E'); mhc = chains(b, 'A'); b2m = chains(b, 'B'); pep = chains(b, 'C')
clash = cKDTree(P8[chains(a8, 'A', 'B', 'D', 'E', 'F', 'G', 'Y', 'Z')]).query(P0[cd8])[0]
g2, gf2 = class1(b, 'A', 'C')
def gframe(gf, f):
    """The frame of a groove (see `groove`) carried into the frame of its group by the motion f."""
    o = f(gf[0][None])[0]; return [[r2(v) for v in o], [r2(v) for v in f((gf[0] + gf[1])[None])[0] - o], [r2(v) for v in f((gf[0] + gf[2])[None])[0] - o]]
up = upright(P0[pb], front=P0[pep]); P = up(P0)
tm = touching(b, mhc, cd8); tb = touching(b, b2m, cd8); bm, bc = buried(b, mhc | b2m, cd8)
dom = lambda m: {'alpha1 (1-90)': len([x for x in residues(b, m) if int(x[5:]) <= 90]), 'alpha2 (91-182)': len([x for x in residues(b, m) if 90 < int(x[5:]) <= 182]), 'alpha3 (183-276)': len([x for x in residues(b, m) if int(x[5:]) > 182])}
note('cd8', {'fit_of_its_HLA_heavy_chain_on_that_of_8ES8': {'rms_nm': r2(rms), 'alpha_carbons': len(A)}, 'residues_with_coordinates': {ch: int((chains(b, ch) & (b['name'] == 'CA')).sum()) for ch in 'ABCDE'},
             'CD8_size': size(turned(P[cd8])(P[cd8])), 'CD8_heights_above_the_mid_plane': [r1(P[cd8][:, 1].min()), r1(P[cd8][:, 1].max())], 'last_residues_of_CD8': {'number': int(b['seq'][chains(b, 'D') & (b['name'] == 'CA')][-1]), 'above_the_face_of_the_T_cell_membrane': [r1(last(b, P, ch) - THICK / 2) for ch in 'DE']},
             'last_residue_of_the_HLA_heavy_chain_height': r1(last(b, P, 'A')), 'highest_atom': r1(P[pb][:, 1].max()), 'lowest_atom': r1(P[pb][:, 1].min()),
             'HLA_residues_touching_CD8': residues(b, tm), 'HLA_residues_touching_CD8_by_domain': dom(tm), 'beta2_microglobulin_residues_touching_CD8': len(residues(b, tb)), 'CD8_residues_touching_by_chain': {ch: len(residues(b, touching(b, chains(b, ch), mhc | b2m))) for ch in 'DE'},
             'peptide_atoms_within_1nm_of_CD8': int(touching(b, pep, cd8, 1.0).sum()), 'surface_hidden_nm2': {'on_HLA_and_beta2m': r2(bm.sum()), 'on_CD8': r2(bc.sum())},
             'set_on_the_HLA_of_8ES8_its_nearest_atom_to_the_receptor_and_CD3_nm': r2(clash.min()), 'size': size(P[pb]), 'x': [r1(P[pb][:, 0].min()), r1(P[pb][:, 0].max())], 'z': [r1(P[pb][:, 2].min()), r1(P[pb][:, 2].max())], 'last_residues_at': ends(b, P, 'ADE'), 'groove': g2,
             'groove_frame_middle_axis_face': gframe(gf2, lambda q: up(q @ R.T + t))})
out['cd8_cd8'] = surface(P[cd8], 4600, spacing=0.14, sigma=0.18); out['cd8_mhc1'] = surface(P[mhc], 5200, spacing=0.14, sigma=0.18); out['cd8_b2m'] = surface(P[b2m], 2200, spacing=0.14, sigma=0.18); out['cd8_peptide'] = pep_balls(P[pep])
lab['cd8_peptide'] = [r1(v) for v in P[pep].mean(0)]

# ================================================================ the receptor on HLA-DR4 with CD4: 3T0E, stood as its receptor's constant domains stand in 8ES8
b = load('3T0E'); pb = prot(b)
A1, B1 = same(b, 'C', a8, 'A', 'PNIQNP', 'PNIQNP'); A2, B2 = same(b, 'D', a8, 'B', 'EDLKNVFPP', 'EDLNKVFPP'); R, t, rms = fit(np.vstack([A1, A2]), M8(np.vstack([B1, B2]))); P0 = b['xyz'] @ R.T + t
pep = spell(b, 'B', 'FSWGAEGQRPGFG'); linker = spell(b, 'B', 'SGG') & (b['idx'] < 20); beta = chains(b, 'B') & ~pep & ~linker; alpha_ = chains(b, 'A'); tcr = chains(b, 'C', 'D'); cd4 = chains(b, 'E')
va = chains(b, 'C') & (b['idx'] < letters(b, 'C')[0].index('PNIQNP')); vb = chains(b, 'D') & (b['idx'] < letters(b, 'D')[0].index('EDLKNVFPP'))
g3, gf3 = class2(b, 'A', 'B', pep, tcr, va, vb, shift=29)                    # this entry numbers the beta chain 29 above the usual numbers (its first residues are the peptide and the linker)
up = upright(P0[pb & ~linker], left=P0[cd4]); P = up(P0)
ta = touching(b, alpha_, cd4); tb = touching(b, beta, cd4); bm, bc = buried(b, alpha_ | beta, cd4); c4 = touching(b, cd4, alpha_ | beta)
ax4 = P[cd4 & (b['idx'] > 270)].mean(0) - P[cd4 & (b['idx'] < 95)].mean(0); axt = P[tcr & ~(va | vb)].mean(0) - P[va | vb].mean(0); tilt = lambda v: r1(np.degrees(np.arccos(abs(v[1]) / np.linalg.norm(v))))
host = cKDTree(P8[chains(a8, 'D', 'E', 'F', 'G', 'Y', 'Z')]).query(P0[cd4])[0]
note('cd4', {'fit_of_its_receptor_constant_domains_on_those_of_8ES8': {'rms_nm': r2(rms), 'alpha_carbons': len(A1) + len(A2)}, 'residues_with_coordinates': {'DR alpha (A)': int((alpha_ & (b['name'] == 'CA')).sum()), 'DR beta (B)': int((beta & (b['name'] == 'CA')).sum()), 'peptide (B 1-13)': int((pep & (b['name'] == 'CA')).sum()), 'linker seen, left out': int((linker & (b['name'] == 'CA')).sum()), 'receptor alpha (C)': int((chains(b, 'C') & (b['name'] == 'CA')).sum()), 'receptor beta (D)': int((chains(b, 'D') & (b['name'] == 'CA')).sum()), 'CD4 (E)': int((cd4 & (b['name'] == 'CA')).sum())},
             'last_residues_height_above_the_mid_plane': {'DR alpha': r1(last(b, P, 'A')), 'DR beta': r1(last(b, P, 'B')), 'receptor alpha': r1(last(b, P, 'C')), 'receptor beta': r1(last(b, P, 'D')), 'CD4': r1(last(b, P, 'E'))},
             'CD4_last_residue_above_the_face_of_the_T_cell_membrane': r1(last(b, P, 'E') - THICK / 2), 'CD4_lowest_atom_above_the_face': r1(P[cd4][:, 1].min() - THICK / 2), 'highest_atom': r1(P[pb][:, 1].max()), 'lowest_atom': r1(P[pb][:, 1].min()),
             'CD4_long_nm': r1(np.ptp(turned(P[cd4])(P[cd4])[:, 0])), 'CD4_size': size(turned(P[cd4])(P[cd4])), 'CD4_tilt_from_upright_deg': tilt(ax4), 'receptor_tilt_from_upright_deg': tilt(axt), 'CD4_to_the_membrane_deg': r1(90 - tilt(ax4)), 'receptor_to_the_membrane_deg': r1(90 - tilt(axt)),
             'CD4_foot_from_the_receptor_foot_nm': r1(np.linalg.norm((P[cd4 & (b['name'] == 'CA')][-1] - (P[chains(b, 'C') & (b['name'] == 'CA')][-1] + P[chains(b, 'D') & (b['name'] == 'CA')][-1]) / 2)[[0, 2]])),
             'CD4_nearest_atom_to_the_receptor_nm': r2(cKDTree(P[tcr]).query(P[cd4])[0].min()), 'set_beside_the_receptor_of_8ES8_CD4_nearest_atom_to_its_CD3_nm': r2(host.min()),
             'DR_residues_touching_CD4': {'alpha': residues(b, ta), 'beta': residues(b, tb)}, 'CD4_residues_touching': residues(b, c4), 'CD4_residues_touching_are_all_in_its_first_domain': bool((b['idx'][c4] < 100).all()), 'surface_hidden_nm2': {'on_DR': r2(bm.sum()), 'on_CD4': r2(bc.sum())},
             'peptide_atoms_within_1nm_of_CD4': int(touching(b, pep, cd4, 1.0).sum()), 'size': size(P[pb]), 'x': [r1(P[pb][:, 0].min()), r1(P[pb][:, 0].max())], 'z': [r1(P[pb][:, 2].min()), r1(P[pb][:, 2].max())], 'CD4_x': [r1(P[cd4][:, 0].min()), r1(P[cd4][:, 0].max())], 'last_residues_at': ends(b, P, 'ABCDE'), 'groove': g3,
             'groove_frame_middle_axis_face': gframe(gf3, lambda q: up(q @ R.T + t))})
out['cd4_cd4'] = surface(P[cd4], 7200, spacing=0.14, sigma=0.18); out['cd4_tcr'] = surface(P[tcr], 8200, spacing=0.14, sigma=0.18)
out['cd4_mhc2a'] = surface(P[alpha_], 3700, spacing=0.14, sigma=0.18); out['cd4_mhc2b'] = surface(P[beta], 3700, spacing=0.14, sigma=0.18); out['cd4_peptide'] = pep_balls(P[pep])
lab['cd4_peptide'] = [r1(v) for v in P[pep].mean(0)]

# ================================================================ checks on entries that are not drawn
checks = {}
if os.path.exists(os.path.join(work, '7PHR.cif')):
    b = load('7PHR'); rec = chains(b, 'A', 'B', 'C', 'D', 'E', 'e', 'Z', 'z'); lig = chains(b, 'H', 'L', 'P'); n7, c7, f7 = membrane(b, rec, lig, entry='7PHR'); h7 = b['xyz'] @ n7 - c7
    g7, _ = class1(b, 'H', 'P', chains(b, 'A', 'B'), chains(b, 'A') & (b['idx'] < letters(b, 'A')[0].index('PNIQNP')), chains(b, 'B') & (b['idx'] < letters(b, 'B')[0].index('EDLNKVFPP')))
    checks['7PHR'] = {**f7, 'last_residue_of_the_HLA_heavy_chain_above_the_face_of_the_T_cell_membrane': r1(h7[chains(b, 'H') & (b['name'] == 'CA')][-1] - THICK / 2), 'receptor_top_above_the_face': r1(h7[chains(b, 'A', 'B')].max() - THICK / 2),
                      'surface_hidden_nm2_ours': g7['receptor']['surface_hidden_nm2']['both'], 'surface_hidden_published_nm2': 21.54, 'docking_angle_deg': g7['receptor']['docking_angle_deg'], 'peptide_residues_touched': g7['receptor']['peptide_residues_touched_count'], 'peptide': g7['peptide']}
if os.path.exists(os.path.join(work, '1AO7.cif')):
    b = load('1AO7'); g, _ = class1(b, 'A', 'C', chains(b, 'D', 'E'), chains(b, 'D'), chains(b, 'E') & (b['idx'] < letters(b, 'E')[0].index('EDLKNVFPP')))
    checks['1AO7'] = {'docking_angle_deg': g['receptor']['docking_angle_deg'], 'peptide_residues_touched': g['receptor']['peptide_residues_touched_count'], 'surface_hidden_nm2': g['receptor']['surface_hidden_nm2'], 'peptide': g['peptide'], 'between_the_walls_nm': g['between_the_walls_nm'], 'walls_long_nm': g['walls_long_nm']}
if os.path.exists(os.path.join(work, '1FYT.cif')):
    b = load('1FYT'); g, _ = class2(b, 'A', 'B', chains(b, 'C'), chains(b, 'D', 'E'), chains(b, 'D') & (b['idx'] < letters(b, 'D')[0].index('PNIQNP')), chains(b, 'E') & (b['idx'] < letters(b, 'E')[0].index('EDLNKVFPP')))
    checks['1FYT'] = {'docking_angle_deg': g['receptor']['docking_angle_deg'], 'peptide_residues_touched': g['receptor']['peptide_residues_touched_count'], 'surface_hidden_nm2': g['receptor']['surface_hidden_nm2'], 'peptide': g['peptide'], 'between_the_walls_nm': g['between_the_walls_nm'], 'walls_long_nm': g['walls_long_nm']}
print('checks', json.dumps(checks))
meas['labels'] = lab

ENTRIES = {
 '1HZH': {'what': 'whole human antibody IgG1 b12 (kappa light chains), which neutralises HIV-1: heavy chains H and K, light chains L and M, and the sugar chain on Asn297 of each heavy chain (entities 3 and 4)', 'species': 'Homo sapiens (all four chains, by the record; made in hamster (CHO) cells)', 'method': 'X-ray, 2.7 A',
          'citation': 'Saphire EO, Parren PWHI, Pantophlet R, et al. (2001) Crystal structure of a neutralizing human IgG against HIV-1: a template for vaccine design. Science 293:1155. doi:10.1126/science.1061692', 'left_out': 'nothing; residues without coordinates (see measured_nm.igg) are missing from the surfaces', 'drawn': True},
 '2NY7': {'what': 'core of the envelope protein gp120 of HIV-1 (chain G; the record calls it CORE and lists nine residues changed: M95W, W96C, I109C, T257S, V275C, S334A, S375W, Q428C, A433M; the chain has no residues 121-203 and 300-328, the variable loops V1/V2 and V3, and none with coordinates at 402-409; 13 sugar residues; the paper says it was stabilised in the shape that binds CD4) held by the arm (Fab) of antibody b12 (H, L)', 'species': 'Human immunodeficiency virus 1 (gp120, made in human cells); Homo sapiens (Fab b12, made in hamster cells)', 'method': 'X-ray, 2.3 A',
          'citation': 'Zhou T, Xu L, Dey B, et al. (2007) Structural definition of a conserved neutralization epitope on HIV-1 gp120. Nature 445:732. doi:10.1038/nature05580', 'left_out': 'its Fab (chains H, L: used only to set gp120 on the arm of 1HZH)', 'drawn': True},
 '8ES8': {'what': 'T cell receptor PN45545 (alpha A, beta B) with CD3 delta (D), epsilon (E, F), gamma (G) and zeta (Y, Z), whole chains, holding HLA-A*02:01 (N), beta-2 microglobulin (M) and the peptide GVYDGREHTV, residues 230-239 of MAGE-A4 (P)', 'species': 'Homo sapiens (every chain; the receptor was raised in mice that carry human T cell receptor genes, immunised with the peptide; receptor and CD3 made in human HEK293 cells, HLA-A2 and beta-2 microglobulin in E. coli)', 'method': 'cryo-EM, 2.65 A, in the detergent glyco-diosgenin',
          'citation': 'Saotome K, Dudgeon D, Colotti K, et al. (2023) Structural analysis of cancer-relevant TCR-CD3 and peptide-MHC complexes by cryoEM. Nat Commun 14:2401. doi:10.1038/s41467-023-37532-7', 'left_out': 'one cholesterol hemisuccinate (from the detergent mixture)', 'drawn': True},
 '1AKJ': {'what': 'CD8 alpha-alpha, the outer domain of each chain (D, E; residues 1-120 made) on HLA-A*02:01 (A) with beta-2 microglobulin (B) and the peptide ILKEPVHGV, residues 309-317 of the reverse transcriptase of HIV-1 (C)', 'species': 'Homo sapiens (A, B, D, E; all made in E. coli); Human immunodeficiency virus (C)', 'method': 'X-ray, 2.65 A',
          'citation': 'Gao GF, Tormo J, Gerth UC, et al. (1997) Crystal structure of the complex between human CD8alpha(alpha) and HLA-A2. Nature 387:630. doi:10.1038/42523', 'left_out': 'nothing', 'drawn': True},
 '3T0E': {'what': 'T cell receptor MS2-3C8 (alpha C, beta D; outer domains) on HLA-DR4 (DR alpha A; DRB1*04:01 beta B) holding FSWGAEGQRPGFG, residues 114-126 of myelin basic protein (made as the start of chain B, joined to the beta chain by a linker), with CD4, all four outer domains (E; two residues changed, Q40Y and T45W)', 'species': 'Homo sapiens (every chain, the peptide included; receptor and HLA-DR4 made in E. coli, CD4 in insect cells)', 'method': 'X-ray, 4.0 A',
          'citation': 'Yin Y, Wang XX, Mariuzza RA (2012) Crystal structure of a complete ternary complex of T-cell receptor, peptide-MHC, and CD4. Proc Natl Acad Sci USA 109:5405. doi:10.1073/pnas.1118801109', 'left_out': 'the three residues of the linker that have coordinates (B 14-16)', 'drawn': True},
 '7PHR': {'what': 'T cell receptor GPa3b17 (affinity-matured) with CD3 on HLA-A*02:01 with a gp100 peptide', 'species': 'Homo sapiens', 'method': 'cryo-EM, 3.08 A', 'citation': 'Susac L, Vuong MT, Thomas C, et al. (2022) Structure of a fully assembled tumor-specific T cell receptor ligated by pMHC. Cell 185:3201. doi:10.1016/j.cell.2022.07.010', 'drawn': False},
 '1AO7': {'what': 'T cell receptor A6 on HLA-A*02:01 with the Tax peptide of HTLV-1', 'species': 'Homo sapiens; Human T-lymphotropic virus 1 (peptide)', 'method': 'X-ray, 2.6 A', 'citation': 'Garboczi DN, Ghosh P, Utz U, et al. (1996) Structure of the complex between human T-cell receptor, viral peptide and HLA-A2. Nature 384:134. doi:10.1038/384134a0', 'drawn': False},
 '1FYT': {'what': 'T cell receptor HA1.7 on HLA-DR1 with a peptide of influenza haemagglutinin', 'species': 'Homo sapiens; influenza A virus (peptide)', 'method': 'X-ray, 2.6 A', 'citation': 'Hennecke J, Carfi A, Wiley DC (2000) Structure of a covalently stabilized complex of a human alphabeta T-cell receptor, influenza HA peptide and MHC class II molecule, HLA-DR1. EMBO J 19:5611. doi:10.1093/emboj/19.21.5611', 'drawn': False},
}
DONE = {
 'igg_heavy': '1HZH chains H, K without their hypervariable loops and hinge: surface', 'igg_light': '1HZH chains L, M without their hypervariable loops: surface', 'igg_cdr': '1HZH, the six hypervariable loops (Kabat) of each arm: surface',
 'igg_hinge': '1HZH, hinge residues EPKSCDKTHTCPPCP of H and the twelve of them seen in K: surface', 'igg_sugar': '1HZH, the two sugar chains: surface', 'igg_antigen': '2NY7 chain G with its sugars, moved as a rigid body on to an arm of 1HZH: surface',
 'tcr_tcr': '8ES8 chains A, B with their sugars: surface', 'tcr_cd3': '8ES8 chains D, E, F, G, Y, Z with their sugars: surface', 'tcr_mhc1': '8ES8 chain N: surface', 'tcr_b2m': '8ES8 chain M: surface', 'tcr_peptide': f'8ES8 chain P: a ball of {BALL} nm radius on every atom',
 'cd8_cd8': '1AKJ chains D, E: surface', 'cd8_mhc1': '1AKJ chain A: surface', 'cd8_b2m': '1AKJ chain B: surface', 'cd8_peptide': f'1AKJ chain C: a ball of {BALL} nm radius on every atom',
 'cd4_cd4': '3T0E chain E: surface', 'cd4_tcr': '3T0E chains C, D: surface', 'cd4_mhc2a': '3T0E chain A: surface', 'cd4_mhc2b': '3T0E chain B from residue 31: surface', 'cd4_peptide': f'3T0E chain B residues 1-13: a ball of {BALL} nm radius on every atom',
}
save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-immunemol.glb'), out)
json.dump({'licence': 'CC0 1.0: "Data files contained in the PDB archive are available under the CC0 1.0 Universal (CC0 1.0) Public Domain Dedication" (https://www.wwpdb.org/about/usage-policies, read 2026-12-10)', 'download': 'https://files.rcsb.org/download/<ID>.cif',
           'verified': 'entry records https://data.rcsb.org/rest/v1/core/entry/<ID> (title, method, resolution, citation) and the species, host and mutations of every chain at https://data.rcsb.org/rest/v1/core/polymer_entity/<ID>/<n>, read 2026-12-10',
           'surface': 'a Gaussian of width 0.18 nm on every atom but hydrogen, cut where the density of one lone atom would have fallen to 0.45 of its peak, on a grid of 0.10 or 0.14 nm, then thinned to the number of triangles listed (common.py)',
           'frames': 'see the top of immunemol.py: every structure is moved as a rigid body, none is reshaped', 'entries': ENTRIES, 'meshes': DONE, 'triangles': {k: int(len(v[1])) for k, v in out.items()}, 'triangles_in_all': int(sum(len(v[1]) for v in out.values())),
           'not_in_the_structures': {'what': 'residues outside the cell that follow the last residue with coordinates, before the membrane-spanning stretch, by the topology in UniProt (https://rest.uniprot.org/uniprotkb/<ID>.txt, read 2026-12-10); numbers are of the mature chain',
                                     'HLA-A heavy chain (P04439)': 'seen to 275; outside the cell to 284: 9 missing', 'HLA-DR alpha (P01903)': 'seen to 181; outside to 191: 10 missing', 'HLA-DRB1 beta (P01911)': 'seen to 189 (218 in the numbering of 3T0E); outside to 198: 9 missing',
                                     'CD8 alpha (P01732)': 'seen to 114; outside to 161: 47 missing (the stalk)', 'CD4 (P01730)': 'seen to 365; outside to 371: 6 missing',
                                     'tails in the cytosol': 'T cell receptor alpha 2 residues, beta 6 (P01848, P01850); ITAM motifs: CD3 zeta 3, epsilon 1, delta 1, gamma 1 (P20963, P07766, P04234, P09693), so 10 on the six CD3 chains'},
           'measured_nm': meas, 'checks_on_entries_not_drawn': checks, 'peak_memory_MB': round(lowmem.peak_mb())}, open(os.path.join(HERE, 'immunemol.json'), 'w'), indent=1)
print('peak memory MB', round(lowmem.peak_mb()))
