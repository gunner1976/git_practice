"""The molecules of a chemical synapse from real structures (Protein Data Bank, CC0), for the scene of that name.

    python3 synapsemol.py <work dir> [<dir of OPM files>]
        work dir holds 7MIY.cif, 3HD7.cif, 5W5C.cif, 5I6X.cif, 9BRA.cif, 8SBE.cif, 4EY7.cif, 3KG2.cif, 9GU3.cif, 6HUO.cif,
        7T8X.cif (https://files.rcsb.org/download/<ID>.cif) and 3SOA-assembly1.cif (the whole ring of twelve), and holds
        or receives the dictionary records of the transmitters (as small.py)
        writes ../../web/public/assets/micro-synapsemol.glb and synapsemol.json (what was used, dropped and measured)

  7MIY  human N-type calcium channel Cav2.2 (alpha-1B, beta-3, alpha-2/delta-1); cryo-EM, 3.1 Å (Gao et al. 2021, Nature)
  3HD7  rat neuronal SNARE complex with its two membrane anchors: synaptobrevin-2, syntaxin-1A, SNAP-25; X-ray, 3.4 Å
        (Stein et al. 2009, Nature). The first of the two complexes in the crystal is used
  5W5C  rat synaptotagmin-1 (its two C2 domains) on a SNARE complex with complexin-1; X-ray, 1.85 Å (Zhou et al. 2017,
        Nature). Only synaptotagmin is drawn, set on 3HD7 by fitting the SNARE helices the two structures share
  5I6X  human serotonin transporter with paroxetine; X-ray, 3.14 Å (Coleman, Green and Gouaux 2016, Nature). The two
        chains of the mouse antibody fragment used to crystallize it are left out
  9BRA  V-ATPase with synaptophysin, in synaptic vesicles isolated from mouse brain; cryo-EM, 4.3 Å (Wang et al. 2024, Nature)
  8SBE  rat vesicular glutamate transporter 2; cryo-EM, 3.8 Å (Li et al. 2020, Science)
  4EY7  human acetylcholinesterase with donepezil, two subunits; X-ray, 2.35 Å (Cheung et al. 2012, J Med Chem)
  3KG2  rat AMPA receptor GluA2, four subunits, closed, with a blocker; X-ray, 3.6 Å (Sobolevsky, Rosconi and Gouaux 2009, Nature)
  9GU3  human adult muscle acetylcholine receptor with acetylcholine; cryo-EM, 2.64 Å (Li et al. 2025, Cell Rep). The four
        chains of the two rat antibody fragments are left out
  6HUO  human GABA-A receptor (alpha-1, beta-3, gamma-2) with GABA and alprazolam; cryo-EM, 3.26 Å (Masiulis et al.
        2019, Nature). The llama antibody chain is left out
  7T8X  human muscarinic M2 receptor with acetylcholine, on its G protein (Go; all human); cryo-EM, 3.21 Å (Xu et al.
        2023, Nat Commun). The mouse antibody fragment is left out
  3SOA  human CaMKII (alpha), the whole enzyme of twelve subunits, switched off; X-ray, 3.55 Å (Chao et al. 2011, Cell)
  transmitters: GLU, ABU, GLY, ACH, LDP, LNR, SRO of the wwPDB Chemical Component Dictionary

Every membrane protein is moved as a rigid body, never reshaped, into a frame of its own: y perpendicular to the
membrane with the side away from the cytosol (the cleft, or the inside of the vesicle) up, the mid-plane of the
membrane at y = 0, and the middle of the part that crosses the membrane on the y axis. How the membrane is found:
  1. its membrane-spanning helices are picked out of the coordinates: in every unbroken alpha helix the stretch of 19
     residues that is richest in oily and poorest in charged residues, kept if it scores 8 or more;
  2. two estimates of the direction across the membrane are made: the direction the membrane helices are gathered about
     (as in membrane.py), and, within 20 degrees of that, the direction of the 3 nm slab that holds the most oily and the
     fewest charged residues of the protein's surface;
  3. the estimate that puts the middles of the membrane helices closest to one plane is kept, and the mid-plane is where
     that 3 nm slab lies along it.
If a second directory is given, each frame is compared with the same entry in the Orientations of Proteins in Membranes
database (opm.phar.lsa.umich.edu; <id>.pdb): a check only, nothing is taken from it.
For the proton pump only the chains of its membrane half are used to find the membrane; for the M2 receptor only the
receptor. Which way each is turned about that direction is a choice (its widest side faces the viewer).
Lipids, detergent, ions, water and crystallization chemicals are left out; sugar chains are kept. Lengths are nanometres.
"""
import json, os, sys
import numpy as np
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from common import read_cif, surface, balls, join, save   # noqa: E402
from small import molecule, meshes                        # noqa: E402

work = sys.argv[1]; opm_dir = sys.argv[2] if len(sys.argv) > 2 else None
OILY = {'LEU': 1, 'ILE': 1, 'VAL': 1, 'PHE': 1, 'MET': 1, 'TRP': 1, 'ALA': 1, 'ASP': -2, 'GLU': -2, 'LYS': -2, 'ARG': -2}
SUGAR = ['NAG', 'BMA', 'MAN', 'FUC', 'GAL', 'SIA']
SLAB = 3.0                                             # the oily thickness looked for


def load(i, drop=()):
    a = read_cif(os.path.join(work, i + '.cif')); keep = (a['el'] != 'H') & (a['res'] != 'HOH') & ~np.isin(a['chain'], list(drop))
    return {k: v[keep] for k, v in a.items()}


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


def frame(a, sel, away, wide=None, entry=None):
    """The rigid motion that sets a membrane protein in its membrane (see the top of the file), and what was found.
    `away`: atoms known to lie on the side away from the cytosol, or (with a minus sign in `wide`) see the calls."""
    tm = tm_helices(a, sel); mid = np.array([t[3] for t in tm]); d = np.array([t[4] for t in tm])
    ca, seq, res, ch = alpha(a, sel); w = np.array([OILY.get(r, 0) for r in res], float); ws = w * exposed(a, sel)
    n1 = np.linalg.eigh((d[:, :, None] * d[:, None, :]).sum(0))[1][:, -1]                       # the direction the helices are gathered about
    best = (-1e9, n1)
    for n in cone(n1, 20):
        s = slab(ca @ n, ws)[1]
        if s > best[0]: best = (s, n)
    n2 = best[1]; spread = lambda n: float(np.std(mid @ n)) if len(mid) > 2 else 0.0
    n = n1 if spread(n1) <= spread(n2) else n2; c = slab(ca @ n, w)[0]
    side = a['xyz'][away].mean(0) @ n - c
    if side < 0: n, c = -n, -c
    kept = (a['group'] == 'ATOM') & np.isin(a['chain'], sorted(set(a['chain'][sel])))
    P = a['xyz'][kept]; inside = np.abs(P @ n - c) < 1.6; o = P[inside].mean(0); o = o - n * (o @ n)
    flat = a['xyz'][wide if wide is not None else sel]; flat = flat - np.outer(flat @ n, n); _, _, vt = np.linalg.svd(flat - flat.mean(0), full_matrices=False)
    x = vt[0] - n * (vt[0] @ n); x /= np.linalg.norm(x)
    if ((flat - o) @ x).max() < -((flat - o) @ x).min(): x = -x
    z = np.cross(x, n); R = np.stack([x, n, z])
    def f(p):
        q = (np.asarray(p) - o) @ R.T; q[:, 1] -= c; return q
    found = {'membrane_helices_found': len(tm), 'direction_kept': 'helix axis' if n is n1 or np.allclose(np.abs(n @ n1), 1) else 'oily slab',
             'the_two_directions_apart_deg': round(float(np.degrees(np.arccos(min(1.0, abs(n1 @ n2))))), 1),
             'helix_middles_from_one_plane_nm': round(spread(n), 2)}
    if opm_dir and entry and os.path.exists(os.path.join(opm_dir, entry.lower() + '.pdb')): found['against_OPM'] = against_opm(a, entry, n, c)
    return f, found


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
    return {'angle_deg': round(float(np.degrees(np.arccos(min(1.0, abs(n @ nz))))), 1), 'mid_plane_apart_nm': round(float(np.mean((A[crossing] @ n - c) * s - B[crossing][:, 2])), 2), 'alpha_carbons_matched': len(idx)}


def fit(A, B):
    """The rotation and shift that carry A on to B, and how well."""
    ca, cb = A.mean(0), B.mean(0); U, S, Vt = np.linalg.svd((A - ca).T @ (B - cb)); d = np.sign(np.linalg.det(Vt.T @ U.T)); R = Vt.T @ np.diag([1, 1, d]) @ U.T
    return R, cb - R @ ca, float(np.sqrt((((A @ R.T + (cb - R @ ca)) - B) ** 2).sum(1).mean()))


def reach(P):
    """How far it reaches to each side of the mid-plane, how wide it is, and the hole it needs in the membrane: the
    half-widths along x and z of the ellipse that covers 97 in 100 of its atoms within 1.6 nm of the mid-plane."""
    r = lambda q: round(float(np.percentile(np.linalg.norm(q[:, [0, 2]], axis=1), 97)), 1) if len(q) else 0.0
    q = P[np.abs(P[:, 1]) < 1.6][:, [0, 2]]; sd = q.std(0); k = np.percentile(np.linalg.norm(q / sd, axis=1), 97)
    return {'top': round(float(P[:, 1].max()), 1), 'bottom': round(float(P[:, 1].min()), 1), 'height': round(float(P[:, 1].max() - P[:, 1].min()), 1),
            'across_x': round(float(P[:, 0].max() - P[:, 0].min()), 1), 'across_z': round(float(P[:, 2].max() - P[:, 2].min()), 1), 'x': [round(float(P[:, 0].min()), 1), round(float(P[:, 0].max()), 1)], 'z': [round(float(P[:, 2].min()), 1), round(float(P[:, 2].max()), 1)],
            'r_top': r(P[P[:, 1] > 2]), 'r_bottom': r(P[P[:, 1] < -2]), 'hole': [round(float(k * sd[0]), 2), round(float(k * sd[1]), 2)], 'hole_middle': [round(float(v), 2) for v in q.mean(0)]}


def pore(P, lo=-1.5, hi=1.5):
    """The narrowest point of a pore that runs along the y axis: the least distance from the axis to the middle of an atom, between two heights."""
    best = (9.0, 0.0)
    for y in np.arange(lo, hi, 0.1):
        q = P[np.abs(P[:, 1] - y) < 0.15]
        if len(q): best = min(best, (float(np.linalg.norm(q[:, [0, 2]], axis=1).min()), float(y)))
    return {'narrowest_to_atom_centres_nm': round(best[0], 2), 'at_height_nm': round(best[1], 1)}


def turned(P):
    """Centred, longest direction along x and thinnest toward the viewer (z)."""
    c = P.mean(0); _, _, vt = np.linalg.svd(P[::max(1, len(P) // 20000)] - c, full_matrices=False); R = np.stack([vt[0], vt[1], np.cross(vt[0], vt[1])]); return lambda p: (np.asarray(p) - c) @ R.T


def size(P): return [round(float(v), 1) for v in P.max(0) - P.min(0)]


out, meas = {}, {}
prot = lambda a: a['group'] == 'ATOM'
body = lambda a: prot(a) | np.isin(a['res'], SUGAR)                # the protein with its sugar chains
note = lambda k, v: (meas.setdefault(k, {}).update(v), print(k, json.dumps(v)))

# ---- presynaptic membrane: calcium channel
a = load('7MIY'); f, found = frame(a, prot(a) & (a['chain'] == 'A'), a['chain'] == 'D', wide=prot(a), entry='7MIY'); P = f(a['xyz'])
out['cav'] = surface(P[body(a)], 14000, spacing=0.2, sigma=0.2)
note('cav', {**reach(P[body(a)]), **found, 'chains': {'A': int((prot(a) & (a['chain'] == 'A') & (a['name'] == 'CA')).sum()), 'C': int((prot(a) & (a['chain'] == 'C') & (a['name'] == 'CA')).sum()), 'D': int((prot(a) & (a['chain'] == 'D') & (a['name'] == 'CA')).sum())},
             'alpha2delta_reaches': round(float(P[prot(a) & (a['chain'] == 'D')][:, 1].max()), 1), 'beta_reaches': round(float(P[prot(a) & (a['chain'] == 'C')][:, 1].min()), 1),
             'lipids_of_the_entry_heights': {r: [round(float(v), 1) for v in np.percentile(P[a['res'] == r][:, 1], [5, 50, 95])] for r in ('CLR', '3PE', 'PT5')}, 'sugar_atoms': int(np.isin(a['res'], SUGAR).sum())})
# ---- SNARE complex (first of the two in the crystal), and synaptotagmin set on it from 5W5C
a = load('3HD7', drop=('E', 'F', 'G', 'H')); b = load('5W5C')
keyed = lambda s, m: {(c, int(q)): p for c, q, p in zip(s['chain'][m], s['seq'][m], s['xyz'][m])}
ka = keyed(a, prot(a) & (a['name'] == 'CA')); kb = keyed(b, prot(b) & (b['name'] == 'CA') & np.isin(b['chain'], ['A', 'B', 'C', 'D'])); both = sorted(set(ka) & set(kb))
R, t, rms = fit(np.array([kb[k] for k in both]), np.array([ka[k] for k in both])); syt = prot(b) & (b['chain'] == 'F'); S = b['xyz'][syt] @ R.T + t
a2 = {k: np.concatenate([v, b[k][syt]]) if k != 'xyz' else np.vstack([v, S]) for k, v in a.items()}; a2['chain'] = np.concatenate([a['chain'], np.full(int(syt.sum()), 'Y')])
is_syt = a2['chain'] == 'Y'; f, found = frame(a2, prot(a2) & ~is_syt, prot(a2) & (a2['chain'] == 'B') & (a2['seq'] >= 284), wide=is_syt, entry='3HD7'); P = f(a2['xyz'])   # the far end of syntaxin's anchor is outside the cell: the bundle hangs on the cytosol side
bundle = prot(a2) & ~is_syt; out['snare'] = surface(P[bundle], 3500, spacing=0.12, sigma=0.18); out['syt'] = surface(P[is_syt], 4500, spacing=0.12, sigma=0.18)
tree = cKDTree(P[bundle]); near = tree.query(P[is_syt])[0]
note('snare', {**reach(P[bundle]), **found, 'rod_length': round(float(P[bundle][:, 1].max() - P[bundle][:, 1].min()), 1), 'bundle_across': round(float(2 * np.percentile(np.linalg.norm(P[bundle & (P[:, 1] < -4)][:, [0, 2]], axis=1), 97)), 1),
               'anchor_residues': {'syntaxin-1A (B)': [int(a['seq'][prot(a) & (a['chain'] == 'B')].min()), int(a['seq'][prot(a) & (a['chain'] == 'B')].max())], 'synaptobrevin-2 (A)': [int(a['seq'][prot(a) & (a['chain'] == 'A')].min()), int(a['seq'][prot(a) & (a['chain'] == 'A')].max())]}})
note('syt', {'size': size(turned(P[is_syt])(P[is_syt])), 'fit_rms_nm': round(rms, 3), 'alpha_carbons_fitted': len(both), 'residues': [int(b['seq'][syt].min()), int(b['seq'][syt].max())], 'height_above_mid_plane': [round(float(-P[is_syt][:, 1].min()), 1), round(float(-P[is_syt][:, 1].max()), 1)],
             'x': [round(float(P[is_syt][:, 0].min()), 1), round(float(P[is_syt][:, 0].max()), 1)], 'atoms_within_0.3nm_of_the_SNARE_bundle': int((near < 0.3).sum()), 'atoms_within_0.2nm': int((near < 0.2).sum()), 'left_out_of_5W5C': 'its SNARE chains A-D (those of 3HD7 are drawn) and complexin-1 (chain E)'})
# ---- serotonin transporter with paroxetine (antibody chains B, C left out)
a = load('5I6X', drop=('B', 'C')); f, found = frame(a, prot(a), a['res'] == 'NAG', entry='5I6X'); P = f(a['xyz']); drug = a['res'] == '8PR'
out['sert'] = surface(P[body(a)], 5000, spacing=0.14, sigma=0.18); out['sert_drug'] = balls(P[drug], 0.17, 0)
note('sert', {**reach(P[body(a)]), **found, 'paroxetine_atoms': int(drug.sum()), 'paroxetine_height': round(float(P[drug][:, 1].mean()), 1), 'cholesterol_of_the_entry_height': round(float(P[a['res'] == 'CLR'][:, 1].mean()), 1), 'residues': int((prot(a) & (a['name'] == 'CA')).sum())})
# ---- vesicle: proton pump with synaptophysin. The membrane is found from the chains of its membrane half alone
a = load('9BRA'); v1 = prot(a) & np.isin(a['chain'], ['0', '1', '2', '3', '4', '5']); vo = prot(a) & np.isin(a['chain'], list('abefghijklmnopcs'))
f, found = frame(a, vo, v1, wide=prot(a), entry='9BRA'); P = f(a['xyz']) * np.array([1, -1, -1.0])   # `away` was the head, which is in the cytosol: turned over
out['vatp'] = surface(P[body(a)], 20000, spacing=0.3, sigma=0.26); syp = prot(a) & (a['chain'] == 's'); ring = prot(a) & np.isin(a['chain'], list('ghijklmno'))
ring_helices = np.array([t[4] for t in tm_helices(a, ring)]); ring_axis = np.linalg.eigh((ring_helices[:, :, None] * ring_helices[:, None, :]).sum(0))[1][:, -1]; head = P[v1]
note('vatp', {**reach(P[body(a)]), **found, 'chains': len(set(a['chain'][prot(a)])), 'residues': int((prot(a) & (a['name'] == 'CA')).sum()), 'head_across': round(float(2 * np.percentile(np.linalg.norm((head - head.mean(0))[:, [0, 2]], axis=1), 97)), 1),
              'ring_axis_from_the_membrane_normal_deg': round(float(np.degrees(np.arccos(min(1.0, abs((f(ring_axis[None] + a['xyz'][:1]) - f(a['xyz'][:1]))[0, 1]))))), 1), 'head_middle_x_z': [round(float(v), 1) for v in head[:, [0, 2]].mean(0)], 'ring_middle_x_z': [round(float(v), 1) for v in P[ring][:, [0, 2]].mean(0)], 'ring_of_c_subunits': len(set(a['chain'][ring])), 'ring_across': round(float(2 * np.percentile(np.linalg.norm((P[ring] - P[ring].mean(0))[:, [0, 2]], axis=1), 97)), 1),
              'synaptophysin_residues': int((syp & (a['name'] == 'CA')).sum()), 'synaptophysin_heights': [round(float(P[syp][:, 1].min()), 1), round(float(P[syp][:, 1].max()), 1)]})
# ---- vesicle: glutamate transporter (the loop between its first two helices is inside the vesicle)
a = load('8SBE'); f, found = frame(a, prot(a), prot(a) & (a['seq'] >= 100) & (a['seq'] <= 120), entry='8SBE'); P = f(a['xyz'])
out['vglut'] = surface(P[body(a)], 4000, spacing=0.14, sigma=0.18)
note('vglut', {**reach(P[body(a)]), **found, 'residues': int((prot(a) & (a['name'] == 'CA')).sum()), 'ends_of_the_chain_heights': [round(float(P[prot(a) & (a['seq'] <= 62)][:, 1].mean()), 1), round(float(P[prot(a) & (a['seq'] >= 505)][:, 1].mean()), 1)]})
# ---- cleft: acetylcholinesterase with donepezil
a = load('4EY7'); f = turned(a['xyz'][prot(a)]); P = f(a['xyz']); drug = a['res'] == 'E20'
out['ache'] = surface(P[body(a)], 8000, spacing=0.16, sigma=0.19); out['ache_drug'] = balls(P[drug], 0.17, 0)
tree = cKDTree(P[prot(a) & (a['chain'] == 'A')]); touch = int((tree.query(P[prot(a) & (a['chain'] == 'B')])[0] < 0.4).sum())
note('ache', {'size': size(P[body(a)]), 'subunits': len(set(a['chain'][prot(a)])), 'residues_each': [int((prot(a) & (a['chain'] == c) & (a['name'] == 'CA')).sum()) for c in ('A', 'B')], 'donepezil_atoms': int(drug.sum()), 'atoms_of_B_within_0.4nm_of_A': touch,
              'one_subunit': size(turned(P[prot(a) & (a['chain'] == 'A')])(P[prot(a) & (a['chain'] == 'A')])), 'donepezil_from_the_surface_nm': round(float(np.mean([np.linalg.norm(P[drug & (a['chain'] == 'A')].mean(0) - P[prot(a) & (a['chain'] == 'A')].mean(0))])), 1)})
# ---- postsynaptic membrane: AMPA receptor (its outer domains are the first 380 residues)
a = load('3KG2'); f, found = frame(a, prot(a), prot(a) & (a['seq'] < 380), entry='3KG2'); P = f(a['xyz'])
out['ampa'] = surface(P[body(a)], 14000, spacing=0.2, sigma=0.2)
note('ampa', {**reach(P[body(a)]), **found, 'subunits': len(set(a['chain'][prot(a)])), 'residues_each': int((prot(a) & (a['chain'] == 'A') & (a['name'] == 'CA')).sum()), 'pore': pore(P[prot(a)]), 'blocker_ZK200775_atoms_left_out': int((a['res'] == 'ZK1').sum())})
# ---- nicotinic acetylcholine receptor (antibody chains C, F, G, H left out)
a = load('9GU3', drop=('C', 'F', 'G', 'H')); ach = a['res'] == 'ACH'; f, found = frame(a, prot(a), ach, entry='9GU3'); P = f(a['xyz'])
out['nachr'] = surface(P[body(a)], 10000, spacing=0.18, sigma=0.2); out['nachr_ach'] = balls(P[ach], 0.17, 0)
note('nachr', {**reach(P[body(a)]), **found, 'subunits': sorted(set(a['chain'][prot(a)])), 'residues': int((prot(a) & (a['name'] == 'CA')).sum()), 'acetylcholine_molecules': int(ach.sum() // 10), 'acetylcholine_height': round(float(P[ach][:, 1].mean()), 1), 'pore': pore(P[prot(a)]),
               'longest_run_of_residues_without_coordinates': {c: int(np.diff(a['seq'][prot(a) & (a['chain'] == c) & (a['name'] == 'CA')]).max() - 1) for c in sorted(set(a['chain'][prot(a)]))}, 'sugar_atoms': int(np.isin(a['res'], SUGAR).sum())})
# ---- GABA-A receptor (antibody chain G left out)
a = load('6HUO', drop=('G',)); gaba = a['res'] == 'ABU'; drug = a['res'] == '08H'; f, found = frame(a, prot(a), gaba, entry='6HUO'); P = f(a['xyz'])
out['gabaa'] = surface(P[body(a)], 10000, spacing=0.18, sigma=0.2); out['gabaa_gaba'] = balls(P[gaba], 0.17, 0); out['gabaa_drug'] = balls(P[drug], 0.17, 0)
by = lambda m: sorted(set(a['chain'][prot(a)][cKDTree(P[prot(a)]).query(P[m], k=40, distance_upper_bound=0.5)[1].ravel()[cKDTree(P[prot(a)]).query(P[m], k=40, distance_upper_bound=0.5)[1].ravel() < prot(a).sum()]]))
note('gabaa', {**reach(P[body(a)]), **found, 'subunits': sorted(set(a['chain'][prot(a)])), 'residues': int((prot(a) & (a['name'] == 'CA')).sum()), 'gaba_molecules': int(gaba.sum() // 7), 'gaba_height': round(float(P[gaba][:, 1].mean()), 1), 'alprazolam_atoms': int(drug.sum()), 'alprazolam_height': round(float(P[drug][:, 1].mean()), 1),
               'alprazolam_touches_chains': by(drug), 'gaba_touches_chains': by(gaba), 'PIP2_of_the_entry_height': round(float(P[a['res'] == 'PIO'][:, 1].mean()), 1), 'pore': pore(P[prot(a)]), 'sugar_atoms': int(np.isin(a['res'], SUGAR).sum())})
# ---- muscarinic M2 receptor with acetylcholine, and its G protein (antibody chain E left out)
a = load('7T8X', drop=('E',)); rec = prot(a) & (a['chain'] == 'A'); g = prot(a) & np.isin(a['chain'], ['B', 'C', 'D']); ach = a['res'] == 'ACH'; f, found = frame(a, rec, ach, wide=g, entry='7T8X'); P = f(a['xyz'])
out['m2'] = surface(P[rec], 4500, spacing=0.14, sigma=0.18); out['m2_ach'] = balls(P[ach], 0.17, 0); out['gprotein'] = surface(P[g], 7000, spacing=0.16, sigma=0.19)
note('m2', {**reach(P[rec]), **found, 'residues': int((rec & (a['name'] == 'CA')).sum()), 'acetylcholine_atoms': int(ach.sum()), 'acetylcholine_height': round(float(P[ach][:, 1].mean()), 1)})
note('gprotein', {'size': size(P[g]), 'reaches': [round(float(P[g][:, 1].max()), 1), round(float(P[g][:, 1].min()), 1)], 'x': [round(float(P[g][:, 0].min()), 1), round(float(P[g][:, 0].max()), 1)], 'z': [round(float(P[g][:, 2].min()), 1), round(float(P[g][:, 2].max()), 1)], 'residues': {c: int((prot(a) & (a['chain'] == c) & (a['name'] == 'CA')).sum()) for c in ('B', 'C', 'D')}})
# ---- under the postsynaptic membrane: CaMKII, the ring of twelve (the file made by the crystal's symmetry)
a = load('3SOA-assembly1'); f = turned(a['xyz'][prot(a)]); P = f(a['xyz'])
out['camkii'] = surface(P[prot(a)], 16000, spacing=0.26, sigma=0.24); ca = prot(a) & (a['name'] == 'CA'); n_sub = int(round(ca.sum() / len(set(a['seq'][ca]))))
hub = prot(a) & (a['seq'] >= 345); kin = prot(a) & (a['seq'] <= 275)
note('camkii', {'size': size(P[prot(a)]), 'subunits': n_sub, 'residues_each': int(len(set(a['seq'][ca]))), 'hub_ring_across': round(float(2 * np.percentile(np.linalg.norm(P[hub][:, :2], axis=1), 97)), 1), 'kinase_domains_out_to': round(float(np.percentile(np.linalg.norm(P[kin][:, :2], axis=1), 97)), 1),
                'hole_through_the_middle_nm': round(float(2 * np.linalg.norm(P[ca][:, :2], axis=1).min()), 1)})
# ---- the transmitters, from the Chemical Component Dictionary
for key, ccd in (('glutamate', 'GLU'), ('gaba', 'ABU'), ('glycine', 'GLY'), ('acetylcholine', 'ACH'), ('dopamine', 'LDP'), ('noradrenaline', 'LNR'), ('serotonin', 'SRO')):
    xyz, el, pairs, m = molecule(work, ccd); out['nt_' + key] = join(list(meshes(key, xyz, el, pairs).values())); note('nt_' + key, m)

ENTRIES = {
 '7MIY': {'what': 'human N-type voltage-gated calcium channel Cav2.2: alpha-1B (chain A), beta-3 (C), alpha-2/delta-1 (D), with sugar chains', 'species': 'Homo sapiens (all three chains)', 'method': 'cryo-EM, 3.1 A', 'citation': 'Gao S, Yao X, Yan N (2021) Structure of human Cav2.2 channel blocked by the painkiller ziconotide. Nature 596:143. doi:10.1038/s41586-021-03699-6', 'left_out': 'lipids and cholesterol, two calcium ions'},
 '3HD7': {'what': 'neuronal SNARE complex with its membrane anchors: synaptobrevin-2 (A), syntaxin-1A (B), SNAP-25 (C, D)', 'species': 'Rattus norvegicus (all chains)', 'method': 'X-ray, 3.4 A', 'citation': 'Stein A, Weber G, Wahl MC, Jahn R (2009) Helical extension of the neuronal SNARE complex into the membrane. Nature 460:525. doi:10.1038/nature08156', 'left_out': 'the second complex of the crystal (chains E-H), sulphate, a tripeptide'},
 '5W5C': {'what': 'synaptotagmin-1, C2A and C2B domains (chain F), from the primed SNARE-complexin-synaptotagmin complex', 'species': 'Rattus norvegicus (all chains)', 'method': 'X-ray, 1.85 A', 'citation': 'Zhou Q, Zhou P, Wang AL, et al. (2017) The primed SNARE-complexin-synaptotagmin complex for neuronal exocytosis. Nature 548:420. doi:10.1038/nature23484', 'left_out': 'its SNARE chains A-D (used only to set it on 3HD7), complexin-1 (E), magnesium, glycerol'},
 '5I6X': {'what': 'human serotonin transporter (chain A; three stabilising mutations: Y110A, I291A, T439S) with paroxetine at the central site', 'species': 'Homo sapiens (transporter); Mus musculus (antibody chains B, C: left out)', 'method': 'X-ray, 3.14 A', 'citation': 'Coleman JA, Green EM, Gouaux E (2016) X-ray structures and mechanism of the human serotonin transporter. Nature 532:334. doi:10.1038/nature17629', 'left_out': 'antibody 8B6 fragment (chains B, C), cholesterol, detergent, sodium and chloride ions'},
 '9BRA': {'what': 'V-ATPase (state 2) with synaptophysin, in synaptic vesicles isolated from brain: 33 chains', 'species': 'Mus musculus (all chains, natural source)', 'method': 'cryo-EM, 4.3 A', 'citation': 'Wang C, Jiang W, Leitz J, et al. (2024) Structure and topography of the synaptic V-ATPase-synaptophysin complex. Nature 631:899. doi:10.1038/s41586-024-07610-x', 'left_out': 'nothing'},
 '8SBE': {'what': 'vesicular glutamate transporter 2 (chain A)', 'species': 'Rattus norvegicus', 'method': 'cryo-EM, 3.8 A', 'citation': 'Li F, Eriksen J, Finer-Moore J, et al. (2020) Ion transport and regulation in a synaptic vesicle glutamate transporter. Science 368:893. doi:10.1126/science.aba9202', 'left_out': 'nothing (the antibody fragment used for the microscopy is not in the entry)'},
 '4EY7': {'what': 'human acetylcholinesterase, two subunits (A, B), with donepezil in each', 'species': 'Homo sapiens', 'method': 'X-ray, 2.35 A', 'citation': 'Cheung J, Rudolph MJ, Burshteyn F, et al. (2012) Structures of human acetylcholinesterase in complex with pharmacologically important ligands. J Med Chem 55:10282. doi:10.1021/jm300871x', 'left_out': 'ethanediol, nitrate'},
 '3KG2': {'what': 'AMPA receptor GluA2, four subunits (A-D; eight point mutations for crystallization), closed, with the blocker ZK 200775', 'species': 'Rattus norvegicus', 'method': 'X-ray, 3.6 A', 'citation': 'Sobolevsky AI, Rosconi MP, Gouaux E (2009) X-ray structure, symmetry and mechanism of an AMPA-subtype glutamate receptor. Nature 462:745. doi:10.1038/nature08624', 'left_out': 'the blocker ZK 200775'},
 '9GU3': {'what': 'human adult muscle nicotinic acetylcholine receptor: two alpha (A, L), beta (B), delta (D), epsilon (E), with two acetylcholine, desensitised', 'species': 'Homo sapiens (receptor; the green fluorescent protein spliced into epsilon has no coordinates); Rattus norvegicus (antibody chains C, F, G, H: left out)', 'method': 'cryo-EM, 2.64 A', 'citation': 'Li A, Pike ACW, Webster R, et al. (2025) Structures of the human adult muscle-type nicotinic receptor in resting and desensitized states. Cell Rep 44:115581. doi:10.1016/j.celrep.2025.115581', 'left_out': 'two Fab35 antibody fragments (chains C, F, G, H)'},
 '6HUO': {'what': 'human GABA-A receptor: two alpha-1 (A, D), two beta-3 (B, E), gamma-2 (C), with two GABA and one alprazolam', 'species': 'Homo sapiens (receptor; the signal peptide of alpha-1, not in the coordinates, is bovine); Lama glama (antibody chain G: left out)', 'method': 'cryo-EM, 3.26 A', 'citation': 'Masiulis S, Desai R, Uchanski T, et al. (2019) GABA-A receptor signalling mechanisms revealed by structural pharmacology. Nature 565:454. doi:10.1038/s41586-018-0832-5', 'left_out': 'megabody Mb38 (chain G), two lipids (PIP2)'},
 '7T8X': {'what': 'human muscarinic M2 receptor (chain A) with acetylcholine, on its G protein Go: alpha-o (B), beta-1 (C), gamma-2 (D)', 'species': 'Homo sapiens (receptor and all three G protein chains); Mus musculus (antibody fragment E: left out)', 'method': 'cryo-EM, 3.21 A', 'citation': 'Xu J, Wang Q, Hubner H, et al. (2023) Structural and dynamic insights into supra-physiological activation and allosteric modulation of a muscarinic acetylcholine receptor. Nat Commun 14:376. doi:10.1038/s41467-022-35726-z', 'left_out': 'antibody fragment scFv16 (chain E)'},
 '3SOA': {'what': 'human CaMKII alpha (with the linker of beta-7; mutations K42M, D135N, T306V), twelve subunits, autoinhibited', 'species': 'Homo sapiens', 'method': 'X-ray, 3.55 A', 'citation': 'Chao LH, Stratton MM, Lee IH, et al. (2011) A mechanism for tunable autoinhibition in the structure of a human Ca2+/calmodulin-dependent kinase II holoenzyme. Cell 146:732. doi:10.1016/j.cell.2011.07.038', 'left_out': 'the inhibitor bosutinib bound to each kinase domain'},
}
# how like the human protein each animal protein is: residues identical in an alignment of the two UniProt sequences (rest.uniprot.org, 2026-12-10)
IDENTITY = {'synaptobrevin-2 (rat P63045, human P63027)': 99.1, 'syntaxin-1A (rat P32851, human Q16623)': 98.6, 'SNAP-25 (rat P60881, human P60880)': 100.0, 'synaptotagmin-1 (rat P21707, human P21579)': 98.1,
            'GluA2 (rat P19491, human P42262)': 99.5, 'VGLUT2 (rat Q9JI12, human Q9P2U8)': 97.8, 'V-ATPase subunit A (mouse P50516, human P38606)': 98.1, 'synaptophysin (mouse Q62277, human P08247)': 95.2}
save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-synapsemol.glb'), out)
json.dump({'licence': 'CC0 1.0 (data files of the PDB archive, the Chemical Component Dictionary among them; https://www.rcsb.org/pages/usage-policy)', 'download': 'https://files.rcsb.org/download/<ID>.cif (3SOA: 3SOA-assembly1.cif); transmitters https://files.rcsb.org/ligands/download/<ID>.cif',
           'verified': 'entry records https://data.rcsb.org/rest/v1/core/entry/<ID> and the species of every chain at https://data.rcsb.org/rest/v1/core/polymer_entity/<ID>/<n>, read 2026-12-10',
           'entries': ENTRIES, 'identical_to_the_human_protein_percent': IDENTITY, 'triangles': {k: int(len(v[1])) for k, v in out.items()}, 'measured_nm': meas}, open(os.path.join(HERE, 'synapsemol.json'), 'w'), indent=1)
