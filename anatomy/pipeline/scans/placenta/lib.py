"""Helpers shared by the two build scripts: reading a block of a big label TIFF, meshing a label mask, thinning it to a
triangle budget, a small painter's-algorithm renderer for the previews."""
import numpy as np
from scipy import ndimage as ndi
from skimage import measure
import fast_simplification


def read_block(path, z0, z1, y0, y1, x0, x1):
    """Voxels [z0:z1, y0:y1, x0:x1] of a multi-page label TIFF (one page per z), as uint8. Pages are read one at a time:
    the S-BIAD4303 label files are int64 and a whole volume (2010 x 1610 x 2010) would need 52 GB."""
    import tifffile
    with tifffile.TiffFile(path) as t:
        out = np.zeros((z1 - z0, y1 - y0, x1 - x0), np.uint8)
        for i, z in enumerate(range(z0, z1)):
            out[i] = t.pages[z].asarray()[y0:y1, x0:x1]
    return out


def bin_mean(a, k):
    """Fraction of label voxels in each k x k x k bin (float32)."""
    n = [s // k * k for s in a.shape]
    a = a[:n[0], :n[1], :n[2]]
    return a.reshape(n[0] // k, k, n[1] // k, k, n[2] // k, k).mean((1, 3, 5), dtype=np.float32)


def weld(v, f, decimals=3):
    """Merge coincident vertices (round, unique) and drop degenerate triangles."""
    key = np.round(np.asarray(v, np.float64), decimals)
    u, inv = np.unique(key, axis=0, return_inverse=True)
    f = inv.reshape(-1)[np.asarray(f, np.int64)]
    ok = (f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])
    return u.astype(np.float32), f[ok]


def surface(field, spacing, level=0.5, pad=True):
    """Marching cubes of a scalar field (index order z, y, x) at `level`. With pad=True a rim of zeros is added first so
    the surface is closed where the label meets the edge of the block. Returns vertices in (z, y, x) * spacing and
    triangles wound so that normals point out of the label."""
    if pad:
        field = np.pad(field, 1); off = -1.0
    else:
        off = 0.0
    v, f, _, _ = measure.marching_cubes(field, level)
    v = (v + off) * spacing
    # orientation: make the signed volume positive (outward normals) when the surface is closed
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    if np.einsum('ij,ij->i', a, np.cross(b, c)).sum() < 0:
        f = f[:, ::-1]
    return v.astype(np.float32), f.astype(np.int64)


def thin(v, f, target):
    """Weld, then reduce to about `target` triangles with fast_simplification (quadric edge collapse)."""
    v, f = weld(v, f)
    if len(f) > target:
        v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(target))
    return np.asarray(v, np.float32), np.asarray(f, np.uint32)


def area(v, f):
    v = np.asarray(v, np.float64); f = np.asarray(f, np.int64)
    return 0.5 * np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1).sum()


def volume(v, f):
    v = np.asarray(v, np.float64); f = np.asarray(f, np.int64)
    return np.einsum('ij,ij->i', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])).sum() / 6.0


def opening(mask, r):
    """Morphological opening of a mask by a ball of radius r voxels, done with two distance transforms."""
    er = ndi.distance_transform_edt(mask) > r
    return ndi.distance_transform_edt(~er) <= r


# ---------------------------------------------------------------- preview renderer
def render(ax, parts, colours, yaw=0.0, pitch=0.0, alpha=None, light=(0.3, 0.5, 0.8)):
    """Orthographic painter's-algorithm drawing of {name: (v, f)}; the camera looks down -z at yaw = pitch = 0, so the
    +z side of the model is what is seen. Back faces are culled, so an inside-out mesh shows as holes."""
    import matplotlib
    from matplotlib.collections import PolyCollection
    cy, sy, cp, sp = np.cos(np.deg2rad(yaw)), np.sin(np.deg2rad(yaw)), np.cos(np.deg2rad(pitch)), np.sin(np.deg2rad(pitch))
    r = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    light = np.asarray(light, float) / np.linalg.norm(light)
    polys, cols, depth = [], [], []
    for name, (v, f) in parts.items():
        p = np.asarray(v, np.float64) @ r.T
        t = p[np.asarray(f, np.int64)]
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); ln = np.linalg.norm(n, axis=1); ln[ln == 0] = 1; n /= ln[:, None]
        keep = n[:, 2] > 0
        t, n = t[keep], n[keep]
        s = np.clip(n @ light, 0, 1)
        c = np.asarray(matplotlib.colors.to_rgb(colours[name]))
        rgb = np.clip(c[None] * (0.35 + 0.65 * s[:, None]), 0, 1)
        a = (alpha or {}).get(name, 1.0)
        cols.append(np.concatenate([rgb, np.full((len(rgb), 1), a)], 1)); polys.append(t[:, :, :2]); depth.append(t[:, :, 2].mean(1))
    polys = np.concatenate(polys); cols = np.concatenate(cols); o = np.argsort(np.concatenate(depth))
    ax.add_collection(PolyCollection(polys[o], facecolors=cols[o], edgecolors='none', antialiaseds=False))
    ax.set_aspect('equal'); ax.autoscale_view()
