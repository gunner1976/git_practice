"""micro-lungblock.glb: a block of real human lung (alveolar walls, air spaces, a small blood vessel), in micrometres.

SOURCES.json beside this file holds the same account as data: URLs, licence sentences, citations, what was done, doubts.
measurements.json holds every number the scene (web/src/micro/lungblock.ts) quotes.

    sh fetch.sh <work dir>             the downloads (220 MB of image blocks, 3 MB of site text), into <work dir>/dl
    python3 build.py <work dir>        micro-lungblock.glb and measurements.json into <work dir> (intermediates in <work dir>/cache)
    python3 preview.py <work dir>      preview.png: renderings of the nodes, to look at
    then copy micro-lungblock.glb to web/public/assets/

Needs numpy, scipy, scikit-image, fast_simplification and numcodecs (MIT; decodes the blosc blocks); matplotlib for the
preview. About 6 minutes from an empty cache, under 4 GB of memory.

THE DATA
  Human Organ Atlas (HiP-CT: hierarchical phase-contrast tomography at the ESRF; https://human-organ-atlas.esrf.fr),
  data set "Zoom at 2.45um in the lower basal lobe of the left lung from the body donor LADAF-2020-27"
  (2.45um_VOI-06_lower-lobe-basal, beamline BM05, 79 keV, version 1, 2021; https://doi.org/10.15151/ESRF-DC-572194514).
  Licence, as the atlas's help page states it: "The data are made available under the Creative Commons Attribution
  CC BY 4.0 license. This means the datasets are accessible by all for re-use as long as the DOI is cited when the data
  is used." Cite the data set by its DOI and Walsh et al. 2021, Nature Methods (https://doi.org/10.1038/s41592-021-01317-x).
  Public bucket, no login: gs://ucl-hip-ct-35a68e99feaae8932b1d44da0358940b/LADAF-2020-27/lung-left/2.45um_VOI-06-lower-lobe-basal_bm05
  (N5, uint16, 3809 x 3809 x 2048 voxels of 2.45 um, 128-voxel blocks).
  The donor: a woman of 94 (LADAF-2020-27); not a COVID-19 lung; no disease of the left lung is listed in the record, and
  the scanning team's own name for this volume is "06-lobule-normal". Preparation, from the record: "formalin fixed,
  progressive transfer to ethanol 70% with inflation using ethanol at each step aternatively with vacuum degassing,
  mounted with agar gel cubes". So the "air" spaces of this scan are filled with 70 % ethanol: tissue is bright, air
  space dark. There are no labels: every structure here is found by the rules below.
  Only a cube of 512 voxels (1.254 mm) is fetched: voxels x 2944..3456, y 1024..1536, z 768..1280. It was chosen by eye
  on the 1/8 and 1/2 resolution levels as the most regular, finest-grained parenchyma of the scan, away from the large
  vessels, the bronchiole and the interlobular septum; elsewhere in the same scan many air spaces are 300 to 600 um.

WHAT IS DONE (nothing is modelled by hand)
  1. Gaussian smoothing, sigma 1 voxel (2.45 um).
  2. Tissue = smoothed value above the Otsu threshold of the cube's histogram (24938; it falls halfway between the air
     peak, 19550, and the tissue median, 30639). Tissue specks under 2000 voxels not attached to the walls are dropped
     (468 of them); the air space is the largest connected region below the threshold (cavities sealed inside tissue
     are counted as tissue).
  3. Measurements on the whole 1.254 mm cube: air share; surface area (marching cubes of the smoothed volume at full
     resolution, the faces of the cube excluded); wall thickness (twice the distance from the wall's mid-sheet to the
     air, less half a voxel); thick tissue (a ball of 25 um radius fits: local thickness 50 um or more), whose
     connected pieces at least 150 um long are taken as blood vessels.
  4. Air-space compartments: the Euclidean distance from every air cell to the nearest wall, on a 4.9 um grid (a cell is
     air only if all eight of its voxels are), smoothed by one cell; its maxima, after suppressing those less than
     H = 12 um high (h-maxima), seed a watershed of the air space. Where two compartments touch over at least 1500 um2
     is a "mouth". The "duct" is the compartment with the most mouths among those the fetched cube does not cut. A
     compartment that opens into it through a mouth at least half as wide as the narrower of the two (equivalent
     diameter of the mouth against inscribed diameter) is the same channel going on (airspace_duct_next); one that
     opens into it through a narrower mouth is a side space (airspace_side). This is a computed rule, not a label: the
     scan does not say what is a duct, a sac or an alveolus.
  5. Meshes of a cube of 306 voxels (0.75 mm), centred on the duct in x and z and moved 40 voxels (98 um) toward -y so
     that the blood vessel beside the duct lies inside the cube instead of being sliced lengthwise by its face.
     Scene axes: X = data y (the long axis of the duct is nearest to it), Y = -data z, Z = -data x (a rotation, no
     mirroring); micrometres; origin at the centre of the cube.
     THE CUT. Every node is the half of the cube with scene Z < 0. The cut is made in the volumes BEFORE meshing: for
     the walls every voxel of scene Z > 0 is set to the air value; for the casts and the vessel the label masks are
     set to zero there. So every node is a closed surface, flat at the plane Z = 0 and at the faces of the cube.
     walls_cut        marching cubes of the smoothed scan at the threshold; pieces under 1000 triangles dropped; 30
                      passes of Taubin smoothing (no shrinkage); decimated with fast_simplification; 3 more passes.
     walls_cut_faces  the triangles of that surface that lie flat in the cut plane or in a face of the cube (all three
                      corners within 3 um of the plane, then set onto it): the walls in section. A cut, not anatomy.
     airspace_duct, airspace_duct_next, airspace_side   casts of the compartments: mask eroded one voxel (so that the
                      cast stays clear of the wall surface), blurred (sigma 1.5 voxels), marching cubes at 0.5.
     vessel           the thick-tissue piece, dilated one voxel so that it stands just proud of the wall it is part of,
                      blurred (sigma 1.2 voxels), marching cubes at 0.5.
"""
import sys, os, json, time
import numpy as np
from scipy import ndimage as ndi
from skimage import filters, measure, morphology, segmentation
import fast_simplification
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, '..', '..', 'molecules'))      # common.save, the GLB writer
import n5                       # noqa: E402

DS = 'LADAF-2020-27/lung-left/2.45um_VOI-06-lower-lobe-basal_bm05'
LO, N, VOX = (2944, 1024, 768), 512, 2.45
SIGMA = 1.0                     # voxels
SPECK = 2000                    # voxels: smaller unattached tissue pieces are dropped
H_UM = 12.0                     # h-maxima height for the air-space watershed
MOUTH_MIN = 1500.0              # um^2: smaller contacts between compartments are not counted as mouths
WIDE = 0.5                      # mouth / inscribed diameter at or above which a neighbour is the channel going on
THICK_R = 25.0                  # um: tissue holding a ball of this radius is "thick" (local thickness of 50 um or more)
SUB = 306                       # voxels: the meshed cube (0.75 mm)
SHIFT = (0, -40, 0)             # voxels: the meshed cube relative to the duct's centre (see the docstring)
TRIS = dict(walls_cut=96000, airspace_duct=9000, airspace_neighbours=16000, vessel=8000)
FLAT = 3.0                      # um: a triangle of the walls with all corners this near a cut plane is a cut face
t0 = time.time()


def P(*a): print('[%5.0fs]' % (time.time() - t0), *a, flush=True)


def cached(path, fn):
    if os.path.exists(path): return np.load(path)
    a = fn(); np.save(path, a); return a


def edt_blocks(mask, B=256, M=48):
    """Euclidean distance (voxels) inside `mask` to its complement, block by block to keep memory low (exact below M voxels)."""
    o = np.zeros(mask.shape, np.float32); n = mask.shape[0]
    for i in range(0, n, B):
        for j in range(0, n, B):
            for k in range(0, n, B):
                lo = [max(0, c - M) for c in (i, j, k)]; hi = [min(n, c + B + M) for c in (i, j, k)]
                d = ndi.distance_transform_edt(mask[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]).astype(np.float32)
                o[i:i + B, j:j + B, k:k + B] = d[i - lo[0]:i - lo[0] + B, j - lo[1]:j - lo[1] + B, k - lo[2]:k - lo[2] + B]
    return o


def pct(a, q=(5, 25, 50, 75, 95)):
    a = np.asarray(a, float)
    return {('p%d' % k): round(float(v), 1) for k, v in zip(q, np.percentile(a, q))} | {'mean': round(float(a.mean()), 1), 'n': int(len(a))}


def taubin(v, f, it, lam=0.5, mu=-0.53):
    """Light smoothing that does not shrink the surface (Taubin): `it` passes of a step toward and a step away from the mean of the neighbours."""
    from scipy.sparse import coo_matrix
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    A = coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), shape=(len(v), len(v))).tocsr(); A.data[:] = 1
    d = np.asarray(A.sum(1)).ravel(); d[d == 0] = 1; v = v.astype(np.float32).copy()
    for _ in range(it):
        v += lam * (A @ v / d[:, None] - v); v += mu * (A @ v / d[:, None] - v)
    return v


def mesh_of(field, level, origin, target, min_faces=0, pre=0, post=0):
    """Marching cubes of `field` (voxel grid, padded by the caller), in micrometres relative to `origin` (voxels),
    outward-facing, welded, small pieces dropped, smoothed lightly (`pre` Taubin passes), decimated to `target`
    triangles, smoothed again (`post` passes)."""
    v, f, _, _ = measure.marching_cubes(field, level)
    v = (v - np.asarray(origin, np.float32)) * VOX
    # weld (marching cubes already shares vertices; this removes exact duplicates)
    key = np.round(v / 0.01).astype(np.int64); _, idx, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    v = v[idx]; f = inv.reshape(-1)[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    if min_faces:
        from scipy.sparse import coo_matrix
        from scipy.sparse.csgraph import connected_components
        e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); g = coo_matrix((np.ones(len(e), bool), (e[:, 0], e[:, 1])), shape=(len(v), len(v)))
        nc, lab = connected_components(g, directed=False); cnt = np.bincount(lab[f[:, 0]], minlength=nc)
        mesh_of.pieces = (int(nc), int((cnt >= min_faces).sum()), int(cnt[cnt < min_faces].sum()))
        f = f[cnt[lab[f[:, 0]]] >= min_faces]
        used = np.unique(f); remap = np.full(len(v), -1); remap[used] = np.arange(len(used)); v = v[used]; f = remap[f]
    # outward: positive signed volume
    sv = np.einsum('ij,ij->i', v[f[:, 0]].astype(np.float64), np.cross(v[f[:, 1]], v[f[:, 2]]).astype(np.float64)).sum() / 6
    if sv < 0: f = f[:, ::-1]
    full = len(f); area = float(measure.mesh_surface_area(v, f))
    if pre: v = taubin(v, f, pre)
    if len(f) > target:
        v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(target))
    if post: v = taubin(v, f, post)
    return v.astype(np.float32), f.astype(np.uint32), full, area


def to_scene(v):
    """Data (x, y, z) -> scene (X, Y, Z) = (y, -z, -x): a rotation, so triangles keep their facing."""
    return np.ascontiguousarray(v[:, [1, 2, 0]] * np.array([1, -1, -1], np.float32))


def main(n5dir, cache, out):
    os.makedirs(cache, exist_ok=True); os.makedirs(out, exist_ok=True)
    M = {'dataset': DS, 'voxel_um': VOX, 'cube_lo_voxels': LO, 'cube_voxels': N, 'cube_mm': round(N * VOX / 1000, 3)}

    # 1-2. smooth, threshold, masks -------------------------------------------------------------------------------------
    def smooth():
        raw = n5.read(DS, 0, LO, [c + N for c in LO], n5dir, log=P)
        return ndi.gaussian_filter(raw.astype(np.float32), SIGMA)
    s = cached(f'{cache}/smooth.npy', smooth)
    T = float(filters.threshold_otsu(s[::2, ::2, ::2]))
    h, e = np.histogram(s, bins=300, range=(10000, 40000)); air_mode = float(e[np.argmax(h)] + 50)
    M['threshold'] = {'otsu': round(T), 'air_peak': round(air_mode), 'tissue_median_above_27000': round(float(np.median(s[s > 27000]))),
                      'smoothing_sigma_um': SIGMA * VOX}
    P('threshold', M['threshold'])

    def masks():
        tis = s > T
        lab, n = ndi.label(tis); sz = np.bincount(lab.ravel()); keep = np.nonzero(sz >= SPECK)[0]; keep = keep[keep > 0]
        specks = int((sz[1:] < SPECK).sum()); speck_vox = int(sz[1:][sz[1:] < SPECK].sum())
        tis = np.isin(lab, keep); del lab
        lab, n = ndi.label(~tis); sz = np.bincount(lab.ravel()); air = lab == (np.argmax(sz[1:]) + 1)
        holes = int((~tis).sum() - air.sum())
        json.dump({'specks_dropped': specks, 'speck_voxels': speck_vox, 'sealed_cavity_voxels': holes}, open(f'{cache}/masks.json', 'w'))
        return air
    air = cached(f'{cache}/air.npy', masks)
    M['cleaning'] = json.load(open(f'{cache}/masks.json'))
    tis = ~air
    M['air_fraction'] = round(float(air.mean()), 4); M['tissue_fraction'] = round(1 - M['air_fraction'], 4)
    P('air fraction', M['air_fraction'])
    # the field that is meshed: the smoothed volume, with dropped specks pushed below and sealed cavities above the threshold
    f = s.copy(); f[air & (s > T)] = T - 3000; f[tis & (s <= T)] = T + 3000; del s

    # 3. surface area, thickness -----------------------------------------------------------------------------------------
    def surface():
        a = 0.0
        for i in (0, 256):
            for j in (0, 256):
                for k in (0, 256):
                    v, fc, _, _ = measure.marching_cubes(f[i:i + 257, j:j + 257, k:k + 257], T, spacing=(VOX,) * 3)
                    a += measure.mesh_surface_area(v, fc)
        return np.array([a])
    S = float(cached(f'{cache}/surface.npy', surface)[0])        # um^2, the faces of the cube excluded
    Vtot = (N * VOX) ** 3; Vair = M['air_fraction'] * Vtot; Vtis = Vtot - Vair
    M['surface'] = {'area_mm2': round(S / 1e6, 2), 'volume_mm3': round(Vtot / 1e9, 3), 'surface_per_volume_per_mm': round(S / Vtot * 1000, 2),
                    'surface_per_volume_cm2_per_cm3': round(S / Vtot * 1e4, 0),
                    'mean_chord_of_air_um_4Vair_over_S': round(4 * Vair / S, 1), 'mean_linear_intercept_um_4V_over_S': round(4 * Vtot / S, 1),
                    'mean_wall_thickness_um_2Vtissue_over_S': round(2 * Vtis / S, 2)}
    P('surface', M['surface'])
    Dt = cached(f'{cache}/Dt.npy', lambda: edt_blocks(tis) * VOX)        # um, inside tissue
    core = Dt >= THICK_R
    thick = cached(f'{cache}/thick.npy', lambda: tis & (edt_blocks(~core) * VOX <= THICK_R + 0.5 * VOX))
    mid = tis & (Dt >= ndi.maximum_filter(Dt, size=3) - 1e-3)             # the mid-sheet of the walls
    th_all = 2 * Dt[mid] - 0.5 * VOX; th_sep = 2 * Dt[mid & ~thick] - 0.5 * VOX
    M['wall_thickness_um'] = {'thin_walls_only': pct(th_sep), 'all_tissue_incl_vessels': pct(th_all),
                              'thick_tissue_share_of_tissue': round(float(thick.sum() / tis.sum()), 3),
                              'note': f'twice the distance from the wall mid-sheet to the air, less half a voxel; "thin walls" excludes tissue in which a ball of {THICK_R:.0f} um radius fits (the vessels)'}
    hist, edges = np.histogram(th_sep, bins=np.arange(0, 62, 2.45)); M['wall_thickness_um']['histogram_thin'] = {'bin_edges_um': [round(float(x), 2) for x in edges], 'share': [round(float(x), 4) for x in hist / hist.sum()]}
    P('wall thickness', M['wall_thickness_um']['thin_walls_only'])
    del mid, core

    # 4. air-space compartments ------------------------------------------------------------------------------------------
    V2 = 2 * VOX
    air2 = air.reshape(N // 2, 2, N // 2, 2, N // 2, 2).all((1, 3, 5))
    D2 = cached(f'{cache}/D2.npy', lambda: ndi.distance_transform_edt(air2).astype(np.float32) * V2)

    def watershed(hh):
        Ds = ndi.gaussian_filter(D2, 1.0)
        rec = morphology.reconstruction(Ds - hh, Ds, method='dilation')
        mk, n = ndi.label(morphology.local_maxima(rec) & air2, structure=np.ones((3, 3, 3)))
        return segmentation.watershed(-Ds, mk, mask=air2).astype(np.int32)

    def describe(ws):
        n = int(ws.max()); pairs = {}
        for ax in range(3):
            a = np.moveaxis(ws, ax, 0)[:-1].ravel(); b = np.moveaxis(ws, ax, 0)[1:].ravel(); m = (a != b) & (a > 0) & (b > 0)
            lo = np.minimum(a[m], b[m]).astype(np.int64); hi = np.maximum(a[m], b[m]).astype(np.int64)
            u, c = np.unique(lo * 100000 + hi, return_counts=True)
            for k, cc in zip(u, c): pairs[(int(k // 100000), int(k % 100000))] = pairs.get((int(k // 100000), int(k % 100000)), 0) + int(cc)
        # voxel faces between two labels overcount a tilted plane; 1.5 is the mean ratio for a randomly oriented plane
        mouths = {k: c * V2 ** 2 / 1.5 for k, c in pairs.items() if c * V2 ** 2 / 1.5 >= MOUTH_MIN}
        idx = np.arange(1, n + 1)
        vol = np.bincount(ws.ravel(), minlength=n + 1)[1:] * V2 ** 3
        rmax = ndi.maximum(D2, ws, index=idx); com = np.array(ndi.center_of_mass(ws > 0, ws, index=idx)) * 2 + 0.5
        border = np.zeros(n + 1, bool)
        for fc in (ws[0], ws[-1], ws[:, 0], ws[:, -1], ws[:, :, 0], ws[:, :, -1]): border[np.unique(fc)] = True
        nb = {i: [] for i in idx}
        for (a, b), ar in mouths.items(): nb[a].append((b, ar)); nb[b].append((a, ar))
        return dict(n=n, vol=vol, insc=2 * rmax, eqd=(6 * vol / np.pi) ** (1 / 3), com=com, border=border[1:], nb=nb, mouths=mouths)

    comp = {}
    for hh in (5.0, H_UM, 20.0):
        ws_h = cached(f'{cache}/ws_h{int(hh)}.npy', lambda: watershed(hh)); d = describe(ws_h)
        inner = ~d['border']; md = np.sqrt(4 * np.array(list(d['mouths'].values())) / np.pi)
        comp[hh] = {'compartments': d['n'], 'per_mm3': round(d['n'] / (Vtot / 1e9), 1), 'not_cut_by_cube': int(inner.sum()),
                    'inscribed_diameter_um_all': pct(d['insc']), 'inscribed_diameter_um_not_cut': pct(d['insc'][inner]),
                    'volume_equivalent_diameter_um_not_cut': pct(d['eqd'][inner]),
                    'mouths': len(md), 'mouth_equivalent_diameter_um': pct(md),
                    'mouths_per_compartment': pct([len(d['nb'][i]) for i in d['nb']])}
        P('h', hh, comp[hh]['compartments'], 'compartments; inscribed d (not cut)', comp[hh]['inscribed_diameter_um_not_cut'])
        if hh == H_UM: ws, G = ws_h, d
    M['air_space_compartments'] = {'rule': f'watershed of the air space on its wall-distance map (4.9 um grid, smoothed 4.9 um), seeded at maxima at least H um high; contacts of at least {MOUTH_MIN:.0f} um2 are mouths',
                                   'H_12um_used': comp[H_UM], 'H_5um': comp[5.0], 'H_20um': comp[20.0]}
    hist, edges = np.histogram(G['insc'], bins=np.arange(0, 560, 40)); M['air_space_compartments']['H_12um_used']['inscribed_diameter_histogram'] = {'bin_edges_um': edges.tolist(), 'count': hist.tolist()}

    # the duct: most mouths among compartments not cut by the cube
    deg = np.array([len(G['nb'][i]) for i in range(1, G['n'] + 1)]); cand = np.where(~G['border'], deg, -1); duct = int(np.argmax(cand)) + 1
    dm = np.argwhere(ws == duct) * 2.0 + 1.0                              # full-resolution voxel coordinates
    c0 = dm.mean(0); u, sv, vt = np.linalg.svd(dm - c0, full_matrices=False); proj = (dm - c0) @ vt[0]
    length = float(np.percentile(proj, 99.5) - np.percentile(proj, 0.5)) * VOX
    # width along the axis: equivalent diameter of each cross-section (slabs of 4.9 um along the principal axis)
    slab = np.round(proj / 2).astype(int); cnt = np.bincount(slab - slab.min()); cs = cnt * V2 ** 3 / V2; cs = cs[cs > 0]
    xs_d = np.sqrt(4 * cs / np.pi)
    nbrs = sorted(G['nb'][duct], key=lambda t: -t[1])
    lo = np.clip(np.round(c0).astype(int) + np.array(SHIFT) - SUB // 2, 0, N - SUB); hi = lo + SUB
    P('duct', duct, 'mouths', len(nbrs), 'centre', c0.round(), 'sub-cube', lo, hi)
    wsF = lambda i: np.repeat(np.repeat(np.repeat(ws[lo[0] // 2:(hi[0] + 1) // 2 + 1, lo[1] // 2:(hi[1] + 1) // 2 + 1, lo[2] // 2:(hi[2] + 1) // 2 + 1] == i, 2, 0), 2, 1), 2, 2)[lo[0] % 2:lo[0] % 2 + SUB, lo[1] % 2:lo[1] % 2 + SUB, lo[2] % 2:lo[2] % 2 + SUB]
    M['duct'] = {'compartment': duct, 'rule': 'the compartment with the most mouths among those not cut by the 1.25 mm cube',
                 'mouths': len(nbrs), 'inscribed_diameter_um': round(float(G['insc'][duct - 1]), 0), 'volume_mm3': round(float(G['vol'][duct - 1]) / 1e9, 4),
                 'volume_equivalent_diameter_um': round(float(G['eqd'][duct - 1]), 0), 'length_um_along_long_axis': round(length, 0),
                 'cross_section_equivalent_diameter_um': pct(xs_d, (10, 50, 90)),
                 'long_axis_data_xyz': [round(float(x), 2) for x in vt[0]], 'share_inside_meshed_cube': round(float(wsF(duct).sum() * VOX ** 3 / G['vol'][duct - 1]), 2)}
    alve = []
    for b, ar in nbrs:
        inside = float(wsF(b).sum() * VOX ** 3 / G['vol'][b - 1])
        md = float(np.sqrt(4 * ar / np.pi)); ratio = md / min(float(G['insc'][b - 1]), float(G['insc'][duct - 1]))
        alve.append({'compartment': int(b), 'kind': 'channel going on (wide mouth)' if ratio >= WIDE else 'side chamber (narrow mouth)', 'mouth_over_inscribed_diameter': round(ratio, 2),
                     'mouth_area_um2': round(ar), 'mouth_equivalent_diameter_um': round(md, 0),
                     'inscribed_diameter_um': round(float(G['insc'][b - 1]), 0), 'volume_equivalent_diameter_um': round(float(G['eqd'][b - 1]), 0),
                     'mouths_in_all': len(G['nb'][b]), 'cut_by_1.25mm_cube': bool(G['border'][b - 1]), 'share_inside_meshed_cube': round(inside, 2)})
    M['spaces_opening_into_duct'] = alve
    seeds = np.array([np.unravel_index(np.argmax(np.where(ws == i, D2, -1)), ws.shape) for i in range(1, G['n'] + 1)]) * 2 + 1
    ins = np.all((seeds >= lo) & (seeds < hi), 1)
    M['compartments_with_centre_in_meshed_cube'] = {'count': int(ins.sum()), 'per_mm3': round(float(ins.sum() / (SUB * VOX / 1000) ** 3), 1), 'inscribed_diameter_um': [round(float(x)) for x in np.sort(G['insc'][ins])]}
    wfine = np.load(f'{cache}/ws_h5.npy'); gf = describe(wfine); ids, cnt = np.unique(wfine[ws == duct], return_counts=True)
    ch = [int(i) for i, c in zip(ids, cnt) if i > 0 and c > 0.5 * (wfine == i).sum()]
    M['duct']['chambers_at_H_5um'] = {'count': len(ch), 'inscribed_diameter_um': [round(float(gf['insc'][i - 1])) for i in ch],
                                     'openings_between_them_equivalent_diameter_um': [round(float(np.sqrt(4 * a / np.pi))) for (p, q), a in gf['mouths'].items() if p in ch and q in ch]}
    del wfine
    P('duct', M['duct']); [P('  opens into', a) for a in alve]

    # 5. meshes: the half of the cube with scene Z < 0 (data x above the middle) ----------------------------------------
    M['meshed_cube'] = {'lo_voxels_in_fetched_cube': lo.tolist(), 'lo_voxels_in_dataset': (lo + np.array(LO)).tolist(), 'voxels': SUB, 'edge_um': round(SUB * VOX, 1),
                        'kept_half': 'scene Z < 0, which is data x from voxel %d of the fetched cube' % (lo[0] + SUB // 2)}
    pad = 2; org = np.array([pad + SUB / 2 - 0.5] * 3); half = SUB // 2
    airS = air[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]
    M['meshed_cube']['air_fraction'] = round(float(airS.mean()), 4); M['meshed_cube']['air_fraction_kept_half'] = round(float(airS[half:].mean()), 4)
    fs = f[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]
    # the wall surface inside the whole meshed cube and inside the kept half, its faces excluded (full resolution)
    sa = [float(measure.mesh_surface_area(*measure.marching_cubes(fs[a:], T, spacing=(VOX,) * 3)[:2])) for a in (0, half)]
    M['meshed_cube']['wall_surface_mm2'] = round(sa[0] / 1e6, 2); M['meshed_cube']['wall_surface_mm2_kept_half'] = round(sa[1] / 1e6, 2)
    M['meshed_cube']['outer_surface_mm2_of_the_cube'] = round(6 * (SUB * VOX) ** 2 / 1e6, 2)
    fcut = np.pad(fs, pad, constant_values=air_mode); fcut[:pad + half, :, :] = air_mode      # scene +z is data -x: that half is removed
    parts, table = {}, {}
    v, fc, full, area = mesh_of(fcut, T, org, TRIS['walls_cut'], min_faces=1000, pre=30, post=3)
    del fcut
    v = to_scene(v); E = SUB * VOX / 2
    # the flat faces: all three corners near the cut plane (Z = 0) or one face of the cube; those corners are set onto the plane
    planes = [(2, 0.0), (2, -E), (0, -E), (0, E), (1, -E), (1, E)]; flat = np.zeros(len(fc), bool)
    for ax, c in planes:
        near = np.abs(v[:, ax] - c) < FLAT; on = near[fc].all(1); flat |= on
        idx = np.unique(fc[on]); v[idx, ax] = c
    def sub(faces):
        used = np.unique(faces); remap = np.full(len(v), -1); remap[used] = np.arange(len(used)); return v[used].copy(), remap[faces].astype(np.uint32)
    parts['walls_cut'] = sub(fc[~flat]); parts['walls_cut_faces'] = sub(fc[flat])
    fa = lambda vv, ff: float(np.linalg.norm(np.cross(vv[ff[:, 1]] - vv[ff[:, 0]], vv[ff[:, 2]] - vv[ff[:, 0]]), axis=1).sum() / 2)
    cutp = np.abs(v[:, 2]) < 1e-6; incut = cutp[fc].all(1) & flat
    table['walls_cut'] = dict(full=full, tris=int((~flat).sum()), area_mm2=round(fa(v, fc[~flat]) / 1e6, 3), pieces_found_kept_triangles_dropped=mesh_of.pieces)
    table['walls_cut_faces'] = dict(tris=int(flat.sum()), area_mm2=round(fa(v, fc[flat]) / 1e6, 4), area_mm2_in_the_cut_plane=round(fa(v, fc[incut]) / 1e6, 4),
                                    share_of_the_cut_plane_that_is_tissue=round(fa(v, fc[incut]) / (SUB * VOX) ** 2, 3))
    keep = np.zeros((SUB, SUB, SUB), bool); keep[half:] = True

    def cast(mask, target):
        """A closed surface 2.45 um inside the labelled air space of the kept half (so it does not touch the wall surface)."""
        m = ndi.binary_erosion(np.pad(mask & airS & keep, pad), iterations=1)
        g = ndi.gaussian_filter(m.astype(np.float32), 1.5)
        return mesh_of(g, 0.5, org, target, min_faces=2000, post=2)
    kept = lambda i: float((wsF(i) & keep).sum() * VOX ** 3)
    v, fc, full, area = cast(wsF(duct), TRIS['airspace_duct'])
    parts['airspace_duct'] = (to_scene(v), fc); table['airspace_duct'] = dict(full=full, tris=len(fc), volume_mm3_shown=round(kept(duct) / 1e9, 4), share_of_the_compartment_shown=round(kept(duct) / float(G['vol'][duct - 1]), 2))
    for a in alve: a['share_in_kept_half'] = round(kept(a['compartment']) / float(G['vol'][a['compartment'] - 1]), 2)
    sub_vox = [(a, int((wsF(a['compartment']) & keep).sum())) for a in alve]
    tot = sum(nv ** (2 / 3) for a, nv in sub_vox if nv > 20000)
    for node, wide in (('airspace_duct_next', True), ('airspace_side', False)):
        vs, fcs, off, shown = [], [], 0, []
        for a, nv in sub_vox:
            if nv <= 20000 or (a['mouth_over_inscribed_diameter'] >= WIDE) != wide: continue     # under 0.0003 mm3 of it lies in the kept half
            v, fc, full, area = cast(wsF(a['compartment']), max(400, int(TRIS['airspace_neighbours'] * nv ** (2 / 3) / tot)))
            vs.append(v); fcs.append(fc + off); off += len(v); shown.append(a['compartment'])
        if vs:
            parts[node] = (to_scene(np.concatenate(vs)), np.concatenate(fcs).astype(np.uint32))
            table[node] = dict(tris=len(parts[node][1]), compartments=shown, mouths_to_the_duct_um=[int(a['mouth_equivalent_diameter_um']) for a in alve if a['compartment'] in shown],
                               inscribed_diameters_um=[int(a['inscribed_diameter_um']) for a in alve if a['compartment'] in shown], shares_shown=[a['share_in_kept_half'] for a in alve if a['compartment'] in shown])

    # vessels: thick tissue in long connected pieces
    thS = thick[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]; DtS = Dt[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]
    lab, n = ndi.label(thS); ves = []; vmask = np.zeros_like(thS)
    ridge = DtS >= ndi.maximum_filter(DtS, size=5) - 1e-3                  # the centre line of thick tissue
    for i in range(1, n + 1):
        pts = np.argwhere(lab == i)
        if len(pts) < 2000: continue
        c = pts.mean(0); u, sv, vt = np.linalg.svd((pts - c)[::max(1, len(pts) // 20000)], full_matrices=False); pr = (pts - c) @ vt.T
        ext = (np.percentile(pr, 99.5, 0) - np.percentile(pr, 0.5, 0)) * VOX
        rec = {'voxels': int(len(pts)), 'volume_um3': round(len(pts) * VOX ** 3), 'extent_um_principal_axes': [round(float(x)) for x in ext],
               'max_inscribed_diameter_um': round(2 * float(DtS[lab == i].max()), 1),
               'diameter_along_centre_line_um': pct(2 * DtS[(lab == i) & ridge & (DtS >= THICK_R)] - 0.5 * VOX, (10, 50, 90)),
               'centre_scene_um': [round(float(x)) for x in ((c - SUB / 2 + 0.5) * VOX)[[1, 2, 0]] * np.array([1, -1, -1])]}
        rec['vessel'] = bool(ext[0] >= 150)
        ves.append(rec)
        if rec['vessel']:
            vmask |= lab == i; rec['voxels_in_kept_half'] = int((lab[half:] == i).sum())
            rec['diameter_along_centre_line_um_kept_half'] = pct(2 * DtS[half:][(lab[half:] == i) & ridge[half:] & (DtS[half:] >= THICK_R)] - 0.5 * VOX, (10, 50, 90))
    M['thick_tissue_pieces_in_meshed_cube'] = ves
    M['vessel_rule'] = f'tissue in which a ball of {THICK_R:.0f} um radius fits (local thickness at least {2 * THICK_R:.0f} um), in a connected piece at least 150 um long'
    M['vessel_share_of_meshed_cube_volume'] = round(float(vmask.mean()), 4); M['vessel_share_of_tissue_in_meshed_cube'] = round(float(vmask.sum() / (~airS).sum()), 3)
    for r in ves: P('  thick piece', r)
    if vmask.any():
        g = ndi.gaussian_filter(np.pad(ndi.binary_dilation(vmask, iterations=1) & keep, pad).astype(np.float32), 1.2)
        v, fc, full, area = mesh_of(g, 0.5, org, TRIS['vessel'], min_faces=2000, post=2)
        parts['vessel'] = (to_scene(v), fc); table['vessel'] = dict(full=full, tris=len(fc))
    M['meshes'] = table; M['triangles_total'] = int(sum(len(fc) for _, fc in parts.values()))
    M['axes'] = 'scene X = data y, scene Y = -data z, scene Z = -data x; micrometres; origin at the centre of the 0.75 mm cube'
    from common import save
    save(os.path.join(out, 'micro-lungblock.glb'), parts)
    json.dump(M, open(os.path.join(out, 'measurements.json'), 'w'), indent=1)
    np.savez_compressed(os.path.join(cache, 'parts.npz'), **{k + '_v': v for k, (v, fc) in parts.items()}, **{k + '_f': fc for k, (v, fc) in parts.items()})
    P('done', table)


if __name__ == '__main__':
    W = sys.argv[1] if len(sys.argv) > 1 else '.'
    main(os.path.join(W, 'dl', 'n5'), os.path.join(W, 'cache'), W)
