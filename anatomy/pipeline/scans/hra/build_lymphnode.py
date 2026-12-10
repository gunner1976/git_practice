"""micro-lymphnode.glb: the lymph node of the HuBMAP Human Reference Atlas, thinned for a phone.

DATA    "3D Reference Organ for Lymph Node, Female", v1.4 (HuBMAP Human Reference Atlas; Li Yao, Kristen Browne,
        Heidi Schlehlein, 2024; https://doi.org/10.48539/HBM425.PTPB.732; CC BY 4.0).
        File: https://cdn.humanatlas.io/digital-objects/ref-organ/lymph-node-female/v1.4/assets/3d-nih-f-lymph-node.glb
        The catalogue says it "was created using the Clearing-enhanced 3D (Ce3D) method ... using data documented in
        (Li, Germain, and Gerner 2017)": light microscopy of a cleared MOUSE lymph node. HRA publishes it at the size
        of a human node (19.6 mm long, placed in the Visible Human Female), so shapes and proportions are the data
        and absolute sizes are HRA's enlargement.
WHAT IS DONE, to every mesh: vertices welded; turned (x, y, z) -> (z, -x, -y), a rotation, so that the node's long
        axis stands up (y), its broad cortical face (follicles, paracortex, afferent vessels) looks at +z, the hilum is
        on the far face (-z) and its vessels leave towards +x; metres -> millimetres; centred on the capsule's box.
        Detached crumbs (pieces under 200 triangles, each under 1.2 mm) are dropped from the blood vessels and the
        afferent vessels. Only the two heavy meshes are thinned (quadric edge collapse): blood vessels 131 k -> 52 k
        triangles, "medulla" 88 k -> 30 k. Nothing is added, smoothed or reshaped.

    python3 -I build_lymphnode.py <work dir>      reads <work>/dl/lymphnode/3d-nih-f-lymph-node.glb
                                                   writes <work>/micro-lymphnode.glb, preview-lymphnode.png, measure-lymphnode.json
"""
import json, os, sys
import numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hra
from render import view, section, sheet

SRC = 'dl/lymphnode/3d-nih-f-lymph-node.glb'
#        node in the file                 -> (name in our file, triangle budget or None = keep all, drop pieces smaller than)
PARTS = [('Yao_capsule_of_lymph_node',     'capsule', None, 0),
         ('Yao_follicles',                 'follicles', None, 0),
         ('Yao_paracortex',                'paracortex', None, 0),
         ('Yao_medulla_of_lymph_node',     'medulla', 30000, 0),
         ('Yao_blood_vasculature',         'blood_vessels', 52000, 200),
         ('Yao_afferent_lymphatic_vessel', 'afferent_lymphatics', None, 200),
         ('Yao_efferent_lymph_node',       'efferent_lymphatic', None, 0)]
COLOUR = {'capsule': (0.75, 0.7, 0.62), 'follicles': (0.4, 0.5, 0.95), 'paracortex': (0.8, 0.45, 0.75), 'medulla': (0.95, 0.8, 0.4),
          'blood_vessels': (0.9, 0.2, 0.2), 'afferent_lymphatics': (0.5, 0.8, 0.35), 'efferent_lymphatic': (0.25, 0.65, 0.3)}
TURN = np.array([[0, 0, 1], [-1, 0, 0], [0, -1, 0]], float)     # ours = TURN @ theirs: (x, y, z) -> (z, -x, -y); a rotation (det +1)


def main(work):
    raw = hra.load(os.path.join(work, SRC)); M = {}; log = {}
    centre = (raw['Yao_capsule_of_lymph_node'][0].min(0) + raw['Yao_capsule_of_lymph_node'][0].max(0)) / 2
    for src, name, budget, crumb in PARTS:
        v, f = raw[src]; before = len(f)
        ps = hra.pieces(v, f); kept = [p for p in ps if len(p[1]) >= crumb]; v, f = hra.merge(kept)
        v = (v - centre) @ TURN.T * 1000.0                         # millimetres, our axes
        cleaned = len(f)
        if budget: v, f = hra.decimate(v, f, budget)
        M[name] = (v, f)
        log[name] = dict(source_node=src, triangles_in_file=before, pieces_in_file=len(ps), pieces_kept=len(kept), triangles_after_cleaning=cleaned, triangles=int(len(f)),
                         open_edges=hra.edge_counts(f)[0], size_mm=np.round(np.ptp(v, axis=0), 2).tolist())
        print(f'{name:22s} {before:7d} -> {len(f):7d} triangles, pieces {len(ps)} -> {len(kept)}, open edges {hra.edge_counts(f)[0]}, size {np.round(np.ptp(v, axis=0), 2)} mm')
    hra.save(os.path.join(work, 'micro-lymphnode.glb'), M)

    # ---- measurements, in millimetres at the size HRA publishes (see the docstring) ----
    full = {name: ((raw[src][0] - centre) @ TURN.T * 1000.0, raw[src][1]) for src, name, _, _ in PARTS}   # undecimated
    m = {}
    cap = full['capsule']; m['node_size_mm'] = np.round(np.ptp(cap[0], axis=0), 2).tolist(); m['node_volume_mm3'] = round(hra.volume(*cap), 1)
    for k in ('paracortex', 'medulla', 'blood_vessels', 'follicles', 'efferent_lymphatic'):
        m[f'{k}_volume_mm3'] = round(hra.volume(*full[k]), 2); m[f'{k}_share_of_node_volume'] = round(hra.volume(*full[k]) / m['node_volume_mm3'], 3)
    fol = hra.pieces(*full['follicles']); d = sorted((abs(hra.volume(*p)) * 6 / np.pi) ** (1 / 3) for p in fol)
    cap_tree = cKDTree(hra.sample(*cap, 200000))
    depth = [float(cap_tree.query(p[0].mean(0))[0]) for p in fol]
    m['follicles'] = dict(count=len(fol), equivalent_diameter_mm=dict(min=round(d[0], 2), median=round(float(np.median(d)), 2), max=round(d[-1], 2)),
                          diameter_as_share_of_node_length=dict(min=round(d[0] / max(m['node_size_mm']), 3), median=round(float(np.median(d)) / max(m['node_size_mm']), 3), max=round(d[-1] / max(m['node_size_mm']), 3)),
                          centre_depth_below_capsule_mm=dict(min=round(min(depth), 2), median=round(float(np.median(depth)), 2), max=round(max(depth), 2)))
    inner = cKDTree(np.vstack([hra.sample(*full[k], 150000) for k in ('medulla', 'paracortex', 'follicles')]))
    gap = inner.query(hra.sample(*cap, 20000, seed=3))[0]
    m['capsule_to_tissue_gap_mm'] = dict(median=round(float(np.median(gap)), 3), p10=round(float(np.percentile(gap, 10)), 3), p90=round(float(np.percentile(gap, 90)), 3))
    bv = hra.pieces(*full['blood_vessels'])[0]; dia = hra.inscribed_diameters(*bv, count=6000)
    m['blood_vessels'] = dict(surface_area_mm2=round(hra.area(*bv), 1), calibre_mm=dict(p5=round(float(np.percentile(dia, 5)), 3), median=round(float(np.median(dia)), 3), p95=round(float(np.percentile(dia, 95)), 3), max=round(float(dia.max()), 3)),
                              mean_calibre_4V_over_A_mm=round(4 * hra.volume(*bv) / hra.area(*bv), 3), length_estimate_mm=round(hra.area(*bv) ** 2 / (4 * np.pi * hra.volume(*bv)), 0),
                              note='calibre_mm = largest inscribed ball at 6000 surface points (reads low on a rough surface); 4V/A and length = area^2 / (4 pi volume) treat the tree as one long round tube')
    for k in ('efferent_lymphatic', 'afferent_lymphatics'):
        ps = [p for p in hra.pieces(*full[k]) if len(p[1]) >= 200]
        m[k] = dict(count=len(ps), outer_calibre_mm=[round(float(np.median(hra.tube_outer_diameters(*p))), 2) for p in ps],
                    wall_or_solid_thickness_mm=[round(float(np.median(hra.inscribed_diameters(*p, count=1500))), 2) for p in ps],
                    length_mm=[round(float(np.linalg.norm(np.ptp(p[0], axis=0))), 1) for p in ps])
    m['unit'] = 'mm, at the human size HRA publishes; the imaged node was a mouse node (roughly a tenth of this length), the enlargement factor is not documented'
    json.dump(dict(parts=log, measurements=m), open(os.path.join(work, 'measure-lymphnode.json'), 'w'), indent=1)
    print(json.dumps(m, indent=1))

    # ---- picture ----
    L = lambda names, src=M: [(src[n][0], src[n][1], COLOUR[n]) for n in names]
    allv = np.vstack([v for v, f in M.values()]); lo, hi = allv.min(0), allv.max(0); S = 620
    inner_names = [n for n in M if n != 'capsule']
    tiles = [view(L(M), 0, 0, S, lo, hi), view(L(inner_names), 0, 0, S, lo, hi), view(L(M), 0, 0, S, lo, hi, clip=((0, 0, 1), 0.0)), view(L(M), 180, 0, S, lo, hi),
             view(L(['blood_vessels']), 0, 0, S, lo, hi), view(L(['medulla']), 0, 0, S, lo, hi, clip=((0, 0, 1), 0.0)), view(L(['paracortex', 'follicles', 'afferent_lymphatics', 'efferent_lymphatic']), 0, 0, S, lo, hi), section(L(M), 2, 0.0, S, lo, hi)]
    sheet(os.path.join(work, 'preview-lymphnode.png'), tiles, 4, ['all parts, from +z (capsule on)', 'capsule off', 'front half cut away at z=0', 'from behind (-z): the hilum',
                                                                 'blood vessels (52k of 131k triangles)', 'medulla, front half cut away', 'paracortex, follicles, lymphatics', 'outlines in the plane z=0'])


if __name__ == '__main__':
    main(sys.argv[1])
