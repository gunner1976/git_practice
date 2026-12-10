"""micro-cortex.glb: a column of real human cerebral cortex, pia to white matter, from the H01 dataset.

DATA. H01 is about one cubic millimetre of human temporal cortex ("surgically removed to gain access to an underlying
epileptic focus"), cut into about 5,300 sections of 33 nm, imaged by multi-beam scanning electron microscopy at
4 x 4 nm and segmented automatically (Shapson-Coe et al., Science 384, eadk4858, 2024; Lichtman lab, Harvard, and
Connectomics at Google). Released under CC BY 4.0 at https://h01-release.storage.googleapis.com/data.html, public
bucket gs://h01-release. Nothing here is drawn by hand; fetch.sh lists what is downloaded, h01.py holds the bucket paths.

KNOWN ARTEFACT, NOT CORRECTED. The paper says cutting compressed the sections by 28 % in the cutting direction and
corrects the pixel to 5.55 x 4 nm; the release's grid, and therefore this file, keeps the uncorrected pixel. Cell bodies
are indeed about 0.73 times as wide along dataset x as along y or z, but capillary directions and the right angle
between layers and apical dendrites do not support stretching the whole block by 5.55/4 (check_compression.py).
Volumes and densities quoted from this build are on the release grid: divide densities by 1.3875 for the paper's.

THE BLOCK. The cortical layers of the release are circular arcs in the section plane (measure.py); the column is a box
640 um wide, 2300 um tall and 175 um deep (the whole thickness of the imaged slab) whose long axis is a radius of
those arcs, so the pia is up. Scene frame: micrometres, x across, y toward the pia, z through the slab, centred on the
box; a pure rotation of the dataset frame (h01.to_column).

WHAT IS DONE TO EACH PART
  pyramidal, interneurons   manually proofread neurons (layer proofread_104). Cell body: the release's surface mesh at
                            its coarsest level, welded, cut by a sphere round the cell body (14-30 um), thinned. Dendrites and
                            axon: the release's skeleton of the same cell swept into tubes with its recorded radii
                            (neurite.py): twigs under 5 um (spines) dropped, branches straightened within a tolerance,
                            everything outside the box cut off.
  astrocytes                automatic segmentation c3, by segment id from the cell table. The cell's own voxels in the
                            c3 label volume at 0.5 um, reduced to the fraction of each 1.5 um block that is cell,
                            blurred, and cut at 10 % (glia.envelope): the bushy cell as a light microscope would
                            resolve it. Thinned.
  oligodendrocytes, microglia   c3, by id. The release's surface mesh at its coarsest level, welded, crumbs dropped,
                            thinned only if over budget.
  capillaries               the vessel mask (blood_vessels_segmented) resampled on a 1 um grid in the box and reduced
                            to centre lines, swept into round tubes whose cross-section has the area of the real
                            (flattened) one at that place (vessels.py).
  layers                    the layer label volume (2024 revision): the six borders L1/L2 ... L6/white matter, each
                            traced through the labels along 33 lines up the column and extruded through the slab
                            (the annotation is identical in every section), as two-sided sheets.

  somas_pyramidal, somas_interneuron, somas_other_neurons, somas_astrocyte, somas_oligodendrocyte, somas_microglia_opc
                            MARKERS, NOT SHAPES: every other cell body of the cell table whose centre is in the box, as
                            an octahedron at the table's position, corner to corner as wide as the ball with the volume
                            of that cell's body mask (somas.py). The 17 cells above are left out of these nodes.

Usage: python3 -I build.py <downloads dir> <output dir> [--fibre-scale F]
(F multiplies the radii of the dendrite and axon tubes of the neurons; 1 = true calibre, the default. Any other value
is written to micro-cortex-fibres<F>x.glb and is NOT to scale. Cell bodies, glia and capillaries are never scaled.) Whatever is missing from <downloads dir> is fetched;
run fetch.sh first to have it all on disk. Also writes build_facts.json (ids, triangle counts, what was measured).
"""
import sys, os, csv, json, time
import numpy as np
import fast_simplification

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules')
import h01, neurite, glia, vessels, somas      # noqa: E402

# (segment id in its layer, soma_id of somas.csv, layer tag of the release, triangles for the tubes, for the cell body)
PYRAMIDAL = [
    (1930502394, 21166, 'L2', 7500, 1300),
    (3329117097, 13203, 'L3', 8500, 1300),
    (3093748739, 14015, 'L4', 6500, 1300),
    (4157825456, 7640, 'L5', 9500, 1600),
    (5015035926, 4482, 'L5', 7000, 1300),
    (5654281423, 12370, 'L6', 7500, 1300),
]
INTERNEURONS = [
    (1787105373, 26620, 'L1', 4200, 800),
    (1900905433, 14224, 'L3', 7000, 800),
    (2889815798, 38, 'L4', 6000, 800),
]
ASTROCYTES = [(28383601745, 35546, 10000), (2745033206, 15845, 10000), (5609983020, 1611, 10000)]   # c3 id, soma_id, triangles
OLIGODENDROCYTES = [(48496784868, 6155, 5000), (51071364911, 11061, 5000), (42091691792, 9211, 5000)]
MICROGLIA = [(31188394860, 11656, 5500), (50592992046, 17113, 5000)]
CAPILLARY_TRIANGLES = 30000

BOX = np.array([h01.HALF_W, (h01.U_MAX - h01.U_MIN) / 2, (h01.Z_MAX - h01.Z_MIN) / 2])


def in_box(q, pad=0.0):
    return (np.abs(q) <= BOX + pad).all(1)


def thin(v, f, target):
    if len(f) <= target:
        return v.astype(np.float32), f.astype(np.uint32)
    v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.uint32), target_count=int(target), agg=5)
    return v2.astype(np.float32), f2.astype(np.uint32)


def drop_crumbs(v, f, min_faces):
    """Drop connected pieces with fewer than min_faces triangles (the largest piece always stays)."""
    lab = h01.components(f, len(v))
    cnt = np.bincount(lab[f[:, 0]], minlength=lab.max() + 1)
    keep = (cnt >= min_faces) | (cnt == cnt.max())
    return h01.compact(v, f[keep[lab[f[:, 0]]]])


def join(parts):
    vs, fs, n = [], [], 0
    for v, f in parts:
        if len(f):
            vs.append(np.asarray(v, np.float32)); fs.append(np.asarray(f, np.uint32) + n); n += len(v)
    return np.vstack(vs), np.vstack(fs)


def soma_table(dl):
    rows = list(csv.DictReader(open(os.path.join(dl, 'somas.csv'))))
    return {int(r['soma_id']): r for r in rows}


def soma_xyz(r):
    return np.array([[float(r['x']) * 8 / 1000, float(r['y']) * 8 / 1000, float(r['z']) * 33 / 1000]])


def geodesic(n, e, w, src):
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    g = coo_matrix((w, (e[:, 0], e[:, 1])), shape=(n, n))
    return dijkstra(g, directed=False, indices=src)


def neuron(dl, segid, row, tube_tris, soma_tris, scale, apical):
    """One proofread neuron -> (vertices, triangles, facts)."""
    v, e, r = neurite.fetch_skeleton(dl, 'proofread', segid)
    e = neurite.link_gaps(v, e, 1.0)
    v, e, r = neurite.prune_twigs(v, e, r, 5.0)
    q = h01.to_column(v)
    c0 = h01.to_column(soma_xyz(row))[0]
    d0 = np.linalg.norm(q - c0, axis=1)
    k = int(np.where(d0 < 15, r, -1).argmax())          # the fattest node near the tabulated soma position
    centre, rs = q[k], float(r[k])
    # The surface mesh is used inside a sphere round the cell body. Its radius is found from the mesh: the area of
    # surface in 2 um shells falls from "cell body" to a plateau of "dendrites only"; the sphere ends 2 um past the
    # first shell within 1.3 times that plateau (cell bodies here are up to 45 um long through the slab).
    mv, mf = h01.fetch_mesh(dl, 'proofread', segid, -1)
    mv, mf = h01.weld(mv, mf)
    mq = h01.to_column(mv)
    tri = mq[mf]
    ta = np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1) / 2
    td = np.linalg.norm(tri.mean(1) - centre, axis=1)
    shells = np.arange(12, 37, 2)
    prof = np.array([ta[(td > R - 2) & (td <= R)].sum() for R in shells])
    low = np.where(prof < 1.3 * np.median(prof[shells >= 24]))[0]
    cut = float(np.clip(shells[low[0]] + 2 if len(low) else 30, 14, 30))
    d = np.linalg.norm(q - centre, axis=1)
    el = np.linalg.norm(q[e[:, 0]] - q[e[:, 1]], axis=1)
    facts = dict(segment_id=int(segid), soma_id=int(row['soma_id']), table_type=row['celltype'], table_layer=row['layer'],
                 soma_xyz_scene=[round(float(x), 1) for x in centre], soma_inscribed_radius_um=round(rs, 2),
                 cable_whole_cell_um=round(float(el.sum())), mesh_sphere_radius_um=round(cut, 1))
    if apical:      # the apical dendrite: skeleton path from the cell body to the highest point of the tree
        dist = geodesic(len(q), e, el, k)
        reach = np.isfinite(dist)
        top = int(np.where(reach, q[:, 1], -1e9).argmax())
        facts['apical_rise_um'] = round(float(q[top, 1] - centre[1]))
        facts['apical_path_um'] = round(float(dist[top]))
        facts['apical_top_y_scene'] = round(float(q[top, 1]))
        facts['apical_ends_at_slab_face'] = bool(abs(q[top, 2]) > BOX[2] - 3)
    keep = in_box(q) & (d > cut - 3.0)
    v2, e2, r2 = neurite.keep_nodes(q, e, r, keep)
    tv, tf, cable, eps = neurite.tubes_to_budget(v2, e2, r2, tube_tris, scale=scale, min_cable=15.0)
    facts.update(cable_in_box_um=round(cable), straightening_tolerance_um=round(eps, 2), tube_triangles=int(len(tf)),
                 tube_radius_um_p10_p50_p90=[round(float(x), 2) for x in np.percentile(r2, [10, 50, 90])])
    near = (np.linalg.norm(mq - centre, axis=1) < cut)[mf].all(1)
    sv, sf = h01.compact(mq, mf[near])
    sv, sf = drop_crumbs(sv, sf, 40)
    facts['soma_mesh_triangles_before'] = int(len(sf))
    sv, sf = thin(sv, sf, soma_tris)
    facts['soma_mesh_triangles'] = int(len(sf))
    return join([(sv, sf), (tv, tf)]) + (facts,)


def mesh_cell(dl, segid, row, tris):
    """A small cell of the automatic segmentation, straight from its surface mesh."""
    v, f = h01.fetch_mesh(dl, 'c3', segid, -1)
    v, f = h01.weld(v, f)
    n0 = len(f)
    q = h01.to_column(v)
    q, f = drop_crumbs(q, f, 12)
    ok = in_box(q)[f].all(1)
    q, f = h01.compact(q, f[ok])
    ext = q.max(0) - q.min(0)
    v2, f2 = thin(q, f, tris)
    v2, f2 = drop_crumbs(v2, f2, 6)
    facts = dict(segment_id=int(segid), soma_id=int(row['soma_id']), table_type=row['celltype'], table_layer=row['layer'],
                 soma_xyz_scene=[round(float(x), 1) for x in h01.to_column(soma_xyz(row))[0]],
                 mesh_triangles_before=int(n0), triangles=int(len(f2)), extent_um=[round(float(x)) for x in ext])
    return v2, f2, facts


def astrocyte(dl, segid, row, tris):
    v, f = h01.fetch_mesh(dl, 'c3', segid, -1)
    mask, origin, res = glia.fetch_labels(dl, 'c3', segid, v.min(0), v.max(0), 6)
    ev, ef, vol = glia.envelope(mask, origin, res, block=3, sigma=0.8, level=0.10, min_voxels=40)
    q = h01.to_column(ev)
    n0 = len(ef)
    ok = in_box(q)[ef].all(1)
    q, ef = h01.compact(q, ef[ok])
    v2, f2 = thin(q, ef, tris)
    v2, f2 = drop_crumbs(v2, f2, 12)
    idx = np.argwhere(mask)
    ext = (idx.max(0) - idx.min(0) + 1) * res
    facts = dict(segment_id=int(segid), soma_id=int(row['soma_id']), table_type=row['celltype'], table_layer=row['layer'],
                 soma_xyz_scene=[round(float(x), 1) for x in h01.to_column(soma_xyz(row))[0]],
                 cell_volume_um3=round(vol), envelope_volume_um3=round(abs(h01.signed_volume(q, ef))),
                 extent_dataset_xyz_um=[round(float(x)) for x in ext], envelope_triangles_before=int(n0), triangles=int(len(f2)),
                 centroid_offset_mesh_vs_envelope_um=round(float(np.linalg.norm(h01.to_column(v).mean(0) - q.mean(0))), 1))
    return v2, f2, facts


def capillaries(dl, tris, scale):
    grid, origin, sp = vessels.fetch_mask(dl)
    nodes, e, r_in, mask = vessels.centre_lines(grid > 0, origin, sp)
    e = vessels.thin_cliques(nodes, e)
    nodes, e, r_in = neurite.prune_twigs(nodes, e, r_in, 10.0)     # spurs of the medial axis
    st = {}
    _, _, raw = neurite.tubes(nodes, e, r_in, 1.5, stats=st)        # length of the voxel path vs its smoothed length
    factor = st['straightened_um'] / raw
    r_eq, _ = vessels.equal_area_radii(nodes, e, mask, origin, sp, factor)
    keep = in_box(nodes)
    v2, e2, r2 = neurite.keep_nodes(nodes, e, r_eq, keep)
    _, _, ri = neurite.keep_nodes(nodes, e, r_in, keep)
    sides = lambda rad: 3 if rad < 2 else (4 if rad < 5 else 6)
    tv, tf, cable, eps = neurite.tubes_to_budget(v2, e2, r2, tris, scale=scale, eps0=1.5, min_cable=25.0, sides_fn=sides, eps_max=6.0)
    # measurements, inside the box proper
    st = {}
    neurite.tubes(v2, e2, r2, 1.5, min_cable=25.0, stats=st)
    length = st['straightened_um']
    gx = [origin[k] + sp * np.arange(mask.shape[k]) for k in range(3)]
    inb = (np.abs(gx[0])[:, None, None] <= BOX[0]) & (np.abs(gx[1])[None, :, None] <= BOX[1]) & (np.abs(gx[2])[None, None, :] <= BOX[2])
    vol = float((mask & inb).sum() * sp ** 3)
    box_vol = float(np.prod(2 * BOX))
    el = np.linalg.norm(v2[e2[:, 0]] - v2[e2[:, 1]], axis=1)

    def wpct(x, ps):
        o = np.argsort(x)
        cw = np.cumsum(el[o]) / el.sum()
        return [round(float(x[o][min(np.searchsorted(cw, p), len(x) - 1)]), 1) for p in ps]
    d_eq = r2[e2[:, 0]] + r2[e2[:, 1]]
    d_in = ri[e2[:, 0]] + ri[e2[:, 1]]
    cap = d_eq < 10
    facts = dict(triangles=int(len(tf)), straightening_tolerance_um=round(eps, 2), centre_line_length_in_box_mm=round(length / 1000, 1),
                 voxel_path_to_smoothed_length_factor=round(factor, 3),
                 length_density_mm_per_mm3=round(length / 1000 / (box_vol / 1e9)), vessel_volume_fraction_percent=round(100 * vol / box_vol, 2),
                 mean_equal_area_diameter_um=round(float(np.sqrt(4 * vol / (np.pi * length))), 2),
                 equal_area_diameter_um_p10_p50_p90=wpct(d_eq, (0.1, 0.5, 0.9)), equal_area_diameter_um_max=round(float(d_eq.max()), 1),
                 inscribed_diameter_um_p10_p50_p90=wpct(d_in, (0.1, 0.5, 0.9)),
                 share_of_length_under_10um_percent=round(100 * float(el[cap].sum() / el.sum()), 1),
                 vessel_segments_in_box=int(len(np.unique(grid[(grid > 0) & inb]))), grid_spacing_um=sp)
    return tv, tf, facts


def layer_sheets(dl):
    """The six borders between layers as sheets. The annotation is the same in every section (it is a drawing in the
    section plane, extruded through z), so each border is a curve in the x-y plane of the scene: found here by walking
    up the label volume along 33 lines parallel to the column axis, then extruded through the slab. Each sheet is
    written twice, once facing the pia and once facing away, so that it shows from both sides."""
    lab, res = h01.layer_labels(dl)
    names = ['L1/L2', 'L2/L3', 'L3/L4', 'L4/L5', 'L5/L6', 'L6/white matter']
    xs = np.linspace(-BOX[0], BOX[0], 33)
    ys = np.arange(-BOX[1], BOX[1], 0.5)
    zi = lab.shape[2] // 2
    border = np.full((6, len(xs)), np.nan)
    for i, x in enumerate(xs):
        p = h01.from_column(np.column_stack([np.full(len(ys), x), ys, np.zeros(len(ys))]))
        ix = np.clip((p[:, 0] / res[0]).astype(int), 0, lab.shape[0] - 1)
        iy = np.clip((p[:, 1] / res[1]).astype(int), 0, lab.shape[1] - 1)
        line = lab[ix, iy, zi].astype(int)
        for k in range(1, 7):                       # border between layer k (above) and k + 1 (below)
            j = np.where((line[:-1] == k + 1) & (line[1:] == k))[0]
            if len(j):
                border[k - 1, i] = ys[j[0]] + 0.25
    parts, facts = [], {}
    for k in range(6):
        ok = np.isfinite(border[k])
        x, y = xs[ok], border[k][ok]
        n = len(x)
        if n < 2:
            continue
        v = np.concatenate([np.column_stack([x, y, np.full(n, BOX[2])]), np.column_stack([x, y, np.full(n, -BOX[2])])])
        i = np.arange(n - 1)
        f = np.concatenate([np.stack([i, i + 1, i + n], 1), np.stack([i + 1, i + n + 1, i + n], 1)])   # normal toward -y
        nrm = np.cross(v[f[0, 1]] - v[f[0, 0]], v[f[0, 2]] - v[f[0, 0]])
        if nrm[1] < 0:
            f = f[:, ::-1]                          # first copy faces the pia
        parts.append((v, f)); parts.append((v.copy(), f[:, ::-1]))
        facts[names[k]] = dict(y_scene_at_axis_um=round(float(np.interp(0.0, x, y))), y_scene_range_um=[round(float(y.min())), round(float(y.max()))],
                               x_scene_range_um=[round(float(x.min())), round(float(x.max()))], triangles=int(2 * len(f)))
    return join(parts) + (facts,)


def main():
    dl, out = sys.argv[1], sys.argv[2]
    scale = float(sys.argv[sys.argv.index('--fibre-scale') + 1]) if '--fibre-scale' in sys.argv else 1.0
    from common import save
    table = soma_table(dl)
    meshes, facts, t0 = {}, {'fibre_scale': scale, 'box_um': [float(x) for x in 2 * BOX]}, time.time()
    for name, cells, apical in (('pyramidal', PYRAMIDAL, True), ('interneurons', INTERNEURONS, False)):
        parts, facts[name] = [], []
        for segid, soma_id, tag, tt, st in cells:
            v, f, fc = neuron(dl, segid, table[soma_id], tt, st, scale, apical)
            fc['release_layer_tag'] = tag
            parts.append((v, f)); facts[name].append(fc)
            print(name, segid, len(f), round(time.time() - t0), flush=True)
        meshes[name] = join(parts)
    parts, facts['astrocytes'] = [], []
    for segid, soma_id, tris in ASTROCYTES:
        v, f, fc = astrocyte(dl, segid, table[soma_id], tris)
        parts.append((v, f)); facts['astrocytes'].append(fc)
        print('astrocyte', segid, len(f), round(time.time() - t0), flush=True)
    meshes['astrocytes'] = join(parts)
    for name, cells in (('oligodendrocytes', OLIGODENDROCYTES), ('microglia', MICROGLIA)):
        parts, facts[name] = [], []
        for segid, soma_id, tris in cells:
            v, f, fc = mesh_cell(dl, segid, table[soma_id], tris)
            parts.append((v, f)); facts[name].append(fc)
            print(name, segid, len(f), round(time.time() - t0), flush=True)
        meshes[name] = join(parts)
    v, f, facts['capillaries'] = capillaries(dl, CAPILLARY_TRIANGLES, 1.0)      # vessels always at their true size
    meshes['capillaries'] = (v, f)
    print('capillaries', len(f), round(time.time() - t0), flush=True)
    v, f, facts['layers'] = layer_sheets(dl)
    meshes['layers'] = (v, f)
    # every other cell body of the box, as markers (somas.py), and a check of the table's positions against the full cells
    shown = {c['soma_id']: (name, c) for name in ('pyramidal', 'interneurons', 'astrocytes', 'oligodendrocytes', 'microglia') for c in facts[name]}
    marks, facts['somas'] = somas.markers(dl, BOX, list(shown))
    tpos = facts['somas'].pop('_shown_table_positions_scene')
    mpos = facts['somas'].pop('_shown_mask_centres_scene')
    check = []
    for sid, (name, c) in shown.items():
        t = np.array(tpos[sid])
        nv = meshes[name][0]
        row = dict(soma_id=int(sid), node=name, table_position_scene=tpos[sid], mask_centre_scene=mpos.get(sid),
                   table_to_nearest_vertex_of_its_node_um=round(float(np.linalg.norm(nv - t, axis=1).min()), 1),
                   table_to_mask_centre_um=round(float(np.linalg.norm(np.array(mpos[sid]) - t)), 1) if sid in mpos else None)
        if 'soma_inscribed_radius_um' in c:        # neurons: the fattest skeleton node is an independent estimate of the centre
            row['table_to_fattest_skeleton_node_um'] = round(float(np.linalg.norm(np.array(c['soma_xyz_scene']) - t)), 1)
            row['inscribed_radius_um'] = c['soma_inscribed_radius_um']
        check.append(row)
    facts['somas']['check_against_the_17_full_cells'] = check
    meshes.update(marks)
    print('somas', facts['somas']['marker_cells'], 'cells', facts['somas']['marker_triangles'], 'triangles', round(time.time() - t0), flush=True)
    facts['triangles'] = {k: int(len(f)) for k, (v, f) in meshes.items()}
    facts['triangles']['total'] = int(sum(facts['triangles'].values()))
    allv = np.vstack([v for v, f in meshes.values()])
    facts['bounds_um'] = [[round(float(x), 1) for x in allv.min(0)], [round(float(x), 1) for x in allv.max(0)]]
    suffix = '' if scale == 1.0 else '-fibres%gx' % scale
    save(os.path.join(out, 'micro-cortex%s.glb' % suffix), meshes)
    json.dump(facts, open(os.path.join(out, 'build_facts%s.json' % suffix), 'w'), indent=1)
    np.savez_compressed(os.path.join(dl, '_built%s.npz' % suffix), **{k + '_v': v for k, (v, f) in meshes.items()}, **{k + '_f': f for k, (v, f) in meshes.items()})
    print(json.dumps(facts['triangles']))


if __name__ == '__main__':
    main()
