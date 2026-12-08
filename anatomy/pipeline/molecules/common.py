"""Real molecules for the microscope scenes: atom coordinates from the Protein Data Bank (CC0) turned into meshes.

Nothing is modelled by hand here. A surface is the level set of a density made by putting a small Gaussian on every
atom; a backbone is a tube through the alpha carbons; an atom is a ball at its coordinates. Lengths are nanometres.
"""
import os, shlex, sys
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.interpolate import CubicSpline
from skimage import measure
import fast_simplification
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'skin'))
from glbwrite import Writer   # noqa: E402


def read_cif(path):
    """The atoms of an mmCIF file (first model): a dict of arrays. Coordinates in nanometres."""
    cols, rows, in_loop, in_atoms = [], [], False, False
    for line in open(path):
        s = line.strip()
        if s == 'loop_': in_loop, in_atoms = True, False; continue
        if in_loop and s.startswith('_atom_site.'): cols.append(s.split('.')[1]); in_atoms = True; continue
        if in_loop and s.startswith('_'): in_atoms = False; continue
        if in_atoms and cols:
            if not s or s == '#': in_loop = in_atoms = False; continue
            rows.append(shlex.split(s) if ("'" in s or '"' in s) else s.split())
    c = {k: i for i, k in enumerate(cols)}
    get = lambda k: np.array([r[c[k]] for r in rows])
    model = get('pdbx_PDB_model_num') if 'pdbx_PDB_model_num' in c else np.array(['1'] * len(rows))
    keep = model == model[0]
    alt = get('label_alt_id'); keep &= (alt == '.') | (alt == 'A') | (alt == '?')
    xyz = np.stack([get('Cartn_x'), get('Cartn_y'), get('Cartn_z')], 1).astype(float) / 10.0
    seq = get('auth_seq_id' if 'auth_seq_id' in c else 'label_seq_id')
    out = dict(group=get('group_PDB'), el=get('type_symbol'), name=get('label_atom_id'), res=get('label_comp_id'),
               chain=get('auth_asym_id' if 'auth_asym_id' in c else 'label_asym_id'), lchain=get('label_asym_id'), entity=get('label_entity_id'),
               seq=np.array([int(x) if x.lstrip('-').isdigit() else -9999 for x in seq]), xyz=xyz)
    return {k: v[keep] for k, v in out.items()}


def ranges(path, kind):
    """Helices ('helix') or strands ('sheet') declared in the file: (sheet or helix id, chain, first residue, last residue)."""
    want = '_struct_conf.' if kind == 'helix' else '_struct_sheet_range.'
    cols, rows, on = [], [], False
    for line in open(path):
        s = line.strip()
        if s.startswith(want): cols.append(s.split('.')[1].split()[0]); on = True; continue
        if on:
            if not s or s == '#' or s.startswith('_') or s == 'loop_': on = False; continue
            rows.append(s.split())
    c = {k: i for i, k in enumerate(cols)}
    out = []
    for r in rows:
        if len(r) < len(cols): continue
        if kind == 'helix': out.append((r[c['id']], r[c['beg_auth_asym_id']], int(r[c['beg_auth_seq_id']]), int(r[c['end_auth_seq_id']])))
        else: out.append((r[c['sheet_id']], r[c['beg_auth_asym_id']], int(r[c['beg_auth_seq_id']]), int(r[c['end_auth_seq_id']])))
    return out


def normals(v, f):
    n = np.zeros_like(v); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    for k in range(3): np.add.at(n, f[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def surface(xyz, tris, spacing=0.1, sigma=0.17, level=0.45):
    """The molecular surface of these atoms: a Gaussian of width `sigma` on each, cut where the density of one lone atom
    would have fallen to `level` of its peak (about a van der Waals radius out), thinned to about `tris` triangles."""
    pad = 4 * sigma + spacing
    lo = xyz.min(0) - pad; n = np.ceil((xyz.max(0) + pad - lo) / spacing).astype(int) + 1
    grid = np.zeros(n, np.float32); idx = np.round((xyz - lo) / spacing).astype(int)
    np.add.at(grid, (idx[:, 0], idx[:, 1], idx[:, 2]), 1.0)
    sv = sigma / spacing; grid = gaussian_filter(grid, sv, mode='constant')
    peak = 1.0 / ((2 * np.pi) ** 1.5 * sv ** 3)
    v, f, _, _ = measure.marching_cubes(grid, level * peak)
    v = v * spacing + lo; f = f[:, ::-1].astype(np.int64)        # outward-facing
    if len(f) > tris:
        v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(tris))
    return v.astype(np.float32), f.astype(np.uint32)


def tube(points, radius, sides=8, per=6, closed_ends=True):
    """A smooth tube through points (a spline through them, a ring of `sides` vertices every 1/`per` of a step)."""
    p = np.asarray(points, float); t = np.arange(len(p))
    cs = CubicSpline(t, p, bc_type='natural') if len(p) > 2 else None
    tt = np.linspace(0, len(p) - 1, (len(p) - 1) * per + 1)
    c = cs(tt) if cs is not None else p[0] + (p[1] - p[0]) * tt[:, None]
    d = np.gradient(c, axis=0); d /= np.maximum(np.linalg.norm(d, axis=1, keepdims=True), 1e-12)
    up = np.array([0.0, 0.0, 1.0]) if abs(d[0][2]) < 0.9 else np.array([1.0, 0.0, 0.0])
    u = np.cross(d[0], up); u /= np.linalg.norm(u)
    v, f = [], []
    for i in range(len(c)):
        u = u - d[i] * np.dot(u, d[i]); u /= np.maximum(np.linalg.norm(u), 1e-12); w = np.cross(d[i], u)
        for k in range(sides):
            a = 2 * np.pi * k / sides; v.append(c[i] + radius * (np.cos(a) * u + np.sin(a) * w))
    for i in range(len(c) - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides
            f += [[a, b, a + sides], [b, b + sides, a + sides]]
    v = np.array(v, np.float32); f = np.array(f, np.uint32)
    if closed_ends:
        n0 = len(v); v = np.vstack([v, c[0], c[-1]]).astype(np.float32); last = (len(c) - 1) * sides
        caps = [[n0, (k + 1) % sides, k] for k in range(sides)] + [[n0 + 1, last + k, last + (k + 1) % sides] for k in range(sides)]
        f = np.vstack([f, np.array(caps, np.uint32)])
    return v, f


_ICO = None
def balls(centres, radius, detail=1):
    """A ball at each point."""
    global _ICO
    if _ICO is None:
        import trimesh
        _ICO = {d: trimesh.creation.icosphere(subdivisions=d, radius=1.0) for d in (0, 1, 2)}
    m = _ICO[detail]; bv, bf = np.asarray(m.vertices, np.float32), np.asarray(m.faces, np.uint32)
    c = np.asarray(centres, np.float32).reshape(-1, 3)
    v = (bv[None] * radius + c[:, None]).reshape(-1, 3)
    f = (bf[None] + (np.arange(len(c)) * len(bv))[:, None, None]).reshape(-1, 3)
    return v.astype(np.float32), f.astype(np.uint32)


def sticks(pairs, radius, sides=5):
    """A straight rod for each pair of points."""
    vs, fs, n = [], [], 0
    for a, b in pairs:
        v, f = tube([a, b], radius, sides, 1, closed_ends=False); vs.append(v); fs.append(f + n); n += len(v)
    return (np.vstack(vs), np.vstack(fs)) if vs else (np.zeros((0, 3), np.float32), np.zeros((0, 3), np.uint32))


def join(parts):
    vs, fs, n = [], [], 0
    for v, f in parts:
        if not len(f): continue
        vs.append(np.asarray(v, np.float32)); fs.append(np.asarray(f, np.uint32) + n); n += len(v)
    return np.vstack(vs), np.vstack(fs)


def save(path, meshes):
    """Write named meshes ({name: (vertices, triangles)}) as one GLB, one node each."""
    w = Writer(); w.doc['asset']['generator'] = 'anatomy/pipeline/molecules'; mat = w.material('tissue_organ'); total = 0
    for name, (v, f) in meshes.items():
        w.node(name, [(mat, v, normals(v.astype(np.float64), f.astype(np.int64)), None, f)]); total += len(f)
    w.save(path); print(f'{os.path.basename(path)}: {len(meshes)} meshes, {total} triangles, {os.path.getsize(path) / 1e6:.2f} MB')


def entities(path):
    """What each entity of the file is: {entity id: description}."""
    cols, rows, on, pending = [], [], False, ''
    lines = open(path).read().split('\n'); i = 0; out = {}
    while i < len(lines):
        s = lines[i].strip()
        if s.startswith('_entity.'):
            # either a loop (columns then rows) or a single record (key value pairs)
            block = []
            while i < len(lines) and lines[i].strip() != '#': block.append(lines[i]); i += 1
            keys = [b.strip().split()[0].split('.')[1] for b in block if b.strip().startswith('_entity.')]
            rest = [b for b in block if not b.strip().startswith('_entity.')]
            if any(len(b.strip().split(None, 1)) > 1 for b in block if b.strip().startswith('_entity.')):       # single record
                rec = {}
                for b in block:
                    if b.strip().startswith('_entity.'):
                        p = b.strip().split(None, 1); rec[p[0].split('.')[1]] = shlex.split(p[1])[0] if len(p) > 1 else ''
                out[rec.get('id', '1')] = rec.get('pdbx_description', '')
            else:
                toks = []
                text = '\n'.join(rest)
                # semicolon-delimited multi-line values become one token
                parts = text.split('\n;')
                flat = []
                for k, seg in enumerate(parts):
                    if k % 2 == 1: flat.append(seg.replace('\n', ' ').strip())
                    else: flat += shlex.split(seg)
                for r in range(0, len(flat) - len(keys) + 1, len(keys)):
                    rec = dict(zip(keys, flat[r:r + len(keys)])); out[rec['id']] = rec.get('pdbx_description', '')
            break
        i += 1
    return out
