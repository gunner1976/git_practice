"""MakeHuman's fitted extras (eyes, eyebrows, eyelashes, hair): each vertex of such a mesh is tied to three vertices
of the body mesh, so it follows the body into whatever shape the body has been given."""
import numpy as np


def load_obj(path):
    v, vt, faces = [], [], []
    for line in open(path):
        p = line.split()
        if not p: continue
        if p[0] == 'v': v.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': vt.append([float(x) for x in p[1:3]])
        elif p[0] == 'f': faces.append([[int(c.split('/')[0]) - 1, int(c.split('/')[1]) - 1] for c in p[1:]])
    return np.array(v), np.array(vt), faces


def load_mhclo(path):
    scale, refs, weights, offsets, on = {}, [], [], [], False
    for line in open(path):
        p = line.split()
        if not p or p[0].startswith('#'): continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): scale['xyz'.index(p[0][0])] = (int(p[1]), int(p[2]), float(p[3]))
        elif p[0] == 'verts': on = True
        elif p[0] == 'delete_verts': on = False                         # (a list of body vertices the asset hides: not used here)
        elif on and len(p) == 9 and '.' in p[3]: refs.append([int(x) for x in p[:3]]); weights.append([float(x) for x in p[3:6]]); offsets.append([float(x) for x in p[6:9]])
        elif on and len(p) == 1 and p[0].lstrip('-').isdigit(): refs.append([int(p[0])] * 3); weights.append([1.0, 0, 0]); offsets.append([0.0, 0, 0])
    return scale, np.array(refs), np.array(weights), np.array(offsets)


def fit(mhclo_path, V):
    """the extra's vertices on a body whose vertices (all of them, helpers included) are V"""
    scale, refs, w, off = load_mhclo(mhclo_path)
    s = np.ones(3)
    for axis, (a, b, den) in scale.items(): s[axis] = abs(V[a][axis] - V[b][axis]) / den
    return (V[refs] * w[:, :, None]).sum(1) + off * s
