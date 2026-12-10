"""Reading and measuring SWC tracings (NeuroMorpho.Org 'CNG version', micrometres).

An SWC file is a tree of points: id, type (1 soma, 2 axon, 3 basal dendrite, 4 apical dendrite), x, y, z, radius, parent id.
"""
import numpy as np

NAMES = {1: 'soma', 2: 'axon', 3: 'basal_dendrites', 4: 'apical_dendrites'}


def read(path):
    """-> dict(id, type, xyz (N,3), r, parent index (-1 for roots), header lines)."""
    ids, typ, xyz, r, par, head = [], [], [], [], [], []
    with open(path, encoding='utf-8', errors='replace') as fh:
        for line in fh:
            s = line.strip()
            if not s: continue
            if s.startswith('#'): head.append(s); continue
            p = s.split()
            if len(p) < 7: continue
            ids.append(int(float(p[0]))); typ.append(int(float(p[1]))); xyz.append([float(p[2]), float(p[3]), float(p[4])])
            r.append(float(p[5])); par.append(int(float(p[6])))
    ids = np.array(ids); index = {int(i): k for k, i in enumerate(ids)}
    pidx = np.array([index.get(int(p), -1) for p in par])
    return dict(id=ids, type=np.array(typ), xyz=np.array(xyz, float), r=np.array(r, float), parent=pidx, head=head)


def children(n):
    ch = [[] for _ in range(len(n['parent']))]
    for i, p in enumerate(n['parent']):
        if p >= 0: ch[p].append(i)
    return ch


def soma_info(n):
    """Soma as NeuroMorpho standardises it: usually three points (centre and two at +-radius), or a contour or a single
    point. Returns (centre, radius of the sphere, how it is recorded)."""
    s = np.where(n['type'] == 1)[0]
    if len(s) == 0: return None, 0.0, 'no soma recorded'
    c = n['xyz'][s[0]]
    if len(s) == 1: return c, float(n['r'][s[0]]), '1 point'
    if len(s) == 3: return c, float(n['r'][s[0]]), '3 points (centre + two at one radius)'
    return n['xyz'][s].mean(0), float(max(n['r'][s].max(), np.linalg.norm(n['xyz'][s] - n['xyz'][s].mean(0), axis=1).mean())), f'{len(s)} points'


def measure(n):
    """Lengths, counts and sizes from the tracing itself, in micrometres."""
    t, x, r, p = n['type'], n['xyz'], n['r'], n['parent']
    ch = children(n)
    has = p >= 0
    seg = np.zeros(len(t)); seg[has] = np.linalg.norm(x[has] - x[p[has]], axis=1)
    out = {}
    c, sr, how = soma_info(n)
    out['soma_recorded_as'] = how; out['soma_diameter'] = 2 * sr
    for code, name in ((2, 'axon'), (3, 'basal'), (4, 'apical')):
        m = (t == code) & has
        out[name + '_length'] = float(seg[m].sum())
        if m.any():
            out[name + '_mean_diameter'] = float((2 * r[m] * seg[m]).sum() / max(seg[m].sum(), 1e-9))   # length-weighted
            out[name + '_min_diameter'] = float(2 * r[m].min()); out[name + '_max_diameter'] = float(2 * r[m].max())
            out[name + '_distinct_radii'] = int(len(np.unique(np.round(r[m], 4))))
    d = ((t == 3) | (t == 4)) & has
    out['dendrite_length'] = float(seg[d].sum())
    out['dendrite_mean_diameter'] = float((2 * r[d] * seg[d]).sum() / max(seg[d].sum(), 1e-9)) if d.any() else 0.0
    out['dendrite_surface'] = float((2 * np.pi * r[d] * seg[d]).sum())
    nd = (t == 3) | (t == 4)
    nch = np.array([sum(1 for k in c2 if t[k] == t[i]) for i, c2 in enumerate(ch)])
    out['dendrite_branch_points'] = int(((nch >= 2) & nd).sum()); out['dendrite_tips'] = int(((np.array([len(c2) for c2 in ch]) == 0) & nd).sum())
    out['axon_branch_points'] = int(((nch >= 2) & (t == 2)).sum()); out['axon_tips'] = int(((np.array([len(c2) for c2 in ch]) == 0) & (t == 2)).sum())
    # primary dendrites (stems): dendrite points whose parent is soma
    out['dendrite_stems'] = int(sum(1 for i in range(len(t)) if nd[i] and p[i] >= 0 and t[p[i]] == 1))
    out['points'] = int(len(t))
    for code, name in ((0, 'all'), (34, 'dendrites'), (2, 'axon')):
        m = np.ones(len(t), bool) if code == 0 else ((t == 3) | (t == 4) | (t == 1)) if code == 34 else (t == 2)
        if m.any(): out[name + '_extent_xyz'] = [float(v) for v in (x[m].max(0) - x[m].min(0))]
    # longest path from the soma along dendrites, and the furthest dendrite point in a straight line
    path = np.zeros(len(t))
    for i in range(len(t)):                                   # SWC parents precede children in CNG files; fall back if not
        if p[i] >= 0: path[i] = path[p[i]] + seg[i]
    if nd.any() and c is not None:
        out['dendrite_max_path'] = float(path[nd].max()); out['dendrite_max_radial'] = float(np.linalg.norm(x[nd] - c, axis=1).max())
    return out
