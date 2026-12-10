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


def vertex_normals(v, f):
    n = np.zeros(v.shape, np.float64); fn = np.cross(v[f[:, 1]].astype(np.float64) - v[f[:, 0]], v[f[:, 2]].astype(np.float64) - v[f[:, 0]])
    for k in range(3): np.add.at(n, f[:, k], fn)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def inflate(v, f, target, cap):
    """Thinning a closed surface shrinks it (a ball becomes a polyhedron inside the ball). Push every vertex out along its
    normal by one common distance, at most `cap`, until the surface encloses `target` again. Returns (v, the distance)."""
    v = np.asarray(v, np.float64).copy(); total = 0.0
    for _ in range(5):
        vol, ar = M.signed_volume(v, f), M.area(v, f)
        if ar <= 0 or vol <= 0: break
        d = float(np.clip((target - vol) / ar, -cap - total, cap - total))
        if abs(d) < 0.02: break
        v += vertex_normals(v, f) * d; total += d
    return v.astype(np.float32), total


def thin_objects(v, f, budget, min_tris, gain, cap):
    """As meshutil.decimate_objects (each separate object thinned on its own, with a share of the budget in proportion to
    its area), and each object then pushed out along its normals until it encloses `gain` times what it did before thinning."""
    k, lab = M.components(v, f)
    a, b, c = v[f[:, 0]].astype(np.float64), v[f[:, 1]].astype(np.float64), v[f[:, 2]].astype(np.float64)
    ar = np.bincount(lab, np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2, k)
    tgt = (min_tris + max(budget - k * min_tris, 0) * ar / ar.sum()).astype(int)
    order = np.argsort(lab, kind='stable'); bounds = np.searchsorted(lab[order], np.arange(k + 1))
    vs, fs, off, shifts = [], [], 0, []
    for i in range(k):
        fi = f[order[bounds[i]:bounds[i + 1]]]
        used, inv = np.unique(fi, return_inverse=True); vi = v[used]; fi = inv.reshape(-1, 3); vol = M.signed_volume(vi, fi)
        if len(fi) > tgt[i]:
            v2, f2 = M._simplify(vi, fi, int(tgt[i]))
            if len(f2) >= 4: vi, fi = v2, f2
        if vol > 0: vi, d = inflate(vi, fi, vol * gain, cap); shifts.append(d)
        vs.append(vi); fs.append(fi + off); off += len(vi)
    return np.concatenate(vs).astype(np.float32), np.concatenate(fs), shifts


def solid(mask, res, origin, budget, sigma=1.0, level=0.5, min_area_nm2=0.0, per_object=False, min_tris=12, label_nm3=None, cap_nm=0.0, info=None):
    """A closed surface round a mask (lightly blurred), thinned to `budget` triangles; pieces under `min_area_nm2` dropped.
    With `label_nm3` (the volume of the label the mask stands for) the thinned surface is pushed out along its normals, by
    at most `cap_nm`, until it encloses that volume again (less what the dropped pieces held): blurring and thinning shrink."""
    fld = ndi.gaussian_filter(mask.astype(np.float32), sigma, mode='constant') if sigma > 0 else mask.astype(np.float32)
    v, f = M.surface(fld, res, origin, level=level, cap=True)
    if len(f) == 0: return v, f
    v, f = M.weld(v, f, 1.0); v_mc = M.signed_volume(v, f)
    gain = 1.0 if label_nm3 is None else float(np.clip(label_nm3 / max(v_mc, 1e-9), 1.0, 3.0))
    if min_area_nm2 > 0: v, f = M.drop_small(v, f, min_area=min_area_nm2)
    if len(f) == 0: return v, f
    v_kept = M.signed_volume(v, f); shifts = []
    if per_object: v, f, shifts = thin_objects(v, f, budget, min_tris, gain, cap_nm if label_nm3 is not None else 0.0)
    else:
        v, f = M.decimate(v, f, budget, tol=1.0)
        if label_nm3 is not None: v, d = inflate(v, f, v_kept * gain, cap_nm); shifts = [d]
    if info is not None:
        info.update(surface_before_thinning_um3=v_mc / 1e9, label_volume_meshed_um3=None if label_nm3 is None else label_nm3 / 1e9, kept_after_dropping_small_pieces_um3=v_kept / 1e9,
                    encloses_um3=M.signed_volume(v, f) / 1e9, pushed_out_nm_median_max=[float(np.median(shifts)), float(np.max(shifts))] if len(shifts) else [0.0, 0.0])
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
