"""Every cell body of the box as a marker: an octahedron at the position the cell table gives, as wide as the ball
that has the volume of that cell's body mask. MARKERS AT REAL POSITIONS AND REAL SIZES, NOT REAL SHAPES.

Position: columns x, y, z of 20210601/c3/tables/somas.csv are voxel indices of the 8 x 8 x 33 nm grid; they are turned
into micrometres and rotated into the scene frame by h01.to_column, exactly as the meshes are.
Size: the table has no volume, so the cell-body masks (layer 20210601/cell_bodies, whose label is the table's soma_id)
are read at 1.024 x 1.024 x 2.112 um in every 256 x 256 tile that the box plus 30 um touches, and the voxels of each
id are counted. (The 0.512 um scale of that layer returns no data; the 1.024 um counts agree with the 0.256 um
cut-outs of measure_somas.py to about 1 %.) The same pass gives each mask's centre of mass, used only to check the
table's positions.
"""
import os, csv, collections
import numpy as np
from scipy import ndimage
import h01

NODES = collections.OrderedDict([            # node name -> classes of the table's `celltype` column
    ('somas_pyramidal', ['PYRAMIDAL']),
    ('somas_interneuron', ['INTERNEURON']),
    ('somas_other_neurons', ['SPINY_ATYPICAL', 'SPINY_STELLATE', 'UNCLASSIFIED_NEURON']),
    ('somas_astrocyte', ['ASTROCYTE']),
    ('somas_oligodendrocyte', ['OLIGO']),
    ('somas_microglia_opc', ['MG_OPC', 'C_SHAPED']),   # the release tags C_SHAPED cells "glial, microglia/opc, c-shaped"
])
LEFT_OUT = ['BLOOD_VESSEL_CELL', 'UNKNOWN']
NEURONS = ['PYRAMIDAL', 'INTERNEURON', 'SPINY_ATYPICAL', 'SPINY_STELLATE', 'UNCLASSIFIED_NEURON']
GLIA = ['ASTROCYTE', 'OLIGO', 'MG_OPC', 'C_SHAPED']
MIP, TILE, MARGIN = 3, 256, 30.0


def body_volumes(dl, box):
    """{soma_id: (volume um3, centre of mass in dataset um, lowest and highest z index)} for every cell-body mask in
    the tiles the box plus MARGIN touches. Cached in <dl>/labels/cell_bodies/."""
    out = os.path.join(dl, 'labels', 'cell_bodies')
    os.makedirs(out, exist_ok=True)
    f = os.path.join(out, 'box_volumes_mip%d.npz' % MIP)
    if os.path.exists(f):
        z = np.load(f)
        return z['ids'], z['volume'], z['centre'], z['zrange'], int(z['nz'])
    cv = h01.volume('cell_bodies', mip=MIP, fill_missing=True)
    res = np.array(cv.resolution, dtype=np.float64) / 1000.0
    size = np.array(cv.shape[:3])
    # tiles touched: sample the box plus margin densely in the scene frame and map to the dataset
    xs = np.arange(-box[0] - MARGIN, box[0] + MARGIN + 1, 20.0)
    ys = np.arange(-box[1] - MARGIN, box[1] + MARGIN + 1, 20.0)
    X, Y = np.meshgrid(xs, ys, indexing='ij')
    p = h01.from_column(np.column_stack([X.ravel(), Y.ravel(), np.zeros(X.size)]))
    tx = np.clip((p[:, 0] / res[0]).astype(int), 0, size[0] - 1) // TILE
    ty = np.clip((p[:, 1] / res[1]).astype(int), 0, size[1] - 1) // TILE
    acc = {}
    for a, b in sorted(set(zip(tx.tolist(), ty.tolist()))):
        tf = os.path.join(out, 'tile_mip%d_%d_%d.npz' % (MIP, a, b))
        if os.path.exists(tf):
            t = np.load(tf)['t']
        else:
            x0, y0 = a * TILE, b * TILE
            t = np.asarray(cv[x0:min(x0 + TILE, size[0]), y0:min(y0 + TILE, size[1]), 0:size[2]])[..., 0].astype(np.uint32)
            np.savez_compressed(tf, t=t)
            print('cell_bodies tile', a, b, t.shape, flush=True)
        idx = np.argwhere(t > 0)
        if not len(idx):
            continue
        lab = t[tuple(idx.T)]
        ids, inv, cnt = np.unique(lab, return_inverse=True, return_counts=True)
        g = idx + np.array([a * TILE, b * TILE, 0])
        s = np.stack([np.bincount(inv, weights=g[:, k] + 0.5, minlength=len(ids)) for k in range(3)], 1)
        zlo = np.full(len(ids), 10 ** 6); np.minimum.at(zlo, inv, idx[:, 2])
        zhi = np.full(len(ids), -1); np.maximum.at(zhi, inv, idx[:, 2])
        for j, i in enumerate(ids.tolist()):
            n0, s0, lo0, hi0 = acc.get(i, (0, np.zeros(3), 10 ** 6, -1))
            acc[i] = (n0 + int(cnt[j]), s0 + s[j], min(lo0, int(zlo[j])), max(hi0, int(zhi[j])))
    ids = np.array(sorted(acc), dtype=np.int64)
    n = np.array([acc[i][0] for i in ids], dtype=np.float64)
    volume = n * res.prod()
    centre = np.array([acc[i][1] for i in ids]) / n[:, None] * res
    zrange = np.array([[acc[i][2], acc[i][3]] for i in ids])
    np.savez_compressed(f, ids=ids, volume=volume, centre=centre, zrange=zrange, nz=int(size[2]))
    return ids, volume, centre, zrange, int(size[2])


def octahedra(centres, diameters):
    """One octahedron per centre, its six corners on the ball of that diameter (corner to corner = diameter)."""
    c = np.asarray(centres, dtype=np.float64)
    r = np.asarray(diameters, dtype=np.float64) / 2
    unit = np.array([[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], dtype=np.float64)
    tri = np.array([[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]])
    v = (c[:, None, :] + r[:, None, None] * unit[None]).reshape(-1, 3)
    f = (tri[None] + 6 * np.arange(len(c))[:, None, None]).reshape(-1, 3)
    return v.astype(np.float32), f.astype(np.uint32)


def tissue_top(dl, xs, y_l1l2):
    """y (scene) where the segmented tissue ends above layer 1, for each x: as in measure.py (coverage of the c3
    labels in a strip 80 um wide falls to half of its layer-1 level)."""
    tis, tres = h01.tissue_mask(dl)
    ys = np.arange(y_l1l2.min() - 50, 1400, 1.0)
    out = np.empty(len(xs))
    for i, x0 in enumerate(xs):
        cov = np.zeros(len(ys))
        k = 0
        for dx in np.arange(-40, 41, 8.0):
            p = h01.from_column(np.column_stack([np.full(len(ys), x0 + dx), ys, np.zeros(len(ys))]))
            ix = np.clip((p[:, 0] / tres[0]).astype(int), 0, tis.shape[0] - 1)
            iy = np.clip((p[:, 1] / tres[1]).astype(int), 0, tis.shape[1] - 1)
            cov += tis[ix, iy, 3:39].mean(1); k += 1
        cov = ndimage.uniform_filter1d(cov / k, 15)
        b = y_l1l2[i]
        plateau = np.median(cov[(ys > b + 50) & (ys < b + 200)])
        below = np.where((ys > b + 100) & (cov < plateau / 2))[0]
        out[i] = ys[below[0]] if len(below) else ys[-1]
    return out


def markers(dl, box, shown_soma_ids):
    """-> ({node: (vertices, triangles)}, facts). shown_soma_ids: the cells already in the scene in full (left out of
    the marker nodes, but counted in the densities)."""
    rows = list(csv.DictReader(open(os.path.join(dl, 'somas.csv'))))
    sid = np.array([int(r['soma_id']) for r in rows])
    typ = np.array([r['celltype'] for r in rows])
    P = np.array([[float(r['x']) * 8 / 1000, float(r['y']) * 8 / 1000, float(r['z']) * 33 / 1000] for r in rows])
    q = h01.to_column(P)
    inb = (np.abs(q) <= box).all(1)
    ids, volume, centre, zrange, nz = body_volumes(dl, box)
    pos = {int(i): j for j, i in enumerate(ids)}
    j = np.array([pos.get(int(i), -1) for i in sid])
    has = j >= 0
    vol = np.where(has, volume[np.maximum(j, 0)], np.nan)
    dia = (6 * vol / np.pi) ** (1 / 3)
    cut = has & ((zrange[np.maximum(j, 0), 0] == 0) | (zrange[np.maximum(j, 0), 1] == nz - 1))
    off = np.where(has[:, None], centre[np.maximum(j, 0)] - P, np.nan)       # mask centre of mass minus table position
    shown = np.isin(sid, list(shown_soma_ids))
    meshes, facts = collections.OrderedDict(), collections.OrderedDict()
    facts['what'] = 'markers at real positions and real sizes, not real shapes: octahedra, corner to corner = diameter of the ball with the volume of the cell-body mask'
    facts['cell_bodies_in_box_by_table_class'] = {k: int((inb & (typ == k)).sum()) for k in sorted(set(typ.tolist())) if (inb & (typ == k)).any()}
    facts['cell_bodies_in_box'] = int(inb.sum())
    facts['left_out_classes'] = {k: int((inb & (typ == k)).sum()) for k in LEFT_OUT}
    facts['shown_in_full_and_left_out_of_markers'] = int((inb & shown).sum())
    facts['nodes'] = collections.OrderedDict()
    for name, classes in NODES.items():
        m = inb & np.isin(typ, classes) & ~shown
        d = dia[m].copy()
        med = {c: float(np.nanmedian(dia[inb & (typ == c)])) for c in classes}
        miss = ~np.isfinite(d)
        if miss.any():                       # no mask found for this soma_id: the median of its class in the box
            d[miss] = [med[c] for c in typ[m][miss]]
        v, f = octahedra(q[m], d)
        meshes[name] = (v, f)
        facts['nodes'][name] = dict(table_classes=classes, cells=int(m.sum()), by_class={c: int((m & (typ == c)).sum()) for c in classes}, triangles=int(len(f)),
                                    diameter_um_p10_median_p90=[round(float(x), 1) for x in np.percentile(d, [10, 50, 90])],
                                    without_mask_given_class_median=int(miss.sum()), mask_cut_by_slab_face=int((m & cut).sum()))
    facts['marker_triangles'] = int(sum(len(f) for v, f in meshes.values()))
    facts['marker_cells'] = int(sum(len(f) for v, f in meshes.values()) // 8)
    # check of the positions: mask centre of mass against the table, in dataset um, cells of the box
    o = off[inb & has]
    facts['mask_centre_minus_table_position_um'] = dict(n=int(len(o)), median_xyz=[round(float(x), 2) for x in np.median(o, 0)],
                                                        distance_median=round(float(np.median(np.linalg.norm(o, axis=1))), 2),
                                                        distance_p95=round(float(np.percentile(np.linalg.norm(o, axis=1), 95)), 2),
                                                        distance_max=round(float(np.linalg.norm(o, axis=1).max()), 1))
    facts['table_z_step_um'] = round(float(np.median(np.diff(np.unique(P[:, 2]))[np.diff(np.unique(P[:, 2])) > 1])), 2)

    # layers (2024 labels) and densities ---------------------------------------------------------------------------
    lab, res = h01.layer_labels(dl)
    zi = lab.shape[2] // 2

    def layer_at(scene_xy):
        p = h01.from_column(np.column_stack([scene_xy, np.zeros(len(scene_xy))]))
        return lab[np.clip((p[:, 0] / res[0]).astype(int), 0, lab.shape[0] - 1), np.clip((p[:, 1] / res[1]).astype(int), 0, lab.shape[1] - 1), zi].astype(int)
    step = 2.0
    gx = np.arange(-box[0] + step / 2, box[0], step)
    gy = np.arange(-box[1] + step / 2, box[1], step)
    X, Y = np.meshgrid(gx, gy, indexing='ij')
    L = layer_at(np.column_stack([X.ravel(), Y.ravel()])).reshape(X.shape)
    y12 = np.array([gy[np.where(L[i] == 1)[0].min()] if (L[i] == 1).any() else np.nan for i in range(len(gx))])
    xs = np.arange(-box[0] + 10, box[0], 20.0)
    top = np.interp(gx, xs, tissue_top(dl, xs, np.interp(xs, gx, y12)))
    inside = Y < top[:, None]                 # below the tissue surface (matters only for layer 1)
    depth = 2 * box[2]
    lay_s = layer_at(q[:, :2])
    under = q[:, 1] < np.interp(q[:, 0], gx, top)
    names = {1: 'layer 1', 2: 'layer 2', 3: 'layer 3', 4: 'layer 4', 5: 'layer 5', 6: 'layer 6', 7: 'white matter'}
    dens = collections.OrderedDict()
    tot_v = tot_n = tot_g = 0
    for k, nm in names.items():
        vol_mm3 = float(((L == k) & inside).sum() * step * step * depth / 1e9)
        m = inb & (lay_s == k) & under
        n_neu, n_gl = int((m & np.isin(typ, NEURONS)).sum()), int((m & np.isin(typ, GLIA)).sum())
        dens[nm] = dict(volume_mm3=round(vol_mm3, 5), neurons=n_neu, glia=n_gl, neurons_per_mm3=round(n_neu / vol_mm3) if vol_mm3 > 0 else None,
                        glia_per_mm3=round(n_gl / vol_mm3) if vol_mm3 > 0 else None, glia_per_neuron=round(n_gl / max(n_neu, 1), 2),
                        by_class={c: int((m & (typ == c)).sum()) for c in NEURONS + GLIA + LEFT_OUT if (m & (typ == c)).any()})
        if k <= 6:
            tot_v += vol_mm3; tot_n += n_neu; tot_g += n_gl
    dens['layers 1-6 together'] = dict(volume_mm3=round(tot_v, 5), neurons=tot_n, glia=tot_g, neurons_per_mm3=round(tot_n / tot_v), glia_per_mm3=round(tot_g / tot_v), glia_per_neuron=round(tot_g / tot_n, 2))
    allv = float(((L > 0) & inside).sum() * step * step * depth / 1e9)
    m = inb & (lay_s > 0) & under
    a_n, a_g = int((m & np.isin(typ, NEURONS)).sum()), int((m & np.isin(typ, GLIA)).sum())
    dens['whole box (tissue with a layer label)'] = dict(volume_mm3=round(allv, 5), neurons=a_n, glia=a_g, neurons_per_mm3=round(a_n / allv), glia_per_mm3=round(a_g / allv), glia_per_neuron=round(a_g / a_n, 2))
    facts['density_by_layer_2024_borders'] = dens
    odd = inb & ~((lay_s > 0) & under)
    facts['cell_bodies_in_box_outside_labelled_tissue'] = dict(n=int(odd.sum()), no_layer_label=int((inb & (lay_s == 0)).sum()), above_tissue_surface=int((inb & (lay_s > 0) & ~under).sum()))
    facts['box_volume_mm3'] = round(float(np.prod(2 * box) / 1e9), 5)
    facts['tissue_surface_y_scene_um_min_max'] = [round(float(top.min())), round(float(top.max()))]
    # the 17 cells shown in full: where the table puts them, for comparison with their meshes (done in build.py)
    facts['_shown_table_positions_scene'] = {int(s): [round(float(x), 1) for x in q[np.where(sid == s)[0][0]]] for s in shown_soma_ids}
    facts['_shown_mask_centres_scene'] = {int(s): [round(float(x), 1) for x in h01.to_column(centre[pos[int(s)]][None])[0]] for s in shown_soma_ids if int(s) in pos}
    return meshes, facts
