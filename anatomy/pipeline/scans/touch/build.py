"""micro-touch.glb: three real touch end organs of the mouse, from the authors' own traced meshes.

DATA. Three FIB-SEM volumes of OpenOrganelle (HHMI Janelia; public bucket s3://janelia-cosem-datasets, no credentials),
all from Handler, Zhang, Pang, Nguyen, Iskols, ..., Lee, Xu and Ginty, "Three-dimensional reconstructions of
mechanosensory end organs suggest a unifying mechanism underlying dynamic, light touch", Neuron 111(20):3211-3229.e9
(2023), doi:10.1016/j.neuron.2023.08.023:
  jrc_mus-meissner-corpuscle-2  a doubly innervated Meissner corpuscle, forepaw digit tip (glabrous skin) of a 3-week-old
                                C57BL/6J mouse; 6 nm voxels, 74.1 x 55.1 x 69.6 um; doi:10.25378/janelia.23969109
  jrc_mus-guard-hair-follicle   a guard hair follicle of the back skin of a 3-week-old C57BL/6J mouse; 6 nm voxels,
                                88.1 x 95.9 x 77.6 um; doi:10.25378/janelia.23969061
  jrc_mus-pacinian-corpuscle    a Pacinian corpuscle from the periosteum of the fibula (not from skin) of a 16-week-old
                                Plp1-EGFP mouse; segmented at 12 nm, 58.0 x 62.5 x 291.1 um; doi:10.25378/janelia.23969115
LICENCE. CC BY 4.0 on each of the three figshare records ("license": {"name": "CC BY 4.0"}, read through
https://api.figshare.com/v2/articles/<id>) and on their DataCite records ("Creative Commons Attribution 4.0
International"). See SOURCES.json.
HOW THE CELLS WERE TRACED. By machine, then corrected by people: a 3-D U-Net (the Segway pipeline) trained on small
hand-segmented volumes predicted the cell boundaries; proofreaders then assembled each axon and cell from the
fragments (MD-Seg). The records call the result "manually proofread automatic segmentation".

WHAT IS READ. The neuroglancer multi-resolution draco meshes that the data sets publish for each traced cell
(<data set>/neuroglancer/mesh/<label>/<id>), at coarse levels only (level 3, 4 or 5 of 0..5), by byte range
(ngmesh.py). Nothing is modelled by hand. For each node (organs.PARTS):
  surface  the authors' mesh, welded, its pieces under 2 square um dropped (stray fragments and inner bubbles),
           thinned by quadric edge collapse to the number of triangles aimed at;
  tube     for the two classes of long, thin, round axons that circle the hair (Ab_field, about 0.9 um thick and 2 mm
           long; Ad_circ, about 0.3 um and 2.6 mm), which no budget of triangles could carry as surfaces: the centre
           line of the authors' mesh (rings of surface vertices at equal distance along the surface,
           geom.centreline) with the radius of each ring, twigs under 2 um pruned, swept into closed tubes of 5 or 3
           sides whose radii are scaled, by one factor for each axon, to hold the volume of the traced axon. The
           course, the volume and the changes of calibre are the data's; the regular cross-section and the
           smoothness are not.
  remesh   for the Pacinian axon, whose thousands of fine protrusions defeat edge collapse: the authors' mesh is
           filled into voxels of 0.15 um, blurred by 0.6 voxel, its surface taken again and thinned. Protrusions
           thinner than about 0.2 um are lost or shortened by this.
  meissner_lamellar is cut: only the part behind the plane data x = 41.0 um is kept (the cut is left open), so that
  the axons inside can be seen. hair_tsc and hair_ctsc hold only the cells round the far half of the follicle
  (9 of 17 and 3 of 7, whole cells). The circumferential support cells (CSC) are measured but not put in the file.
  A fourth data set, the singly innervated Meissner corpuscle jrc_mus-meissner-corpuscle-1 (axon only), is not read.
FRAME. Micrometres. Each organ is rotated as a whole (no mirroring) and moved as a whole to stand beside the others:
scene = R (data - centre) + move, with R, centre and move in organs.FRAMES (moves: Meissner corpuscle -33, +73, 0;
hair collar -33, -58, 0; Pacinian axon +52, 0, 0 um). They are three separate pieces of tissue from different mice.
y is up, +z faces the viewer. The Meissner corpuscle is set with its axons entering from below; the hair collar with
the tips of the lanceolate endings up (toward the skin surface) and the hair shaft, the z axis of the data, upright;
the Pacinian axon upright with its entering end below and the flat side of its ribbon toward the viewer.

NODES (11; 149,585 triangles; the table with boxes is written to build_table.json and copied into SOURCES.json)
  meissner_lamellar      Lamellar 1-4, level 5, surface, cut      28,999   the four lamellar cells, far half
  meissner_axon_trkb     Ab_RA_TrkB 1, level 4, surface            9,000   the A-beta RA-LTMR (presumed TrkB+)
  meissner_axon_ret      Ab_Ret 1, level 4, surface                7,000   the second A-beta LTMR (presumed Ret+)
  meissner_axons_small   Unmyelinated 1-8, level 3, surface        6,000   eight small unmyelinated axons (a subset)
  hair_lanceolate        Ab_RA 1-6, level 4, surface              30,000   the A-beta RA-LTMR axons and all their lanceolate endings
  hair_lanceolate_small  Small_lan 1-4, level 3, surface           6,000   four small axons that also form lanceolate endings
  hair_tsc               lTSC 3,9-15,17, level 5, surface         16,000   9 of the 17 terminal Schwann cells of the lanceolate endings
  hair_field             Ab_field 1-2, level 3, tube (5 sides)     8,602   A-beta field-LTMR circumferential endings
  hair_adelta            Ad_circ 1-2, level 3, tube (3 sides)      5,986   A-delta circ-HTMR circumferential endings
  hair_ctsc              cTSC 1,5,7, level 5, surface              6,998   3 of the 7 traced terminal Schwann cells of the circumferential endings
  pacinian_axon          Ab_RA 1, level 3, remesh                 25,000   the single A-beta RA-LTMR axon of the Pacinian corpuscle
Thinning shrinks thin things: the volume kept is 97% for the two Meissner A-beta axons, 94% for the Pacinian axon,
90% for the lanceolate endings, 82% for the small axons at the Meissner corpuscle and 60% for the small lanceolate
axons (which therefore look about a fifth thinner than they are). The tubes hold 100% by construction.

MEASUREMENTS are made separately, from level 3 of every mesh, by measure.py -> measurements.json (methods in its
docstring).

DOUBTS. (1) Mouse, not human; the Pacinian corpuscle is from the periosteum of the fibula, not from skin; the animals
are 3 weeks (Meissner, hair) and 16 weeks old. (2) Machine segmentation corrected by people; only the cells the
authors chose to reconstruct exist as meshes: no epidermis, no hair follicle or hair, no capsule, collagen, vessels or
myelin; the lamellar cells and capsule of the Pacinian corpuscle are not segmented at all; the cTSC, CSC and
unmyelinated axons are subsets. (3) Which way the skin surface lies is not recorded with the meshes: "tips up" for the
hair and "axons from below" for the Meissner corpuscle are our reading of the anatomy (terminal Schwann cell bodies and
the branching axons mark the base of the lanceolate complex), not a label in the data. (4) The fine protrusions of
the axons (about 0.1 to 0.2 um thick, the main finding of the paper) survive only as short spikes at this number of
triangles. (5) TrkB and Ret are the authors' presumption from the wrapping of the two axons, not a stain in this volume.

Usage: python3 -I build.py <dl> <out dir>      (after fetch.sh)
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import ngmesh, geom, organs

MIN_PIECE = 2.0      # square um: smaller connected pieces of a mesh are dropped
TWIG = 2.0           # um: side twigs of a centre line shorter than this are pruned
STEP = 1.0           # um: width of the bands of the centre line
LINE_TOL = 0.2       # um: a centre line is straightened where that moves it by less than this
VOXEL = 0.15         # um: the grid a mesh is filled into when it has to be meshed again


def remesh(v, f, target):
    """A mesh that edge collapse cannot thin (the Pacinian axon, with thousands of fine protrusions): fill it into
    voxels, blur by 0.6 voxel, take the surface again (marching cubes) and thin that."""
    from scipy.ndimage import gaussian_filter
    from skimage import measure
    m, lo, bad = geom.voxelize(v, f, VOXEL, pad=4)
    g = gaussian_filter(m.astype(np.float32), 0.6)
    v2, f2, _, _ = measure.marching_cubes(g, 0.5, spacing=(VOXEL,) * 3)
    v2 = v2 + lo; f2 = f2[:, ::-1].astype(np.int64)
    if geom.signed_volume(v2, f2) < 0: f2 = f2[:, ::-1]
    (v2, f2), _ = geom.drop_small(v2, f2, MIN_PIECE)
    return geom.decimate(v2, f2, target)


def load(dl, ds, label, seg, lod):
    v, f, _ = ngmesh.Layer(dl, ds, label).mesh(seg, lod)
    return geom.weld(v / 1000.0, f, 1e-3)


def tubes(v, f, sides):
    """The mesh of a thin axon redrawn as tubes along its centre lines. The radius follows the size of the rings of the
    mesh, and all radii of the axon are then scaled by one factor so that the tubes hold the volume of the traced
    axon (a ring's spread overstates the radius where the axon is not round, and a tube of few sides holds less than
    a round one). Returns (v, f, centre-line length, radii used)."""
    volume = geom.signed_volume(v, f)
    pos, rad, links, cnt = geom.centreline(v, f, STEP)
    links = geom.prune_twigs(pos, links, TWIG)
    if len(links) == 0: return np.zeros((0, 3)), np.zeros((0, 3), np.int64), 0.0, []
    runs, deg = geom.chains(len(pos), links); lines, length = [], 0.0
    typical = float(np.median(rad[np.unique(links)]))
    for r in runs:
        p = pos[r].copy(); rr = rad[r].copy()
        if len(r) >= 5: p[1:-1] = (p[:-2] + p[1:-1] + p[2:]) / 3.0     # the centroids of the rings jitter by about 0.1 um: a running mean of 3
        if len(r) >= 3:                                              # running median of 5: a ring at a varicosity or a fork does not pinch or bloat the tube
            pad = np.pad(rr, 2, mode='edge'); rr = np.median(np.stack([pad[i:i + len(r)] for i in range(5)]), axis=0)
        rr = np.clip(rr, 0.04, 3.0 * typical)                        # a ring that takes in a fork or a flat stretch is not round: at most 3 times the usual radius
        seglen = np.linalg.norm(np.diff(p, axis=0), axis=1).sum(); length += seglen
        keep = geom.simplify_line(p, LINE_TOL)
        keep = keep[np.r_[True, np.linalg.norm(np.diff(p[keep], axis=0), axis=1) > 0.05]]
        if len(keep) < 2 or seglen < 0.5: continue
        lines.append((p[keep], rr[keep]))
    drawn = geom.merge([geom.tube(p, rr, sides) for p, rr in lines])
    k = float(np.sqrt(volume / geom.signed_volume(*drawn)))
    v2, f2 = geom.merge([geom.tube(p, rr * k, sides) for p, rr in lines])
    return v2, f2, float(length), [x for p, rr in lines for x in rr * k]


def main(dl, outdir):
    here = os.path.dirname(os.path.abspath(__file__))                 # the GLB writer of the repository: pipeline/molecules/common.py
    for cand in (os.path.join(here, '..', '..', 'molecules'), '/home/user/git_practice/anatomy/pipeline/molecules'):
        if os.path.exists(os.path.join(cand, 'common.py')): sys.path.insert(0, cand); break
    from common import save
    meshes, table = {}, []
    for name, organ, ds, label, ids, lod, how, arg in organs.PARTS:
        parts, note = [], {}
        for s in ids:
            v, f = load(dl, ds, label, s, lod)
            (v, f), dropped = geom.drop_small(v, f, MIN_PIECE)
            if how == 'tube':
                v, f, length, radii = tubes(v, f, arg)
                note.setdefault('centre_line_um', 0.0); note['centre_line_um'] += length; note.setdefault('radii', []); note['radii'] += radii
            parts.append((v, f))
        v, f = geom.merge(parts); raw = len(f)
        if name == 'meissner_lamellar':
            v, f = geom.clip_halfspace(v, f, [1.0, 0, 0], organs.LAMELLAR_CUT_X)
            (v, f), _ = geom.drop_small(v, f, MIN_PIECE)
        if how == 'surface':
            v, f = geom.decimate(v, f, arg)
        if how == 'remesh':
            v, f = remesh(v, f, arg)
        if 'radii' in note: note['median_diameter_um'] = round(2 * float(np.median(note.pop('radii'))), 2); note['centre_line_um'] = round(note['centre_line_um'], 1)
        v = organs.to_scene(organ, v)
        meshes[name] = (v.astype(np.float32), f.astype(np.uint32))
        row = dict(node=name, organ=organ, data_set=ds, label=label, segments=ids, level_read=lod, how=how, triangles_read=raw, triangles=int(len(f)),
                   box_um=[[round(float(x), 1) for x in v.min(0)], [round(float(x), 1) for x in v.max(0)]], **note)
        table.append(row); print(row, flush=True)
    allv = np.concatenate([v for v, f in meshes.values()])
    print('scene box um', allv.min(0).round(1), allv.max(0).round(1), 'triangles', sum(len(f) for v, f in meshes.values()))
    save(os.path.join(outdir, 'micro-touch.glb'), meshes)
    frames = {k: dict(centre_um=list(map(float, fr['centre'])), rotation=[list(map(float, r)) for r in fr['R']], move_um=list(map(float, fr['move']))) for k, fr in organs.FRAMES.items()}
    json.dump(dict(unit='micrometre', frames=frames, nodes=table, total_triangles=int(sum(len(f) for v, f in meshes.values()))), open(os.path.join(outdir, 'build_table.json'), 'w'), indent=1)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
