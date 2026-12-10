"""The filaments of muscle from real structures (Protein Data Bank, CC0): a stretch of thick filament, a stretch of
thin filament with tropomyosin and troponin, and myosin heads bound to actin.

    python3 filaments.py <work dir>     work dir holds 8G4L.cif, 6KN8.cif, 7JH7.cif
                                        writes ../../web/public/assets/micro-filaments.glb and prints what was measured

  8G4L  human cardiac thick filament (C-zone): myosin tails in the shaft, heads folded back on it, their light chains,
        titin and myosin-binding protein C; cryo-EM, 6.4 Å (Dutta et al. 2023, Nature)
  6KN8  cardiac thin filament with calcium bound: fifteen actins (rabbit skeletal), human cardiac tropomyosin and
        troponin C, I and T; cryo-EM, 4.8 Å (Yamada, Namba and Fujii 2020, Nat Commun)
  7JH7  myosin heads (beta-cardiac myosin, porcine) bound to cardiac actin with tropomyosin, the rigor state; cryo-EM,
        3.8 Å (Risi et al. 2021, Structure)

The thick and the thin filament are laid parallel, their axes as far apart as they are in the muscle (the scene gives
that distance). The bound heads of 7JH7 are set on the thin filament by fitting its five actins on to five actins of
6KN8, so they sit on actin exactly as in their own structure. How the two filaments are turned about their axes, and
which way each points, is a choice. Surfaces are computed from the deposited atoms; nothing is reshaped.
"""
import json, os, sys
import numpy as np
from common import read_cif, surface, join, save

work = sys.argv[1]; gap = float(sys.argv[2]) if len(sys.argv) > 2 else 24.2; HERE = os.path.dirname(os.path.abspath(__file__))


def load(i):
    a = read_cif(os.path.join(work, i + '.cif')); keep = (a['el'] != 'H') & (a['group'] == 'ATOM'); return {k: v[keep] for k, v in a.items()}


def axis_frame(P):
    """Centre, and axes with the longest direction along x."""
    c = P.mean(0); _, _, vt = np.linalg.svd(P[::max(1, len(P) // 20000)] - c, full_matrices=False); R = np.stack([vt[0], vt[1], np.cross(vt[0], vt[1])]); return c, R


def fit(A, B):
    ca, cb = A.mean(0), B.mean(0); U, S, Vt = np.linalg.svd((A - ca).T @ (B - cb)); d = np.sign(np.linalg.det(Vt.T @ U.T)); R = Vt.T @ np.diag([1, 1, d]) @ U.T
    return R, cb - R @ ca, float(np.sqrt((((A @ R.T + (cb - R @ ca)) - B) ** 2).sum(1).mean()))


out, meas = {}, {}
# ---- thick filament
t = load('8G4L'); c, R = axis_frame(t['xyz'][t['entity'] == '1']); T = (t['xyz'] - c) @ R.T
heavy = t['entity'] == '1'; head = heavy & (t['seq'] <= 843); tail = heavy & (t['seq'] > 843); lc = np.isin(t['entity'], ['2', '3']); titin = t['entity'] == '4'; mybpc = t['entity'] == '5'
out['tails'] = surface(T[tail], 26000, spacing=0.32, sigma=0.3); out['heads_rest'] = surface(T[head], 30000, spacing=0.32, sigma=0.3)
out['light_chains'] = surface(T[lc], 12000, spacing=0.3, sigma=0.28); out['titin'] = surface(T[titin], 9000, spacing=0.28, sigma=0.26); out['mybpc'] = surface(T[mybpc], 5000, spacing=0.28, sigma=0.26)
rad = lambda P: np.linalg.norm(P[:, 1:], axis=1)
meas['thick'] = {'length_nm': round(float(T[:, 0].max() - T[:, 0].min()), 1), 'shaft_across_nm': round(float(2 * np.percentile(rad(T[tail]), 98)), 1), 'with_heads_across_nm': round(float(2 * np.percentile(rad(T[head | lc]), 99)), 1),
                 'heavy_chains': int(len(set(t['chain'][heavy]))), 'myosin_molecules': int(len(set(t['chain'][heavy])) // 2), 'titin_strands': int(len(set(t['chain'][titin]))), 'mybpc': int(len(set(t['chain'][mybpc])))}
# crowns of heads: where the head mass lies along the axis
hx = np.sort(np.array([T[head & (t['chain'] == ch)][:, 0].mean() for ch in sorted(set(t['chain'][head])) if (head & (t['chain'] == ch)).sum() > 500]))
meas['thick']['head_positions_nm'] = [round(float(x), 1) for x in hx]
# ---- thin filament
n = load('6KN8'); act = n['entity'] == '1'; c, R = axis_frame(n['xyz'][act]); N = (n['xyz'] - c) @ R.T
# ---- heads bound to actin: fit the actins of 7JH7 on to five of the thin filament's
m = load('7JH7'); mact = m['entity'] == '1'; myo = m['entity'] == '2'
def ca_by_chain(a, mask, coords):
    o = {}
    for ch in sorted(set(a['chain'][mask])):
        k = mask & (a['chain'] == ch) & (a['name'] == 'CA'); o[ch] = dict(zip(a['seq'][k].tolist(), coords[k]))
    return o
A = ca_by_chain(n, act, N); B = ca_by_chain(m, mact, m['xyz'])
order_n = sorted(A, key=lambda ch: np.mean(list(A[ch].values()), axis=0)[0])
caxis = np.linalg.svd(np.array([np.mean(list(B[ch].values()), axis=0) for ch in B]) - np.mean([np.mean(list(B[ch].values()), axis=0) for ch in B], axis=0))[2][0]
order_m = sorted(B, key=lambda ch: np.mean(list(B[ch].values()), axis=0) @ caxis)
best = None
for start in range(len(order_n) - len(order_m) + 1):
    for rev in (False, True):
        mm = order_m[::-1] if rev else order_m; P, Q = [], []
        for cm, cn in zip(mm, order_n[start:start + len(mm)]):
            for r in set(B[cm]) & set(A[cn]): P.append(B[cm][r]); Q.append(A[cn][r])
        Rm, tm, rms = fit(np.array(P), np.array(Q))
        if best is None or rms < best[0] - 1e-6 or (abs(rms - best[0]) < 0.02 and abs(start - 5) < abs(best[1] - 5)): best = (rms, start, rev, Rm, tm)
rms, start, rev, Rm, tm = best; M = m['xyz'] @ Rm.T + tm
meas['docking'] = {'rms_fit_nm': round(rms, 3), 'on_actins': order_n[start:start + len(order_m)], 'heads': int(len(set(m['chain'][myo])))}
# turn the thin filament about its axis so that the bound heads point up (+y), toward the thick filament
d = M[myo][:, 1:].mean(0); ang = np.arctan2(d[1], d[0]) - np.pi / 2; ca_, sa = np.cos(-ang), np.sin(-ang); Rx = np.array([[1, 0, 0], [0, ca_, -sa], [0, sa, ca_]])
N = N @ Rx.T; M = M @ Rx.T
shift = np.array([0, -gap, 0.0]); N = N + shift; M = M + shift
tm_ = np.isin(n['entity'], ['2', '3'])
out['actin'] = surface(N[act], 22000, spacing=0.24, sigma=0.24); out['tropomyosin'] = surface(N[tm_], 7000, spacing=0.22, sigma=0.24)
out['troponin_t'] = surface(N[n['entity'] == '4'], 3000, spacing=0.2, sigma=0.22); out['troponin_i'] = surface(N[n['entity'] == '5'], 3000, spacing=0.2, sigma=0.22); out['troponin_c'] = surface(N[n['entity'] == '6'], 3500, spacing=0.2, sigma=0.22)
out['heads_bound'] = surface(M[myo], 12000, spacing=0.24, sigma=0.24)
ac = np.array([N[act & (n['chain'] == ch)].mean(0) for ch in order_n])
meas['thin'] = {'length_nm': round(float(N[:, 0].max() - N[:, 0].min()), 1), 'actins': len(order_n), 'rise_nm': round(float(np.mean(np.diff(ac[:, 0]))), 2), 'across_nm': round(float(2 * np.percentile(rad(N[act] - shift), 99)), 1),
                'tropomyosin_length_nm': round(float(N[n['entity'] == '2'][:, 0].max() - N[n['entity'] == '2'][:, 0].min()), 1),
                'troponin_centres_x_nm': [round(float(N[(n['entity'] == '6') & (n['chain'] == ch)][:, 0].mean()), 1) for ch in sorted(set(n['chain'][n['entity'] == '6']))]}
meas['bound_head_reach_nm'] = round(float((M[myo][:, 1] + gap).max()), 1); meas['gap_nm'] = gap
meas['layout'] = {'x': [round(float(min(T[:, 0].min(), N[:, 0].min())), 1), round(float(max(T[:, 0].max(), N[:, 0].max())), 1)], 'y': [round(float(N[:, 1].min()), 1), round(float(T[:, 1].max()), 1)], 'z': [round(float(T[:, 2].min()), 1), round(float(T[:, 2].max()), 1)]}
save(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'micro-filaments.glb'), out)
print(json.dumps(meas, indent=1))
