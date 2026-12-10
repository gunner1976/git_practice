"""The respiratory chain and ATP synthase from real structures (Protein Data Bank, CC0), all human except the complex IV chains of 5XTH, which are bovine.

    python3 atp.py <work dir>     work dir holds 5XTH.cif, 8GS8.cif, 8H9S.cif, 3ZCF.cif
                                  writes ../../web/public/assets/micro-atp.glb and prints what was measured

  5XTH  human respiratory supercomplex I1 III2 IV1 (the "respirasome"): complexes I, III (a pair) and IV as they sit
        together in the membrane; cryo-electron microscopy, 3.9 Å (Guo, Zong, Wu, Gu and Yang 2017, Cell)
  8GS8  human complex II (succinate dehydrogenase) with ubiquinone bound; cryo-EM, 2.86 Å (Du et al. 2023, PNAS)
  8H9S  human ATP synthase, state 1; cryo-EM, 2.53 Å (Lai et al. 2023, Mol Cell)
  3ZCF  human cytochrome c; X-ray, 1.65 Å (Rajagopal et al. 2013, Biochem J)

Each structure is turned so that its membrane-spanning helices stand upright (the direction they share is taken as
the perpendicular to the membrane) with the matrix side down, and set on one membrane plane (y = 0). Complexes I, III
and IV keep the places they have in the supercomplex. Where complex II, ATP synthase and cytochrome c are put beside
them is a choice. Surfaces are computed from the deposited protein atoms; nothing is reshaped.
"""
import json, os, sys
import numpy as np
from common import read_cif, entities, surface, balls, join, save

work = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__))
load = lambda i: (read_cif(os.path.join(work, i + '.cif')), entities(os.path.join(work, i + '.cif')))


def helix_dirs(a, chains):
    """Directions of the helices of these chains: alpha carbon i to i+7 where that distance is a helix's (1.05 nm)."""
    out, pos = [], []
    for ch in chains:
        m = (a['chain'] == ch) & (a['name'] == 'CA') & (a['group'] == 'ATOM'); p, s = a['xyz'][m], a['seq'][m]
        for i in range(len(p) - 7):
            if s[i + 7] - s[i] == 7 and abs(np.linalg.norm(p[i + 7] - p[i]) - 1.05) < 0.08: out.append(p[i + 7] - p[i]); pos.append((p[i] + p[i + 7]) / 2)
    return np.array(out), np.array(pos)


def membrane_frame(a, tm_chains, matrix_chains, along=None):
    """Axes for a membrane protein: y perpendicular to the membrane (matrix down), origin on the mid-plane of its
    membrane helices; x along `along` (chains whose long direction in the plane is wanted) or the longest in-plane direction."""
    d, pos = helix_dirs(a, tm_chains)
    w, v = np.linalg.eigh((d[:, :, None] * d[:, None, :]).sum(0)); n = v[:, -1]
    upright = np.abs(d @ n) > 0.85 * np.linalg.norm(d, axis=1)          # helices that cross the membrane, not ones lying in it
    mid = np.median(pos[upright] @ n)
    mat = a['xyz'][np.isin(a['chain'], matrix_chains) & (a['group'] == 'ATOM')].mean(0) @ n
    if mat > mid: n = -n; mid = -mid                                       # matrix toward -y
    sel = a['xyz'][np.isin(a['chain'], along if along else tm_chains) & (a['group'] == 'ATOM')]
    flat = sel - np.outer(sel @ n, n); c = flat.mean(0); _, _, vt = np.linalg.svd(flat - c, full_matrices=False)
    x = vt[0] - n * np.dot(vt[0], n); x /= np.linalg.norm(x); z = np.cross(x, n)
    R = np.stack([x, n, z]); span = (pos[upright] @ n) * (1 if mat <= mid else 1)
    def f(p):
        q = np.asarray(p) @ R.T; q[:, 1] -= mid; return q
    return f, float(np.percentile(pos[upright] @ n, 97) - np.percentile(pos[upright] @ n, 3))


out, meas = {}, {}
prot = lambda a: a['group'] == 'ATOM'
ext = lambda p: [round(float(x), 1) for x in p.max(0) - p.min(0)]
# ---- the respirasome: complexes I, III2 and IV in their real places
a, e = load('5XTH')
two = np.array([len(c) == 2 for c in a['chain']]); civ = np.isin(a['chain'], list('xyz0123456789')); ci = ~two & ~civ; ciii = two
nd = ['i', 'j', 'k', 'l', 'm', 'r', 's']
f, tm = membrane_frame(a, nd + ['AJ', 'AV', 'x', 'y', 'z'], ['A', 'M', 'O'], along=nd)
P = f(a['xyz']); c0 = np.array([P[prot(a)][:, 0].mean(), 0, P[prot(a)][:, 2].mean()]); P = P - c0
out['c1'] = surface(P[ci & prot(a)], 34000, spacing=0.22, sigma=0.22)
out['c3'] = surface(P[ciii & prot(a)], 22000, spacing=0.22, sigma=0.22)
out['c4'] = surface(P[civ & prot(a)], 12000, spacing=0.2, sigma=0.2)
meas['tm_span_nm'] = round(tm, 1)
arm = P[np.isin(a['chain'], nd) & prot(a)]; meas['c1_membrane_arm_nm'] = round(float(arm[:, 0].max() - arm[:, 0].min()), 1)
p1 = P[ci & prot(a)]; meas['c1_nm'] = ext(p1); meas['c1_below_midplane_nm'] = round(float(-p1[:, 1].min()), 1)
p3 = P[ciii & prot(a)]; meas['c3_nm'] = ext(p3); meas['c3_height_nm'] = round(float(p3[:, 1].max() - p3[:, 1].min()), 1); meas['c3_above_below_nm'] = [round(float(p3[:, 1].max()), 1), round(float(-p3[:, 1].min()), 1)]
p4 = P[civ & prot(a)]; meas['c4_nm'] = ext(p4); meas['c4_height_nm'] = round(float(p4[:, 1].max() - p4[:, 1].min()), 1)
meas['respirasome_nm'] = ext(P[prot(a)]); meas['respirasome_subunits'] = int(len(set(a['chain'][prot(a)])))
meas['c1_subunits'] = int(len(set(a['chain'][ci & prot(a)]))); meas['c3_subunits_each'] = int(len(set(a['chain'][ciii & prot(a)])) // 2); meas['c4_subunits'] = int(len(set(a['chain'][civ & prot(a)])))
x_lo, x_hi = float(P[prot(a)][:, 0].min()), float(P[prot(a)][:, 0].max())
c3top = p3[p3[:, 1] > p3[:, 1].max() - 1.5].mean(0); c4top = p4[p4[:, 1] > p4[:, 1].max() - 1.0].mean(0)
# ---- complex II, to the left
b, _ = load('8GS8'); f, _ = membrane_frame(b, ['C', 'D'], ['A'])
Q = f(b['xyz']); Q = Q - np.array([Q[prot(b)][:, 0].mean(), 0, Q[prot(b)][:, 2].mean()]); w2 = Q[prot(b)][:, 0].max() - Q[prot(b)][:, 0].min()
sh2 = np.array([x_lo - 3.5 - w2 / 2, 0, 0]); Q = Q + sh2
out['c2'] = surface(Q[prot(b)], 9000, spacing=0.18, sigma=0.2)
meas['c2_nm'] = ext(Q[prot(b)]); meas['c2_height_nm'] = round(float(Q[prot(b)][:, 1].max() - Q[prot(b)][:, 1].min()), 1)
uq = Q[b['res'] == 'UQ1']
# ubiquinone: the molecule bound in complex II, and two copies of it set free in the membrane
free = [uq - uq.mean(0) + np.array([x_lo - 1.6, 0.2, 3.2]), (uq - uq.mean(0)) * np.array([-1, 1, -1]) + np.array([x_lo + 0.5 * (x_hi - x_lo), -0.1, float(P[prot(a)][:, 2].max()) + 1.2])]
out['q'] = join([balls(uq, 0.11), balls(free[0], 0.11), balls(free[1], 0.11)])
meas['ubiquinone_atoms'] = int(len(uq)); meas['ubiquinone_long_nm'] = round(float(max(np.linalg.norm(uq[i] - uq[j]) for i in range(len(uq)) for j in range(len(uq)))), 2)
# ---- ATP synthase, to the right
s, es = load('8H9S'); ring = list('12345678'); f, _ = membrane_frame(s, ring, ['A', 'B', 'C', 'D', 'E', 'F'])
S = f(s['xyz']); S = S - np.array([S[np.isin(s['chain'], ring)][:, 0].mean(), 0, S[np.isin(s['chain'], ring)][:, 2].mean()])
f0 = np.isin(s['chain'], ring + ['N', 'P', 'Q', 'R', 'S', 'T']) & prot(s); f1 = ~np.isin(s['chain'], ring + ['N', 'P', 'Q', 'R', 'S', 'T']) & prot(s)
wS = S[prot(s)][:, 0].max() - S[prot(s)][:, 0].min(); shS = np.array([x_hi + 4.0 - S[prot(s)][:, 0].min(), 0, 0]); S = S + shS
out['f0'] = surface(S[f0], 9000, spacing=0.18, sigma=0.2)
out['f1'] = surface(S[f1], 20000, spacing=0.2, sigma=0.2)
head = S[np.isin(s['chain'], list('ABCDEF')) & prot(s)]
meas['synthase_height_nm'] = round(float(S[prot(s)][:, 1].max() - S[prot(s)][:, 1].min()), 1); meas['synthase_head_across_nm'] = round(float(max(head[:, 0].max() - head[:, 0].min(), head[:, 2].max() - head[:, 2].min())), 1)
meas['synthase_head_tall_nm'] = round(float(head[:, 1].max() - head[:, 1].min()), 1); meas['c_ring_subunits'] = len(ring)
rc = S[np.isin(s['chain'], ring) & prot(s)]; meas['c_ring_across_nm'] = round(float(rc[:, 0].max() - rc[:, 0].min()), 1); meas['synthase_subunits'] = int(len(set(s['chain'][prot(s)])))
# ---- cytochrome c, on the outer face between complexes III and IV
c, _ = load('3ZCF'); cm = c['chain'] == 'A'; C = c['xyz'][cm] - c['xyz'][cm & prot(c)].mean(0)
r = float(np.linalg.norm(C[prot(c)[cm]], axis=1).max())
spot = np.array([(c3top[0] + c4top[0]) / 2, max(p3[:, 1].max(), p4[:, 1].max()) * 0.0 + float(np.percentile(P[prot(a)][:, 1], 99.9)) + 0.2, (c3top[2] + c4top[2]) / 2])
spot[1] = float(max(p4[:, 1].max(), 2.0)) + r + 0.3
out['cytc'] = surface(C[prot(c)[cm]] + spot, 3000, spacing=0.14, sigma=0.18)
meas['cytc_nm'] = ext(C[prot(c)[cm]]); meas['cytc_residues'] = int((cm & (c['name'] == 'CA') & prot(c)).sum())
meas['layout'] = {'x_min': round(float(Q[prot(b)][:, 0].min()), 1), 'x_max': round(float(S[prot(s)][:, 0].max()), 1), 'y_min': round(float(min(p1[:, 1].min(), S[prot(s)][:, 1].min())), 1), 'y_max': round(float(max(p3[:, 1].max(), spot[1] + r)), 1),
                  'z_min': round(float(min(P[prot(a)][:, 2].min(), S[prot(s)][:, 2].min())), 1), 'z_max': round(float(max(P[prot(a)][:, 2].max(), S[prot(s)][:, 2].max())), 1),
                  'c1_x': round(float(p1[:, 0].mean()), 1), 'c3_x': round(float(p3[:, 0].mean()), 1), 'c4_x': round(float(p4[:, 0].mean()), 1), 'c2_x': round(float(sh2[0]), 1), 'syn_x': round(float(S[np.isin(s['chain'], ring)][:, 0].mean()), 1)}
save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-atp.glb'), out)
print(json.dumps(meas, indent=1))
