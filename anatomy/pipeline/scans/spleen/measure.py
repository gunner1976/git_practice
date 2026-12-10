"""Measurements taken from the downloaded meshes (all lengths in micrometres, the unit the meshes are stored in)."""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from meshlib import compact, components, face_area, signed_volume_terms, centroids


def voxelise(v, f, lo, shape, h):
    """Solid voxelisation of a WATERTIGHT mesh by ray parity along z. Voxel (i,j,k) has its centre at
    lo + (i+.5, j+.5, k+.5)*h. Only triangles over the xy window are touched, so a window can be cut out of a
    large closed mesh without sealing the cut."""
    nx, ny, nz = shape
    eps = np.array([0.000314159, 0.000271828])          # keeps sample points off triangle edges
    p = (v[:, :2] - np.array(lo[:2])[None, :]) / h - 0.5 - eps[None, :]
    t = p[f]
    zz = v[:, 2][f]
    i0 = np.ceil(t[:, :, 0].min(1)).astype(np.int64); i1 = np.floor(t[:, :, 0].max(1)).astype(np.int64)
    j0 = np.ceil(t[:, :, 1].min(1)).astype(np.int64); j1 = np.floor(t[:, :, 1].max(1)).astype(np.int64)
    i0 = np.maximum(i0, 0); j0 = np.maximum(j0, 0); i1 = np.minimum(i1, nx - 1); j1 = np.minimum(j1, ny - 1)
    ok = (i1 >= i0) & (j1 >= j0)
    t, zz, i0, i1, j0, j1 = t[ok], zz[ok], i0[ok], i1[ok], j0[ok], j1[ok]
    w = i1 - i0 + 1; hh = j1 - j0 + 1
    grid = np.zeros(nx * ny * (nz + 1), np.uint8)
    a, b, c = t[:, 0], t[:, 1], t[:, 2]
    den = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    good = np.abs(den) > 1e-12
    for di in range(int(w.max()) if len(w) else 0):
        si = good & (di < w)
        if not si.any():
            break
        for dj in range(int(hh[si].max())):
            s = si & (dj < hh)
            if not s.any():
                break
            px = (i0[s] + di).astype(np.float64); py = (j0[s] + dj).astype(np.float64)
            A, B, C, d = a[s], b[s], c[s], den[s]
            l1 = ((B[:, 0] - px) * (C[:, 1] - py) - (B[:, 1] - py) * (C[:, 0] - px)) / d
            l2 = ((C[:, 0] - px) * (A[:, 1] - py) - (C[:, 1] - py) * (A[:, 0] - px)) / d
            l3 = 1.0 - l1 - l2
            ins = (l1 >= 0) & (l2 >= 0) & (l3 >= 0)
            if not ins.any():
                continue
            z = l1[ins] * zz[s][ins, 0] + l2[ins] * zz[s][ins, 1] + l3[ins] * zz[s][ins, 2]
            k = np.ceil((z - lo[2]) / h - 0.5).astype(np.int64)
            k = np.clip(k, 0, nz)
            idx = ((i0[s][ins] + di) * ny + (j0[s][ins] + dj)) * (nz + 1) + k
            np.bitwise_xor.at(grid, idx, 1)
    grid = grid.reshape(nx, ny, nz + 1)
    return np.bitwise_xor.accumulate(grid, axis=2)[:, :, :nz].astype(bool)


def pct(x, qs=(10, 25, 50, 75, 90)):
    x = np.asarray(x, float)
    return {f'p{q}': round(float(np.percentile(x, q)), 2) for q in qs} | {'n': int(len(x)), 'mean': round(float(x.mean()), 2)}


def local_diameter(solid, h, inset=0):
    """Diameter of the largest sphere that fits inside the solid, sampled along its thinned centre lines:
    2*EDT - h at every voxel of the 3D skeleton (Lee thinning). `inset` voxels at the window edge are ignored."""
    from skimage.morphology import skeletonize
    edt = ndimage.distance_transform_edt(solid, sampling=h).astype(np.float32)
    sk = skeletonize(solid).astype(bool)
    if inset:
        m = np.zeros_like(sk); m[inset:-inset, inset:-inset, :] = True
        sk &= m
    d = 2.0 * edt[sk] - h
    return d[d > 0]


def component_table(v, f, min_volume=0.0):
    """Per connected component of a watertight mesh: volume, area, 4V/A (the diameter of the cylinder with the same
    volume-to-surface ratio), PCA extents (longest, middle, shortest) and bounding box."""
    v, f = compact(v, f)
    nc, vl, fl = components(len(v), f)
    ar = np.bincount(fl, weights=face_area(v, f), minlength=nc)
    vol = np.bincount(fl, weights=signed_volume_terms(v, f), minlength=nc)
    order = np.argsort(vl, kind='stable'); starts = np.searchsorted(vl[order], np.arange(nc + 1))
    rows = []
    for k in range(nc):
        if vol[k] < min_volume:
            continue
        p = v[order[starts[k]:starts[k + 1]]]
        q = p - p.mean(0)
        w, e = np.linalg.eigh(q.T @ q)
        ext = np.sort(np.ptp(q @ e, axis=0))[::-1]
        rows.append(dict(volume=float(vol[k]), area=float(ar[k]), d_hyd=float(4 * vol[k] / ar[k]), length=float(ext[0]),
                         mid=float(ext[1]), short=float(ext[2]), lo=p.min(0), hi=p.max(0), centre=p.mean(0)))
    return rows


def min_gap(points_by_comp, tree):
    return np.array([tree.query(p)[0].min() for p in points_by_comp])


def voxelise_vote(v, f, lo, shape, h):
    """Ray-parity voxelisation along z, x and y, majority vote: tolerates the few open edges of a nearly closed mesh
    (a leak shows up as a streak along one axis only and is out-voted by the other two)."""
    lo = np.asarray(lo, float)
    votes = voxelise(v, f, lo, shape, h).astype(np.uint8)
    for perm in ((1, 2, 0), (2, 0, 1)):                       # put x, then y, in the ray direction
        s = voxelise(v[:, perm], f, lo[list(perm)], tuple(shape[p] for p in perm), h)
        votes += np.transpose(s, np.argsort(perm)).astype(np.uint8)
    return votes >= 2


def resample_solid(v, f, h_fine=2.0, factor=3, pad=2):
    """The same solid at a coarser resolution: occupancy of the mesh interior on a grid of h_fine*factor (the share of
    each coarse cell that lies inside the surface), then marching cubes at 50 %. Returns (vertices, faces, volumes)."""
    from skimage import measure as skm
    H = h_fine * factor
    lo = v.min(0) - pad * H
    n = np.ceil((v.max(0) + pad * H - lo) / H).astype(int)
    shape = tuple(int(a) * factor for a in n)
    solid = voxelise_vote(v, f, lo, shape, h_fine)
    occ = solid.reshape(n[0], factor, n[1], factor, n[2], factor).mean((1, 3, 5)).astype(np.float32)
    occ = ndimage.gaussian_filter(occ, 0.7)
    # iso level that keeps the volume: as many coarse cells above the level as the fine solid fills
    k = int(round(solid.sum() / factor ** 3))
    level = float(np.clip(np.sort(occ.ravel())[::-1][k], 0.2, 0.6))
    vv, ff, _, _ = skm.marching_cubes(occ, level=level, spacing=(H, H, H))
    vv = vv + lo[None, :] + H / 2.0
    # skimage orders faces so that normals point towards LOWER values = outwards here; make sure via signed volume
    sv = np.einsum('ij,ij->i', vv[ff[:, 0]], np.cross(vv[ff[:, 1]], vv[ff[:, 2]])).sum() / 6.0
    if sv < 0:
        ff = ff[:, ::-1]
    return vv.astype(np.float64), ff.astype(np.int64), {'fine_voxel_volume_um3': float(solid.sum() * h_fine ** 3),
                                                        'coarse_surface_volume_um3': float(abs(sv)), 'iso_level': level,
                                                        'coarse_cell_um': H}
