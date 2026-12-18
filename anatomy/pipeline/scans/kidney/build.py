"""micro-cortexkidney.glb: a block of real human kidney cortex (renal corpuscles, tubule lumens, one artery), in micrometres.

SOURCES.json beside this file holds the same account as data: URLs, licence sentences, citations, what was done, doubts.
measurements.json holds every number the scene (web/src/micro/cortexkidney.ts) quotes.

    sh fetch.sh <work dir>             the downloads (about 1.1 GB of image blocks, 3 MB of site text), into <work dir>/dl
    python3 -I build.py <work dir>     micro-cortexkidney.glb and measurements.json into <work dir> (intermediates in <work dir>/cache)
    python3 -I preview.py <work dir>   preview.png: renderings of the nodes, to look at
    then copy micro-cortexkidney.glb to web/public/assets/

Needs numpy, scipy, scikit-image, fast_simplification and numcodecs (MIT; decodes the blosc blocks); matplotlib for the
preview. About 25 minutes from an empty cache, in several runs of this same command (each run does one heavy stage and
says "run again", so that no single process holds two large volumes). Every process is capped at 3 GB of address space
by lowmem.py; the measured peaks are in measurements.json (the largest stage, the last, 2.4 GB).

THE DATA
  Human Organ Atlas (HiP-CT: hierarchical phase-contrast tomography at the ESRF; https://human-organ-atlas.esrf.fr),
  data set "Zoom at 1.29um in the left kidney from the body donor LADAF-2020-27" (1.29um_central-column, sample
  LADAF-2020-27_kidney-left, beamline BM05, 74 keV, version 1, issued 2021; https://doi.org/10.15151/ESRF-DC-572174012).
  Licence: CC BY 4.0, stated by the atlas for all its data: "The data are made available under the Creative Commons
  Attribution CC BY 4.0 license. This means the datasets are accessible by all for re-use as long as the DOI is cited
  when the data is used." (help page of the atlas, and the download dialog of every data set). THE DOI'S OWN RECORD AT
  DATACITE HAS AN EMPTY RIGHTS FIELD (it is a 2021 record; the atlas's records of 2025-26 carry "cc-by-4.0"): identity,
  title, creators and year are confirmed there, the licence only on the atlas's site. The same is true of the lung
  scan of the same donor used for the scene 'lungblock'.
  Cite the data set by its DOI and Walsh et al. 2021, Nature Methods (https://doi.org/10.1038/s41592-021-01317-x); the
  site also asks for the atlas paper (https://doi.org/10.1126/sciadv.adz2240).
  Public bucket, no login: gs://ucl-hip-ct-35a68e99feaae8932b1d44da0358940b/LADAF-2020-27/kidney-left/1.29um_central-column_bm05
  (N5, uint16, 3847 x 3847 x 11010 voxels of 1.29 um, 128-voxel blocks, 5 pyramid levels): a column 5 mm across and
  14 mm long from the renal sinus out through the cortex to the capsule of the kidney.
  The donor: a woman of 94 (LADAF-2020-27, 140 cm, 45 kg). The record lists "Right sylvian and right cerebellar stroke,
  Cognitive disorders of vascular origin, Depressive syndrome, Rhythmic and hypertensive heart disease (AF),
  Micro-crystalline arthritis (gout), Right lung pneumopathy (3 years before death), Left cataract, Left temporal
  squamous cell carcinoma." No kidney disease and no cause of death are recorded; high blood pressure and great age
  both scar glomeruli. Preparation (recorded): "formalin fixed, progressive transfer to ethanol 70%. Vacuum degassing at
  each transfer to new ethanol bath, mounted with agar crushed gel at 70% ethanol". There are no labels: every structure
  is found by the rules below.
  Read: level s2 (5.16 um), voxels x, y 224..736, z 1984..2496 (a cube of 2.64 mm) for finding spheres; level s1
  (2.58 um), voxels x, y 576..1344, z 4096..4864 (a cube of 1.98 mm, in the middle of the field) for everything else.
  The cube lies in the cortex, its top face at least about 0.3 mm under the capsule (judged by eye on the 10 um level).
  THE BLOCK that is shown and in which things are counted is that s1 cube less 150 um on every side: 652 voxels,
  1.68 mm, 4.76 cubic mm.

WHAT SEPARATES AND WHAT DOES NOT
  A renal corpuscle against the tubules round it: by its round outline (the thin bright line of the capsule, mostly
  with a dark gap, the urinary space, just inside it). Tuft against urinary space: by grey level, where the space is
  wider than about two voxels. The capillaries, cells and mesangium of the tuft: no. Tubule lumen against tubule wall:
  by grey level (lumens are dark). The outer outline of a tubule, and proximal against distal tubule: no. Arteries
  with a thick bright wall: yes; arterioles, the afferent and efferent arteriole of a corpuscle, veins and capillaries: no.

WHAT IS DONE (nothing is modelled by hand)
  0. Grey levels 24,300..27,100 are mapped to 0..255; the slow drift across the field is taken out (minus the image's
     own blur over about 0.3 mm, plus 128); a blur of one voxel.
  1. Finding spheres (hough.py, on s2): every voxel among the fifth with the strongest gradient votes for the points
     10 to 26 voxels (52 to 134 um) away along its gradient, both ways. Peaks of the votes relative to their
     surroundings (over 2.6 times) are candidates: 234 in the block.
  2. Outlining (glom.py, on s1): from the candidate's centre along 1,500 rays, the capsule is where the grey level rises
     outwards; a smooth surface (a polynomial of degree 4 in the direction) is fitted to those edges with outliers
     dropped. Inside it, "tuft" is what is brighter than half way between the bright half of the inside and the dark
     level of the scan (its 5th percentile), opened by one voxel, largest piece; the rest inside is "urinary space".
     If the outline is small (under 140 um) and solid, one more look is taken further out, and kept only if the edge
     there is stronger than the first (it was an inner feature of a larger corpuscle).
  3. Sorting by rule: CORPUSCLE if the outline is at least 140 um across (sphere of equal volume), its longest radius at
     most 2.2 times its shortest, at least 0.6 of the rays support it and at least 0.35 of the inside is tuft. SMALL
     SOLID BODY if under 140 um, at least 0.9 tuft and bright in the middle. Everything else (tubules cut across,
     vessels, tissue) is dropped.
  4. LOOKED AT: every candidate that passed rule 3 was looked at in three sections through its centre (audit.py makes
     the sheets) by the maker of this pipeline, an AI model, not a pathologist. Of 43 rule-corpuscles in the block 12
     were dropped: 7 that are tubules or tissue, and 5 doubtful ones, one of which is a real corpuscle whose outline
     came out far too large. Of 9 small solid bodies 1 was dropped (the middle of a larger corpuscle). They are the
     list REJECT below. So the rule alone is right about three times in four, and the numbers rest on that look.
     Probable corpuscles that failed the rule were also seen (at least three) and are NOT added: the count is a lower
     bound. In about one kept corpuscle in seven the outline looks too small in one of the sections.
  5. The artery: bright wall = blurred grey level over 185 on the 5.16 um grid, opened by 10 um, pieces of at least
     3,000 voxels; lumen = what that wall encloses in sections (holes filled slice by slice along the three axes) and is
     dark, pieces of at least 1,500 voxels; only wall that touches such a lumen is kept.
  6. Tubule lumens: grey level under 100 (5.16 um grid), opened by one voxel, less the corpuscles and the artery.
  7. Following lumens (track.py of the testis pipeline, on s1 in a cube of 0.83 mm in the lower front of the block, before the cut): steps
     of 2.58 um along the axis, the cross-section taken at each step; clean steps give the lumen's width.
  8. Meshes. Scene axes: X = data x, Y = data z (towards the surface of the kidney), Z = -data y (a rotation, no
     mirroring); micrometres; origin at the centre of the block.
     tufts            the tuft of every corpuscle whose centre lies in the block: its mask on the 2.58 um grid, blurred
                      (sigma one voxel), marching cubes at 0.5, 4 passes of Taubin smoothing, thinned.
     capsules         the fitted capsule surface of the same corpuscles, as triangles between 400 of the ray directions,
                      WITH THE PART TOWARDS THE VIEWER LEFT OUT (directions with data y under -0.1), so each is an open
                      cup with its tuft in it. A surface without thickness.
     solid_bodies     the fitted surfaces of the small solid bodies, closed.
     artery_lumen     the lumen, blurred, marching cubes, smoothed, thinned. artery_wall: the bright wall, only where
                      data y is greater than the lumen's centre (the half away from the viewer), so the lumen shows.
     tubule_lumens    the lumens in the lower third of the back half of the block; the field is set to zero outside
                      that region before meshing, so the surface is closed at the cut. lumen_cut_faces: its triangles
                      that lie flat in a cut plane or a face of the block. A cut, not anatomy.
     lumen_a, _b, _c  three followed lumens, whole as far as the tracking cube goes.
"""
import sys, os, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', '..', 'molecules'))
import lowmem
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import ConvexHull
from skimage import measure
from skimage.morphology import ball
import fast_simplification
import n5, slab, hough, glom, track

DS = 'LADAF-2020-27/kidney-left/1.29um_central-column_bm05'
LO2 = np.array([224, 224, 1984]); N2 = 512
LO1 = np.array([576, 576, 4096]); N1 = 768
MARGIN = 58; V1 = 2.58; V2 = 5.16
GLO, GHI = 24300, 27100
DARK_T = 100                     # grey level under which a voxel is lumen
TRK = (np.array([224, 64, 58]), 320)      # the cube (s1 voxels of the s1 cube) in which lumens are followed
# candidates that passed the rule but are not corpuscles (or, the last, not a small solid body), by the look of step 4:
# the point (s1 voxels of the s1 cube) from which each was outlined
REJECT = [[304, 380, 212], [68, 468, 420], [352, 532, 380], [112, 416, 132], [280, 576, 132], [416, 368, 448], [80, 684, 232],
          [84, 688, 544], [496, 696, 408], [76, 536, 176], [164, 676, 240], [108, 460, 368], [128, 544, 420]]
TRIS = dict(tuft=1100, capsule_dirs=400, solid_dirs=200, lumens=46000, artery_lumen=3000, artery_wall=7000, followed=3500)
t0 = time.time()
def P(*a): print('[%5.0fs %5.0f MB]' % (time.time() - t0, lowmem.peak_mb()), *a, flush=True)


def raw(W, level, lo, n):
    a = n5.read(DS, level, lo, lo + n, os.path.join(W, 'dl', 'n5'), threads=4); u = np.empty(a.shape, np.uint8)
    for i in range(0, a.shape[0], 64): u[i:i + 64] = (np.clip((a[i:i + 64].astype(np.float32) - GLO) / (GHI - GLO), 0, 1) * 255)
    return u


def flat(u, sigma, down, bgsigma):
    """Lightly blurred (sigma voxels), with the slow drift across the field taken out (minus its own blur over about 0.3 mm, plus 128)."""
    low = ndi.gaussian_filter(u[::down, ::down, ::down].astype(np.float32), bgsigma); out = np.empty(u.shape, np.uint8); st = 16; pad = int(4 * sigma) + 1
    yz = np.meshgrid(np.arange(u.shape[1], dtype=np.float32) / down, np.arange(u.shape[2], dtype=np.float32) / down, indexing='ij')
    for i in range(0, u.shape[0], st):
        n = min(st, u.shape[0] - i); bg = np.stack([ndi.map_coordinates(low, [np.full_like(yz[0], (i + k) / down), yz[0], yz[1]], order=1, mode='nearest') for k in range(n)])
        a = max(0, i - pad); out[i:i + n] = np.clip(ndi.gaussian_filter(u[a:i + n + pad].astype(np.float32), sigma)[i - a:i - a + n] - bg + 128, 0, 255)
    return out


def taubin(v, f, it, lam=0.5, mu=-0.53):
    from scipy.sparse import coo_matrix
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    A = coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), shape=(len(v), len(v))).tocsr(); A.data[:] = 1
    d = np.asarray(A.sum(1)).ravel(); d[d == 0] = 1; v = v.astype(np.float32).copy()
    for _ in range(it):
        v += lam * (A @ v / d[:, None] - v); v += mu * (A @ v / d[:, None] - v)
    return v


def mesh_of(field, origin, vox, target, min_faces=0, pre=0, post=0):
    """Marching cubes of `field` at 0.5, in micrometres relative to `origin` (voxels of the field), facing outward, welded,
    small pieces dropped, smoothed lightly, thinned to `target` triangles, smoothed again."""
    v, f, _, _ = measure.marching_cubes(field, 0.5)
    v = (v - np.asarray(origin, np.float32)) * vox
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
    if len(f) > target: v, f = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(target))
    if post: v = taubin(v, f, post)
    return v.astype(np.float32), f.astype(np.uint32), full


def to_scene(v):
    """Data (x, y, z) -> scene (X, Y, Z) = (x, z, -y): a rotation, so triangles keep their facing."""
    return np.ascontiguousarray(v[:, [0, 2, 1]] * np.array([1, 1, -1], np.float32))


def join(ms):
    vs, fs, o = [], [], 0
    for v, f in ms: vs.append(v); fs.append(f + o); o += len(v)
    return np.concatenate(vs).astype(np.float32), np.concatenate(fs).astype(np.uint32)


def pct(a, q=(5, 25, 50, 75, 95)): return {('p%d' % k): round(float(np.percentile(a, k)), 1) for k in q}


def star(c, R, ndirs, keep=None):
    """The fitted surface R(direction) round c (s1 voxels) as triangles between ndirs directions, in micrometres from
    the block's centre; `keep`: a test on the directions, triangles with a corner that fails are left out."""
    d = glom.sphere(ndirs); _, j = glom.TREE.query(d, 7); r = R[j].mean(1); tri = ConvexHull(d).simplices
    n = np.cross(d[tri[:, 1]] - d[tri[:, 0]], d[tri[:, 2]] - d[tri[:, 0]]); flip = np.einsum('ij,ij->i', n, d[tri[:, 0]]) < 0; tri[flip] = tri[flip][:, ::-1]
    v = (c[None, :] + d * r[:, None] - (N1 / 2 - 0.5)) * V1
    if keep is not None:
        tri = tri[keep(d)[tri].all(1)]; used = np.unique(tri); remap = np.full(len(v), -1); remap[used] = np.arange(len(used)); v = v[used]; tri = remap[tri]
    return v.astype(np.float32), tri.astype(np.uint32)


def main(W):
    C = os.path.join(W, 'cache'); os.makedirs(C, exist_ok=True); pc = lambda n: os.path.join(C, n)
    # ---- the volumes, one heavy stage in each run
    if not os.path.exists(pc('u1.npy')): np.save(pc('u1.npy'), raw(W, 1, LO1, N1)); P('level s1 read; run again'); return
    if not os.path.exists(pc('g1.npy')): np.save(pc('g1.npy'), flat(np.load(pc('u1.npy'), mmap_mode='r'), 1.0, 8, 15)); P('s1 flattened; run again'); return
    if not os.path.exists(pc('votes.npy')):
        u2 = raw(W, 2, LO2, N2); up, dn, thr = hough.votes(flat(u2, 1.5, 4, 15).astype(np.float32), [10, 12, 14, 16, 18, 20, 22, 24, 26]); np.save(pc('votes.npy'), up + dn); P('votes cast; run again'); return
    g1 = np.load(pc('g1.npy'), mmap_mode='r'); dark = float(np.percentile(np.array(g1[::4, ::4, ::4]), 5)); h = 76

    def outline(p, rlo):
        lo = np.maximum(0, np.floor(p).astype(int) - h); hi = np.minimum(N1, np.floor(p).astype(int) + h + 1); crop = np.array(g1[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]], np.float32)
        c, Rc, info = glom.capsule(crop, p - lo, rlo, 62, 72)
        ins = glom.inside(crop.shape, c, Rc, 1.0); vals = crop[ins]; T = float(np.median(vals[vals >= np.median(vals)])); t = 0.5 * (T + dark)
        tm = ndi.binary_opening(ins & (crop >= t)); lab, nl = ndi.label(tm)
        if nl: tm = lab == 1 + np.argmax(np.bincount(lab.ravel())[1:])
        return dict(c=c, lo=lo, Rc=Rc, info=info, ins=ins, tm=tm, crop=crop, D=float(2 * np.mean(Rc ** 3) ** (1 / 3) * V1))

    # ---- candidates and their outlines
    if not os.path.exists(pc('cands2.json')):
        A = ndi.gaussian_filter(np.load(pc('votes.npy')), 1.0); Bg = ndi.gaussian_filter(A, 8.0); R = A / (Bg + 0.2 * np.median(Bg))
        mx = (R == ndi.maximum_filter(R, 9)) & (R > 2.6); pts = np.argwhere(mx); v = R[mx]; o = np.argsort(-v); pts = pts[o] * 2.0; v = v[o]; del A, Bg, R
        p1 = (pts + LO2) * 2.0 + 0.5 - LO1; inn = np.all((p1 >= MARGIN - 8) & (p1 < N1 - MARGIN + 8), 1); p1 = p1[inn]; v = v[inn]
        res, surf, tiles = [], [], []
        for n, (p, val) in enumerate(zip(p1, v)):
            o1 = outline(p, 12); second = False
            if o1['tm'].sum() >= 0.85 * o1['ins'].sum() and o1['D'] < 140:
                o2 = outline(p, max(24.0, 1.25 * float(o1['Rc'].mean())))
                if o2['info']['edge'] >= max(4.0, o1['info']['edge']) and o2['D'] >= 140: o1 = o2; second = True
            Rc, c, crop, ins, tm = o1['Rc'], o1['c'], o1['crop'], o1['ins'], o1['tm']
            res.append(dict(n=n, start=[int(x) for x in p], score=float(val), second=second, c=(c + o1['lo']).tolist(), support=o1['info']['support'], edge=o1['info']['edge'], D=o1['D'], ratio=float(Rc.max() / Rc.min()),
                            inside=int(ins.sum()), tuft=int(tm.sum()), core=float(np.median(crop[glom.inside(crop.shape, c, Rc * 0.4)]))))
            surf.append(Rc.astype(np.float32)); ci = np.rint(c).astype(int); tl = []
            for ax in range(3):                       # three sections through the centre, with the outline (yellow) and the tuft (cyan): for the look of step 4
                k = int(np.clip(ci[ax], 0, crop.shape[ax] - 1)); s = np.take(crop, k, axis=ax); im = np.zeros((2 * h + 1, 2 * h + 1, 3), np.uint8); im[:s.shape[0], :s.shape[1]] = np.clip(s, 0, 255)[..., None]
                for m, col in ((ins, (255, 255, 0)), (tm, (0, 255, 255))):
                    m2 = np.take(m, k, axis=ax); e = ndi.binary_dilation(m2) ^ m2; im[:s.shape[0], :s.shape[1]][e] = col
                tl.append(im)
            tiles.append(np.hstack(tl))
            if n % 20 == 0: P('outlined', n, 'of', len(p1))
        np.save(pc('surf2.npy'), np.array(surf)); np.save(pc('tiles2.npy'), np.array(tiles)); json.dump(res, open(pc('cands2.json'), 'w')); P('candidates outlined; run again'); return
    res = json.load(open(pc('cands2.json'))); surf = np.load(pc('surf2.npy'))

    # ---- sorting
    def cls(r):
        tf = r['tuft'] / max(1, r['inside']); c = np.array(r['c'])
        if np.any(c < MARGIN) or np.any(c >= N1 - MARGIN): return 'outside'
        if r['D'] >= 140 and r['ratio'] <= 2.2 and tf >= 0.35 and r['support'] >= 0.6: k = 'G'
        elif r['D'] < 140 and tf >= 0.9 and r['core'] >= 145: k = 'S'
        else: return 'other'
        return k + ('x' if r['start'] in REJECT else '')
    for r in res: r['cls'] = cls(r)
    cnt = {k: sum(r['cls'] == k for r in res) for k in ('G', 'Gx', 'S', 'Sx', 'other', 'outside')}; P('classes', cnt)
    G = [r for r in res if r['cls'] == 'G']; S = [r for r in res if r['cls'] == 'S']
    side = (N1 - 2 * MARGIN) * V1; vol = (side / 1000) ** 3
    M = {'data_set': DS, 'doi': '10.15151/ESRF-DC-572174012', 'voxel_um': {'data_set': 1.29, 'outlines_and_tracks': V1, 'spheres_lumens_artery': V2},
         'block': {'edge_um': round(side, 1), 'volume_mm3': round(vol, 3), 'lo_voxels_of_the_data_set': [int(2 * (a + MARGIN)) for a in LO1], 'voxels_of_the_data_set': int(2 * (N1 - 2 * MARGIN))},
         'candidates': {'in_or_near_the_block': len(res), **cnt, 'note': 'G corpuscle, S small solid body; x = passed the rule, dropped after being looked at'}}

    # ---- the corpuscles: outline again (the masks were not kept), measure, mesh
    org1 = np.array([N1 / 2 - 0.5] * 3); tuft_m, cap_m, rows = [], [], []
    g2shape = (N1 // 2,) * 3; corp2 = np.zeros(g2shape, bool)

    def stamp(c, Rc, grow):
        lo = np.maximum(0, np.floor(c / 2 - Rc.max() / 2 - 3).astype(int)); hi = np.minimum(N1 // 2, np.ceil(c / 2 + Rc.max() / 2 + 3).astype(int))
        corp2[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]] |= glom.inside(tuple(hi - lo), (c - 0.5) / 2 - lo, Rc / 2, -grow)
    for r in G:
        o = outline((np.array(r['start']) + 0.5), 12) if not r['second'] else None
        if o is None:
            o1 = outline((np.array(r['start']) + 0.5), 12); o = outline((np.array(r['start']) + 0.5), max(24.0, 1.25 * float(o1['Rc'].mean())))
        Rc, c, tm = o['Rc'], o['c'] + o['lo'], o['tm']; full = glom.inside(o['crop'].shape, o['c'], Rc, 0.0)
        vin = float(full.sum()) * V1 ** 3; vt = float(tm.sum()) * V1 ** 3; d = lambda x: (6 * x / np.pi) ** (1 / 3)
        ev = np.sqrt(np.linalg.eigvalsh(np.cov((glom.DIRS * Rc[:, None]).T)) * 3) * 2 * V1          # axes of the ellipsoid with the same second moments as the surface points
        rows.append(dict(start=r['start'], centre_um=[round(float(x), 1) for x in to_scene(((c - org1) * V1)[None, :].astype(np.float32))[0]], capsule_d_um=round(d(vin), 1), tuft_d_um=round(d(vt), 1), capsule_volume_um3=round(vin), tuft_volume_um3=round(vt),
                         space_share=round(1 - vt / vin, 3), space_width_um=round((d(vin) - d(vt)) / 2, 1), axes_um=[round(float(x)) for x in ev], support=round(r['support'], 2), second_look=r['second']))
        fld = ndi.gaussian_filter(np.pad(tm, 3).astype(np.float32), 1.0); v, f, _ = mesh_of(fld, org1 - o['lo'] + 3, V1, TRIS['tuft'], min_faces=40, pre=4, post=1); tuft_m.append((to_scene(v), f))
        v, f = star(c, Rc, TRIS['capsule_dirs'], keep=lambda dd: dd[:, 1] >= -0.1); cap_m.append((to_scene(v), f)); stamp(c, Rc, 1.5)
    solid_m, srows = [], []
    for r in S:
        k = [q['n'] for q in res].index(r['n']); Rc = surf[k]; c = np.array(r['c']); v, f = star(c, Rc, TRIS['solid_dirs']); solid_m.append((to_scene(v), f)); stamp(c, Rc, 1.5)
        srows.append(dict(start=r['start'], centre_um=[round(float(x), 1) for x in to_scene(((c - org1) * V1)[None, :].astype(np.float32))[0]], d_um=round(r['D'], 1)))
    P('corpuscles meshed', len(G), 'solid', len(S))
    cd = np.array([x['capsule_d_um'] for x in rows]); td = np.array([x['tuft_d_um'] for x in rows]); tv = np.array([x['tuft_volume_um3'] for x in rows]); cv = np.array([x['capsule_volume_um3'] for x in rows]); sw = np.array([x['space_width_um'] for x in rows])
    cen = np.array([x['centre_um'] for x in rows + srows]); dm = np.linalg.norm(cen[:, None] - cen[None], axis=2); np.fill_diagonal(dm, 1e9); nn = dm.min(1)
    nG, nS = len(G), len(S)
    M['corpuscles'] = {'count': nG, 'per_mm3': round(nG / vol, 2), 'per_mm3_poisson_sd': round(np.sqrt(nG) / vol, 2), 'capsule_diameter_um': {**pct(cd), 'mean': round(float(cd.mean()), 1), 'sd': round(float(cd.std()), 1), 'min': float(cd.min()), 'max': float(cd.max())},
                       'tuft_diameter_um': {**pct(td), 'mean': round(float(td.mean()), 1)}, 'tuft_volume_1e6_um3': {**pct(tv / 1e6), 'mean': round(float(tv.mean() / 1e6), 2)}, 'capsule_volume_1e6_um3': {**pct(cv / 1e6), 'mean': round(float(cv.mean() / 1e6), 2)},
                       'space_share_of_corpuscle': pct(np.array([x['space_share'] for x in rows])), 'space_width_um_if_spread_evenly': pct(sw), 'with_space_share_over_0.3': int(sum(x['space_share'] > 0.3 for x in rows)),
                       'share_of_block_volume': round(float(cv.sum() / 1e9 / vol), 4), 'tuft_share_of_block_volume': round(float(tv.sum() / 1e9 / vol), 4), 'list': rows}
    M['small_solid_bodies'] = {'count': nS, 'per_mm3': round(nS / vol, 2), 'diameter_um': pct(np.array([x['d_um'] for x in srows])) if srows else None, 'share_of_all_round_bodies': round(nS / max(1, nS + nG), 2), 'list': srows}
    M['spacing'] = {'nearest_neighbour_um_all_round_bodies': pct(nn), 'mean_um': round(float(nn.mean()), 1), 'expected_for_random_points_um': round(float(0.554 * ((nG + nS) / (vol * 1e9)) ** (-1 / 3)), 1)}
    M['implied'] = {'cortex_cm3_that_would_hold_860000_at_this_density': round(860000 / (nG / vol) / 1000, 1), 'cortex_cm3_that_would_hold_1000000_at_this_density': round(1e6 / (nG / vol) / 1000, 1),
                    'corpuscles_in_100_cm3_of_cortex_like_this': int(round(nG / vol * 1e5, -3))}

    # ---- the 5.16 um grid: artery and tubule lumens
    g2 = np.empty(g2shape, np.uint8)
    for i in range(g2shape[0]): g2[i] = np.array(g1[2 * i:2 * i + 2], np.float32).reshape(2, g2shape[1], 2, g2shape[2], 2).mean((0, 2, 4))
    s = ndi.gaussian_filter(g2.astype(np.float32), 1.5); w = ndi.binary_opening(s > 185, ball(2)); lab, n = ndi.label(w); w = np.isin(lab, np.nonzero(np.bincount(lab.ravel()) >= 3000)[0][1:])
    wc = ndi.binary_closing(np.pad(w, 4), ball(3))[4:-4, 4:-4, 4:-4]; fill = np.zeros_like(w)
    for ax in range(3):
        for k in range(w.shape[ax]):
            sl = [slice(None)] * 3; sl[ax] = k; fill[tuple(sl)] |= ndi.binary_fill_holes(wc[tuple(sl)])
    L = ndi.binary_opening(fill & ~w & (s < 110)); lab, n = ndi.label(L); lum = np.isin(lab, np.nonzero(np.bincount(lab.ravel()) >= 1500)[0][1:]); del fill, wc, L
    lab, n = ndi.label(w); touch = np.unique(lab[ndi.binary_dilation(lum, ball(3)) & w]); wall = np.isin(lab, touch[touch > 0]); del lab, s
    b0, b1 = MARGIN // 2, (N1 - MARGIN) // 2; blk = np.zeros(g2shape, bool); blk[b0:b1, b0:b1, b0:b1] = True; org2 = np.array([N1 / 4 - 0.5] * 3); E = side / 2
    lumb = lum & blk; idx = np.argwhere(lumb); parts, table = {}, {}
    if len(idx):
        ctr = idx.mean(0); u_, s_, vt_ = np.linalg.svd(idx - ctr, full_matrices=False); t = (idx - ctr) @ vt_[0]; length = float(t.max() - t.min()) * V2; vl = float(lumb.sum()) * V2 ** 3; vw = float((wall & blk).sum()) * V2 ** 3
        dl = np.sqrt(4 * vl / (np.pi * length)); do = np.sqrt(4 * (vl + vw) / (np.pi * length)); bl, bh = idx.min(0), idx.max(0) + 1; ball_d = float(ndi.distance_transform_edt(np.pad(lumb[bl[0]:bh[0], bl[1]:bh[1], bl[2]:bh[2]], 1)).max() * 2 * V2)
        M['artery'] = {'lumen_volume_1e6_um3': round(vl / 1e6, 2), 'length_in_block_um': round(length), 'lumen_d_um_from_volume_and_length': round(float(dl)), 'widest_ball_in_lumen_um': round(ball_d), 'outer_d_um_of_bright_wall': round(float(do)),
                       'bright_wall_thickness_um': round(float((do - dl) / 2)), 'pieces': int(ndi.label(lumb)[1]), 'note': 'the bright wall is the outer coat; a grey layer between it and the lumen (seen in the sections) is counted in neither'}
        fld = ndi.gaussian_filter(lumb.astype(np.float32), 1.0); v, f, full = mesh_of(np.pad(fld, 2), org2 + 2, V2, TRIS['artery_lumen'], min_faces=60, pre=8, post=2); parts['artery_lumen'] = (to_scene(v), f)
        back = np.zeros(g2shape, bool); back[:, int(round(ctr[1])):, :] = True
        fld = ndi.gaussian_filter((wall & blk).astype(np.float32), 1.0); fld[~back] = 0; v, f, full = mesh_of(np.pad(fld, 2), org2 + 2, V2, TRIS['artery_wall'], min_faces=150, pre=8, post=2); parts['artery_wall'] = (to_scene(v), f)
    tl = ndi.binary_opening(g2 < DARK_T) & ~corp2 & ~ndi.binary_dilation(lum | wall, ball(2))
    M['tubule_lumens'] = {'share_of_block_volume': round(float(tl[blk].mean()), 4), 'threshold_grey': DARK_T}
    zc = b0 + int(round(0.33 * (b1 - b0))); yc = N1 // 4; reg = np.zeros(g2shape, bool); reg[b0:b1, yc:b1, b0:zc] = True
    fld = ndi.gaussian_filter(tl.astype(np.float32), 0.8); fld[~reg] = 0; v, f, full = mesh_of(np.pad(fld, 2), org2 + 2, V2, TRIS['lumens'], min_faces=120, pre=6, post=1); v = to_scene(v)
    Y0 = (zc - 0.5 - org2[2]) * V2; planes = [(2, 0.0), (2, -E), (0, -E), (0, E), (1, -E), (1, float(Y0))]; flatm = np.zeros(len(f), bool)
    for ax, cc in planes:
        near = np.abs(v[:, ax] - cc) < 6.0; on = near[f].all(1); flatm |= on; v[np.unique(f[on]), ax] = cc
    def sub(v, faces):
        used = np.unique(faces); remap = np.full(len(v), -1); remap[used] = np.arange(len(used)); return v[used].copy(), remap[faces].astype(np.uint32)
    parts['tubule_lumens'] = sub(v, f[~flatm]); parts['lumen_cut_faces'] = sub(v, f[flatm])
    M['tubule_lumens'].update(shown_below_scene_Y_um=round(float(Y0), 1), share_of_the_shown_region=round(float(tl[reg].mean()), 4), share_of_the_cut_plane=round(float(tl[b0:b1, yc, b0:zc].mean()), 3))
    del g2, fld; P('artery and lumens meshed')

    # ---- following lumens on the 2.58 um grid
    lo, n = TRK; sub1 = np.array(g1[lo[0]:lo[0] + n, lo[1]:lo[1] + n, lo[2]:lo[2] + n]); m = ndi.binary_opening(sub1 < DARK_T); del sub1
    cz = np.kron(corp2[lo[0] // 2:(lo[0] + n) // 2, lo[1] // 2:(lo[1] + n) // 2, lo[2] // 2:(lo[2] + n) // 2], np.ones((2, 2, 2), bool)); m &= ~cz
    az = np.kron((lum | wall)[lo[0] // 2:(lo[0] + n) // 2, lo[1] // 2:(lo[1] + n) // 2, lo[2] // 2:(lo[2] + n) // 2], np.ones((2, 2, 2), bool)); m &= ~az
    D = slab.edt(m, 30); tracks, owned = track.run(m, D, 3.0, max_tracks=800, min_steps=12, log=P)
    ar = np.concatenate([t['area'][t['clean']] for t in tracks]); wmin = np.concatenate([t['wmin'][t['clean']] for t in tracks]); wmaj = np.concatenate([t['wmaj'][t['clean']] for t in tracks])
    deq = 2 * np.sqrt(ar / np.pi) * V1; ln = [len(t['area']) * V1 for t in tracks]
    M['followed_lumens'] = {'cube_edge_um': round(n * V1, 1), 'cube_volume_mm3': round((n * V1 / 1000) ** 3, 3), 'tracks': len(tracks), 'length_followed_mm': round(sum(ln) / 1000, 1), 'clean_cross_sections': int(len(ar)),
                            'lumen_d_um_circle_of_equal_area': pct(deq), 'short_width_um': pct(wmin * V1), 'long_width_um': pct(wmaj * V1), 'lumen_share_of_cube': round(float(m.mean()), 4),
                            'widest_ball_um_p50_p95_of_lumen_voxels_at_centre_lines': None, 'tracks_of_at_least_500_um': int(sum(x >= 500 for x in ln))}
    cand = sorted([t for t in tracks if t['clean'].mean() >= 0.75 and np.linalg.norm(t['centres'][0] - t['centres'][-1]) * V1 > 150], key=lambda t: -len(t['area']))[:3]
    sel = []
    for name, t in zip(('lumen_a', 'lumen_b', 'lumen_c'), cand):
        fld = ndi.gaussian_filter((owned == t['id']).astype(np.float32), 1.0); v, f, full = mesh_of(np.pad(fld, 2), org1 - lo + 2, V1, TRIS['followed'], min_faces=100, pre=8, post=2); parts[name] = (to_scene(v), f)
        d = 2 * np.sqrt(t['area'][t['clean']] / np.pi) * V1
        sel.append(dict(name=name, length_um=round(len(t['area']) * V1), d_um_median=round(float(np.median(d)), 1), end_to_end_um=round(float(np.linalg.norm(t['centres'][0] - t['centres'][-1]) * V1)), clean_share=round(float(t['clean'].mean()), 2), ends=list(t['ends'])))
    M['followed_lumens']['shown'] = sel; del M['followed_lumens']['widest_ball_um_p50_p95_of_lumen_voxels_at_centre_lines']
    P('lumens followed', len(tracks), sel)

    parts['tufts'] = join(tuft_m); parts['capsules'] = join(cap_m)
    if solid_m: parts['solid_bodies'] = join(solid_m)
    M['meshes'] = {k: {'triangles': int(len(f)), 'vertices': int(len(v))} for k, (v, f) in parts.items()}; M['triangles_total'] = int(sum(len(f) for _, f in parts.values()))
    M['axes'] = 'scene X = data x, scene Y = data z (towards the capsule of the kidney), scene Z = -data y (a rotation, no mirroring); micrometres; origin at the centre of the 1.68 mm block'
    M['peak_memory_mb_of_this_run'] = round(lowmem.peak_mb())
    from common import save
    save(os.path.join(W, 'micro-cortexkidney.glb'), parts)
    json.dump(M, open(os.path.join(W, 'measurements.json'), 'w'), indent=1)
    np.savez_compressed(pc('parts.npz'), **{k + '_v': v for k, (v, f) in parts.items()}, **{k + '_f': f for k, (v, f) in parts.items()})
    P('done', M['meshes'], 'triangles', M['triangles_total'])


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '.')
