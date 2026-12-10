"""micro-cell.glb: a slab of a real human cell, from the OpenOrganelle dataset jrc_hela-2.

THE DATA. jrc_hela-2 (HHMI Janelia, COSEM / CellMap project) is one wild-type interphase HeLa cell (human cervical
carcinoma line, ATCC CCL-2), high-pressure frozen, freeze-substituted, resin embedded and imaged by focused-ion-beam scanning
electron microscopy at 4 x 4 x 5.24 nm voxels over 48 x 6.4 x 33.4 um. Organelles were segmented automatically by deep
networks (Heinrich et al., Nature 2021); the image data are from Xu et al., Nature 2021. Licence CC BY 4.0
(https://doi.org/10.25378/janelia.13114211 for the images, https://doi.org/10.25378/janelia.13108343 for the segmentations).
Read from the public bucket s3://janelia-cosem-datasets/jrc_hela-2/jrc_hela-2.n5/labels/<class>_seg/s<level> (N5 pyramids).

WHAT IS BUILT. The whole cell is far too much for a phone (the endoplasmic reticulum alone needs millions of triangles), so
the scene is a SLAB cut from the cell: 12 um long (from the middle of the nucleus out into the thinning cytoplasm), the full
height of the cell (up to 5.9 um) and 2.1 um thick. It passes through the nucleus and one nucleolus, the Golgi apparatus
and the centrosome under the nucleus, and the cytoplasm with mitochondria, ER, endosomes, lysosomes, microtubules, vesicles.
In dataset coordinates the slab is x 23.5-25.6 um, y 0-6.4 um, z 13.5-25.5 um. Three coarse 'context_' meshes show the
whole imaged field (cell surface, nucleus, all mitochondria) so the slab can be placed.

WHAT IS DONE TO THE DATA. Each class is a label volume. For each: the labels are read at a reduced pyramid level (16 x 16 x
21 nm for most; 8 nm for microtubules and centrosome; 4 nm for ribosomes; 32-64 nm for the context), blurred slightly
(8-24 nm) to remove voxel steps, turned into a surface by marching cubes, closed flat where the slab cuts an object (the
plasma membrane and nuclear envelope are left open there instead, so one can look in), and thinned by quadric edge collapse.
Microtubules are reduced to centre lines and swept into tubes of the measured radius; each ribosome and each vesicle is a
small ball as labelled. Nothing is modelled by hand. Coordinates are then turned a quarter turn about the vertical and
centred: scene x = data z, scene y = data y (up, away from the coverslip), scene z = -data x; unit micrometres.

Usage: python3 -I build.py <dl dir> <out dir>      (missing chunks are downloaded into <dl>/n5; see fetch.sh)
"""
import os, sys, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules')
import numpy as np
from scipy import ndimage as ndi
import n5, meshutil as M, render as R
from blockdef import *
from volumes import Block
from sparse import sparse_points
from build_parts import *

S2_CLASSES = ['pm_seg', 'ecs_seg', 'nucleus_seg', 'ne_seg', 'np_seg', 'nucleolus_seg', 'chrom_seg', 'er_seg', 'golgi_seg', 'mito_seg', 'endo_seg',
              'lyso_seg', 'ld_seg', 'vesicle_seg', 'eres_seg', 'nhchrom_seg']
BUDGET = dict(plasma_membrane=5000, nucleus=3500, nuclear_pores=1800, nucleolus=5000, chromatin=9000, er=45000, golgi=15000, mitochondria=7000,
              endosomes=6000, lysosomes=3200, lipid_droplets=600, centrosome=1500, context_cell_surface=3000, context_nucleus=2500, context_mitochondria=8000)
WHOLE_VOX = np.array([12000, 1600, 6368])


def whole(dl, name, s):
    return n5.read(dl, 'labels/' + name, f's{s}')


def context(dl, parts, meas):
    """The whole imaged field at 64 x 64 x 84 nm (nucleus, mitochondria) and 32 nm (plasma membrane)."""
    sc, of = scale_nm(4), offset_nm(4); vox = sc.prod() / 1e9
    nuc = whole(dl, 'nucleus_seg', 4); m = {}
    main = nuc == 1                                                   # ids 2 and 3 are slivers of two neighbouring cells' nuclei at the edge of the field
    p = np.argwhere(main); lo, hi = p.min(0) * sc + of - sc / 2, p.max(0) * sc + of + sc / 2
    f = ndi.gaussian_filter(main.astype(np.float32), 64.0 / sc)
    v, t = M.surface(f, sc, of, cap=True)
    q = (p * sc); q = q - q.mean(0); w, vec = np.linalg.eigh(q.T @ q / len(q))
    m['nucleus'] = dict(volume_um3=float(main.sum() * vox), surface_area_um2=M.area(v, t) / 1e6, bounding_box_um_x_y_z=[float(x) for x in (hi - lo) / 1e3],
                        bbox_lo_um=[float(x) for x in lo / 1e3], bbox_hi_um=[float(x) for x in hi / 1e3],
                        principal_extents_um=[float(np.ptp(q @ vec[:, k]) / 1e3) for k in (2, 1, 0)],
                        other_nuclei_in_field_um3=[float((nuc == i).sum() * vox) for i in np.unique(nuc) if i > 1])
    parts['context_nucleus'] = M.decimate(v, t, BUDGET['context_nucleus'])
    for c in ('nucleolus_seg', 'chrom_seg', 'nhchrom_seg', 'np_seg'):
        a = whole(dl, c, 4); inn = (a > 0) & main
        d = dict(volume_in_main_nucleus_um3=float(inn.sum() * vox), fraction_of_nucleus=float(inn.sum() / main.sum()))
        if c == 'nucleolus_seg':
            lab, n = ndi.label(inn); sz = np.bincount(lab.ravel())[1:] * vox; d['pieces_over_1um3'] = [float(x) for x in np.sort(sz[sz > 1])[::-1]]
        m[c] = d
    mito = whole(dl, 'mito_seg', 4); ids, cnt = np.unique(mito[mito > 0], return_counts=True)
    f = ndi.gaussian_filter((mito > 0).astype(np.float32), 40.0 / sc)
    v, t = M.surface(f, sc, of, level=0.45, cap=True); a = M.area(v, t)
    m['mitochondria'] = dict(labelled_objects_in_field=int(len(ids)), total_volume_um3=float(cnt.sum() * vox), surface_area_um2=a / 1e6,
                             mean_width_nm_4V_over_A=float(4 * M.signed_volume(v, t) / a), object_volume_um3_p50_p90_max=pct(cnt * vox, [50, 90, 100]))
    k0, _ = M.components(v, t); v, t = M.drop_small(v, t, min_area=1.5e6)          # pieces under 1.5 um2 (shorter than about 1 um) left out of the context
    k1, _ = M.components(v, t); m['mitochondria'].update(context_pieces_drawn=int(k1), context_pieces_left_out=int(k0 - k1))
    parts['context_mitochondria'] = M.decimate_objects(v, t, BUDGET['context_mitochondria'], min_tris=20)
    for c in ('er_seg', 'golgi_seg', 'endo_seg', 'lyso_seg', 'ld_seg'):
        a = whole(dl, c, 4); p = np.argwhere(a > 0); ids = np.unique(a[a > 0])
        m[c] = dict(volume_in_field_um3=float(len(p) * vox), bbox_lo_um=[float(x) for x in (p.min(0) * sc) / 1e3], bbox_hi_um=[float(x) for x in ((p.max(0) + 1) * sc) / 1e3],
                    ids_surviving_at_64nm=int(len(ids)))
    # cell surface: highest plasma-membrane voxel in each column of the 32 nm level, median-filtered, as a height field
    s3, o3 = scale_nm(3), offset_nm(3)
    pm = whole(dl, 'pm_seg', 3) > 0; ny = pm.shape[1]; has = pm.any(1)
    top = (ny - 1 - np.argmax(pm[:, ::-1, :], axis=1)).astype(np.float32)
    top[~has] = np.nan
    k = 8                                                              # 8 x 8 columns -> one grid point (0.26 x 0.34 um)
    nx, nz = top.shape[0] // k, top.shape[1] // k
    g = np.nanmedian(top[:nx * k, :nz * k].reshape(nx, k, nz, k).transpose(0, 2, 1, 3).reshape(nx, nz, k * k), axis=2)
    if np.isnan(g).any(): g[np.isnan(g)] = np.nanmedian(g)
    g = ndi.median_filter(g, 3)
    xs = (np.arange(nx) * k + (k - 1) / 2) * s3[0] + o3[0]; zs = (np.arange(nz) * k + (k - 1) / 2) * s3[2] + o3[2]
    X, Z = np.meshgrid(xs, zs, indexing='ij'); v = np.stack([X.ravel(), (g * s3[1] + o3[1]).ravel(), Z.ravel()], 1)
    i, j = np.meshgrid(np.arange(nx - 1), np.arange(nz - 1), indexing='ij'); a = (i * nz + j).ravel()
    t = np.concatenate([np.stack([a, a + 1, a + nz], 1), np.stack([a + 1, a + nz + 1, a + nz], 1)])            # normals up (+y)
    m['cell'] = dict(imaged_field_um_x_y_z=[float(x) for x in WHOLE_VOX * S0 / 1e3], top_surface_height_um_max=float(np.nanmax(g) * s3[1] / 1e3),
                     columns_without_membrane_label=float((~has).mean()))
    parts['context_cell_surface'] = M.decimate(v.astype(np.float32), t, BUDGET['context_cell_surface'], tol=1.0)
    meas['whole_field'] = m


def pore_box(nuc_lo_um, nuc_hi_um):
    """The nucleus' bounding box plus 0.3 um, in whole nanometres."""
    return np.round(np.array(nuc_lo_um) * 1e3 - 300), np.round(np.array(nuc_hi_um) * 1e3 + 300)


def pores(dl, B, vols, parts, meas, nuc_lo_um, nuc_hi_um):
    v, t, m = part_solid(B, vols['np_seg'] > 0, BUDGET['nuclear_pores'], sigma_nm=8, per_object=True, min_tris=8)
    parts['nuclear_pores'] = (v, t); m.update(object_stats(B, vols['np_seg'], 'np'))
    # size of each pore label in the slab at 8 nm: a disc of diameter D has variance D^2/16 along each in-plane axis
    ids, xyz = sparse_points(dl, 'np_seg', 1)
    o = np.argsort(ids, kind='stable'); ids, xyz = ids[o], xyz[o]; u, st, cnt = np.unique(ids, return_index=True, return_counts=True); D, T, cen = [], [], []
    for i, s, c in zip(u, st, cnt):
        if c < 60: continue
        p = xyz[s:s + c].astype(np.float64); q = p - p.mean(0); w = np.linalg.eigvalsh(q.T @ q / len(q))
        D.append(4 * np.sqrt((w[1] + w[2]) / 2)); T.append(np.sqrt(12 * w[0])); cen.append(p.mean(0))
    m.update(pore_label_diameter_nm_p10_p50_p90=pct(D, [10, 50, 90]), pore_label_thickness_nm_p50=float(np.median(T)), pores_measured=len(D))
    # all pores of this nucleus (16 nm level, the nucleus' bounding box plus 0.3 um)
    lo, hi = pore_box(nuc_lo_um, nuc_hi_um)
    ids, xyz = sparse_points(dl, 'np_seg', 2, lo, hi); u, cnt = np.unique(ids, return_counts=True)
    m.update(pores_on_whole_nucleus=int(len(u)), pores_on_whole_nucleus_over_3_voxels=int((cnt >= 3).sum()))
    meas['nuclear_pores'] = m
    return np.array(cen)


def main(dl, out):
    t0 = time.time(); parts, meas = {}, {}
    B = Block(dl, 2, margin=4); vols = {c: B.read(c) for c in S2_CLASSES}
    def add(name, res):
        parts[name] = (res[0], res[1]); meas[name] = res[2]; print(f'{name:22s} {len(res[1]):7d} tris  {time.time() - t0:5.0f}s', flush=True)
    r = part_membrane(B, vols, BUDGET['plasma_membrane']); add('plasma_membrane', r); cell = r[3][B.inner]
    add('nucleus', part_nucleus(B, vols, BUDGET['nucleus']))
    nuc = vols['nucleus_seg'] > 0
    add('nucleolus', part_solid(B, vols['nucleolus_seg'] > 0, BUDGET['nucleolus'], sigma_nm=16, min_vol_um3=0.02))
    add('chromatin', part_coarse(B, vols['chrom_seg'] > 0, BUDGET['chromatin'], k=4, sigma_nm=40.0))
    ne = vols['ne_seg'] > 0; er = vols['er_seg'] > 0
    er_only = er & ~ndi.binary_dilation(ne, iterations=2)             # the ER class includes the nuclear envelope; that part is the 'nucleus' node
    add('er', part_solid(B, er_only, BUDGET['er'], sigma_nm=8, level=0.45, min_vol_um3=0.0005))
    meas['er'].update(er_label_volume_including_envelope_um3=float(er[B.inner].sum() * B.vox_um3), fraction_of_envelope_label_also_er=float((ne & er).sum() / ne.sum()))
    add('golgi', part_solid(B, vols['golgi_seg'] > 0, BUDGET['golgi'], sigma_nm=8, level=0.45, min_vol_um3=0.0005))
    lab, n = ndi.label(vols['golgi_seg'][B.inner] > 0); sz = np.bincount(lab.ravel())[1:] * B.vox_um3
    meas['golgi'].update(connected_pieces=int(n), pieces_over_0p05_um3=[float(x) for x in np.sort(sz[sz > 0.05])[::-1]])
    add('mitochondria', part_per_id(B, vols['mito_seg'], BUDGET['mitochondria']))
    for name, c, bud in (('endosomes', 'endo_seg', BUDGET['endosomes']), ('lysosomes', 'lyso_seg', BUDGET['lysosomes']), ('lipid_droplets', 'ld_seg', BUDGET['lipid_droplets'])):
        add(name, part_solid(B, vols[c] > 0, bud, sigma_nm=10, per_object=True, min_tris=12)); meas[name].update(object_stats(B, vols[c], name))
    nves = len(np.unique(vols['vesicle_seg'][B.inner])) - 1
    add('vesicles', part_solid(B, vols['vesicle_seg'] > 0, nves * 6, sigma_nm=8, level=0.4, per_object=True, min_tris=6)); meas['vesicles'].update(object_stats(B, vols['vesicle_seg'], 'v'))
    for c in ('eres_seg', 'nhchrom_seg'): meas[c + '_not_meshed'] = object_stats(B, vols[c], c)
    v, t, m, lines, radius = part_microtubules(dl); add('microtubules', (v, t, m))
    add('centrosome', part_centrosome(dl, BUDGET['centrosome']))
    (vb, tb), (vf, tf), m, rcen, rcls = part_ribosomes(dl); add('ribosomes_bound', (vb, tb, m)); add('ribosomes_free', (vf, tf, {}))
    cyto = float((cell & ~nuc[B.inner]).sum() * B.vox_um3)
    meas['slab'] = dict(lo_um=[float(x) for x in BLOCK_LO_NM / 1e3], hi_um=[float(x) for x in BLOCK_HI_NM / 1e3], cell_volume_um3=float(cell.sum() * B.vox_um3),
                        cytoplasm_volume_um3=cyto, er_fraction_of_cytoplasm=meas['er']['label_volume_um3'] / cyto,
                        mito_fraction_of_cytoplasm=meas['mitochondria']['total_volume_um3'] / cyto, golgi_fraction_of_cytoplasm=meas['golgi']['label_volume_um3'] / cyto)
    # ribosomes in the whole slab (8 nm level: every ribosome ball is at least 2 voxels across there)
    ids, _ = sparse_points(dl, 'ribo_seg', 1); nr = len(np.unique(ids))
    meas['ribosomes_whole_slab'] = dict(count=int(nr), per_um3_of_cytoplasm=nr / cyto)
    context(dl, parts, meas)
    pcen = pores(dl, B, vols, parts, meas, meas['whole_field']['nucleus']['bbox_lo_um'], meas['whole_field']['nucleus']['bbox_hi_um'])
    meas['nuclear_pores']['per_um2_of_envelope'] = meas['nuclear_pores']['pores_on_whole_nucleus'] / meas['whole_field']['nucleus']['surface_area_um2']
    meas['nuclear_pores']['per_um2_of_envelope_in_slab'] = meas['nuclear_pores']['objects'] / meas['nucleus']['envelope_area_in_block_um2']

    order = ['plasma_membrane', 'nucleus', 'nuclear_pores', 'nucleolus', 'chromatin', 'er', 'golgi', 'mitochondria', 'endosomes', 'lysosomes', 'lipid_droplets',
             'vesicles', 'microtubules', 'centrosome', 'ribosomes_bound', 'ribosomes_free', 'context_cell_surface', 'context_nucleus', 'context_mitochondria']
    scene = {}
    for n in order:
        v, t = parts[n]; v, t = M.weld(v, t, 0.25)
        scene[n] = (to_scene(v), t.astype(np.uint32)); meas.setdefault(n, {})['triangles'] = int(len(t))
        b = scene[n][0]; meas[n]['bbox_scene_um'] = [[round(float(x), 3) for x in b.min(0)], [round(float(x), 3) for x in b.max(0)]]
    meas['total_triangles'] = int(sum(len(t) for _, t in scene.values()))
    for n in order:                                                    # closed parts must enclose a positive volume (faces wind outward)
        if n not in ('plasma_membrane', 'nucleus', 'context_cell_surface'): assert M.signed_volume(*scene[n]) > 0, n
    from common import save
    os.makedirs(out, exist_ok=True)
    save(os.path.join(out, 'micro-cell.glb'), scene)
    json.dump(meas, open(os.path.join(out, 'measurements.json'), 'w'), indent=1)
    extras = dict(unit='micrometre', frame='same as micro-cell.glb',
                  microtubule_radius=radius / 1e3, microtubule_centre_lines=[[[round(float(x), 4) for x in p] for p in to_scene(l)] for l in lines],
                  nuclear_pore_centres=[[round(float(x), 4) for x in p] for p in to_scene(pcen)] if len(pcen) else [],
                  ribosome_centres=[[round(float(x), 4) for x in p] for p in to_scene(rcen)], ribosome_bound_to=[['', 'cytosol', 'nucleus', 'er', 'er'][int(c)] for c in rcls])
    json.dump(extras, open(os.path.join(out, 'micro-cell.extras.json'), 'w'))
    print('total triangles', meas['total_triangles'], f'{time.time() - t0:.0f}s')
    preview(scene, os.path.join(out, 'preview.png')); preview_detail(scene, os.path.join(out, 'preview_detail.png'))


def preview(scene, path):
    ctx = [n for n in scene if n.startswith('context')]; slab = [n for n in scene if not n.startswith('context')]
    lo = np.array([-6.1, -3.3, -1.2]); hi = np.array([6.1, 3.3, 1.2])
    ims = [R.render(scene, 0, 0, size=(1500, 820), skip=ctx, bounds=(lo, hi)),
           R.render(scene, 0, 0, size=(1500, 820), skip=ctx + ['plasma_membrane', 'nucleus', 'chromatin', 'er'], bounds=(lo, hi)),
           R.render(scene, 28, 28, size=(1500, 820), skip=ctx + ['plasma_membrane']),
           R.render(scene, 0, 0, size=(1500, 820), skip=ctx, bounds=(np.array([0.2, -3.0, -1.2]), np.array([3.6, -1.1, 1.2]))),
           R.render(scene, 0, 89.9, size=(1500, 820), skip=slab[:1] + ['context_cell_surface']),
           R.render(scene, 20, 35, size=(1500, 820), skip=[])]
    R.sheet(ims, path, ['slab from the front (+z): all parts', 'same without membrane, envelope, chromatin, ER', 'oblique, membrane hidden',
                        'close-up of the cytoplasm beside the nucleus', 'whole imaged field from above (context nucleus + mitochondria) with the slab', 'everything, oblique'], cols=2,
            legend={n: R.COLORS[n] for n in scene})


def preview_detail(scene, path):
    ctx = [n for n in scene if n.startswith('context')]
    def box(c, h): c = np.array(c); h = np.array(h); return (c - h, c + h)
    ims = [R.render(scene, 0, 0, size=(1300, 800), skip=ctx + ['er', 'vesicles', 'endosomes', 'lysosomes', 'plasma_membrane'], bounds=box([-4.7, -1.85, 0], [0.9, 0.55, 2])),
           R.render(scene, 0, 0, size=(1300, 800), skip=ctx + ['plasma_membrane', 'er'], bounds=box([-3.5, -2.2, 0], [1.6, 0.9, 2])),
           R.render(scene, 0, 0, size=(1300, 800), skip=ctx, bounds=box([1.6, -0.9, 0], [0.65, 0.42, 2])),
           R.render(scene, 0, 0, size=(1300, 800), skip=ctx + ['er', 'plasma_membrane', 'endosomes'], bounds=box([4.3, -1.0, 0], [1.6, 0.95, 2])),
           R.render({n: scene[n] for n in ('nucleus', 'nuclear_pores')}, 40, 20, size=(1300, 800)),
           R.render({n: scene[n] for n in ('mitochondria', 'golgi', 'centrosome', 'microtubules', 'nucleolus')}, 0, 60, size=(1300, 800))]
    R.sheet(ims, path, ['centrosome (two centrioles) among Golgi and microtubules', 'Golgi stacks, vesicles, endosomes, lysosomes under the nucleus',
                        'ribosome window at the edge of the nucleus (dark red: membrane-bound; grey: free)', 'thin edge of the slab: microtubules, mitochondria, vesicles',
                        'nuclear envelope with pores', 'mitochondria, Golgi, centrosome, microtubules, nucleolus from above'], cols=2, legend={n: R.COLORS[n] for n in scene})


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
