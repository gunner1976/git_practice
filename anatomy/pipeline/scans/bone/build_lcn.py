"""micro-osteocytes.glb: the spaces of the osteocyte network (lacunae and canaliculi) in a block of real bone, in micrometres.

DATA. Kollmannsberger P, Kerschnitzki M, Repp F, Wagermaier W, Fratzl P: "Data for arXiv:1702.04117: The Small World
of Osteocytes: Connectomics of the Lacuno-Canalicular Network in Bone", Zenodo, doi:10.5281/zenodo.291852, CC BY 4.0;
the paper is Kollmannsberger, Kerschnitzki, Repp, Wagermaier, Weinkamer and Fratzl 2017, New Journal of Physics 19,
073019, doi:10.1088/1367-2630/aa764b. `Data.zip` holds 20 raw confocal stacks of bone whose pore space was stained
with the fluorescent dye rhodamine-6G, so the network of lacunae and canaliculi is the bright signal. ONE stack is
used: `Data/ovine_cs/3` = SHEEP, fibrolamellar bone of the mid-shaft of the femur of a 5-year-old animal, cross section,
channel 0 (fluorescence), 51 sections of 512 x 512 pixels. The header of each TIFF gives the voxel size, 0.195313 x
0.195313 x 0.2 um, so the stack is 100 x 100 x 10 um. See SOURCES.json. Nothing is modelled by hand.

WHAT IS DONE (to the whole stack, then a block of it is meshed).
  network     the stack is smoothed (Gaussian, 1 voxel). A voxel belongs to the pore network if it is brighter than its
              surroundings by more than the Otsu threshold of that difference (smoothed image minus the same image
              blurred over 6 x 12 x 12 voxels), or brighter than 200 of 255 (the inside of a lacuna, which is
              saturated). Pieces under 150 voxels (1.1 um3) are dropped as noise.
  thick part  every voxel that lies in a ball at least 2.4 um across that fits inside the network (opening by a ball of
              radius 6 voxels, done with distance transforms), in pieces of at least 50 um3. A thick piece whose long
              axis (of the ellipsoid with the same second moments) is over 40 um is the `canal` node (see SOURCES.json
              for what it may be); the others are the lacunae. Smaller thick pieces are junctions of canaliculi.
  canaliculi  the centreline of the whole network by 3D thinning (Lee et al. 1994, scikit-image); side spurs shorter
              than 1 um or than 1.5 radii of the place they join are removed; the parts more than 2 voxels inside a
              lacuna or the canal are removed. Each branch is swept into a tube whose radius at every point is the
              measured one there (distance from the centreline to the edge of the bright signal, less half a voxel),
              so the tubes are as thick as the canaliculi look in the microscope and stay joined to each other and to
              the lacunae. Network pieces that hold no lacuna and no canal and are under 20 um3 are not meshed.
  lacunae, canal   marching cubes at one half on the mask smoothed by 0.6 voxel; where the slab or the block cuts
              them the surface is closed by a flat face. Welded and thinned with fast_simplification.
  frame       scene (X, Y, Z) = (column, -row, -section) in micrometres about the middle of the block, so the plane of
              the microscope image faces +z and the image is seen as recorded.

usage: build_lcn.py <Data.zip> <output dir>      writes micro-osteocytes.glb and measurements_lcn.json there
"""
import io, json, os, re, sys, zipfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', '..', 'molecules'))            # common.save (the GLB writer)
sys.path.insert(1, '/home/user/git_practice/anatomy/pipeline/molecules')
import numpy as np
import tifffile
import fast_simplification
from scipy import ndimage as ndi
from skimage import filters, morphology
import lcnlib as L

ZIP, OUT = sys.argv[1], sys.argv[2]
STACK = 'Data/ovine_cs/3/'
ROWS, COLS = (0, 256), (50, 370)                 # the block that is meshed: rows and columns of the image; all 51 sections
SIDES, STEP = 6, 4                               # tubes: sides of the ring; one ring every STEP centreline voxels
ALL = np.ones((3, 3, 3), bool)


def load():
    z = zipfile.ZipFile(ZIP)
    names = sorted(n for n in z.namelist() if n.startswith(STACK) and n.endswith('_ch00.tif'))
    with tifffile.TiffFile(io.BytesIO(z.read(names[0]))) as t:
        desc = t.pages[0].tags['ImageDescription'].value
    vox = [float(re.search(rf'Voxel-{k}\s*\[.m\]\s*=\s*([0-9.]+)', desc).group(1)) for k in ('Depth', 'Height', 'Width')]
    obj = re.search(r'Objective\s*=\s*(.+)', desc).group(1).strip()
    return np.stack([tifffile.imread(io.BytesIO(z.read(n))) for n in names]), np.array(vox), obj


def to_scene(v_zyx, centre):
    d = v_zyx - centre
    return np.stack([d[:, 2], -d[:, 1], -d[:, 0]], 1)


def finish(v, f, target=None):
    v, f = L.weld(v, f)
    if target and len(f) > target:
        v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(target)); v, f = L.weld(v, f)
    if L.signed_volume(v, f) < 0: f = f[:, ::-1]
    return v.astype(np.float32), np.ascontiguousarray(f).astype(np.uint32)


def main():
    s, vox, obj = load(); vv = float(vox.prod()); shape = s.shape
    # ---- the pore network
    g = ndi.gaussian_filter(s.astype(np.float32), 1.0)
    d = g - ndi.gaussian_filter(g, (6, 12, 12)); thr = float(filters.threshold_otsu(d))
    net = (d > thr) | (g > 200)
    lab, k = ndi.label(net); vol = np.bincount(lab.ravel()); net &= vol[lab] >= 150
    comp, kc = ndi.label(net, ALL); cvol = np.bincount(comp.ravel()); cvol[0] = 0
    # ---- its thick part: lacunae and the large space
    R = 6; pad = R + 2
    dist = ndi.distance_transform_edt(np.pad(net, pad, mode='edge'))
    thick = (ndi.distance_transform_edt(~(dist >= R)) < R)[pad:-pad, pad:-pad, pad:-pad] & net; del dist
    tl, kt = ndi.label(thick); tvol = np.bincount(tl.ravel()); obs = ndi.find_objects(tl)
    lac = np.zeros(shape, bool); canal = np.zeros(shape, bool); pieces = []
    for i in range(1, kt + 1):
        if tvol[i] * vv < 50: continue
        sl = obs[i - 1]; m = tl[sl] == i; p = np.argwhere(m) * vox
        ax = 2 * np.sqrt(5 * np.sort(np.linalg.eigvalsh(np.cov(p.T)))[::-1])
        cut = [bool(q.start == 0 or q.stop == shape[a]) for a, q in enumerate(sl)]
        rec = dict(id=i, volume_um3=float(tvol[i] * vv), axes_um=[float(x) for x in ax], sections=[sl[0].start, sl[0].stop], rows=[sl[1].start, sl[1].stop], columns=[sl[2].start, sl[2].stop],
                   cut_by_slab_faces=cut[0], cut_by_edge_of_image=bool(cut[1] or cut[2]), mean_intensity=float(s[sl][m].mean()), saturated_share=float((s[sl][m] == 255).mean()))
        if ax[0] > 40: canal[sl] |= m; rec['kind'] = 'canal'
        else: lac[sl] |= m; rec['kind'] = 'lacuna'
        pieces.append(rec)
    inside = lac | canal
    # ---- centreline of the network
    sk = morphology.skeletonize(net).astype(bool)
    pts, links = L.graph(sk)
    edt = ndi.distance_transform_edt(net, sampling=vox)
    rad = np.maximum(edt[tuple(pts.T)] - 0.5 * vox[1], 0.5 * vox[1])                 # um
    keep = L.prune(pts, links, rad, vox, factor=1.5, min_len=1.0)
    depth = ndi.distance_transform_edt(inside)[tuple(pts.T)]                         # voxels inside a lacuna or the canal
    zone = depth > 0; deep = depth > 2
    seg = np.linalg.norm((pts[links[:, 1]] - pts[links[:, 0]]) * vox, axis=1)
    out_l = ~zone[links[:, 0]] & ~zone[links[:, 1]]
    len_raw = float(seg[out_l].sum()); kl = keep[links[:, 0]] & keep[links[:, 1]]; len_pruned = float(seg[out_l & kl].sum())
    width = 2 * rad[keep & ~zone]
    # ---- canaliculi leaving each lacuna (within the slab): centreline pieces met in a shell 2 voxels outside it
    skk = np.zeros(shape, bool); skk[tuple(pts[keep & ~zone].T)] = True
    lacl, kl_ = ndi.label(lac); lobs = ndi.find_objects(lacl); byid = {}
    for i in range(1, kl_ + 1):
        sl = tuple(slice(max(0, q.start - 4), min(shape[a], q.stop + 4)) for a, q in enumerate(lobs[i - 1]))
        m = lacl[sl] == i; shell = ndi.binary_dilation(m, ALL, iterations=2) & ~inside[sl]
        n = ndi.label(skk[sl] & shell, ALL)[1]
        tid = int(np.bincount(tl[sl][m]).argmax()); byid[tid] = n
    for rec in pieces:
        if rec['kind'] == 'lacuna': rec['canaliculi_leaving_within_slab'] = int(byid.get(rec['id'], 0))
    # ---- distances and shares
    dm = ndi.distance_transform_edt(~net, sampling=vox)[~net]
    stack_um3 = float(s.size * vv); lacs = [p for p in pieces if p['kind'] == 'lacuna']
    M = dict(dataset='doi:10.5281/zenodo.291852', stack=STACK, species='sheep (Ovis aries)', bone='fibrolamellar bone, mid-shaft of the femur, cross section', objective=obj,
             voxel_um_zyx=vox.tolist(), stack_voxels_zyx=list(shape), stack_um_zyx=[float(x) for x in np.array(shape) * vox], threshold_of_difference=thr,
             network=dict(share_of_volume=float(net.mean()), lacunae_share=float(lac.mean()), canal_share=float(canal.mean()), canaliculi_share=float((net & ~inside).mean()),
                          pieces=int(kc), largest_piece_share_of_network=float(cvol.max() / net.sum()), saturated_share_of_stack=float((s == 255).mean())),
             canaliculi=dict(centreline_um=len_pruned, centreline_before_pruning_um=len_raw, length_per_volume_um_per_um3=len_pruned / stack_um3,
                             length_per_volume_without_lacunae_um_per_um3=len_pruned / float((~inside).sum() * vv), before_pruning_um_per_um3=len_raw / stack_um3,
                             apparent_width_um=L.stats(width)),
             matrix=dict(distance_to_nearest_pore_um=L.stats(dm), share_within_1um=float((dm <= 1).mean()), share_within_2um=float((dm <= 2).mean())),
             lacunae=dict(count=len(lacs), cut_by_slab_faces=int(sum(p['cut_by_slab_faces'] for p in lacs)), cut_by_edge_of_image=int(sum(p['cut_by_edge_of_image'] for p in lacs)),
                          long_axis_um=L.stats([p['axes_um'][0] for p in lacs]), mid_axis_um=L.stats([p['axes_um'][1] for p in lacs]), short_axis_um=L.stats([p['axes_um'][2] for p in lacs]),
                          volume_um3=L.stats([p['volume_um3'] for p in lacs]), canaliculi_leaving_within_slab=L.stats([p['canaliculi_leaving_within_slab'] for p in lacs])),
             thick_pieces=pieces)
    print('threshold', round(thr, 1), '| network', round(M['network']['share_of_volume'], 4), 'of the stack, largest piece', round(M['network']['largest_piece_share_of_network'], 4), 'of it, pieces', kc)
    print('canaliculi: centreline', round(len_pruned), 'um (', round(len_raw), 'before pruning ) =', round(M['canaliculi']['length_per_volume_um_per_um3'], 3), 'um/um3; without lacunae', round(M['canaliculi']['length_per_volume_without_lacunae_um_per_um3'], 3),
          '| width median', round(M['canaliculi']['apparent_width_um']['median'], 2), 'p5-p95', round(M['canaliculi']['apparent_width_um']['p5'], 2), round(M['canaliculi']['apparent_width_um']['p95'], 2))
    print('matrix: median', round(M['matrix']['distance_to_nearest_pore_um']['median'], 2), 'mean', round(M['matrix']['distance_to_nearest_pore_um']['mean'], 2), 'max', round(M['matrix']['distance_to_nearest_pore_um']['max'], 2), '| within 1 um', round(M['matrix']['share_within_1um'], 3), '| within 2 um', round(M['matrix']['share_within_2um'], 3))
    for p in pieces: print(' ', p['kind'], p['id'], round(p['volume_um3']), [round(a, 1) for a in p['axes_um']], 'rows', p['rows'], 'cols', p['columns'], 'z', p['sections'], 'canaliculi', p.get('canaliculi_leaving_within_slab'))

    # ---- the block that is meshed
    r0, r1 = ROWS; c0, c1 = COLS; lo = np.array([0, r0, c0]); n = np.array([shape[0], r1 - r0, c1 - c0]); centre = (n - 1) / 2 * vox
    win = (slice(None), slice(r0, r1), slice(c0, c1)); meshes = {}; info = {}

    def solid(mask, target):
        v, f = L.surface(mask[win], vox); before = len(f); v, f = finish(to_scene(v, centre), f, target)
        return v, f, before
    v, f, before = solid(lac, 16000); meshes['lcn_lacunae'] = (v, f); info['lcn_lacunae'] = dict(triangles_before_thinning=int(before), lacunae=int(ndi.label(lac[win])[1]))
    if canal[win].any():
        v, f, before = solid(canal, 3000); meshes['canal'] = (v, f); info['canal'] = dict(triangles_before_thinning=int(before))
    # tubes: the kept centreline of the block, without what lies deep inside a lacuna, and only of network pieces worth showing
    holds = np.zeros(kc + 1, bool); holds[np.unique(comp[inside])] = True
    show = (holds | (cvol * vv >= 20))[comp[tuple(pts.T)]]
    inwin = np.all((pts >= lo) & (pts < lo + n), axis=1)
    sel = keep & ~deep & show & inwin; ren = -np.ones(len(pts), np.int64); ren[sel] = np.arange(sel.sum())
    ll = ren[links[sel[links[:, 0]] & sel[links[:, 1]]]]; P = (pts[sel] - lo) * vox; rr = rad[sel]; zz = zone[sel]
    paths, deg = L.branches(len(P), ll); V, F = [], []; off = 0; used = 0; skipped = 0; tube_len = 0.0
    for path in paths:
        path = np.array(path); xyz = P[path]; r = rr[path].copy(); inz = zz[path]
        length = float(np.linalg.norm(np.diff(xyz, axis=0), axis=1).sum())
        if inz.all() or (length < 0.5 and deg[path[0]] >= 3 and deg[path[-1]] >= 3): skipped += 1; continue
        if inz.any():                                                   # inside a lacuna: carry the radius of the canaliculus in
            good = np.nonzero(~inz)[0]; r = r[good[np.abs(np.arange(len(path))[:, None] - good[None, :]).argmin(1)]]
        for _ in range(2):                                              # light smoothing of the voxel staircase, ends fixed
            if len(xyz) > 2: xyz = np.concatenate([xyz[:1], (xyz[:-2] + 2 * xyz[1:-1] + xyz[2:]) / 4, xyz[-1:]])
        if len(r) > 4: r = ndi.median_filter(r, 5, mode='nearest')
        ix = list(range(0, len(path), STEP))
        if ix[-1] != len(path) - 1:
            if len(ix) > 1 and len(path) - 1 - ix[-1] < STEP / 2: ix[-1] = len(path) - 1
            else: ix.append(len(path) - 1)
        if len(ix) < 2: skipped += 1; continue
        q = xyz[ix]; ok = np.concatenate([[True], np.linalg.norm(np.diff(q, axis=0), axis=1) > 1e-6])    # no doubled points
        if ok.sum() < 2: skipped += 1; continue
        v, f = L.tube(q[ok], r[ix][ok], SIDES); V.append(v); F.append(f + off); off += len(v); used += 1; tube_len += length
    v = to_scene(np.concatenate(V), centre).astype(np.float32); f = np.concatenate(F)
    if L.signed_volume(v, f) < 0: f = f[:, ::-1]
    meshes['lcn_canaliculi'] = (v, np.ascontiguousarray(f).astype(np.uint32))
    info['lcn_canaliculi'] = dict(branches=used, branches_skipped=skipped, centreline_um=tube_len, ring_sides=SIDES, ring_every_voxels=STEP,
                                  centreline_voxels_not_meshed_as_isolated=int((keep & ~deep & inwin & ~show).sum()), centreline_voxels_meshed=int(sel.sum()))
    order = [k for k in ('lcn_lacunae', 'lcn_canaliculi', 'canal') if k in meshes]; meshes = {k: meshes[k] for k in order}
    for k, (v, f) in meshes.items():
        info[k].update(triangles=int(len(f)), vertices=int(len(v)), min_um=[round(float(x), 2) for x in v.min(0)], max_um=[round(float(x), 2) for x in v.max(0)])
        if k != 'lcn_canaliculi': info[k]['open_edges'] = L.open_edges(f.astype(np.int64))
        print(k, info[k])
    M['block'] = dict(rows=list(ROWS), columns=list(COLS), sections=[0, shape[0]], size_um_xyz=[float(n[2] * vox[2]), float(n[1] * vox[1]), float(n[0] * vox[0])],
                      unit='micrometre', axes='X = image column, Y = minus image row, Z = minus section; origin at the middle of the block', meshes=info,
                      triangles_total=int(sum(len(f) for _, f in meshes.values())))
    from common import save
    os.makedirs(OUT, exist_ok=True)
    save(os.path.join(OUT, 'micro-osteocytes.glb'), meshes)
    json.dump(M, open(os.path.join(OUT, 'measurements_lcn.json'), 'w'), indent=1)
    print('block', M['block']['size_um_xyz'], 'um; triangles', M['block']['triangles_total'])


main()
