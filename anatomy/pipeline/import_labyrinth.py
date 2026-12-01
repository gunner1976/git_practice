#!/usr/bin/env python3
"""
Import a micro-CT surface of the human bony labyrinth for the inner ear.

Source: Wimmer W, Anschuetz L, Weder S, Wagner F, Delingette H, Caversaccio M. "Human Bony Labyrinth: Co-Registered
CT and micro-CT Images, Surface Models and Anatomical Landmarks", Zenodo 2019, doi:10.5281/zenodo.3355272,
CC BY 4.0. One specimen is used (a right ear): its micro-CT surface (<ID>_uCT_SURF.ply) and its landmark file
(<ID>_DESC.json).

    python3 -I import_labyrinth.py <ID>_uCT_SURF.ply <ID>_DESC.json data/bony_labyrinth.json

What it does (changes made to the source, as CC BY asks to be stated):
  * simplifies the surface by merging vertices on a 0.25 mm grid;
  * divides it into the cochlea, the vestibule and the three semicircular canals (the source is one surface);
  * expresses it in an anatomical frame of its own: millimetres lateral, anterior and superior of the oval window.
The frame is found from the specimen itself (the scanner's axes mean nothing anatomically), from the planes of its
semicircular canals, whose orientation in the head is known; it is then checked against the rest of the anatomy
(where the cochlea, the windows and the canals lie), and nothing is written if a check fails. build_inhouse.py places the result on the footplate of the stapes of each ear.
"""
import json
import sys
import numpy as np

GRID = 0.30           # mm
rng = np.random.default_rng(7)


def read_ply(path):
    with open(path, 'rb') as f:
        nv = nf = 0
        while True:
            line = f.readline().decode('latin-1').strip()
            if line.startswith('element vertex'): nv = int(line.split()[-1])
            if line.startswith('element face'): nf = int(line.split()[-1])
            if line == 'end_header': break
        v = np.array([f.readline().split()[:3] for _ in range(nv)], dtype=np.float64)
        t = np.array([f.readline().split()[1:4] for _ in range(nf)], dtype=np.int64)
    return v, t


def simplify(v, t, grid):
    key = np.floor(v / grid).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    n = inv.max() + 1
    out = np.zeros((n, 3)); cnt = np.zeros(n)
    np.add.at(out, inv, v); np.add.at(cnt, inv, 1)
    out /= cnt[:, None]
    tt = inv[t]
    tt = tt[(tt[:, 0] != tt[:, 1]) & (tt[:, 1] != tt[:, 2]) & (tt[:, 0] != tt[:, 2])]
    _, first = np.unique(np.sort(tt, axis=1), axis=0, return_index=True)       # one of each
    return out, tt[np.sort(first)]


def unit(a): return a / np.linalg.norm(a)


def fit_plane(p):
    c = p.mean(axis=0)
    _, _, vt = np.linalg.svd(p - c, full_matrices=False)
    return c, vt[2]


def main(ply, desc, out):
    v, t = read_ply(ply)
    d = json.load(open(desc))
    lm = {k: np.array(x, dtype=np.float64) for k, x in d['LANDMARKS'].items()}
    C, A, OW, V, RW = lm['C'], lm['A'], lm['OW'], lm['V'], lm['RW']
    print(f"{d['ID']} {d['SIDE']}: {len(v)} vertices, {len(t)} triangles, size mm {np.ptp(v, axis=0).round(1)}")
    assert d['SIDE'] == 'RIGHT', 'the frame below is written for a right ear'
    v, t = simplify(v, t, GRID)
    print(f'simplified: {len(v)} vertices, {len(t)} triangles')

    # ---- parts. Along the line from the centre of the cochlea to the centre of the vestibule, the cochlea ends
    # where the vestibule begins; what lies further than the vestibule's own radius from its centre is canal.
    u = unit(V - C); span = np.linalg.norm(V - C)
    s = (v - C) @ u
    cochlea = s < 0.72 * span
    far = np.linalg.norm(v - V, axis=1) > 3.6
    canal = ~cochlea & far
    vestibule = ~cochlea & ~far
    # The anterior and posterior canals stand upright and share one limb (the common crus); the lateral canal lies
    # across them and joins the vestibule at both of its ends. So, a little way out from the vestibule, the canals
    # fall into two pieces: the lateral canal alone, and the other two joined. That tells the lateral canal apart
    # without knowing which way up the specimen is.
    def pieces(mask):
        idx = np.flatnonzero(mask); m = np.full(len(v), -1); m[idx] = np.arange(len(idx))
        e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [0, 2]]]); e = m[e[(m[e[:, 0]] >= 0) & (m[e[:, 1]] >= 0)]]
        parent = np.arange(len(idx))
        def find(x):
            while parent[x] != x: parent[x] = parent[parent[x]]; x = parent[x]
            return x
        for p, q in e:
            rp, rq = find(p), find(q)
            if rp != rq: parent[rp] = rq
        roots = np.array([find(i) for i in range(len(idx))])
        uq, cnt = np.unique(roots, return_counts=True)
        return [idx[roots == r] for r, c in sorted(zip(uq, cnt), key=lambda x: -x[1]) if c > 60]
    dV = np.linalg.norm(v - V, axis=1)
    for r in np.arange(3.4, 6.0, 0.1):
        pc = pieces(~cochlea & (dV > r))
        if len(pc) == 2: break
    else: raise SystemExit('the canals do not fall into two pieces')
    upright, lateral_only = pc
    print(f'canals part into two pieces {r:.1f} mm from the vestibule centre: {len(upright)} and {len(lateral_only)} vertices')
    c_l, n_l = fit_plane(v[lateral_only])
    if (v[upright].mean(axis=0) - c_l) @ n_l < 0: n_l = -n_l                 # superior: the side the upright canals are on
    # the upright piece holds two planes
    P2 = v[upright]; best = None
    for _ in range(1500):
        a, b, c = P2[rng.choice(len(P2), 3, replace=False)]
        n = np.cross(b - a, c - a); ln = np.linalg.norm(n)
        if ln < 1e-6: continue
        n /= ln
        inl = np.abs((P2 - a) @ n) < 0.7
        if best is None or inl.sum() > best.sum(): best = inl
    two = [fit_plane(P2[best]), fit_plane(P2[~best])]
    for _ in range(8):
        lab = np.stack([np.abs((P2 - c) @ n) for c, n in two], axis=1).argmin(axis=1)
        two = [fit_plane(P2[lab == k]) for k in range(2)]
    cents = [P2[lab == k].mean(axis=0) for k in range(2)]
    # the anterior (superior) canal is the one that rises higher above the plane of the lateral canal
    hi = [float(((P2[lab == k] - c_l) @ n_l).max()) for k in range(2)]
    ka = int(np.argmax(hi)); kp = 1 - ka
    (c_a, n_a), (c_p, n_p) = two[ka], two[kp]
    zc = unit(A - C)
    if n_a @ (C - c_a) < 0: n_a = -n_a                                        # both normals taken towards the cochlea (forwards)
    if n_p @ (C - c_p) < 0: n_p = -n_p
    ang = lambda a, b: round(float(np.degrees(np.arccos(np.clip(a @ b, -1, 1)))), 1)
    print('angles between canal planes: lateral/anterior', ang(n_l, n_a), ' lateral/posterior', ang(n_l, n_p), ' anterior/posterior', ang(n_a, n_p))
    print('upright canals rise', [round(h, 1) for h in (hi[ka], hi[kp])], 'mm above the lateral canal plane (anterior, posterior)')

    # every canal vertex (from the vestibule's own radius outwards) to the nearest of the three planes
    idx = np.flatnonzero(canal); P = v[idx]
    planes3 = [(c_a, n_a), (c_p, n_p), (c_l, n_l)]
    label = np.stack([np.abs((P - c) @ n) for c, n in planes3], axis=1).argmin(axis=1)      # 0 anterior, 1 posterior, 2 lateral
    known = np.full(len(v), -1); known[upright[lab == ka]] = 0; known[upright[lab == kp]] = 1; known[lateral_only] = 2
    label = np.where(known[idx] >= 0, known[idx], label)

    # ---- anatomical frame (lateral, anterior, superior). In life (mean orientations in the head's own frame, Della
    # Santina et al. 2005, and any anatomy text): the lateral canal's plane is pitched up some 20 degrees at the
    # front; the anterior canal stands across the petrous ridge, its plane running forwards and outwards, so that its
    # normal points forwards and inwards.
    def frame(primary, secondary):
        e1 = unit(primary); e2 = unit(secondary - (secondary @ e1) * e1); return np.stack([e1, e2, np.cross(e1, e2)])
    src = frame(n_l, n_a)
    tgt = frame(np.array([0.0, -0.37, 0.93]), np.array([-0.75, 0.65, 0.0]))            # in (lateral, anterior, superior)
    R = tgt.T @ src                                                                     # scan vector -> (L, A, S)
    w = (v - OW) @ R.T
    q = lambda p: ((p - OW) @ R.T).round(2)
    d_ = lambda n: (R @ n).round(2)
    print('in (lateral, anterior, superior), mm from the oval window:')
    print('  vestibule centre', q(V), ' cochlea centre', q(C), ' apex', q(A), ' round window', q(RW))
    print('  canal centres: lateral', q(c_l), ' anterior', q(c_a), ' posterior', q(c_p))
    print('  plane normals: lateral', d_(n_l), ' anterior', d_(n_a), ' posterior', d_(n_p), ' cochlear axis', d_(zc))
    checks = {
        'posterior canal normal points forwards and outwards (a right ear, not a mirrored one)': d_(n_p)[0] > 0.2 and d_(n_p)[1] > 0.2,
        'cochlea in front of the vestibule': q(C)[1] > q(V)[1],
        'cochlear axis points forwards and outwards': d_(zc)[1] > 0 and d_(zc)[0] > 0,
        'canals behind the cochlea': all(q(c)[1] < q(C)[1] for c in (c_l, c_a, c_p)),
        'posterior canal behind the anterior': q(c_p)[1] < q(c_a)[1],
        'vestibule medial to the oval window': q(V)[0] < 0,
        'lateral canal lateral to the vestibule': q(c_l)[0] > q(V)[0],
    }
    bad = [k for k, ok in checks.items() if not ok]
    for k, ok in checks.items(): print('  check:', k, '->', 'ok' if ok else 'NO')
    if bad: raise SystemExit('the frame does not agree with anatomy: nothing written')

    # ---- write: each triangle goes to the part most of its corners belong to
    part = np.full(len(v), 1)                      # 0 cochlea, 1 vestibule, 2 anterior, 3 posterior, 4 lateral
    part[cochlea] = 0
    part[idx] = label + 2
    tp = np.sort(part[t], axis=1)[:, 1]            # the middle of three = the majority (or the median)
    names = ['cochlea', 'vestibule', 'anterior-semicircular-canal', 'posterior-semicircular-canal', 'lateral-semicircular-canal']
    parts = {}
    for k, name in enumerate(names):
        tk = t[tp == k]
        used, inv = np.unique(tk, return_inverse=True)
        parts[name] = {'v': [[round(float(x), 3) for x in p] for p in w[used]], 't': inv.reshape(-1, 3).tolist()}
        print(f'  {name}: {len(used)} vertices, {len(tk)} triangles, size mm {np.ptp(w[used], axis=0).round(1)}')
    json.dump({'source': 'Wimmer et al. 2019, doi:10.5281/zenodo.3355272, CC BY 4.0', 'specimen': d['ID'], 'side': 'right',
               'frame': 'millimetres lateral, anterior, superior of the oval window', 'grid_mm': GRID,
               'landmarks': {'vestibule': q(V).tolist(), 'cochlea': q(C).tolist(), 'apex': q(A).tolist(), 'round_window': q(RW).tolist()},
               'parts': parts}, open(out, 'w'), separators=(',', ':'))


if __name__ == '__main__':
    main(*sys.argv[1:4])
