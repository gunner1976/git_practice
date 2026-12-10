"""The parts of the scene, each made from one label class of jrc_hela-2 (see build.py for the overview).

Every function returns (vertices in nm in the dataset frame, triangles, dict of measurements).
"""
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy import ndimage as ndi
import n5, meshutil as M
from blockdef import *
from volumes import Block
from sparse import sparse_points


def pct(a, q): return [float(x) for x in np.percentile(a, q)]


def cell_mask(B, vols):
    """Which voxels belong to the cell. The plasma-membrane label alone has gaps (a 2 x 1.7 um patch of the bottom membrane
    is unlabelled), so the outside is taken as: the labelled extracellular space connected to the top or bottom of the volume,
    plus everything above the highest (or below the lowest) labelled cell structure in each column."""
    ecs = vols['ecs_seg'] > 0
    lab, n = ndi.label(ecs)
    ids = np.unique(np.concatenate([lab[:, -1, :].ravel(), lab[:, 0, :].ravel()])); ids = ids[ids > 0]
    outside = np.isin(lab, ids)
    inside = np.zeros_like(ecs)
    for c in ('pm_seg', 'nucleus_seg', 'er_seg', 'mito_seg', 'golgi_seg', 'endo_seg', 'lyso_seg'): inside |= vols[c] > 0
    ny = inside.shape[1]; has = inside.any(1)
    top = np.where(has, ny - 1 - np.argmax(inside[:, ::-1, :], axis=1), -1); bot = np.where(has, np.argmax(inside, axis=1), ny)
    yy = np.arange(ny)[None, :, None]
    outside |= (yy > top[:, None, :]) | (yy < bot[:, None, :])
    return ~outside


def part_membrane(B, vols, target):
    cell = cell_mask(B, vols)
    f = B.smooth(cell, 24.0)
    v, t = M.surface(np.pad(f, ((0, 0), (1, 1), (0, 0))), B.sc, B.origin - [0, B.sc[1], 0], cap=False)     # open at the four cut sides
    raw_area = M.area(v, t); raw_n = len(t)
    v, t = M.drop_small(v, t, min_area=0.05e6)                    # specks smaller than 0.05 um2
    k, lab = M.components(v, t)
    v, t = M.decimate(v, t, target); v = B.clamp(v)
    pm = vols['pm_seg'][B.inner] > 0
    ny = pm.shape[1]; has = pm.any(1)
    topy = (ny - 1 - np.argmax(pm[:, ::-1, :], axis=1)) * B.sc[1] + B.origin[1]; boty = np.argmax(pm, axis=1) * B.sc[1] + B.origin[1]
    thick = (cell[B.inner].sum(1) * B.sc[1])                      # cell thickness per column, nm
    prof = np.median(thick, axis=0); zc = (np.arange(len(prof)) * B.sc[2] + B.origin[2] - B.lo_nm[2]) / 1e3
    profile = {f'{d:g}': float(prof[np.argmin(np.abs(zc - d))] / 1e3) for d in (0.5, 2, 4, 6, 7.5, 9, 10.5, 11.5)}
    meas = dict(raw_triangles=int(raw_n), surface_area_um2=raw_area / 1e6, pieces=int(k), cell_thickness_um_at_distance_along_slab_um=profile,
                cell_thickness_um_min_median_max=[float(thick.min() / 1e3), float(np.median(thick) / 1e3), float(thick.max() / 1e3)],
                cell_volume_in_block_um3=float(cell[B.inner].sum() * B.vox_um3),
                bottom_membrane_height_um_median=float(np.median(boty[has]) / 1e3), top_membrane_height_um_max=float(topy[has].max() / 1e3),
                pm_label_volume_um3=float(pm.sum() * B.vox_um3))
    return v, t, meas, cell


def part_nucleus(B, vols, target):
    nuc = vols['nucleus_seg'] > 0
    f = B.smooth(nuc, 24.0)
    v, t = M.surface(np.pad(f, ((0, 0), (1, 1), (0, 0))), B.sc, B.origin - [0, B.sc[1], 0], cap=False)     # open where the block cuts it
    a = M.area(v, t); v, t = M.drop_small(v, t, min_area=0.5e6)
    v, t = M.decimate(v, t, target); v = B.clamp(v)
    ne = vols['ne_seg'][B.inner] > 0
    return v, t, dict(envelope_area_in_block_um2=a / 1e6, nucleus_volume_in_block_um3=float(nuc[B.inner].sum() * B.vox_um3),
                      ne_label_volume_um3=float(ne.sum() * B.vox_um3), ne_label_mean_thickness_nm=float(ne.sum() * B.sc.prod() / a))


def solid(B, mask, sigma_nm, level=0.5):
    """Closed surface of a mask: blurred with the margin in place, cropped to the block, capped flat on the cut faces."""
    v, t = M.surface(B.smooth(mask, sigma_nm), B.sc, B.origin, level=level, cap=True)
    return B.clamp(v), t


def part_solid(B, mask, target, sigma_nm=12.0, level=0.5, min_vol_um3=0.0, per_object=False, min_tris=8):
    if min_vol_um3 > 0:
        lab, n = ndi.label(mask); sz = np.bincount(lab.ravel()) * B.vox_um3; keep = sz >= min_vol_um3; keep[0] = False
        dropped = int((~keep).sum() - 1); mask = keep[lab]
    else: dropped = 0
    v, t = solid(B, mask, sigma_nm, level)
    meas = dict(label_volume_um3=float(mask[B.inner].sum() * B.vox_um3), mesh_volume_um3=M.signed_volume(v, t) / 1e9, surface_area_um2=M.area(v, t) / 1e6,
                raw_triangles=int(len(t)), dropped_small_pieces=dropped)
    v, t = (M.decimate_objects(v, t, target, min_tris) if per_object else M.decimate(v, t, target))
    return B.clamp(v), t, meas


def object_stats(B, lab_vol, name):
    """Per labelled object inside the block: voxel volume, equivalent-sphere diameter, whether it touches a cut face."""
    a = lab_vol[B.inner]
    ids, cnt = np.unique(a[a > 0], return_counts=True)
    edge = np.unique(np.concatenate([a[0].ravel(), a[-1].ravel(), a[:, :, 0].ravel(), a[:, :, -1].ravel()])); edge = edge[edge > 0]
    vol = cnt * B.sc.prod(); ed = (6 * vol / np.pi) ** (1 / 3)
    return dict(objects=int(len(ids)), objects_cut_by_block_faces=int(len(edge)), total_volume_um3=float(vol.sum() / 1e9),
                equivalent_sphere_diameter_nm_p5_p50_p95=pct(ed, [5, 50, 95]))


def pooled(mask, k=2):
    """Average a mask over k x k x k voxels (occupancy between 0 and 1 on a k-times coarser grid)."""
    s = [d // k * k for d in mask.shape]; m = mask[:s[0], :s[1], :s[2]].astype(np.float32)
    return m.reshape(s[0] // k, k, s[1] // k, k, s[2] // k, k).mean((1, 3, 5))


def part_coarse(B, mask, target, k=4, sigma_nm=48.0, level=0.5, min_vol_um3=0.004):
    """For a class too intricate for the triangle budget (the chromatin sponge): occupancy averaged over k^3 voxels, blurred,
    surfaced and capped at the cut faces. Detail finer than about twice the blur is deliberately lost."""
    lab, n = ndi.label(mask); sz = np.bincount(lab.ravel()) * B.vox_um3; keep = sz >= min_vol_um3; keep[0] = False
    dropped = int((~keep).sum() - 1); dropped_vol = float(sz[1:][~keep[1:]].sum()); m = keep[lab]
    sc = B.sc * k; org = B.rlo * B.sc + B.of + B.sc * (k - 1) / 2
    f = ndi.gaussian_filter(pooled(m, k), sigma_nm / sc, mode='nearest')
    idx = [np.arange(f.shape[d]) * sc[d] + org[d] for d in range(3)]          # keep the coarse voxels whose centres lie inside the block
    sl = tuple(slice(int(np.argmax(i >= lo)), int(len(i) - np.argmax(i[::-1] <= hi))) for i, lo, hi in zip(idx, B.lo_nm, B.hi_nm))
    v, t = M.surface(f[sl], sc, [idx[d][sl[d].start] for d in range(3)], level=level, cap=True)
    # the cap sits up to one coarse voxel inside the block face: stretch the outermost layer onto the face
    for d in (0, 2):
        lo_c, hi_c = idx[d][sl[d].start] - sc[d], idx[d][sl[d].stop - 1] + sc[d]
        v[:, d] = np.where(v[:, d] <= lo_c + sc[d] * 0.75, B.lo_nm[d], np.where(v[:, d] >= hi_c - sc[d] * 0.75, B.hi_nm[d], v[:, d]))
    v = B.clamp(v)
    meas = dict(label_volume_um3=float(mask[B.inner].sum() * B.vox_um3), mesh_volume_um3=M.signed_volume(v, t) / 1e9, surface_area_um2=M.area(v, t) / 1e6,
                raw_triangles=int(len(t)), dropped_small_pieces=dropped, dropped_volume_um3=dropped_vol, grid_nm=[float(x) for x in sc], blur_nm=sigma_nm)
    v, t = M.decimate(v, t, target)
    return B.clamp(v), t, meas


def part_per_id(B, lab_vol, target, sigma_nm=12.0):
    """One closed surface per labelled object (touching neighbours stay separate), with each object's volume, area,
    and for tube-like objects the mean width 4V/A and length V / (pi (width/2)^2)."""
    a = lab_vol; ids = np.unique(a[B.inner]); ids = ids[ids > 0]; objs = ndi.find_objects(a); parts, rows = [], []
    inner_lo = np.array([s.start for s in B.inner])
    for i in ids:
        sl = objs[i - 1]; pad = 4
        sl = tuple(slice(max(s.start - pad, 0), min(s.stop + pad, n)) for s, n in zip(sl, a.shape))
        f = ndi.gaussian_filter((a[sl] == i).astype(np.float32), sigma_nm / B.sc, mode='constant')
        # crop to the block
        lo = np.array([s.start for s in sl]); hi = np.array([s.stop for s in sl]); blo = inner_lo; bhi = inner_lo + np.array(B.shape)
        c0 = np.maximum(lo, blo); c1 = np.minimum(hi, bhi)
        if np.any(c1 <= c0): continue
        f = f[tuple(slice(x - l, y - l) for x, y, l in zip(c0, c1, lo))]
        v, t = M.surface(f, B.sc, B.origin + (c0 - inner_lo) * B.sc, cap=True)
        if len(t) == 0: continue
        v = B.clamp(v); V = M.signed_volume(v, t); A = M.area(v, t); w = 4 * V / A
        cut = bool(np.any(v.min(0)[[0, 2]] <= B.lo_nm[[0, 2]] + 1) or np.any(v.max(0)[[0, 2]] >= B.hi_nm[[0, 2]] - 1))
        rows.append(dict(id=int(i), volume_um3=V / 1e9, area_um2=A / 1e6, width_nm=w, length_nm=V / (np.pi * (w / 2) ** 2), cut_by_block=cut))
        parts.append((v, t))
    v, t = M.merge(parts); raw = len(t)
    v, t = M.decimate_objects(v, t, target, min_tris=24)
    whole = [r for r in rows if not r['cut_by_block']]
    meas = dict(objects=len(rows), objects_cut_by_block_faces=len(rows) - len(whole), total_volume_um3=float(sum(r['volume_um3'] for r in rows)),
                total_area_um2=float(sum(r['area_um2'] for r in rows)), raw_triangles=int(raw),
                width_nm_of_uncut_objects_p10_p50_p90=pct([r['width_nm'] for r in whole], [10, 50, 90]) if whole else None,
                width_nm_all_objects_area_weighted=float(4 * sum(r['volume_um3'] for r in rows) / sum(r['area_um2'] for r in rows) * 1e3),
                length_um_of_uncut_objects_p10_p50_p90_max=pct([r['length_nm'] / 1e3 for r in whole], [10, 50, 90, 100]) if whole else None,
                volume_um3_of_uncut_objects_p50_max=pct([r['volume_um3'] for r in whole], [50, 100]) if whole else None)
    return B.clamp(v), t, meas


def rdp(p, eps):
    """Ramer-Douglas-Peucker thinning of a polyline."""
    if len(p) < 3: return p
    keep = np.zeros(len(p), bool); keep[[0, -1]] = True; stack = [(0, len(p) - 1)]
    while stack:
        a, b = stack.pop()
        if b <= a + 1: continue
        d = p[b] - p[a]; n = np.linalg.norm(d); q = p[a + 1:b] - p[a]
        dist = np.linalg.norm(np.cross(q, d / n), axis=1) if n > 0 else np.linalg.norm(q, axis=1)
        k = int(np.argmax(dist))
        if dist[k] > eps: keep[a + 1 + k] = True; stack += [(a, a + 1 + k), (a + 1 + k, b)]
    return p[keep]


def part_microtubules(dl, lo_nm=BLOCK_LO_NM, hi_nm=BLOCK_HI_NM, step_nm=64.0, min_len_nm=100.0, sides=4):
    """Each labelled microtubule piece (label 'mt-out', the tubule wall, read at 8 x 8 x 10.48 nm) is reduced to its centre
    line: voxels are projected on the piece's long axis, averaged in 64 nm steps, and the line thinned (6 nm tolerance).
    The line is swept into a tube whose radius is the one measured from the labels (cross-section area / pi)."""
    ids, xyz = sparse_points(dl, 'mt-out_seg', 1, lo_nm, hi_nm)
    o = np.argsort(ids, kind='stable'); ids, xyz = ids[o], xyz[o]
    u, st, cnt = np.unique(ids, return_index=True, return_counts=True); vox = scale_nm(1).prod()
    lines, lengths, areas = [], [], []
    for i, s, c in zip(u, st, cnt):
        p = xyz[s:s + c].astype(np.float64); m = p.mean(0); q = p - m
        w, vec = np.linalg.eigh(q.T @ q / len(q)); ax = vec[:, 2]; tt = q @ ax
        nb = max(int(np.ceil((tt.max() - tt.min()) / step_nm)), 1); b = np.minimum(((tt - tt.min()) / max(tt.max() - tt.min(), 1e-9) * nb).astype(int), nb - 1)
        cnts = np.bincount(b, minlength=nb); ok = cnts > 0
        line = np.stack([np.bincount(b, p[:, d], nb)[ok] / cnts[ok] for d in range(3)], 1)
        # extend the end points to the ends of the label along the axis
        if len(line) >= 2:
            line[0] = line[0] + (line[0] - line[1]) / max(np.linalg.norm(line[0] - line[1]), 1e-9) * step_nm / 2
            line[-1] = line[-1] + (line[-1] - line[-2]) / max(np.linalg.norm(line[-1] - line[-2]), 1e-9) * step_nm / 2
        L = float(np.linalg.norm(np.diff(line, axis=0), axis=1).sum()) if len(line) > 1 else 0.0
        lengths.append(L); areas.append(c * vox / max(L, step_nm))
        if L >= min_len_nm: lines.append(np.clip(rdp(line, 6.0), lo_nm, hi_nm))
    lengths = np.array(lengths); areas = np.array(areas)
    radius = float(np.sqrt(np.median(areas[lengths > 500]) / np.pi))
    v, t = M.merge([M.tube(l, radius, sides) for l in lines])
    meas = dict(labelled_pieces=int(len(u)), pieces_drawn=len(lines), total_length_um=float(lengths.sum() / 1e3),
                piece_length_um_p10_p50_p90_max=pct(lengths / 1e3, [10, 50, 90, 100]), tube_diameter_nm_from_label_cross_section=2 * radius,
                polyline_points=int(sum(len(l) for l in lines)))
    return v, t, meas, lines, radius


def part_centrosome(dl, target):
    """The centrosome label at 8 nm voxels, surfaced in a small box around it; each piece measured along its principal axes."""
    ids, xyz = sparse_points(dl, 'cent_seg', 1)
    lo = xyz.min(0) - 120; hi = xyz.max(0) + 120
    Bc = Block(dl, 1, margin=0, lo_nm=np.maximum(lo, BLOCK_LO_NM), hi_nm=np.minimum(hi, BLOCK_HI_NM))
    a = Bc.read('cent_seg')
    v, t = M.surface(Bc.smooth(a > 0, 8.0), Bc.sc, Bc.origin, cap=True)
    lab, n = ndi.label(a > 0); rows = []
    for i in range(1, n + 1):
        p = np.argwhere(lab == i) * Bc.sc
        if len(p) < 200: continue
        q = p - p.mean(0); w, vec = np.linalg.eigh(q.T @ q / len(q)); ext = [float(np.ptp(q @ vec[:, k])) for k in (2, 1, 0)]
        rows.append(dict(voxels=int(len(p)), centre_um=[float(x) for x in ((p.mean(0) + Bc.origin) / 1e3)], extent_nm_long_mid_short=ext, volume_um3=float(len(p) * Bc.sc.prod() / 1e9)))
    raw = len(t); v, t = M.decimate(v, t, target)
    return v, t, dict(pieces=rows, raw_triangles=int(raw), label_volume_um3=float((a > 0).sum() * Bc.sc.prod() / 1e9))


RIBO_LO_NM = np.array([23500.0, 1900.0, 20500.0]); RIBO_HI_NM = np.array([24100.0, 2700.0, 21500.0])


def part_ribosomes(dl, lo_nm=RIBO_LO_NM, hi_nm=RIBO_HI_NM):
    """Ribosomes in a small window at the cut face, from the full-resolution labels (4 x 4 x 5.24 nm). The dataset draws
    each detected ribosome as a ball of fixed size; here each becomes an octahedron of that ball's radius at its centre.
    'ribo_classified' says what each is bound to: 1 = nothing (cytosol), 2 = nucleus, 3 and 4 = endoplasmic reticulum."""
    pad = 16; a, b = vox_range(0, lo_nm, hi_nm); a = a - pad; b = b + pad
    rb = n5.read(dl, 'labels/ribo_seg', 's0', a, b); cl = n5.read(dl, 'labels/ribo_classified', 's0', a, b)
    ids, cnt = np.unique(rb[rb > 0], return_counts=True)
    com = np.array(ndi.center_of_mass(rb > 0, rb, ids)) + a; cen = com * S0 + offset_nm(0); cls = ndi.maximum(cl, rb, ids)
    inside = np.all((cen >= lo_nm) & (cen < hi_nm), axis=1); full = cnt >= np.percentile(cnt, 50)
    diam = float((6 * np.median(cnt[full]) * S0.prod() / np.pi) ** (1 / 3)); r = diam / 2
    cen, cls = cen[inside], cls[inside]
    bound = cls >= 2
    vb, tb = M.balls(cen[bound], r); vf, tf = M.balls(cen[~bound], r)                  # octahedra inscribed in the dataset's balls
    win = float(np.prod((hi_nm - lo_nm) / 1e3))
    meas = dict(window_um=[[float(x) for x in lo_nm / 1e3], [float(x) for x in hi_nm / 1e3]], window_volume_um3=win, ribosomes_in_window=int(inside.sum()),
                per_um3=float(inside.sum() / win), cytosolic=int((cls == 1).sum()), nucleus_bound=int((cls == 2).sum()), er_bound=int((cls >= 3).sum()),
                ball_diameter_nm_as_drawn_in_dataset=diam)
    return (vb, tb), (vf, tf), meas, cen, cls
