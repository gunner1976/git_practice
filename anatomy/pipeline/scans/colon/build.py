"""micro-crypts.glb: a block of real human colon wall (mucosa with its crypts, the smooth sheet under them, submucosa with
its larger vessels, the first of the muscle coat), in micrometres.

SOURCES.json beside this file holds the same account as data: URLs, licence sentences, citations, what was done, doubts.
measurements.json holds every number the scene (web/src/micro/crypts.ts) quotes.

    sh fetch.sh <work dir>             the downloads (1.24 GB of image blocks, 3 MB of site text and papers), into <work dir>/dl
    python3 -I build.py <work dir>     micro-crypts.glb, measurements.json, check_*.png into <work dir> (intermediates in <work dir>/cache)
    python3 -I preview.py <work dir>   preview.png, preview_top.png: renderings of the nodes, to look at
    then copy micro-crypts.glb to web/public/assets/

Needs numpy, scipy, scikit-image, fast_simplification and numcodecs (MIT; decodes the blosc blocks); Pillow for the
check images, matplotlib for the preview. About 80 s from an empty cache (once the blocks are on disk). Every process
is capped at 3 GB of address space by lowmem.py; the measured peak of this script is 1.96 GB from an empty cache
(1.58 GB when the block is cached), of the preview 0.59 GB.

THE DATA
  Human Organ Atlas (HiP-CT: hierarchical phase-contrast tomography at the ESRF; https://human-organ-atlas.esrf.fr),
  data set "Zoom (VOI-07) at 1.444um of the colon of donor LADAF-2021-17, scanned at ESRF on beamline BM05."
  (1.444um_VOI-07, sample LADAF-2021-17_colon, 72 keV, version 1, issued 2025; https://doi.org/10.15151/ESRF-DC-2222689464).
  Licence: the DOI's own record (DataCite, https://api.datacite.org/dois/10.15151/ESRF-DC-2222689464) carries
  rights "Creative Commons Attribution 4.0 International", rightsUri https://creativecommons.org/licenses/by/4.0/legalcode,
  rightsIdentifier "cc-by-4.0", and the atlas's help page says: "The data are made available under the Creative
  Commons Attribution CC BY 4.0 license. This means the datasets are accessible by all for re-use as long as the DOI is
  cited when the data is used." Cite the data set by its DOI and Walsh et al. 2021, Nature Methods
  (https://doi.org/10.1038/s41592-021-01317-x); the site also asks for the atlas paper, Walsh, Brunet, Stansby et al.
  2026, Science Advances 12(11) (https://doi.org/10.1126/sciadv.adz2240).
  Public bucket, no login: gs://ucl-hip-ct-35a68e99feaae8932b1d44da0358940b/LADAF-2021-17/colon/1.444um_VOI-07_bm05
  (N5, uint16, 3820 x 3820 x 4450 voxels of 1.444 um, 128-voxel blocks, 5 pyramid levels): a cylinder 5.5 mm across
  and 6.4 mm long through the wall of the colon, from the serosa to the folded mucosa.
  The donor: a man of 63 (LADAF-2021-17, 178 cm, 60 kg); the record says "Died from pancreatic cancer | stomach
  hypertrophy noticed during autopsy, stomach liquid into the lungs". The record names the organ only as "colon": which
  part of the colon is not said. The record of this scan gives no preparation beyond "scan temperature: room
  temperature"; other organs of the same donor in the atlas (brain, heart, kidney, spleen) are recorded as "formalin
  fixed, progressive transfer to ethanol 70%. Vacuum degassing at each transfer to new ethanol bath, mounted with agar
  crushed gel at 70% ethanol", which is the method of Walsh et al. 2021; that the colon was prepared the same way is
  assumed, not recorded. There are no labels: every structure is found by the rules below.
  The other 1.444 um colon data set of the survey (VOI-01, https://doi.org/10.15151/ESRF-DC-2222688450, an OME-Zarr)
  was looked at on its 23 um level: it lies in the fat and vessels outside the wall and holds no mucosa; not used.
  Only level s1 (voxels of 2.888 um) is read, and only a cube of 991 x 588 x 1025 voxels round the block.

THE SPECIMEN, AS IT LOOKS
  The colon is collapsed and its mucosa thrown into folds that touch; the lumen is a slit of fluid with loose debris.
  The surface of the mucosa is ragged and pieces of tissue lie loose on it and in the fluid: the surface epithelium
  is probably partly lost (a body donor, fixed after death). Each crypt is a dark, even tube inside a thin bright ring;
  many hold a bright crescent or plug. Whether the dark tube is the lumen alone or the lumen with what is left of the
  lining cannot be told: no cell and no lumen-within-a-lining can be made out. The block was placed by eye where the
  crypts stand in a regular array over a clear run of layers.

WHAT SEPARATES AND WHAT DOES NOT
  Fluid of the lumen against tissue: yes (dark and without texture). Crypts: yes, as dark tubes (a band-pass), most
  but not all of them; on a level through the mucosa nearly every one is found as a dark disc (checked by eye on
  check_midlevel.png). Mouths of the crypts on the surface: only as scattered pits; the regular array is seen on a
  level inside the mucosa, not on the ragged surface. Submucosa against mucosa: by texture (coarse bright collagen).
  A thin smooth sheet between the crypts and the coarse collagen: yes, by texture, under 89 % of the block; it lies
  where the muscularis mucosae must lie, but no muscle cell is resolved, so the name rests on position and smoothness.
  Larger submucosal vessels: as smooth pieces holding a dark lumen (lumen and wall together; partial). Muscle coat:
  the smooth tissue at the bottom, a coarse boundary. Goblet cells, absorptive cells, stem cells, lamina propria
  cells, capillaries, nerve plexuses, lymphoid follicles: no.

WHAT IS DONE (nothing is modelled by hand)
  1. The block. The cube of s1 voxels is mapped to 0..255 (grey window 25,500..30,600) and resampled (trilinear) into
     a turned block of 416 x 940 x 416 voxels of 2.888 um (1.20 x 2.71 x 1.20 mm) whose Y axis is the normal of the
     mucosa (the plane fitted to its two faces in a first pass), pointing to the lumen: scene X, Y, Z = EX, UP, EZ of
     this file, a rotation of the data axes, no mirroring. Origin of the file: the centre of the block. Micrometres.
  2. Texture = sqrt(G3((a - G1(a))^2)) on that grid; block and texture are then binned by 2 to the 5.776 um grid on
     which every mask and mesh is made.
  3. Fluid = texture < 11.5 and smoothed value < 100, opened (23 um), the part joined to the top of the block.
     The surface of the mucosa in a column = the lowest fluid in it (columns with none, 5.5 %, take the nearest
     column's level); for measuring it is smoothed (median over 87 um, then G2); for drawing it is the median over
     29 um, held to at most 35 um above the smoothed level (so loose tissue lying on the surface is cut off, pits
     are kept). The drawn surface is therefore a height map: it has no overhangs.
  4. Layers, as maps of levels over (X, Z), each made regular by medians (see smooth_map):
     top of the coarse collagen = where the texture smoothed along the layers (G(6, 2, 6)) steps up most, 150 um
     below against 150 um above, between 150 and 900 um under the surface;
     the smooth sheet = the level of least texture (G(4, 1.5, 4)) from 12 to 260 um above the collagen; the sheet
     itself is what has texture < 16.5 within 40 um of that level, in pieces of at least 2,000 voxels;
     top of the muscle = where the texture (G(10, 4, 10)) steps down most in the lowest 900 um, if what lies
     under it is smooth (< 20.5); otherwise the column has no muscle.
  5. Crypts = band-passed block (G3 - G6, in 5.776 um voxels) below -2, above the sheet and not above the surface,
     kept where it lies in runs of at least 52 um along Y (drops the dark channels that lie flat under the crypts),
     opened, pieces of at least 300 voxels and 120 um long. The width of these tubes follows from the rule (median
     51 um); the dark core measured on the 2.888 um block is 38 um to the half-rise of its rim.
  6. Counting: on three levels of the mucosa (35, 50, 65 % of the way from the sheet to the surface, smoothed), a
     slab 29 um thick is sampled, filtered (G6 - G3, in the level) and its maxima at least 35 um apart and above 2
     grey levels are the crypt centres; those within 46 um of the block's sides are not counted. Area = the area of
     the level smoothed over 92 um (its tilt included). The centres were looked at over the sampled level
     (check_midlevel.png): nearly every dark disc carries one and few lie between discs; no person corrected them.
  7. Vessels = texture (G1.5) < 15 inside the submucosa, opened, pieces of at least 2,500 voxels that hold at least
     150 voxels (and 4 %) of dark even lumen; dilated by one voxel. 14 of 20 smooth pieces pass; the others (among
     them a patch 0.3 mm across with no lumen, which could be a lymphoid aggregate, a ganglion or only finer
     connective tissue) are left in the submucosa.
  8. Meshes (marching cubes at 0.5 of each mask blurred by 0.7 or 1 voxel and padded, so each is closed; welded;
     small pieces dropped; 6 passes of Taubin smoothing; thinned with fast_simplification; 2 more passes).
     THE CUT is made in the masks: the mucosa and the submucosa are kept only in the half with Z < 0.
     mucosa     tissue from the sheet's level up to the drawn surface, in the half with Z < 0, with the crypt tubes
                and the sheet taken out: its cut face shows the crypts as holes, its top the surface with its pits.
     crypts     the crypt tubes whose centre of mass lies in the half with Z > 0, whole: 64 pieces holding 61 of the
                crypt centres of the middle level (some pieces are two crypts joined, some are parts of one).
     band       the smooth sheet, whole block.
     submucosa  from the sheet's level down to the muscle or the bottom of the block, in the half with Z < 0, with
                the sheet and the vessels taken out. Its top and bottom are the smoothed maps of step 4.
     vessels    whole block.
     muscle     under the map of step 4, whole block; reached under 46 % of the block, and not passed through.
"""
import sys, os, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, '..', '..', 'molecules'))      # common.save, the GLB writer
import lowmem                    # caps the address space of this process at 3 GB: a mistake raises MemoryError
import numpy as np
from scipy import ndimage as ndi
from skimage import measure
from skimage.feature import peak_local_max
import fast_simplification
import n5

DS = 'LADAF-2021-17/colon/1.444um_VOI-07_bm05'
VOX1 = 2.888                       # um, level s1
VOX2 = 5.776                       # um, the grid of the masks and meshes (s1 binned by 2)
WIN = (25500., 30600.)             # grey window mapped to 0..255
N_IN = np.array([-0.666, 0.183, -0.723]); N_IN /= np.linalg.norm(N_IN)  # from the lumen into the wall (data x, y, z): the normal of the plane fitted to the mucosa of a first pass
UP = -N_IN                                                             # scene Y: towards the lumen
EX = np.cross(np.array([0., 1., 0.]), UP); EX /= np.linalg.norm(EX)    # scene X
EZ = np.cross(EX, UP)                                                  # scene Z (X x Y = Z: a rotation, no mirroring)
SURF = np.array([1110., 664., 1440.])                                  # a point of the mucosal surface, s1 voxels
NX, NY, NZ = 416, 940, 416                                             # the block, s1 voxels: 1.20 x 2.71 x 1.20 mm
TOP = 110                                                              # s1 voxels of the block that lie above SURF
_c = np.array([SURF + EX * a * NX / 2 + EZ * c * NZ / 2 + UP * b for a in (-1, 1) for c in (-1, 1) for b in (TOP, TOP - NY)])
LO = tuple(int(v) for v in np.floor(_c.min(0)) - 3); HI = tuple(int(v) for v in np.ceil(_c.max(0)) + 3)      # the cube of s1 voxels that is read
T_FLUID_SD, T_FLUID_M = 11.5, 100.0     # fluid: texture below, smoothed value below
T_SUB = 22.0                            # coarse collagen: layer-smoothed texture above
T_MUSC = 20.5                           # muscle at the bottom: layer-smoothed texture (wider smoothing) below
T_BAND = 16.5                           # the thin smooth sheet over the collagen: texture (G(4, 1.5, 4)) below
T_BP = -2.0                             # crypt: band-passed value (G3 - G6 on the 5.776 um grid) below
T_VES = 15.0                            # vessel (lumen and smooth wall) inside the submucosa: texture below
t0 = time.time()
def P(*a): print('[%5.0fs %5.0f MB]' % (time.time() - t0, lowmem.peak_mb()), *a, flush=True)


def cached(path, fn):
    if not os.path.exists(path): np.save(path, fn())
    return np.load(path)


def read_block(n5dir):
    """The cube of level s1, in pieces along z, as uint8; then resampled (trilinear) into the turned block [X, Y, Z]."""
    u = np.empty([h - l for l, h in zip(LO, HI)], np.uint8)
    for z in range(LO[2], HI[2], 128):
        z1 = min(HI[2], z + 128)
        a = n5.read(DS, 1, (LO[0], LO[1], z), (HI[0], HI[1], z1), n5dir)
        for i in range(0, a.shape[0], 64): u[i:i + 64, :, z - LO[2]:z1 - LO[2]] = np.clip((a[i:i + 64].astype(np.float32) - WIN[0]) / (WIN[1] - WIN[0]) * 255, 0, 255)
        del a
    P('cube read', u.shape)
    out = np.zeros((NX, NY, NZ), np.uint8)
    jj, kk = np.meshgrid(np.arange(NY, dtype=np.float32), np.arange(NZ, dtype=np.float32), indexing='ij')
    org = (SURF - np.array(LO))[:, None, None]
    for i in range(NX):
        p = org + EX[:, None, None] * (i - NX / 2) + UP[:, None, None] * (jj - (NY - TOP)) + EZ[:, None, None] * (kk - NZ / 2)
        out[i] = np.clip(ndi.map_coordinates(u, p, order=1, mode='constant', cval=0), 0, 255)
    P('cube', LO, HI, 'corner distances from the axis of the field (s1 voxels, radius 955):', [round(float(np.hypot(x - 955, y - 955))) for x in (LO[0], HI[0]) for y in (LO[1], HI[1])])
    P('block resampled; share outside the cube that was read:', float((out == 0).mean()))
    return out


def texture(u):
    """sqrt(G3((a - G1(a))^2)) on the 2.888 um grid, slab by slab, stored as uint8(4 x value)."""
    sd = np.empty(u.shape, np.uint8); H = 16
    for i in range(0, u.shape[0], 64):
        lo, hi = max(0, i - H), min(u.shape[0], i + 64 + H); a = u[lo:hi].astype(np.float32)
        s = np.sqrt(ndi.gaussian_filter((a - ndi.gaussian_filter(a, 1.0)) ** 2, 3.0)); sd[i:i + 64] = np.clip(s[i - lo:i - lo + 64] * 4, 0, 255)
    return sd


def bin2(u):
    n = [s // 2 for s in u.shape]; d = np.zeros(n, np.float32)
    for i in range(n[0]): d[i] = u[2 * i:2 * i + 2].astype(np.float32).reshape(2, n[1], 2, n[2], 2).mean((0, 2, 4))
    return d


def pct(a, q=(5, 25, 50, 75, 95)):
    a = np.asarray(a, np.float64); a = a[np.isfinite(a)]
    return dict(n=int(a.size), mean=round(float(a.mean()), 1), **{'p%d' % k: round(float(v), 1) for k, v in zip(q, np.percentile(a, q))}) if a.size else dict(n=0)


def smooth_map(h, med, sig, tame=0):
    """A map of levels made regular: (if `tame`) a level more than `tame` voxels from the median of its 350 um
    neighbourhood takes that median; then a median filter and a Gaussian."""
    h = h.astype(np.float32)
    if tame:
        big = ndi.median_filter(h, size=61, mode='nearest'); h = np.where(np.abs(h - big) > tame, big, h)
    return ndi.gaussian_filter(ndi.median_filter(h.astype(np.float32), size=med, mode='nearest'), sig, mode='nearest')


def taubin(v, f, it, lam=0.5, mu=-0.53):
    """Light smoothing that does not shrink the surface (Taubin)."""
    from scipy.sparse import coo_matrix
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    A = coo_matrix((np.ones(len(e), np.float32), (e[:, 0], e[:, 1])), shape=(len(v), len(v))).tocsr(); A.data[:] = 1
    d = np.asarray(A.sum(1)).ravel(); d[d == 0] = 1; v = v.astype(np.float32).copy()
    for _ in range(it):
        v += lam * (A @ v / d[:, None] - v); v += mu * (A @ v / d[:, None] - v)
    return v


def mesh_of(mask, target, min_faces=0, pre=6, post=2, blur=0.7):
    """Marching cubes (level 0.5) of a mask of the 5.776 um grid, blurred a little and padded with zeros so that the
    surface is closed; micrometres about the centre of the block; outward facing; welded; small pieces dropped;
    Taubin-smoothed; thinned to `target` triangles; smoothed again."""
    fld = np.pad(mask.astype(np.float32), 2); fld = ndi.gaussian_filter(fld, blur) if blur else fld
    fld[:2] = 0; fld[-2:] = 0; fld[:, :2] = 0; fld[:, -2:] = 0; fld[:, :, :2] = 0; fld[:, :, -2:] = 0
    v, f, _, _ = measure.marching_cubes(fld, 0.5)
    v = (v - 2 + 0.5 - np.array(mask.shape, np.float32) / 2) * VOX2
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


def area(v, f): return float(np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1).sum() / 2)


def main(work):
    n5dir = os.path.join(work, 'dl', 'n5'); cache = os.path.join(work, 'cache'); os.makedirs(cache, exist_ok=True)
    M = {}
    # ---- 1. the block ----
    if not os.path.exists(cache + '/block.npy'): np.save(cache + '/block.npy', read_block(n5dir))
    u = np.load(cache + '/block.npy', mmap_mode='r')
    if not os.path.exists(cache + '/sd.npy'): np.save(cache + '/sd.npy', texture(u))
    b = cached(cache + '/b2.npy', lambda: bin2(u).astype(np.float16)).astype(np.float32)
    sd = cached(cache + '/sd2.npy', lambda: (bin2(np.load(cache + '/sd.npy', mmap_mode='r')) / 4).astype(np.float16)).astype(np.float32)
    nx, ny, nz = b.shape; P('binned block', b.shape)
    jj = np.arange(ny, dtype=np.float32)[None, :, None]
    m = ndi.gaussian_filter(b, 1.0)
    # ---- 2. the fluid of the lumen ----
    F = (sd < T_FLUID_SD) & (m < T_FLUID_M)
    L = ndi.binary_opening(F, iterations=4); lab, n = ndi.label(L); top = np.unique(lab[:, -1, :]); top = top[top > 0]
    L = ndi.binary_dilation(np.isin(lab, top), iterations=4) & F; del lab
    has = L.any(1); h_surf_raw = np.where(has, L.argmax(1), 0).astype(np.float32)
    idx = ndi.distance_transform_edt(~has, return_distances=False, return_indices=True); h_surf_raw = h_surf_raw[tuple(idx)]   # columns with no fluid above take the level of the nearest column that has
    h_surf = smooth_map(h_surf_raw, 15, 2.0)                                   # the surface that is measured from
    h_cap = np.minimum(ndi.median_filter(h_surf_raw, size=5, mode='nearest'), h_surf + 6)      # the surface that is drawn: pits are kept, nothing stands more than 35 um above the smoothed level
    M['columns_without_lumen_above'] = float((~has).mean())
    P('lumen: share of the block', round(float(L.mean()), 4), 'columns with no fluid above', M['columns_without_lumen_above'])
    # ---- 3. coarse collagen (submucosa) and the muscle, from the texture smoothed along the layers ----
    Ta = ndi.gaussian_filter(sd, (6, 2, 6))
    del F
    # the top of the coarse collagen: in each column the level where the texture steps up most, comparing the mean of
    # (Ta - T_SUB) in the 150 um below with the 150 um above, searched from 150 to 900 um under the surface
    w = int(round(150 / VOX2)); cs1 = np.cumsum(np.pad(Ta - T_SUB, ((0, 0), (1, 0), (0, 0))), 1)       # cs1[:, j] = sum of rows < j
    step = np.full(Ta.shape, -1e9, np.float32)
    step[:, w:ny - w] = (2 * cs1[:, w:ny - w] - cs1[:, 0:ny - 2 * w] - cs1[:, 2 * w:ny]) / w             # below minus above, at boundary j
    step[(jj > h_surf[:, None, :] - 150 / VOX2) | (jj < h_surf[:, None, :] - 900 / VOX2)] = -1e9
    h_sub = smooth_map(step.argmax(1), 25, 2.0, tame=12); del step, cs1
    # the top of the muscle: the level, in the lowest 900 um of the block, where the texture steps down most (150 um
    # above against 150 um below); no muscle in a column whose lowest 150 um is not smooth
    cs1 = np.cumsum(np.pad(ndi.gaussian_filter(sd, (10, 4, 10)) - T_MUSC, ((0, 0), (1, 0), (0, 0))), 1); step = np.full(Ta.shape, -1e9, np.float32)
    step[:, w:ny - w] = -(2 * cs1[:, w:ny - w] - cs1[:, 0:ny - 2 * w] - cs1[:, 2 * w:ny]) / w
    step[:, int(900 / VOX2):] = -1e9
    h_m = step.argmax(1).astype(np.float32); bottom = (cs1[:, w] / w) < 0; h_m[~bottom] = 0
    below = np.take_along_axis(cs1, np.clip(h_m, 1, ny).astype(int)[:, None, :], 1)[:, 0] / np.maximum(h_m, 1) < 0      # the mean under the boundary is smooth
    h_m[~below] = 0
    h_musc = np.minimum(smooth_map(h_m, 35, 5.0, tame=20), h_sub - 10); del step, cs1
    # ---- 3b. the thin smooth sheet between the crypts and the coarse collagen (where the muscularis mucosae lies) ----
    # in each column, the level of least texture from 12 to 260 um above the collagen and at least 100 um under the
    # surface; the map of those levels is smoothed (median over 120 um); the sheet is what is smooth within 40 um of it
    Tb = ndi.gaussian_filter(sd, (4, 1.5, 4)); win = (jj >= h_sub[:, None, :] + 2) & (jj <= np.minimum(h_sub + 45, h_surf - 17)[:, None, :])
    h_mm = smooth_map(np.where(win, Tb, 1e9).argmin(1), 21, 3.0, tame=10)
    B = (Tb < T_BAND) & (np.abs(jj - h_mm[:, None, :]) <= 7) & (jj < h_surf[:, None, :] - 12)
    B = ndi.binary_opening(B, iterations=1); labb, nb = ndi.label(B); szb = np.bincount(labb.ravel()); szb[0] = 0; B = (szb >= 2000)[labb]; del labb, win
    h_base = h_mm + 4          # the crypts are looked for above this
    P('band: share of columns', round(float(B.any(1).mean()), 3))
    # ---- 4. crypts: dark cores between the surface and the collagen ----
    bp = ndi.gaussian_filter(b, 3.0) - ndi.gaussian_filter(b, 6.0)
    C = (bp < T_BP) & (jj <= h_surf[:, None, :] + 2) & (jj > h_base[:, None, :]) & ~B
    # a crypt runs down from the surface: keep only what lies in runs of at least 52 um along the block's Y (this drops
    # the dark channels that lie flat under the crypts), then pieces of at least 300 voxels and 120 um long
    C = ndi.binary_opening(C, structure=np.ones((1, 9, 1), bool)); C = ndi.binary_opening(C, iterations=1)
    lab, n = ndi.label(C); sl = ndi.find_objects(lab); keep = np.zeros(n + 1, bool)
    for i, s in enumerate(sl, 1):
        pts = np.argwhere(lab[s] == i).astype(np.float32)
        if len(pts) < 300: continue
        c = pts.mean(0); w, vec = np.linalg.eigh(np.cov((pts - c).T)); pr = (pts - c) @ vec[:, 2]
        if float(pr.max() - pr.min() + 1) * VOX2 >= 120: keep[i] = True
    C = keep[lab]; del lab; P('crypts: pieces kept', int(keep.sum()), 'of', n)
    # ---- 5. zones ----
    Hs, Hb, Hu, Hm = (h[:, None, :] for h in (h_surf, h_mm, h_sub, h_musc))
    tissue = (jj >= Hb) & (jj < h_cap[:, None, :]) & ~L & ~B
    lab2, n2 = ndi.label(tissue); szs = np.bincount(lab2.ravel()); szs[0] = 0; tissue = lab2 == szs.argmax(); del lab2      # drops the loose debris in the lumen
    M['debris_dropped_voxels'] = int(szs.sum() - szs.max())
    band = B
    subm = (jj >= Hm) & (jj < Hb) & ~B
    musc = jj < Hm
    sds = ndi.gaussian_filter(sd, 1.5)
    V = ndi.binary_opening((sds < T_VES) & (jj >= Hm + 4) & (jj < Hb - 10) & ~B, iterations=2)
    lab3, n3 = ndi.label(V); sz3 = np.bincount(lab3.ravel()); sz3[0] = 0
    dark = np.bincount(lab3.ravel(), weights=((m < 92) & (sds < 12.5)).ravel().astype(np.float64))          # a vessel must hold some dark, even lumen
    okv = (sz3 >= 2500) & (dark >= 150) & (dark >= 0.04 * sz3); V = okv[lab3]
    ves_n = int(okv.sum()); M['smooth_pieces_in_the_submucosa'] = dict(of_2500_voxels_or_more=int((sz3 >= 2500).sum()), kept_as_vessels_for_their_dark_lumen=ves_n); del lab3
    V = ndi.binary_dilation(V, iterations=1) & subm
    P('zones done; vessels:', ves_n)
    np.savez_compressed(cache + '/maps.npz', h_cap=h_cap, h_surf=h_surf, h_mm=h_mm, h_sub=h_sub, h_musc=h_musc, h_surf_raw=h_surf_raw)
    # ---- 6. measurements ----
    def tilt(h):
        gx, gz = np.gradient(h); return np.sqrt(1 + gx ** 2 + gz ** 2)
    def tilt(h):
        gx, gz = np.gradient(h); return np.sqrt(1 + gx ** 2 + gz ** 2)
    inner = np.zeros((nx, nz), bool); inner[12:-12, 12:-12] = True
    okc = inner & has
    cosm = 1 / tilt(ndi.gaussian_filter((h_surf + h_mm) / 2, 6))
    bt = B.sum(1).astype(np.float32); hasb = bt > 0
    M['mucosa_thickness_surface_to_sheet_um'] = pct(((h_surf - h_mm) * cosm * VOX2)[okc])
    M['sheet_share_of_columns'] = round(float(hasb[inner].mean()), 3)
    M['sheet_thickness_um_where_found'] = pct((bt * cosm * VOX2)[hasb & inner])
    M['sheet_to_coarse_collagen_um'] = pct(((h_mm - h_sub) * cosm * VOX2)[okc])
    reach = h_musc > 3
    M['muscle_reached_share_of_columns'] = round(float(reach.mean()), 3)
    cs = 1 / tilt(ndi.gaussian_filter((h_sub + h_musc) / 2, 6))
    M['submucosa_thickness_um_where_the_muscle_is_reached'] = pct(((h_sub - h_musc) * cs * VOX2)[reach & inner])
    M['submucosa_thickness_um_at_least_where_it_is_not'] = pct(((h_sub) * cs * VOX2)[~reach & inner])
    M['muscle_thickness_in_the_block_um'] = pct((h_musc * VOX2)[reach & inner])
    M['surface_to_collagen_um'] = pct(((h_surf - h_sub) * cosm * VOX2)[okc])
    M['surface_to_muscle_um'] = pct(((h_surf - h_musc) * cs * VOX2)[reach & okc])
    M['surface_tilt_deg'] = pct(np.degrees(np.arccos(1 / tilt(ndi.gaussian_filter(h_surf, 4))))[okc])
    # crypts counted on three levels of the mucosa: a centre is a minimum of the band-passed block on that level; it
    # counts as a crypt if, on the 2.888 um block, it is a dark disc inside a brighter rim (radial profile in the level)
    xs, zs = np.meshgrid(np.arange(nx), np.arange(nz), indexing='ij')
    def disc(i, k, j2):
        i1, k1 = 2 * i, 2 * k
        if i1 < 31 or k1 < 31 or i1 > NX - 32 or k1 > NZ - 32 or j2 < 1 or j2 > NY - 2: return None
        pat = np.asarray(u[i1 - 30:i1 + 31, j2 - 1:j2 + 2, k1 - 30:k1 + 31], np.float32).mean(1)
        g = ndi.gaussian_filter(pat, 3); ci, ck = np.unravel_index(np.argmin(g[20:41, 20:41]), (21, 21)); ci -= 10; ck -= 10        # re-centre on the darkest spot
        r2 = np.clip(np.round(np.hypot(*np.meshgrid(np.arange(-30, 31) - ci, np.arange(-30, 31) - ck, indexing='ij'))).astype(int), 0, 31)
        prof = np.bincount(r2.ravel(), pat.ravel(), minlength=32)[:26] / np.maximum(np.bincount(r2.ravel(), minlength=32)[:26], 1)
        prof = ndi.gaussian_filter1d(prof, 1.0); c0 = prof[:3].mean(); rmax = int(np.argmax(prof[5:24])) + 5; rim = prof[rmax]
        if rim - c0 < 8: return None
        half = (c0 + rim) / 2; r = int(np.argmax(prof[:rmax + 1] >= half)); r = r - (prof[r] - half) / max(prof[r] - prof[r - 1], 1e-6) if r > 0 else 0.0
        return 2 * r * VOX1, 2 * rmax * VOX1, prof
    from scipy.spatial import cKDTree
    M['levels'] = {}
    for frac in (0.35, 0.5, 0.65):
        hm = ndi.gaussian_filter(h_mm + frac * (h_surf - h_mm), 6.0)
        img = np.mean([ndi.map_coordinates(b, [xs, hm + d, zs], order=1) for d in (-2, -1, 0, 1, 2)], 0)       # the level, 29 um thick
        samp = ndi.gaussian_filter(img, 6.0) - ndi.gaussian_filter(img, 3.0)                                       # dark discs about 40 to 70 um across stand out
        pk0 = peak_local_max(samp, min_distance=6, threshold_abs=2.0, exclude_border=False)
        incore = C[pk0[:, 0], np.clip(np.round(hm[pk0[:, 0], pk0[:, 1]]).astype(int), 0, ny - 1), pk0[:, 1]]        # inside a kept core: a tube that runs down from the surface
        res = [disc(i, k, int(round(hm[i, k] * 2))) for i, k in pk0]; isdisc = np.array([r is not None and 20 <= r[0] <= 110 for r in res], bool)
        good = np.ones(len(pk0), bool)
        n_disc = int(isdisc.sum()); n_both = int((isdisc & incore).sum()); rej = pk0[~good]
        pk = pk0[good]; res = [r for r, g in zip(res, good & isdisc) if g]
        inn = np.zeros((nx, nz), bool); inn[8:-8, 8:-8] = True; inn &= has
        ins = inn[pk[:, 0], pk[:, 1]]; insd = inn[pk0[good & isdisc][:, 0], pk0[good & isdisc][:, 1]]
        tl = tilt(ndi.gaussian_filter(hm, 16.0)); a_um2 = float((tl * inn).sum()) * VOX2 ** 2; a_flat = float(inn.sum()) * VOX2 ** 2; a_bumpy = float((tilt(hm) * inn).sum()) * VOX2 ** 2
        pos = np.stack([pk[:, 0], hm[pk[:, 0], pk[:, 1]], pk[:, 1]], 1).astype(np.float64) * VOX2
        d2, _ = cKDTree(pos).query(pos, k=2); nn = d2[:, 1][ins]
        # the densest square of 0.5 mm: where the array is regular
        cnt2 = np.zeros((nx, nz), np.float32); cnt2[pk[:, 0], pk[:, 1]] = 1; q = int(round(500 / VOX2)); box = ndi.uniform_filter(cnt2, q, mode='constant') / np.maximum(ndi.uniform_filter(tl.astype(np.float32), q, mode='constant'), 1e-6) / VOX2 ** 2 * 1e6 * 0.25
        okb = ndi.uniform_filter(inn.astype(np.float32), q, mode='constant') > 0.999
        M['levels']['%.2f' % frac] = dict(minima=int(len(pk0)), crypts=int(ins.sum()), area_mm2=round(a_um2 / 1e6, 4), per_mm2=round(ins.sum() / a_um2 * 1e6, 1), per_mm2_of_the_block_face=round(ins.sum() / a_flat * 1e6, 1), per_mm2_if_every_bump_of_the_level_counts=round(ins.sum() / a_bumpy * 1e6, 1),
                                          nearest_neighbour_um=pct(nn), diameter_um=pct([r[0] for r, g in zip(res, insd) if g]), rim_peak_diameter_um=pct([r[1] for r, g in zip(res, insd) if g]), minima_that_pass_the_disc_test=n_disc, minima_inside_a_kept_tube=int(incore.sum()), in_tube_and_disc=n_both,
                                          densest_half_mm_square_per_mm2=round(float(box[okb].max()) / 0.25, 1) if okb.any() else None,
                                          median_half_mm_square_per_mm2=round(float(np.median(box[okb])) / 0.25, 1) if okb.any() else None)
        if frac == 0.5: peaks_mid, hm_mid, res_mid, ins_mid = pk, hm, res, ins
    lv = M['levels']['0.50']; M['crypts_per_mm2'] = lv['per_mm2']
    M['crypt_mean_radial_profile_grey'] = [round(float(x), 1) for x in np.mean([r[2] for r in res_mid], 0)]
    # single crypts: components holding exactly one mid-level centre
    labc, nc = ndi.label(C); owner = labc[peaks_mid[:, 0], np.clip(np.round(hm_mid[peaks_mid[:, 0], peaks_mid[:, 1]]).astype(int), 0, ny - 1), peaks_mid[:, 1]]
    cnt = np.bincount(owner, minlength=nc + 1); singles = []; S = {}
    sl = ndi.find_objects(labc)
    for i, s in enumerate(sl, 1):
        pts = np.argwhere(labc[s] == i).astype(np.float32); c = pts.mean(0); w, vec = np.linalg.eigh(np.cov((pts - c).T)); ax = vec[:, 2] * np.sign(vec[1, 2] + 1e-9)
        pr = (pts - c) @ ax; c0 = c + np.array([s[0].start, s[1].start, s[2].start])
        ci, ck = int(np.clip(c0[0], 0, nx - 1)), int(np.clip(c0[2], 0, nz - 1))
        gx, gz = np.gradient(ndi.gaussian_filter(h_surf, 4)); nrm = np.array([-gx[ci, ck], 1, -gz[ci, ck]]); nrm /= np.linalg.norm(nrm)
        edge = (s[0].start <= 1) or (s[2].start <= 1) or (s[0].stop >= nx - 1) or (s[2].stop >= nz - 1)
        S[i] = dict(n=len(pts), length=float(pr.max() - pr.min() + 1) * VOX2, lean=float(np.degrees(np.arccos(min(1, abs(ax @ nrm))))), centroid=c0, centres=int(cnt[i]), edge=bool(edge),
                    top_gap=float(h_surf[ci, ck] - (pts[:, 1].max() + s[1].start)) * VOX2, base_depth=float(h_surf[ci, ck] - (pts[:, 1].min() + s[1].start)) * cosm[ci, ck] * VOX2, base_gap=float((pts[:, 1].min() + s[1].start) - h_mm[ci, ck]) * cosm[ci, ck] * VOX2, straight=float(np.sqrt(max(w[1], 0) / max(w[2], 1e-9))),
                    muc=float((h_surf[ci, ck] - h_mm[ci, ck]) * cosm[ci, ck] * VOX2))
    single = [i for i, q in S.items() if q['centres'] == 1 and not q['edge']]
    M['crypt_components'] = dict(all=len(S), with_one_centre_and_clear_of_the_sides=len(single), with_several_centres=int(sum(q['centres'] > 1 for q in S.values())), with_none=int(sum(q['centres'] == 0 for q in S.values())))
    M['single_crypt_core_length_um'] = pct([S[i]['length'] for i in single])
    M['single_crypt_tube_width_in_the_mesh_um'] = pct([2 * np.sqrt(S[i]['n'] * VOX2 ** 3 / (np.pi * S[i]['length'])) for i in single])
    M['single_crypt_core_length_over_mucosa_thickness'] = pct([S[i]['length'] / S[i]['muc'] * 100 for i in single])
    M['single_crypt_lean_from_the_surface_normal_deg'] = pct([S[i]['lean'] for i in single])
    M['single_crypt_base_depth_under_the_surface_um'] = pct([S[i]['base_depth'] for i in single]); M['single_crypt_base_to_sheet_um'] = pct([S[i]['base_gap'] for i in single])
    M['single_crypt_gap_between_core_top_and_surface_um'] = pct([S[i]['top_gap'] for i in single])
    muc_zone = (jj >= Hb) & (jj < Hs)
    M['crypt_cores_share_of_the_mucosa_volume'] = round(float((C & muc_zone).sum() / muc_zone.sum()), 3)
    M['volumes_mm3'] = {k: round(float(v.sum()) * VOX2 ** 3 / 1e9, 4) for k, v in (('mucosa_zone', muc_zone), ('band', band), ('submucosa', subm), ('muscle', musc), ('vessels', V), ('crypt_cores', C), ('lumen_fluid', L))}
    M['grey'] = {k: dict(value=round(float(m[v].mean()), 1), texture=round(float(sd[v].mean()), 1)) for k, v in
                 (('lumen_fluid', L), ('crypt_cores', C), ('mucosa_between_crypts', muc_zone & ~C & ~L), ('band', band), ('submucosa_without_vessels', subm & ~V), ('vessels', V), ('muscle', musc))}
    # vessels: calibre of each piece = twice the largest inscribed radius
    labv, nv = ndi.label(V)
    cal = [float(ndi.distance_transform_edt(np.pad(labv[s] == i, 1)).max()) * 2 * VOX2 for i, s in enumerate(ndi.find_objects(labv), 1)]; del labv
    M['vessels'] = dict(pieces=int(nv), widest_um=[round(float(x), 0) for x in sorted(cal, reverse=True)[:8]])
    P('measured')
    # ---- 7. sections to look at ----
    try:
        from PIL import Image
        f = lambda a: np.flipud(a.T)
        def paint(z):
            g = np.clip(b[:, :, z], 0, 255); rgb = np.stack([g, g, g], -1)
            for msk, col in ((L[:, :, z], (60, 90, 200)), (C[:, :, z], (230, 200, 40)), (V[:, :, z], (220, 60, 60)), (B[:, :, z], (60, 220, 60))):
                rgb[msk] = rgb[msk] * 0.5 + np.array(col) * 0.5
            for h, col in ((h_surf, (0, 255, 255)), (h_sub, (255, 0, 255)), (h_musc, (255, 128, 0))):
                yy = np.clip(np.round(h[:, z]).astype(int), 0, ny - 1); rgb[np.arange(nx), yy] = col
            return np.flipud(np.transpose(rgb, (1, 0, 2))).astype(np.uint8)
        Image.fromarray(np.concatenate([paint(z) for z in (20, 62, 104, 146, 188)], 1)).resize((nx * 10, ny * 2), Image.LANCZOS).save(work + '/check_sections.png')
        def paintx(x):
            g = np.clip(b[x], 0, 255); rgb = np.stack([g, g, g], -1)
            for msk, col in ((L[x], (60, 90, 200)), (C[x], (230, 200, 40)), (V[x], (220, 60, 60)), (B[x], (60, 220, 60))): rgb[msk] = rgb[msk] * 0.5 + np.array(col) * 0.5
            for h, col in ((h_surf, (0, 255, 255)), (h_sub, (255, 0, 255)), (h_musc, (255, 128, 0))):
                yy = np.clip(np.round(h[x]).astype(int), 0, ny - 1); rgb[yy, np.arange(nz)] = col
            return np.flipud(rgb).astype(np.uint8)
        Image.fromarray(np.concatenate([paintx(x) for x in (20, 62, 104, 146, 188)], 1)).resize((nx * 10, ny * 2), Image.LANCZOS).save(work + '/check_sections_x.png')
        g = ndi.map_coordinates(b, [xs, hm_mid, zs], order=1); rgb = np.stack([g, g, g], -1); cm_mid = ndi.map_coordinates(C.astype(np.float32), [xs, hm_mid, zs], order=0) > 0.5; rgb[cm_mid] = rgb[cm_mid] * 0.6 + np.array((230, 200, 40)) * 0.4
        for (i, k) in peaks_mid: rgb[max(i - 1, 0):i + 2, max(k - 1, 0):k + 2] = (255, 0, 0)

        Image.fromarray(np.concatenate([np.stack([g, g, g], -1), rgb], 1).clip(0, 255).astype(np.uint8)).resize((nz * 6, nx * 3), Image.LANCZOS).save(work + '/check_midlevel.png')
    except ImportError: pass
    # ---- 8. meshes ----
    front = np.zeros(b.shape, bool); front[:, :, nz // 2:] = True
    fr_ids = np.array([0] + [1 if S[i]['centroid'][2] >= nz / 2 else 0 for i in range(1, nc + 1)], bool)
    Cf = fr_ids[labc]
    M['crypt_tubes_drawn_whole_in_front'] = dict(pieces=int(fr_ids.sum()), level_centres_in_them=int(sum(S[i]['centres'] for i in range(1, nc + 1) if fr_ids[i])))
    parts = {}; table = {}
    def add(name, mask, target, how, **kw):
        v, fc, full = mesh_of(mask, target, **kw); parts[name] = (v, fc)
        table[name] = dict(triangles=int(len(fc)), triangles_before_thinning=int(full), area_mm2=round(area(v, fc) / 1e6, 3), volume_mm3=round(float(mask.sum()) * VOX2 ** 3 / 1e9, 4), how=how)
        P(name, len(fc), 'of', full)
    add('mucosa', tissue & ~front & ~C, 46000, 'tissue (not fluid) from the level of the smooth sheet up to the surface (the lowest fluid in each column), with the crypt tubes and the sheet taken out, in the half of the block with Z < 0; loose pieces dropped', min_faces=150)
    add('crypts', Cf, 40000, 'the crypt tubes (dark cores) whose centre of mass lies in the half with Z > 0, whole', min_faces=60)
    add('band', band, 9000, 'the thin smooth sheet over the coarse collagen; whole block', min_faces=100)
    add('submucosa', subm & ~front & ~V, 22000, 'from the level of the smooth sheet down to the muscle (or the bottom of the block), sheet and vessels taken out, in the half with Z < 0', min_faces=150, blur=1.0)
    add('vessels', V, 20000, 'smooth pieces inside the submucosa that hold a dark lumen (lumen and wall together), whole block', min_faces=60)
    if musc.sum() > 1000: add('muscle', musc, 6000, 'smooth tissue under the submucosa, to the bottom of the block; whole block', blur=1.0)
    M['meshes'] = table; M['triangles_total'] = int(sum(t['triangles'] for t in table.values()))
    M['block_um'] = [round(nx * VOX2, 1), round(ny * VOX2, 1), round(nz * VOX2, 1)]
    M['peak_memory_mb'] = round(lowmem.peak_mb())
    np.savez(cache + '/parts.npz', **{k + '_v': v for k, (v, f) in parts.items()}, **{k + '_f': f for k, (v, f) in parts.items()})
    from common import save
    save(os.path.join(work, 'micro-crypts.glb'), parts)
    json.dump(M, open(os.path.join(work, 'measurements.json'), 'w'), indent=1)
    P('written', M['triangles_total'], 'triangles')
    print(json.dumps({k: v for k, v in M.items() if k not in ('meshes', 'crypt_mean_radial_profile_grey')}, indent=1))


if __name__ == '__main__': main(sys.argv[1] if len(sys.argv) > 1 else '.')
