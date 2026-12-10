"""From label volumes to surfaces for one cell: the membrane as a thin closed shell cut by a plane, solids, and swarms of small objects."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, meshutil as M
from scipy import ndimage as ndi


def signed_distance(mask, res):
    """Distance (nm) to the surface of a mask, positive inside; the surface lies half a voxel beyond the last voxel centre."""
    h = float(np.mean(res)) / 2
    din = ndi.distance_transform_edt(mask, sampling=res).astype(np.float32); dout = ndi.distance_transform_edt(~mask, sampling=res).astype(np.float32)
    return np.where(mask, din - h, h - dout)


def shell(mask, res, origin, thick_nm, cut_y_nm, budget, sigma=1.0):
    """The surface of `mask` as a closed shell `thick_nm` thick (centred on the surface), kept only below the plane
    y = cut_y_nm (data frame); flat and closed at the cut. Returns (v nm, f, area of the outer face nm2)."""
    phi = ndi.gaussian_filter(signed_distance(mask, res), sigma, mode='nearest')
    y = (origin[1] + np.arange(mask.shape[1]) * res[1]).astype(np.float32)[None, :, None]
    g = np.minimum(np.minimum(phi + thick_nm / 2, thick_nm / 2 - phi), cut_y_nm - y)
    v, f = M.surface(g, res, origin, level=0.0, cap=True)
    v, f = M.weld(v, f, 1.0)
    vo, fo = M.surface(np.where(y < cut_y_nm, phi, -1e3).astype(np.float32), res, origin, level=0.0, cap=True)       # the membrane itself (below the cut), for its area
    v, f = M.decimate(v, f, budget, tol=1.0)
    return v, f, M.area(vo, fo)


def solid(mask, res, origin, budget, sigma=1.0, level=0.5, min_area_nm2=0.0, per_object=False, min_tris=12):
    """A closed surface round a mask (lightly blurred), thinned to `budget` triangles; pieces under `min_area_nm2` dropped."""
    fld = ndi.gaussian_filter(mask.astype(np.float32), sigma, mode='constant') if sigma > 0 else mask.astype(np.float32)
    v, f = M.surface(fld, res, origin, level=level, cap=True)
    if len(f) == 0: return v, f
    v, f = M.weld(v, f, 1.0)
    if min_area_nm2 > 0: v, f = M.drop_small(v, f, min_area=min_area_nm2)
    if len(f) == 0: return v, f
    if per_object: v, f = M.decimate_objects(v, f, budget, min_tris=min_tris, tol=1.0)
    else: v, f = M.decimate(v, f, budget, tol=1.0)
    return v, f


def object_table(ids_vol, inside, vox_um3):
    """Volume (um3) of each labelled object, counting only its voxels inside the cell; an object counts as the cell's when
    more than half of it is inside."""
    n = int(ids_vol.max()) + 1
    tot = np.bincount(ids_vol.ravel(), minlength=n); inn = np.bincount(ids_vol[inside].ravel(), minlength=n)
    ids = np.nonzero((inn > 0) & (inn * 2 > tot))[0]; ids = ids[ids > 0]
    return ids, inn[ids] * vox_um3


def eq_diam_nm(vol_um3):
    return (6 * np.asarray(vol_um3) / np.pi) ** (1 / 3) * 1e3


def principal_extents_um(mask, res):
    """Lengths (um) of a mask along its three principal axes (longest first), measured between the outermost voxel faces."""
    p = np.argwhere(mask) * res; q = p - p.mean(0); w, vec = np.linalg.eigh(q.T @ q / len(q))
    return [float((np.ptp(q @ vec[:, k]) + np.mean(res)) / 1e3) for k in (2, 1, 0)]
