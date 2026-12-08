"""Membrane proteins from real human structures (Protein Data Bank, CC0), for the cell membrane scene.

    python3 membrane.py <work dir>     work dir holds 7SSX.cif, 7E20.cif, 9IJE.cif, 7UZ3.cif, 9QEW.cif
                                       writes ../../web/public/assets/micro-membrane.glb and prints what was measured

  7SSX  human voltage-gated potassium channel Kv1.3, four subunits round a pore; cryo-EM (Selvakumar et al. 2022, Nat Commun)
  7E20  human sodium-potassium pump (alpha-1, beta-1 and gamma subunits) with potassium bound; cryo-EM, 2.7 Å (Guo et al. 2022, Nat Commun)
  9IJE  human beta-3 adrenergic receptor with adrenaline bound, coupled to its G protein (Gs; the G protein's chains
        are bovine and rat); cryo-EM, 2.34 Å. The nanobody and antibody fragment used for the microscopy are left out
  7UZ3  human band 3 (the red cell anion exchanger) with glycophorin A and the first sugars of band 3's sugar chain,
        from native red cell membranes; cryo-EM, 2.35 Å (Vallese et al. 2022, Nat Struct Mol Biol)
  9QEW  filament of human cytoplasmic beta-actin, five subunits; cryo-EM, 2.18 Å

Each membrane protein is turned so that its membrane-spanning helices stand upright (outside up, cytosol down), its
middle on the membrane's mid-plane and on the y axis. Surfaces are computed from the deposited atoms; nothing is reshaped.
"""
import json, os, sys
import numpy as np
from common import read_cif, surface, balls, join, save

work = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__))


def load(i, drop=()):
    a = read_cif(os.path.join(work, i + '.cif')); keep = (a['el'] != 'H') & (a['res'] != 'HOH') & ~np.isin(a['chain'], list(drop))
    return {k: v[keep] for k, v in a.items()}


def helix_dirs(a, mask):
    out, pos = [], []
    for ch in sorted(set(a['chain'][mask])):
        m = mask & (a['chain'] == ch) & (a['name'] == 'CA') & (a['group'] == 'ATOM'); p, s = a['xyz'][m], a['seq'][m]
        for i in range(len(p) - 7):
            if s[i + 7] - s[i] == 7 and abs(np.linalg.norm(p[i + 7] - p[i]) - 1.05) < 0.08: out.append(p[i + 7] - p[i]); pos.append((p[i] + p[i + 7]) / 2)
    return np.array(out), np.array(pos)


def frame(a, tm, inside=None, outside=None):
    """y perpendicular to the membrane, outside up; origin where the membrane helices cross its mid-plane."""
    d, pos = helix_dirs(a, tm); w, v = np.linalg.eigh((d[:, :, None] * d[:, None, :]).sum(0)); n = v[:, -1]
    up = np.abs(d @ n) > 0.8 * np.linalg.norm(d, axis=1); mid = np.median(pos[up] @ n); P = a['xyz'][a['group'] == 'ATOM'] @ n - mid
    if inside is not None: sign = -1 if (a['xyz'][inside].mean(0) @ n - mid) > 0 else 1
    elif outside is not None: sign = 1 if (a['xyz'][outside].mean(0) @ n - mid) > 0 else -1
    else: sign = -1 if (P > 2.2).sum() > (P < -2.2).sum() else 1                 # the larger mass outside the membrane is cytosolic
    n = n * sign; mid = mid * sign; c = pos[up].mean(0); c = c - n * (c @ n)
    flat = a['xyz'][tm] - np.outer(a['xyz'][tm] @ n, n); _, _, vt = np.linalg.svd(flat - flat.mean(0), full_matrices=False)
    x = vt[0] - n * (vt[0] @ n); x /= np.linalg.norm(x); z = np.cross(x, n); R = np.stack([x, n, z])
    def f(p):
        q = (np.asarray(p) - c) @ R.T; q[:, 1] -= mid; return q
    return f


def footprint(P, chains, ch):
    """Circles (x, z, radius) that cover each chain where it crosses the membrane: lipids are left out of these."""
    out = []
    for c in sorted(set(chains[ch])):
        q = P[ch & (chains == c) & (np.abs(P[:, 1]) < 1.6)]
        if len(q) < 30: continue
        m = q[:, [0, 2]].mean(0); out.append([round(float(m[0]), 2), round(float(m[1]), 2), round(float(np.percentile(np.linalg.norm(q[:, [0, 2]] - m, axis=1), 92)), 2)])
    return out


def bulk(P):
    """How far it reaches above and below the mid-plane, and how wide it is there: where free ions cannot be."""
    r = lambda q: round(float(np.percentile(np.linalg.norm(q[:, [0, 2]], axis=1), 97)), 1) if len(q) else 0
    return {'top': round(float(P[:, 1].max()), 1), 'bottom': round(float(P[:, 1].min()), 1), 'r_top': r(P[P[:, 1] > 2]), 'r_bottom': r(P[P[:, 1] < -2])}


out, meas = {}, {}
prot = lambda a: a['group'] == 'ATOM'
# ---- potassium channel
a = load('7SSX'); f = frame(a, prot(a)); P = f(a['xyz']); pr = prot(a)
out['channel'] = surface(P[pr], 14000, spacing=0.16, sigma=0.19)
meas['channel'] = {'holes': footprint(P, a['chain'], pr), **bulk(P[pr]), 'subunits': len(set(a['chain'][pr])), 'residues_each': int((pr & (a['name'] == 'CA') & (a['chain'] == 'A')).sum())}
k = P[a['res'] == 'K']; meas['channel']['k_in_filter'] = int(len(k)); meas['channel']['k_spacing_nm'] = [round(float(x), 2) for x in np.diff(np.sort(k[:, 1]))] if len(k) > 1 else []
out['channel_k'] = balls(k, 0.14, 2)
# ---- sodium-potassium pump
a = load('7E20'); pr = prot(a); f = frame(a, pr & (a['chain'] == 'A')); P = f(a['xyz'])
out['pump'] = surface(P[pr], 12000, spacing=0.16, sigma=0.19)
meas['pump'] = {'holes': footprint(P, a['chain'], pr), **bulk(P[pr]), 'subunits': len(set(a['chain'][pr])), 'k_bound': int((a['res'] == 'K').sum())}
# ---- receptor and its G protein (nanobody N and antibody fragment D left out)
a = load('9IJE', drop=('N', 'D')); pr = prot(a); rec = pr & (a['chain'] == 'R'); g = pr & np.isin(a['chain'], ['A', 'B', 'C'])
f = frame(a, rec, inside=g); P = f(a['xyz'])
out['receptor'] = surface(P[rec], 6000, spacing=0.14, sigma=0.18); out['gprotein'] = surface(P[g], 9000, spacing=0.16, sigma=0.19)
out['hormone'] = balls(P[a['res'] == 'ALE'], 0.16, 1)
meas['receptor'] = {'holes': footprint(P, a['chain'], rec), **bulk(P[rec | g]), 'gprotein_nm': [round(float(x), 1) for x in P[g].max(0) - P[g].min(0)], 'receptor_height_nm': round(float(P[rec][:, 1].max() - P[rec][:, 1].min()), 1), 'adrenaline_atoms': int((a['res'] == 'ALE').sum())}
# ---- band 3 with glycophorin A and its sugars
a = load('7UZ3'); pr = prot(a); sugar = np.isin(a['res'], ['BMA', 'FUC', 'MAN', 'NAG']); f = frame(a, pr, outside=sugar); P = f(a['xyz'])
out['glyco'] = join([surface(P[pr], 14000, spacing=0.16, sigma=0.19), balls(P[sugar], 0.17, 1)])
meas['glyco'] = {'holes': footprint(P, a['chain'], pr), **bulk(P[pr | sugar]), 'sugar_atoms': int(sugar.sum()), 'chains': sorted(set(a['chain'][pr]))}
chol = a['res'] == 'CLR'; out['chol_bound'] = balls(P[chol], 0.13, 1)
one = P[chol & (a['chain'] == a['chain'][chol][0])]; ids = a['seq'][chol & (a['chain'] == a['chain'][chol][0])]; one = one[ids == ids[0]]
meas['cholesterol'] = {'molecules_bound': int(chol.sum() // max(len(one), 1)), 'atoms': int(len(one)), 'long_nm': round(float(max(np.linalg.norm(one[i] - one[j]) for i in range(len(one)) for j in range(len(one)))), 2)}
# ---- actin filament: the real five subunits, continued along their own helix
a = load('9QEW'); pr = prot(a); ch = sorted(set(a['chain'][pr])); ca = {c: a['xyz'][pr & (a['chain'] == c) & (a['name'] == 'CA')] for c in ch}
def fit(A, B):                                   # the rotation and shift that carry A on to B
    ca_, cb = A.mean(0), B.mean(0); U, S, Vt = np.linalg.svd((A - ca_).T @ (B - cb)); d = np.sign(np.linalg.det(Vt.T @ U.T)); R = Vt.T @ np.diag([1, 1, d]) @ U.T; return R, cb - R @ ca_
cen = np.array([ca[c].mean(0) for c in ch]); order = [ch[i] for i in np.argsort((cen - cen.mean(0)) @ np.linalg.svd(cen - cen.mean(0))[2][0])]
n = min(len(ca[c]) for c in order); R, t = fit(ca[order[0]][:n], ca[order[1]][:n])
ang = np.degrees(np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))); w, v = np.linalg.eig(R); axis = np.real(v[:, np.argmin(np.abs(w - 1))]); axis /= np.linalg.norm(axis)
rise = abs(float(t @ axis)); meas['actin'] = {'subunits_in_structure': len(ch), 'rise_nm': round(rise, 2), 'turn_deg': round(float(ang), 1)}
X = a['xyz'][pr]; pts = [X]
R5, t5 = np.eye(3), np.zeros(3)
for _ in range(len(ch)): R5, t5 = R @ R5, R @ t5 + t
Rb, tb = R5.T, -R5.T @ t5
pts += [X @ R5.T + t5, X @ Rb.T + tb]
allp = np.vstack(pts); c0 = allp.mean(0); _, _, vt = np.linalg.svd(allp - c0, full_matrices=False); Q = (allp - c0) @ np.stack([vt[0], vt[1], np.cross(vt[0], vt[1])]).T
out['actin'] = surface(Q, 16000, spacing=0.2, sigma=0.2)
r = np.linalg.norm(Q[:, 1:], axis=1); meas['actin'].update({'length_drawn_nm': round(float(Q[:, 0].max() - Q[:, 0].min()), 1), 'across_nm': round(float(2 * np.percentile(r, 99)), 1), 'subunits_drawn': 3 * len(ch)})
save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-membrane.glb'), out)
print(json.dumps(meas, indent=1))
