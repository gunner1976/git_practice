"""Shared helpers for the H01 cortex scene: bucket paths, the column geometry, cached mesh fetching.

H01 = Shapson-Coe et al., Science 384, eadk4858 (2024), "A petavoxel fragment of human cerebral cortex reconstructed at
nanoscale resolution". Public bucket gs://h01-release (CC BY 4.0, https://h01-release.storage.googleapis.com/data.html).
All dataset coordinates used here are micrometres on the release's own grid (8 x 8 x 33 nm voxels; x, y in the section
plane, z across the 5,293 slices); cloud-volume returns mesh vertices in nanometres, which fetch_mesh() divides by 1000.

KNOWN ARTEFACT, NOT CORRECTED HERE. The paper's Methods: "Because cutting these sections caused compression by 28% in
the cutting direction, we adjusted for this by correcting the pixel size to 5.55 x 4 nm". The release's grid keeps the
uncorrected pixel, and to_column() below is a pure rotation of that grid. check_compression.py measures what the data
show: cell bodies are 0.71-0.75 times as wide along dataset x as along y or z (so x is the cutting direction), but
capillary directions are short along x by only about 0.88, and layer borders stay perpendicular to the apical dendrites
on the uncorrected grid, which a uniform stretch of x by 5.55/4 would undo (they would lean 16 degrees).
"""
import os
import numpy as np

BUCKET = 'precomputed://https://storage.googleapis.com/h01-release/data/'
LAYERS = {
    'proofread': BUCKET + '20210601/proofread_104',        # 104 manually proofread neurons
    'c3': BUCKET + '20210601/c3',                          # automatic segmentation (conservative agglomeration)
    'cell_bodies': BUCKET + '20210601/cell_bodies',        # soma masks, ids = soma_id of somas.csv
    'vessels': BUCKET + '20210601/blood_vessels_segmented',
    'layers': BUCKET + '20240125/layers',                  # cortical layers, 2024 revision
}

# --- geometry of the column -------------------------------------------------------------------------------------
# The layer annotation is a set of circular arcs in the section plane, extruded through z. Least-squares circles
# through the L1/L2 .. L4/L5 borders share one centre to within 50 um (measure.py prints the fits; the two deepest
# borders are arcs about another centre); the column axis is a ray from the mean of those four centres.
CENTRE = np.array([1152.0, 2433.0])      # um, centre of the L1/L2..L4/L5 border circles
THETA = np.deg2rad(-42.0)                # direction of the column axis in the section plane (toward the pia)
E_R = np.array([np.cos(THETA), np.sin(THETA)])     # toward the pia
E_T = np.array([np.sin(THETA), -np.cos(THETA)])    # across the column; E_T x E_R = +z, so the rotation is proper
HALF_W = 320.0                           # half width of the column, um
U_MIN, U_MAX = 600.0, 2900.0             # along the axis: 40 um of white matter .. 50 um above the tissue surface
Z_MIN, Z_MAX = 0.0, 175.0                # the whole thickness of the imaged slab
ORIGIN = np.array([0.0, (U_MIN + U_MAX) / 2, (Z_MIN + Z_MAX) / 2])


def to_column(p):
    """dataset um (N,3) -> scene frame um: x across the column, y toward the pia, z through the slab; centred.
    The cell bodies of the proofread neurons all lie near the z = 0 face of the slab, so that face is turned to +z
    (toward the viewer): x and z are both reversed, which keeps the transform a pure rotation (no mirroring)."""
    p = np.asarray(p, dtype=np.float64)
    q = p[:, :2] - CENTRE
    out = np.stack([-(q @ E_T), q @ E_R, -p[:, 2]], axis=1)
    return out - ORIGIN * np.array([1.0, 1.0, -1.0])


def depth_axis(p):
    """dataset um (N,3) -> (u along the axis from CENTRE, v across) in um."""
    q = np.asarray(p, dtype=np.float64)[:, :2] - CENTRE
    return q @ E_R, q @ E_T


_cv = {}


def volume(layer, **kw):
    from cloudvolume import CloudVolume
    key = (layer, tuple(sorted(kw.items())))
    if key not in _cv:
        _cv[key] = CloudVolume(LAYERS[layer], progress=False, use_https=True, **kw)
    return _cv[key]


def fetch_mesh(dl, layer, segid, lod):
    """Mesh of one segment at one level of detail, in dataset um. Cached in <dl>/meshes/<layer>/<id>_lod<k>.npz.
    lod counts from 0 (finest); lod=-1 asks for the coarsest the segment has."""
    d = os.path.join(dl, 'meshes', layer)
    os.makedirs(d, exist_ok=True)
    f = os.path.join(d, '%d_lod%d.npz' % (segid, lod))
    if os.path.exists(f):
        z = np.load(f)
        return z['v'], z['f']
    cv = volume(layer)
    use = lod
    if lod < 0:
        use = 0
        for k in range(8, -1, -1):
            try:
                m = cv.mesh.get(segid, lod=k)
                use = k
                break
            except Exception as e:      # "LOD value out of range": step down
                if 'out of range' not in str(e):
                    raise
    else:
        m = cv.mesh.get(segid, lod=use)
    m = m[segid] if isinstance(m, dict) else m
    v = np.asarray(m.vertices, dtype=np.float32) / 1000.0
    fc = np.asarray(m.faces, dtype=np.uint32)
    np.savez_compressed(f, v=v, f=fc, lod=use)
    return v, fc


def weld(v, f, tol=1e-3):
    """Merge duplicate vertices (round to tol um and unique), drop degenerate and duplicate triangles."""
    key = np.round(np.asarray(v, dtype=np.float64) / tol).astype(np.int64)
    _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    v2 = np.asarray(v)[idx]
    f2 = inv[np.asarray(f, dtype=np.int64)]
    ok = (f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])
    f2 = f2[ok]
    s = np.sort(f2, axis=1)
    _, keep = np.unique(s, axis=0, return_index=True)
    f2 = f2[np.sort(keep)]
    return v2.astype(np.float32), f2.astype(np.uint32)


def compact(v, f):
    used = np.unique(f)
    remap = np.full(len(v), -1, dtype=np.int64)
    remap[used] = np.arange(len(used))
    return v[used], remap[f].astype(np.uint32)


def components(f, n):
    """Connected-component label per vertex (by shared vertices)."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    f = np.asarray(f, dtype=np.int64)
    i = np.concatenate([f[:, 0], f[:, 1]])
    j = np.concatenate([f[:, 1], f[:, 2]])
    g = coo_matrix((np.ones(len(i), dtype=np.int8), (i, j)), shape=(n, n))
    return connected_components(g, directed=False)[1]


def signed_volume(v, f):
    v = np.asarray(v, dtype=np.float64)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    return float(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6.0)


def area(v, f):
    v = np.asarray(v, dtype=np.float64)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    return float(np.linalg.norm(np.cross(b - a, c - a), axis=1).sum() / 2.0)


def clip_halfspace(v, f, axis, sign, limit):
    """Keep the part of a triangle mesh with sign * coordinate[axis] <= limit; triangles that cross are cut."""
    v = np.asarray(v, dtype=np.float64)
    d = sign * v[:, axis] - limit
    inside = d <= 0
    fi = inside[f]
    n_in = fi.sum(1)
    out_v, out_f = [v], [f[n_in == 3]]
    base = len(v)
    new_v, new_f = [], []
    for tri in f[(n_in == 1) | (n_in == 2)]:
        poly = []
        for a, b in ((tri[0], tri[1]), (tri[1], tri[2]), (tri[2], tri[0])):
            if inside[a]:
                poly.append(v[a])
            if inside[a] != inside[b]:
                t = d[a] / (d[a] - d[b])
                poly.append(v[a] + t * (v[b] - v[a]))
        k = base + len(new_v)
        new_v += poly
        for j in range(1, len(poly) - 1):
            new_f.append([k, k + j, k + j + 1])
    if new_v:
        out_v.append(np.array(new_v)); out_f.append(np.array(new_f, dtype=f.dtype))
    return compact(np.vstack(out_v), np.vstack(out_f).astype(np.int64))


def clip_box(v, f, half):
    """Clip a triangle mesh to the box |coordinate| <= half (three numbers)."""
    for axis in range(3):
        for sign in (1, -1):
            if len(f):
                v, f = clip_halfspace(v, f, axis, sign, half[axis])
    return v, f


def layer_labels(dl):
    """The cortical-layer label volume (2024 revision) at 4 x 4 x 4.2 um: uint8 array [x, y, z], 1..6 = layers 1..6,
    7 = white matter, 0 = not annotated. Returns (labels, voxel size um). Cached in <dl>."""
    f = os.path.join(dl, 'layers_20240125_mip3_4000nm.npy')
    if os.path.exists(f):
        return np.load(f), np.array([4.0, 4.0, 4.224])
    cv = volume('layers', mip=3, fill_missing=True)
    lab = np.asarray(cv[:, :, :])[..., 0]
    np.save(f, lab)
    return lab, np.array(cv.resolution, dtype=np.float64) / 1000.0


def from_column(q):
    """scene um (N,3) -> dataset um; the inverse of to_column."""
    q = np.asarray(q, dtype=np.float64)
    u = q[:, 1] + ORIGIN[1]
    v = -q[:, 0]
    xy = CENTRE + u[:, None] * E_R + v[:, None] * E_T
    return np.column_stack([xy, ORIGIN[2] - q[:, 2]])


def tissue_mask(dl):
    """Where the automatic segmentation c3 has any label, at 4.1 x 4.1 x 4.2 um: bool array [x, y, z] and voxel size.
    Used to find the outer surface of the tissue. Cached in <dl>/labels/c3/."""
    f = os.path.join(dl, 'labels', 'c3', 'tissue_mip9_4um.npy')
    if os.path.exists(f):
        return np.load(f), np.array([4.096, 4.096, 4.224])
    os.makedirs(os.path.dirname(f), exist_ok=True)
    cv = volume('c3', mip=9, fill_missing=True)
    out = np.zeros(cv.shape[:3], dtype=bool)
    for x0 in range(0, cv.shape[0], 256):
        a = np.asarray(cv[x0:min(x0 + 256, cv.shape[0]), :, :])[..., 0]
        out[x0:x0 + a.shape[0]] = a > 0
    np.save(f, out)
    return out, np.array(cv.resolution, dtype=np.float64) / 1000.0
