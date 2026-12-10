"""micro-tubules.glb: a block of real human testis (seminiferous tubules, the tissue between them, blood vessels), in micrometres.

SOURCES.json beside this file holds the same account as data: URLs, licence sentences, citations, what was done, doubts.
measurements.json holds every number the scene (web/src/micro/tubules.ts) quotes.

    sh fetch.sh <work dir>             the downloads (334 MB of image blocks, 3 MB of site text and papers), into <work dir>/dl
    python3 -I build.py <work dir>     micro-tubules.glb and measurements.json into <work dir> (intermediates in <work dir>/cache)
    python3 -I preview.py <work dir>   preview.png: renderings of the nodes, to look at
    then copy micro-tubules.glb to web/public/assets/

Needs numpy, scipy, scikit-image, networkx (BSD), fast_simplification and numcodecs (MIT; decodes the blosc blocks);
matplotlib for the preview. About 4 minutes from an empty cache. Every process is capped at 3 GB of address space by
lowmem.py; the measured peak of this script is 2.0 GB (the mask stage), of the preview 0.4 GB.

THE DATA
  Human Organ Atlas (HiP-CT: hierarchical phase-contrast tomography at the ESRF; https://human-organ-atlas.esrf.fr),
  data set "Zoom (VOI-01) at 2.02um of the testis of donor LADAF-2021-17, scanned at ESRF on beamline BM18."
  (2.02um_VOI-01, sample LADAF-2021-17_testis-1, 77 keV, version 1, issued 2025; https://doi.org/10.15151/ESRF-DC-2222688418).
  Licence: the DOI's own record (DataCite) carries "Creative Commons Attribution 4.0 International" (cc-by-4.0), and the
  atlas's help page says: "The data are made available under the Creative Commons Attribution CC BY 4.0 license. This
  means the datasets are accessible by all for re-use as long as the DOI is cited when the data is used." Cite the data
  set by its DOI and Walsh et al. 2021, Nature Methods (https://doi.org/10.1038/s41592-021-01317-x); the site also asks
  for the atlas paper, Walsh, Brunet, Stansby et al. 2026, Science Advances 12(11) (https://doi.org/10.1126/sciadv.adz2240).
  Public bucket, no login: gs://ucl-hip-ct-35a68e99feaae8932b1d44da0358940b/LADAF-2021-17/testis-1/2.02um_VOI-01_bm18
  (N5, uint16, 4324 x 4324 x 18872 voxels of 2.02 um, 128-voxel blocks, 5 pyramid levels): a column 8.7 mm across that
  runs through the whole testis from capsule to capsule.
  The donor: a man of 63 (LADAF-2021-17, 178 cm, 60 kg); the record says "Died from pancreatic cancer | Stomach
  hypertrophy noticed during autopsy, stomach liquid into the lungs". The record of this scan gives no preparation
  beyond "scan temperature: room temperature"; other organs of the same donor in the atlas (brain, heart, kidney,
  spleen) are recorded as "formalin fixed, progressive transfer to ethanol 70%. Vacuum degassing at each transfer to
  new ethanol bath, mounted with agar crushed gel at 70% ethanol", which is the method of Walsh et al. 2021; that the
  testis was prepared the same way is assumed, not recorded. There are no labels: every structure is found by the
  rules below.
  Only level s1 (voxels of 4.04 um) is read, and only a cube of 448 voxels (1.81 mm): voxels x, y 760..1208,
  z 3776..4224 of that level, in the middle of the field and deep in the testis, between the two capsules. It was chosen by
  eye: there the tubules are filled with coarse bright grains and dark gaps and are set apart by smooth tissue, so
  that one threshold of the grain's contrast finds them. Under the capsule the tubules look emptier and that rule
  fails (tried and dropped), so the tunica albuginea, which lies about 7 mm from this cube on one side and 11 mm on the
  other (judged by eye on the 32 um level), is not in the scene. No septum could be told from ordinary tissue between
  tubules in the cube.

WHAT SEPARATES AND WHAT DOES NOT
  Tubule against the tissue between tubules: yes, by texture, not by grey level (the two have the same mean value).
  The lumen: no. The inside of a tubule is grains and gaps to its middle; no open channel can be outlined, so no
  lumen diameter is measured. The wall and the layers of the epithelium: no. Larger vessels: by their smooth dark
  lumen. Capillaries, Leydig cells, any single cell: no.

WHAT IS DONE (nothing is modelled by hand)
  1. Contrast of the fine grain at each voxel: sqrt(G3((a - G1(a))^2)), G = Gaussian blur, sigma in 4.04 um voxels
     (so: the standard deviation of what is finer than about 4 um, over a neighbourhood of 12 um). Slab by slab.
  2. Tubule = contrast above the Otsu threshold of the cube (997; between tubules the median is 800, inside 1186);
     opened with a ball of 8 um radius; pieces under 30,000 voxels dropped; enclosed gaps under 4,000 voxels filled.
     The outline is therefore the edge of the grainy contents: the thin wall of the tubule lies outside it.
  3. Vessel lumen = lightly smoothed value (G1.5) under 18,000 (the tissue between tubules has a median of 18,930)
     and contrast under 700, opened with a ball of 12 um radius, pieces of at least 3,000 voxels. A rim of 16 um is
     added to stand for the wall, and the whole is taken out of the tubule mask (a vessel wall is contrasty too).
     Only vessels with a dark lumen over about 30 um wide are found; a vessel whose lumen is as bright as tissue is
     missed (one such is visible in the sections).
  4. Following tubules (track.py), on the 8.08 um grid: from a seed deep in the mask, steps of 8.08 um along the axis.
     At each step the plane across the direction of travel is sampled; the piece of the mask in it that contains the
     centre, inside a disc 1.45 times as wide as the last clean cross-section, is the cross-section: its area,
     centroid (the new centre) and two principal widths are recorded. A step is clean when the cross-section stays
     clear of the rim of the disc, that is, when the tubule is not fused there with a neighbour or with its own next
     loop. A track ends when it leaves the cube, meets a track, loses the mask, or has been unclean for more than 14
     steps. Seeds are taken from the deepest places down to 48 um. This is tracing by the connectivity of the whole
     tube (its grainy contents), not of a lumen.
  5. Measurements: shares of the volume; cross-sections (clean steps only); length of tubule in each cubic mm = share
     of the volume that is tubule / mean clean cross-section, cross-checked by thinning the whole mask to centre
     lines (skel.py); bending = radius of curvature of the track centre lines smoothed over 60 um.
  6. Meshes, on the 8.08 um grid, of a block of 160 voxels (1.29 mm) in the middle of the cube. Scene axes: X = data y,
     Y = -data z, Z = -data x (a rotation, no mirroring); micrometres; origin at the centre of the block.
     tubule_a, _b, _c   three tracks, whole as far as the cube that was read goes (so they stick out of the block): the
                      three longest that lie mostly in the block, are clean for at least three quarters of their
                      length and have not closed on themselves. Each is the mask within 24 um of the track's own
                      cross-sections. Blurred (sigma one voxel), marching cubes at 0.5.
     tubules_cut      all the rest of the tubule mask in the half of the block with scene Z < 0. THE CUT is made in the
                      volume before meshing (the field is set to zero outside), so the surface is closed and flat at
                      the cut plane and at the faces of the block.
     tubules_cut_faces  the triangles of that surface that lie flat in the cut plane or a face of the block (all three
                      corners within 10 um, then set onto the plane): the tubules in section. A cut, not anatomy.
     interstitium     everything that is neither tubule nor vessel, in the part of that half with scene Y < -194 um:
                      1 - G1(tubules) - G1(vessels) at 0.5. It includes the walls of the tubules.
     vessels          lumen and rim, in the whole block (not cut at the cut plane).
     Each: welded, pieces under 300 triangles dropped, 10 passes of Taubin smoothing, thinned with fast_simplification,
     2 more passes.
"""
import sys, os, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', '..', 'molecules'))      # common.save, the GLB writer
import lowmem                    # caps the address space of this process at 3 GB: a mistake raises MemoryError
import numpy as np
from scipy import ndimage as ndi
from skimage import filters, measure, morphology, segmentation
import fast_simplification
import pickle
import n5, skel, track

DS = 'LADAF-2021-17/testis-1/2.02um_VOI-01_bm18'
LEVEL = 1                        # the pyramid level that is read: voxels of 4.04 um (2 x 2.02)
LO, N = (760, 760, 3776), 448    # the cube that is read, in voxels of that level: 1.81 mm (data set voxels x, y 1520..2416, z 7552..8448)
VOX0, VOX1, VOX2 = 2.02, 4.04, 8.08
OPEN_R = 2                       # voxels (4.04 um): radius of the opening of the tubule mask
PIECE_MIN = 30000                # voxels: smaller unattached pieces of the tubule mask are dropped
HOLE_MAX = 4000                  # voxels: smaller enclosed gaps in the tubule mask are filled
LUMEN_BRIGHT, LUMEN_CON = 18000.0, 700.0   # vessel lumen: smoothed value below, and grain contrast below
LUMEN_OPEN_R, LUMEN_MIN, WALL_R = 3, 3000, 4   # voxels (4.04 um): opening radius, smallest piece, and the rim added for the wall
SEED_DEPTH = 12.0                # voxels (4.04 um): a track may start where the mask is at least this deep (48 um)
CLOSED = 250.0                   # um: a track whose two ends lie nearer than this has closed on itself (it stepped across where two loops touch): not shown as followed
TESTIS_ML = 18.6                 # mean volume of an adult testis in the literature (see the docstring), for the sum over a whole testis
SPUR = 130.0                     # um: end branches of the centre lines shorter than this, hanging off a branch point, are thinning spurs
SM_LEN, SM_CURV = 25.0, 60.0     # um: smoothing of the centre lines for lengths and for curvature
BLOCK = (32, 192)                # the block that is meshed, in 8.08 um voxels of the cube: 160 voxels = 1.29 mm
INNER = 16                       # 8.08 um voxels: the margin left out when lengths are counted for each cubic mm (the thinning stops short of the faces)
INT_FROM = 136                   # the tissue between the tubules is meshed where data z is at least this (8.08 um voxels): scene Y below -194 um
TRIS = dict(tubules_cut=44000, tubule=13000, interstitium=34000, vessels=6000)
FLAT = 10.0                      # um: a triangle with all corners this near a cut plane is a cut face
t0 = time.time()


def P(*a): print('[%5.0fs %5.0f MB]' % (time.time() - t0, lowmem.peak_mb()), *a, flush=True)


def cached(path, fn, mmap=False):
    if not os.path.exists(path): np.save(path, fn())
    return np.load(path, mmap_mode='r' if mmap else None)


def edt_blocks(mask, B=160, M=44):
    """Euclidean distance (voxels) inside `mask` to its complement, block by block to keep memory low (exact below M voxels)."""
    o = np.zeros(mask.shape, np.float32); n = mask.shape
    for i in range(0, n[0], B):
        for j in range(0, n[1], B):
            for k in range(0, n[2], B):
                lo = [max(0, c - M) for c in (i, j, k)]; hi = [min(nn, c + B + M) for c, nn in zip((i, j, k), n)]
                d = ndi.distance_transform_edt(mask[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]).astype(np.float32)
                o[i:i + B, j:j + B, k:k + B] = d[i - lo[0]:i - lo[0] + B, j - lo[1]:j - lo[1] + B, k - lo[2]:k - lo[2] + B]
    return o


def pool(a, how):
    s = [n // 2 for n in a.shape]; b = a[:s[0] * 2, :s[1] * 2, :s[2] * 2].reshape(s[0], 2, s[1], 2, s[2], 2)
    return b.max((1, 3, 5)) if how == 'max' else b.mean((1, 3, 5), dtype=np.float32)


def pct(a, q=(5, 25, 50, 75, 95)):
    a = np.asarray(a, float)
    return {('p%d' % k): round(float(v), 1) for k, v in zip(q, np.percentile(a, q))} | {'mean': round(float(a.mean()), 1), 'n': int(len(a))}


def wpct(v, w, q=(5, 25, 50, 75, 95)):
    """Percentiles of v weighted by w (here: by length of centre line)."""
    v = np.asarray(v, float); w = np.asarray(w, float); o = np.argsort(v); c = np.cumsum(w[o]); c /= c[-1]
    return {('p%d' % k): round(float(v[o][np.searchsorted(c, k / 100)]), 1) for k in q}


def taubin(v, f, it, lam=0.5, mu=-0.53):
    """Light smoothing that does not shrink the surface (Taubin): `it` passes of a step toward and a step away from the mean of the neighbours."""
    from scipy.sparse import coo_matrix
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    A = coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), shape=(len(v), len(v))).tocsr(); A.data[:] = 1
    d = np.asarray(A.sum(1)).ravel(); d[d == 0] = 1; v = v.astype(np.float32).copy()
    for _ in range(it):
        v += lam * (A @ v / d[:, None] - v); v += mu * (A @ v / d[:, None] - v)
    return v


def mesh_of(field, origin, target, min_faces=0, pre=0, post=0, level=0.5):
    """Marching cubes of `field` (8.08 um grid, padded by the caller), in micrometres relative to `origin` (voxels), facing
    outward, welded, small pieces dropped, smoothed lightly, thinned to `target` triangles, smoothed again."""
    v, f, _, _ = measure.marching_cubes(field, level)
    v = (v - np.asarray(origin, np.float32)) * VOX2
    key = np.round(v / 0.01).astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = v[idx]; f = inv.reshape(-1)[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    if min_faces:
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); g = coo_matrix((np.ones(len(e), bool), (e[:, 0], e[:, 1])), shape=(len(v), len(v)))
        nc, lab = connected_components(g, directed=False); cnt = np.bincount(lab[f[:, 0]], minlength=nc)
        f = f[cnt[lab[f[:, 0]]] >= min_faces]
        used = np.unique(f); remap = np.full(len(v), -1); remap[used] = np.arange(len(used)); v = v[used]; f = remap[f]
    sv = np.einsum('ij,ij->i', v[f[:, 0]].astype(np.float64), np.cross(v[f[:, 1]], v[f[:, 2]]).astype(np.float64)).sum() / 6
    if sv < 0: f = f[:, ::-1]
    full = len(f)
    if pre: v = taubin(v, f, pre)
    if len(f) > target:
        v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(target))
    if post: v = taubin(v, f, post)
    return v.astype(np.float32), f.astype(np.uint32), full


def to_scene(v):
    """Data (x, y, z) -> scene (X, Y, Z) = (y, -z, -x): a rotation, so triangles keep their facing."""
    return np.ascontiguousarray(v[:, [1, 2, 0]] * np.array([1, -1, -1], np.float32))


def area(v, f): return float(np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1).sum() / 2)


def main(n5dir, cache, out):
    os.makedirs(cache, exist_ok=True); os.makedirs(out, exist_ok=True)
    M = {'dataset': DS, 'voxel_um_of_the_data_set': VOX0, 'level_read': LEVEL, 'voxel_um_read': VOX1, 'voxel_um_of_labels_and_meshes': VOX2,
         'cube_lo_voxels_at_level_read': LO, 'cube_lo_voxels_of_the_data_set': [2 * c for c in LO], 'cube_voxels_read': N,
         'cube_mm': round(N * VOX1 / 1000, 3), 'cube_mm3': round((N * VOX1 / 1000) ** 3, 3)}

    # 1. the cube ---------------------------------------------------------------------------------------------------------
    raw = cached(f'{cache}/raw.npy', lambda: n5.read(DS, LEVEL, LO, [c + N for c in LO], n5dir, threads=8, log=P), mmap=True)

    # 2. features, slab by slab: the contrast of the fine grain, and the lightly smoothed value ---------------------------
    if not os.path.exists(f'{cache}/con.npy'):
        con = np.lib.format.open_memmap(f'{cache}/con.npy', 'w+', np.float16, raw.shape); g15 = np.lib.format.open_memmap(f'{cache}/g15.npy', 'w+', np.float16, raw.shape)
        for z0 in range(0, N, 64):
            lo, hi = max(0, z0 - 12), min(N, z0 + 64 + 12); a = np.asarray(raw[:, :, lo:hi], np.float32); k = np.s_[:, :, z0 - lo:z0 - lo + 64]
            d = a - ndi.gaussian_filter(a, 1.0); d *= d; con[:, :, z0:z0 + 64] = np.sqrt(ndi.gaussian_filter(d, 3.0))[k]; del d
            g15[:, :, z0:z0 + 64] = (ndi.gaussian_filter(a, 1.5) / 4)[k]
        con.flush(); g15.flush(); del con, g15
    con = np.load(f'{cache}/con.npy', mmap_mode='r'); g15 = np.load(f'{cache}/g15.npy', mmap_mode='r')
    T = float(filters.threshold_otsu(np.asarray(con[::2, ::2, ::2], np.float32)))
    M['tubule_rule'] = {'contrast': 'sqrt(G3((a - G1(a))^2)): the standard deviation of the grain finer than about 4 um, taken over a neighbourhood of 12 um (G = Gaussian blur, sigma in 4.04 um voxels)',
                        'otsu_threshold': round(T, 1), 'contrast_percentiles': pct(np.asarray(con[::3, ::3, ::3], np.float32).ravel())}
    P('contrast; Otsu', T)

    # 3. masks: tubules (grainy), vessels (a smooth dark lumen with a rim) ------------------------------------------------
    def tubule_mask():
        m = np.asarray(con) > T
        m = ndi.binary_opening(m, morphology.ball(OPEN_R))
        lab, n = ndi.label(m); sz = np.bincount(lab.ravel()); keep = sz >= PIECE_MIN; keep[0] = False; m = keep[lab]; dropped = int((sz[1:] < PIECE_MIN).sum()); del lab
        lab, n = ndi.label(~m); sz = np.bincount(lab.ravel()); small = sz < HOLE_MAX; small[0] = False; filled = int(small.sum()); m |= small[lab]; del lab
        json.dump({'pieces_dropped': dropped, 'holes_filled': filled}, open(f'{cache}/mask.json', 'w'))
        return m

    def vessel_lumen():
        b = (np.asarray(g15) < LUMEN_BRIGHT / 4) & (np.asarray(con) < LUMEN_CON)
        b = ndi.binary_opening(b, morphology.ball(LUMEN_OPEN_R))
        lab, n = ndi.label(b); sz = np.bincount(lab.ravel()); keep = sz >= LUMEN_MIN; keep[0] = False
        return keep[lab]
    lumen = cached(f'{cache}/lumen.npy', vessel_lumen); P('vessel lumen', float(lumen.mean()))
    vessel = cached(f'{cache}/vessel.npy', lambda: ndi.binary_dilation(lumen, morphology.ball(WALL_R)))
    m = cached(f'{cache}/mask.npy', lambda: tubule_mask() & ~vessel); P('tubule mask', float(m.mean()))
    M['cleaning'] = json.load(open(f'{cache}/mask.json'))
    M['shares_of_the_cube'] = {'tubules': round(float(m.mean()), 4), 'vessels_lumen_and_rim': round(float(vessel.mean()), 4), 'vessel_lumen': round(float(lumen.mean()), 4)}
    M['shares_of_the_cube']['between_the_tubules'] = round(1 - M['shares_of_the_cube']['tubules'] - M['shares_of_the_cube']['vessels_lumen_and_rim'], 4)
    out_t = ~m & ~vessel
    M['values'] = {'smoothed_value_between_tubules': pct(np.asarray(g15[::3, ::3, ::3], np.float32)[out_t[::3, ::3, ::3]] * 4), 'smoothed_value_in_tubules': pct(np.asarray(g15[::3, ::3, ::3], np.float32)[m[::3, ::3, ::3]] * 4),
                   'contrast_between_tubules': pct(np.asarray(con[::3, ::3, ::3], np.float32)[out_t[::3, ::3, ::3]]), 'contrast_in_tubules': pct(np.asarray(con[::3, ::3, ::3], np.float32)[m[::3, ::3, ::3]]),
                   'raw_value_in_vessel_lumen': pct(np.asarray(raw[::2, ::2, ::2])[lumen[::2, ::2, ::2]])}
    del out_t

    # 4. tubules followed by their cross-section (track.py), at 8.08 um ----------------------------------------------------
    D2 = cached(f'{cache}/D2.npy', lambda: pool(edt_blocks(m), 'max'))                 # depth inside the mask, in 4.04 um voxels
    if not os.path.exists(f'{cache}/rim.json'):
        json.dump({'tubules_with_a_rim_of_8um': float(ndi.binary_dilation(m, morphology.ball(2)).mean())}, open(f'{cache}/rim.json', 'w'))
    M['shares_of_the_cube']['tubules_with_a_rim_of_8um_added'] = round(json.load(open(f'{cache}/rim.json'))['tubules_with_a_rim_of_8um'], 4)
    m2 = pool(m.astype(np.float32), 'mean') > 0.5; ves2 = pool(vessel.astype(np.float32), 'mean') > 0.5; lum2 = pool(lumen.astype(np.float32), 'mean') > 0.5
    del m, vessel, lumen
    n2 = N // 2
    if not os.path.exists(f'{cache}/tracks.pkl'):
        tr, owned = track.run(m2, D2, r_seed=SEED_DEPTH, log=P); pickle.dump(tr, open(f'{cache}/tracks.pkl', 'wb')); np.save(f'{cache}/owned.npy', owned)
    tracks = pickle.load(open(f'{cache}/tracks.pkl', 'rb')); owned = np.load(f'{cache}/owned.npy')
    steps = np.array([len(t['area']) for t in tracks]); cl = np.concatenate([t['clean'] for t in tracks])
    ar = np.concatenate([t['area'] for t in tracks])[cl] * VOX2 ** 2; wmin = np.concatenate([t['wmin'] for t in tracks])[cl] * VOX2; wmaj = np.concatenate([t['wmaj'] for t in tracks])[cl] * VOX2
    deq = np.sqrt(4 * ar / np.pi); ends = {}
    for t in tracks:
        for e in t['ends']: ends[e] = ends.get(e, 0) + 1
    Vcube = (N * VOX1) ** 3; Vv = float(m2.mean()); Lv = Vv / float(ar.mean()) * 1e6      # mm of tubule in each cubic mm: volume share over mean cross-section
    M['tracks'] = {'rule': 'track.py: from a seed deep in the mask, steps of 8.08 um along the axis; at each step the piece of the mask in the plane across the direction of travel (inside a limiting disc) is the cross-section; clean = clear of the rim of that disc',
                   'count': len(tracks), 'length_mm_total': round(float(steps.sum()) * VOX2 / 1000, 1), 'share_of_steps_clean': round(float(cl.mean()), 3),
                   'share_of_the_tubule_mask_given_to_a_track': round(float((owned[m2] > 0).mean()), 3), 'length_um': pct(steps * VOX2), 'longest_um': [round(float(x)) for x in np.sort(steps)[-8:] * VOX2], 'ends': ends,
                   'length_mm_per_mm3_tracked_only': round(float(steps.sum()) * VOX2 / 1000 / (Vcube / 1e9), 1)}
    M['tubule_cross_section'] = {'of': f'{int(cl.sum())} clean cross-sections, one every 8.08 um along {len(tracks)} tracks', 'area_um2': pct(ar),
                                 'diameter_of_equal_area_circle_um': pct(deq), 'short_width_um': pct(wmin), 'long_width_um': pct(wmaj), 'long_over_short': pct(wmaj / np.maximum(wmin, 1)),
                                 'note_widths': 'four times the standard deviation of the cross-section along its two principal directions (the axes of the ellipse with the same second moments)',
                                 'note_outline': 'the outline is the edge of the grainy contents (contrast threshold, blurred over 12 um): the thin wall of the tubule lies outside it',
                                 'histogram_diameter': {'bin_edges_um': list(range(0, 320, 20)), 'share': [round(float(x), 4) for x in np.histogram(deq, bins=np.arange(0, 320, 20))[0] / len(deq)]}}
    # bending: the centre lines of tracks at least 300 um long, smoothed
    rad = []; straight = []
    for t in tracks:
        if len(t['area']) * VOX2 < 300: continue
        q = skel.smooth(t['centres'], VOX2, SM_CURV, step=VOX2 / 2); r = skel.curvature_radius(q); rad.append(r)
        # straightness over stretches of 500 um of path
        q2 = skel.smooth(t['centres'], VOX2, SM_LEN, step=VOX2 / 2); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q2, axis=0), axis=1))]
        for s0 in np.arange(0, d[-1] - 500, 250):
            i, j = np.searchsorted(d, s0), np.searchsorted(d, s0 + 500); straight.append(np.linalg.norm(q2[j] - q2[i]) / 500)
    rad = np.concatenate(rad)
    M['bending'] = {'rule': f'radius of curvature of the centre lines of the tracks at least 300 um long, smoothed over {SM_CURV:.0f} um (Gaussian sigma), each 4 um of path counted once',
                    'radius_um': pct(rad), 'share_of_length_with_radius_under_150um': round(float((rad < 150).mean()), 3), 'share_of_length_with_radius_under_300um': round(float((rad < 300).mean()), 3),
                    'share_of_length_with_radius_over_1000um': round(float((rad > 1000).mean()), 3),
                    'end_to_end_over_path_for_500um_stretches': pct(straight), 'radius_over_median_tubule_radius': round(float(np.median(rad) / (np.median(deq) / 2)), 2)}
    # cross-check of the length by thinning the whole mask
    G, pts = skel.graph(ndi.binary_fill_holes(ndi.gaussian_filter(m2.astype(np.float32), 2.0) > 0.5), VOX2)
    spurs = skel.prune(G, SPUR); pp, nj = skel.paths(G, pts)
    inner = lambda q: np.all((q >= INNER * VOX2) & (q <= (n2 - INNER) * VOX2), 1); tot_in = 0.0
    for p in pp:
        q = skel.smooth(p, VOX2, SM_LEN, step=VOX2 / 2); seg = np.linalg.norm(np.diff(q, axis=0), axis=1); tot_in += seg[inner((q[1:] + q[:-1]) / 2)].sum()
    Vin = ((n2 - 2 * INNER) * VOX2) ** 3
    M['length'] = {'mm_per_mm3': round(Lv, 1), 'rule': 'the share of the volume that is tubule divided by the mean area of a clean cross-section (length = volume / cross-section)',
                   'tubule_share': round(Vv, 4), 'mean_cross_section_um2': round(float(ar.mean())),
                   'cross_check_by_thinning_mm_per_mm3': round(tot_in / Vin * 1e6, 1),
                   'cross_check_rule': f'thinning of the mask (blurred over 16 um, holes filled), spurs under {SPUR:.0f} um pruned, paths smoothed over {SM_LEN:.0f} um, counted in the cube less a margin of {INNER * VOX2:.0f} um; it counts the false bridges where tubules touch ({nj} branch points), so it is an upper figure',
                   'lower_bound_tracked_only_mm_per_mm3': M['tracks']['length_mm_per_mm3_tracked_only']}
    tv = TESTIS_ML
    M['whole_testis'] = {'testis_volume_ml_from_the_literature': tv, 'source': 'Condorelli, Calogero and La Vignera 2013, Int J Endocrinol 2013:145792 (PMC3780703): mean adult testis volume 18.6 +/- 4.8 cm3',
                         'metres_if_the_whole_testis_were_like_this_cube': round(Lv * tv), 'metres_if_10_percent_linear_shrinkage_is_undone': round(Lv * tv * 0.9 ** 2),
                         'note': 'length for each cubic mm times the volume; shrinkage of the specimen is not recorded: if every length shrank by 10 %, the scan packs 1/0.81 times more tubule into a cubic mm than life does'}
    P('tracks', len(tracks), 'clean sections', int(cl.sum()), 'eq diameter', M['tubule_cross_section']['diameter_of_equal_area_circle_um'], 'Lv', Lv, 'thinning', M['length']['cross_check_by_thinning_mm_per_mm3'], 'bending', M['bending']['radius_um'])

    # every voxel of the mask within 3 voxels of a track goes to the nearest track; the three followed tubules
    dist, ind = ndi.distance_transform_edt(owned <= 0, return_indices=True)
    lab = np.where(m2 & (dist <= 3), owned[tuple(ind)], 0).astype(np.int16); lab[lab < 0] = 0; del dist, ind
    rows = []
    for t in tracks:
        c = t['centres']; q = skel.smooth(c, VOX2, SM_LEN, step=VOX2 / 2); L = skel.length(q); a = t['area'][t['clean']] * VOX2 ** 2
        rows.append({'track': int(t['id']), 'length_um': round(L), 'end_to_end_um': round(float(np.linalg.norm(q[-1] - q[0]))), 'share_clean': round(float(t['clean'].mean()), 2), 'ends': list(t['ends']),
                     'diameter_of_equal_area_circle_um': pct(np.sqrt(4 * a / np.pi), (10, 50, 90)) if len(a) else None,
                     'radius_of_curvature_um': pct(skel.curvature_radius(skel.smooth(c, VOX2, SM_CURV, step=VOX2 / 2)), (10, 50, 90)) if L > 300 else None,
                     'share_of_centre_line_in_block': round(float(np.mean(np.all((c >= BLOCK[0]) & (c < BLOCK[1]), 1))), 2), 'volume_mm3': round(float((lab == t['id']).sum()) * VOX2 ** 3 / 1e9, 4)})
    rows.sort(key=lambda r: -r['length_um'])
    cand = [r for r in rows if r['share_of_centre_line_in_block'] >= 0.55 and r['share_clean'] >= 0.75 and r['end_to_end_um'] >= CLOSED]
    chosen = FOLLOW or [r['track'] for r in cand[:3]]
    M['followed'] = [next(r for r in rows if r['track'] == i) for i in chosen]; M['tracks']['longest_12'] = rows[:12]
    M['tracks']['closed_on_themselves'] = int(sum(1 for r in rows if r['length_um'] >= 1000 and r['end_to_end_um'] < CLOSED)); M['tracks']['at_least_1mm_long'] = int(sum(1 for r in rows if r['length_um'] >= 1000))
    for r in rows[:12]: P('  track', r)
    P('followed', chosen)

    # vessels: each piece of lumen
    vlab, n = ndi.label(lum2); ves = []
    Dl = ndi.distance_transform_edt(lum2) * VOX2
    for i in range(1, n + 1):
        w = vlab == i; nv = int(w.sum())
        if nv < 40: continue
        p = np.argwhere(w); c = p.mean(0); u, sv, vt = np.linalg.svd((p - c)[::max(1, len(p) // 5000)], full_matrices=False); pr = (p - c) @ vt[0]
        ves.append({'voxels': nv, 'lumen_volume_um3': round(nv * VOX2 ** 3), 'length_um': round(float(np.percentile(pr, 99.5) - np.percentile(pr, 0.5)) * VOX2),
                    'widest_lumen_um': round(2 * float(Dl[w].max()), 1), 'lumen_equivalent_diameter_um': round(float(np.sqrt(4 * nv * VOX2 ** 3 / max((np.percentile(pr, 99.5) - np.percentile(pr, 0.5)) * VOX2, 1) / np.pi)), 1),
                    'in_block': bool(np.any(np.all((p >= BLOCK[0]) & (p < BLOCK[1]), 1)))})
    ves.sort(key=lambda r: -r['voxels']); M['vessels'] = {'rule': f'lumen = lightly smoothed value under {LUMEN_BRIGHT:.0f} and grain contrast under {LUMEN_CON:.0f}, opened with a ball of {LUMEN_OPEN_R * VOX1:.0f} um radius, pieces of at least {LUMEN_MIN} voxels of 4.04 um; a rim of {WALL_R * VOX1:.0f} um is added for the wall', 'pieces': ves}
    for r in ves[:8]: P('  vessel', r)
    del vlab, Dl

    # 6. meshes -----------------------------------------------------------------------------------------------------------
    pad = 2; b0, b1 = BLOCK; half = (b0 + b1) // 2; E = (b1 - b0) * VOX2 / 2
    org = np.array([half - 0.5 + pad] * 3)                   # the centre of the block, in padded voxel indices
    blk = np.zeros((n2,) * 3, bool); blk[b0:b1, b0:b1, b0:b1] = True
    back = blk.copy(); back[:half] = False                    # scene Z < 0 is data x >= half
    low = back.copy(); low[:, :, :INT_FROM] = False           # scene Y < Y0 is data z >= INT_FROM
    Y0 = -(INT_FROM - (half - 0.5) - 0.5) * VOX2
    M['block'] = {'lo_voxels_8um_in_cube': b0, 'voxels': b1 - b0, 'edge_um': round(2 * E, 1), 'volume_mm3': round((2 * E / 1000) ** 3, 3), 'kept_half': 'scene Z < 0 (data x from the middle of the block)',
                  'interstitium_shown_below_scene_Y_um': round(float(Y0), 1),
                  'lo_voxels_of_the_data_set': [2 * (c + 2 * b0) for c in LO], 'tubule_share': round(float(m2[blk].mean()), 4), 'vessel_share': round(float(ves2[blk].mean()), 4)}
    M['block']['share_of_the_cut_plane_that_is_tubule'] = round(float(m2[half, b0:b1, b0:b1].mean()), 3)
    parts, table = {}, {}
    planes = [(2, 0.0), (2, -E), (0, -E), (0, E), (1, -E), (1, E), (1, float(Y0))]

    def split_flat(v, fc, pl):
        flat = np.zeros(len(fc), bool)
        for ax, c in pl:
            near = np.abs(v[:, ax] - c) < FLAT; on = near[fc].all(1); flat |= on; idx = np.unique(fc[on]); v[idx, ax] = c
        return flat

    def sub(v, faces):
        used = np.unique(faces); remap = np.full(len(v), -1); remap[used] = np.arange(len(used)); return v[used].copy(), remap[faces].astype(np.uint32)

    followed = np.isin(lab, chosen)
    # the packed tubules of the back half, cut flat at the cut plane and at the faces of the block
    fld = ndi.gaussian_filter((m2 & ~followed).astype(np.float32), 1.0); fld[~back] = 0
    v, fc, full = mesh_of(np.pad(fld, pad), org, TRIS['tubules_cut'], min_faces=300, pre=10, post=2); v = to_scene(v)
    flat = split_flat(v, fc, planes[:6])
    parts['tubules_cut'] = sub(v, fc[~flat]); parts['tubules_cut_faces'] = sub(v, fc[flat])
    cutp = (np.abs(v[:, 2]) < 1e-6)[fc].all(1) & flat
    table['tubules_cut'] = dict(full=full, tris=int((~flat).sum()), area_mm2=round(area(v, fc[~flat]) / 1e6, 2))
    table['tubules_cut_faces'] = dict(tris=int(flat.sum()), area_mm2=round(area(v, fc[flat]) / 1e6, 3), area_mm2_in_the_cut_plane=round(area(v, fc[cutp]) / 1e6, 3))
    # the followed tubules, whole as far as the cube that was read goes
    for name, i in zip(('tubule_a', 'tubule_b', 'tubule_c'), chosen):
        fld = ndi.gaussian_filter((lab == i).astype(np.float32), 1.0)
        v, fc, full = mesh_of(np.pad(fld, pad), org, TRIS['tubule'], min_faces=300, pre=10, post=2)
        parts[name] = (to_scene(v), fc); table[name] = dict(full=full, tris=len(fc), track=int(i))
    # the tissue between the tubules, in the lower part of the back half
    fld = 1.0 - ndi.gaussian_filter(m2.astype(np.float32), 1.0) - ndi.gaussian_filter(ves2.astype(np.float32), 1.0); fld[~low] = 0
    v, fc, full = mesh_of(np.pad(fld, pad), org, TRIS['interstitium'], min_faces=300, pre=10, post=2); v = to_scene(v); split_flat(v, fc, planes)
    parts['interstitium'] = (v, fc); table['interstitium'] = dict(full=full, tris=len(fc), share_of_its_region=round(float((~m2 & ~ves2)[low].mean()), 3))
    # the vessels of the block (not cut at the cut plane)
    fld = ndi.gaussian_filter(ves2.astype(np.float32), 1.0); fld[~blk] = 0
    v, fc, full = mesh_of(np.pad(fld, pad), org, TRIS['vessels'], min_faces=150, pre=10, post=2)
    parts['vessels'] = (to_scene(v), fc); table['vessels'] = dict(full=full, tris=len(fc))
    M['meshes'] = table; M['triangles_total'] = int(sum(len(fc) for _, fc in parts.values()))
    M['axes'] = 'scene X = data y, scene Y = -data z, scene Z = -data x (a rotation, no mirroring); micrometres; origin at the centre of the 1.29 mm block'
    M['peak_memory_mb'] = round(lowmem.peak_mb())
    from common import save
    save(os.path.join(out, 'micro-tubules.glb'), parts)
    json.dump(M, open(os.path.join(out, 'measurements.json'), 'w'), indent=1)
    np.savez_compressed(os.path.join(cache, 'parts.npz'), **{k + '_v': v for k, (v, fc) in parts.items()}, **{k + '_f': fc for k, (v, fc) in parts.items()})
    P('done', table, 'triangles', M['triangles_total'])


FOLLOW = []                      # the pieces shown as followed tubules; empty = the three longest unbranched pieces lying mostly in the block

if __name__ == '__main__':
    W = sys.argv[1] if len(sys.argv) > 1 else '.'
    main(os.path.join(W, 'dl', 'n5'), os.path.join(W, 'cache'), W)
