"""micro-liverhuman.glb: a block of real HUMAN liver, a portal area and the liver cells beside it, from EMPIAR-13356.

THE DATA. EMPIAR-13356, "Multiscale human liver tissue sample volume electron microscopy" (Xing CX; corresponding
author G. Bader, University of Toronto; deposited 2026-02-12, released 2026-03-16; doi:10.6019/EMPIAR-13356): 597
slices of human liver imaged by serial block-face scanning electron microscopy (16-bit TIFF, 20000 x 20000 pixels,
497 GB), and ten binary masks of the same size, one PNG for each slice: hepatocyte, nucleus, mitochondria, ER, cell
boundary, sinusoidal capillary, endothelial cell, bile duct (its lumen), cholangiocyte, portal vein (its lumen).
The record itself says only "human liver tissue": no donor, no specimen type, no ethics statement, no voxel size
(its pixel fields read "variable"), no method for the masks, and its citation is the entry's own title, marked
unpublished. The preprint of the same authors (Xing et al., bioRxiv 2026, doi:10.64898/2026.04.22.719970; only its
abstract could be read, the full text is behind a browser check) calls it "human periportal liver tissue (152 x 140 x
33 um3 at 8 nm pixel size)", segmented automatically "using a multiscale deep learning approach", "an ultrastructural
reference for the healthy human liver". Their code (github.com/BaderLab/MuST-EM) says: vessels and cells by SAM2 mask
propagation from prompts, organelles by nnU-Net, after "expert pathologist annotation".
VOXEL. 8 x 8 nm pixels (preprint abstract); 50 nm from slice to slice: not in the record, taken from the authors' own
annotation skeletons (Zenodo 10.5281/zenodo.17360859, SWC files in micrometres with nodes every 0.05 um in z), whose
bile-duct skeleton falls inside the deposited bile-duct mask only for 50 nm a slice (zcheck3.py): the 597 slices are
their sections 104 to 700. So the stack is 29.85 um deep (the abstract says 33).
A WARNING ABOUT SHAPE. With these sizes every structure is flatter along the stack than across it by about 1.7
times: whole nuclei are 10 um wide and 6.6 um high, and mitochondria, which point every way, are on average 1.7 to
1.8 times longer across than through the slices (zcheck.py, zcheck4.py). Either the tissue was squeezed along that
axis, or the slices are in truth nearer 87 nm than 50 nm (or the pixels nearer 4.7 nm than 8). Nothing here corrects
for it: all sizes use 8 x 8 x 50 nm, and every volume would be 1.7 times larger if the slices were 87 nm thick.
Licence CC0: EMPIAR's FAQ (https://www.ebi.ac.uk/empiar/faq), "All data in EMPIAR is freely and publicly available to
the global community under the CC0 license", and the entry's own page carries "License:" with the CC0 mark.
Only masks are read, and only some slices of each (fetch.sh; 1.09 GB); the raw images are not used for any mesh
(five bands of rows of two slices, 321 MB, were fetched by range request to look at, rawcrop.py).

WHAT IS BUILT. The whole marked field, 148.5 x 156.7 um, from the first deposited slice to slice 400 (20 um): its
front face is the plane of slice 400, a plane of section of the microscope, seen from the side of the later slices.
Two neighbouring hepatocytes are opened there: A with two nuclei (the plane passes 2.2 um in front of the centre of
one) and B with a single nucleus of double volume (the plane passes 1.2 um behind its centre).
  1. reduce2.py averages each mask slice over blocks of pixels; field.py finds the single hepatocytes at 256 nm by a
     watershed (the hepatocyte mask is one mask for all cells) and measures cells, nuclei, capillary, ductule, vein.
  2. This file makes each surface by marching cubes on the lightly blurred occupancy, closed flat where the block ends
     and at the front plane (the two opened cells are left open there), welded and thinned (quadric edge collapse;
     small objects one at a time). Grids: 256 x 256 x 200 nm for hepatocytes, nuclei, vessels, ductule; 128 x 128 x
     100 nm for the two opened cells and their mitochondria; 16 x 16 x 50 nm for one window of ER (3.0 x 2.5 um on
     the cut face of cell A, 0.55 um deep).
     The hepatocyte mask of a cell stops 1 to 1.5 um short of its neighbour's (an unmarked band lies between them):
     the closed cells are drawn as marked; an opened cell is its mask grown by up to 0.8 um into that band, so that
     its mitochondria, a sixth of which lie in the band, are inside it.
     The mitochondria mask is one binary mask; it is cut into single mitochondria by a rule (`split`), and only
     those that reach into the 2 um behind the front plane are drawn, each kept apart from its neighbours.
  3. The GLB is in micrometres: scene X = -x, Y = -y, Z = +z of the image stack (a half turn about the stack axis, so
     that the later slices face the viewer without mirroring), centred on the block; the front plane is at Z = +10.
Nothing is modelled by hand. Every stage runs under a 3 GB cap on its memory (lowmem.py).

Usage: python3 -I field.py <red> <out>;  python3 -I build.py <dl> <red> <out>      (see fetch.sh for the stages before)
"""
import os, sys, json, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE); sys.path.insert(0, '/home/user/git_practice/anatomy/pipeline/molecules')
import lowmem
import numpy as np
from scipy import ndimage as ndi
from skimage import measure
from skimage.segmentation import watershed
from PIL import Image
import meshutil as M
from vol import edt, load256, crop_box, down2
Image.MAX_IMAGE_PIXELS = None

PX, DZ = 0.008, 0.05                                     # um: pixel; slice spacing
CUT = 400                                                # the front plane: slice number
A, B = 7, 27                                             # the two opened hepatocytes (ids of field.py's watershed)
ZP = (CUT + 1) * DZ                                      # the front plane in stack um (one slice thickness past the centre of slice CUT)
BUDGET = dict(hepatocytes=22000, hepatocyte_a=6500, hepatocyte_b=6500, nuclei=4200, mitochondria=42000, er=22000, capillary=6000,
              endothelial_cells=8000, bile_duct_lumen=2600, cholangiocytes=13000, portal_vein=5500)
MITO_DEPTH = float(os.environ.get('MITO_DEPTH', '2.0'))  # um: the mitochondria shown are those that reach into this depth behind the front plane
MITO_CORE = 0.2                                          # um: a mitochondrion is a part of the mask with a core at least this deep; touching ones are split where the mask narrows
GROW = 0.8                                               # um: an opened cell is its mask grown this far into the unmarked band round it
def pct(a, q): return [round(float(x), 3) for x in np.percentile(np.asarray(a, float), q)]
T0 = time.time()
def vm(): return int([l for l in open('/proc/self/status') if l.startswith('VmSize')][0].split()[1]) // 1024
def log(*a): lowmem.trim(); print(*a, '| %d s, peak %d MB, address space now %d MB' % (time.time() - T0, lowmem.peak_mb(), vm()), flush=True)


def mc(field, spacing, origin, level=0.5, pad=(1, 1, 1, 1, 1, 1), tile=140):
    """Marching cubes of a field indexed [z, y, x] (voxel centre i at origin + i * spacing, stack um), in tiles so that
    memory stays small. `pad`: which of the six faces (z0, z1, y0, y1, x0, x1) are closed (the field counts as empty beyond
    them). Returns vertices as (z, y, x) in stack um and triangles."""
    f = np.asarray(field, np.float32); origin = np.asarray(origin, np.float64).copy(); spacing = np.asarray(spacing, np.float64)
    pw = [(pad[0], pad[1]), (pad[2], pad[3]), (pad[4], pad[5])]
    f = np.pad(f, pw); origin = origin - spacing * [pad[0], pad[2], pad[4]]
    vs, fs, off = [], [], 0
    for a in range(0, f.shape[1] - 1, tile):
        for b in range(0, f.shape[2] - 1, tile):
            sub = f[:, a:a + tile + 1, b:b + tile + 1]
            if sub.max() <= level or sub.min() >= level or min(sub.shape) < 2: continue
            v, t, _, _ = measure.marching_cubes(sub, level, spacing=tuple(spacing))
            v = v + origin + spacing * [0, a, b]
            vs.append(v.astype(np.float32)); fs.append(t.astype(np.int64) + off); off += len(v)
    if not vs: return np.zeros((0, 3), np.float32), np.zeros((0, 3), np.int64)
    return M.weld(np.concatenate(vs), np.concatenate(fs), tol=float(spacing.min()) * 0.02)


class Frame:
    """Stack um (z, y, x) -> scene um (X, Y, Z)."""
    def __init__(s, field): s.cx = (field[2] + field[3]) / 2 * 0.256; s.cy = (field[0] + field[1]) / 2 * 0.256; s.cz = ZP / 2
    def __call__(s, v, clamp=True):
        z = np.minimum(v[:, 0], ZP) if clamp else v[:, 0]
        return np.stack([-(v[:, 2] - s.cx), -(v[:, 1] - s.cy), z - s.cz], 1).astype(np.float32)


def split(bm, S):
    """The mitochondria mask cut into single mitochondria: every part of the mask at least MITO_CORE deep is a seed, a piece
    with no such part is its own seed, and the seeds grow back over the mask by a watershed on the depth, so that two that
    touch are divided where the mask is narrowest. Returns labels (int32) and their number."""
    dd = edt(bm, S, halo=8, core=32)
    cores, nc = ndi.label(dd >= MITO_CORE); comp, ncomp = ndi.label(bm)
    has = np.zeros(ncomp + 1, bool); has[np.unique(comp[cores > 0])] = True
    lone = bm & ~has[comp]; cores[lone] = comp[lone] + nc; del comp, lone, has
    np.negative(dd, out=dd); lab = watershed(dd, cores, mask=bm).astype(np.int32); del dd, cores
    return lab, int(lab.max())


def occsum(m, mask):
    return float(sum(int(m[k:k + 16][mask[k:k + 16]].sum(dtype=np.int64)) for k in range(0, m.shape[0], 16)) / 255.0)


def blur(occ, sig): return ndi.gaussian_filter(occ.astype(np.float32) * (1 / 255.0), sig)


def _thin(v, t, budget, objects, tol):
    if objects: v, t = M.decimate_objects(v, t, budget, min_tris=10, tol=tol)
    else: v, t = M.decimate(v, t, budget, tol=tol)
    return v.astype(np.float32), t.astype(np.uint32)


def finish(F, v, t, budget, objects=False, clamp=True, tol=0.004):
    """To the scene frame, then thinned. The thinning runs in a child process: the simplification library does not give
    back the address space it has used, which would add up under the memory cap."""
    v = F(v, clamp)                                      # the mapping turns the index order (z, y, x) round, so skimage's winding comes out outward
    import multiprocessing as mp
    with mp.get_context('fork').Pool(1) as pool: return pool.apply(_thin, (v, np.asarray(t), budget, objects, tol))


def counts(ml, inside, n):
    """For labels 0..n: voxels in all, and voxels where `inside` is set (in slabs, to stay small)."""
    tot = np.zeros(n + 1, np.int64); ins = np.zeros(n + 1, np.int64)
    for k in range(0, ml.shape[0], 16):
        a = ml[k:k + 16]; tot += np.bincount(a.ravel(), minlength=n + 1); ins += np.bincount(a[inside[k:k + 16]], minlength=n + 1)
    return tot, ins


def grid2(red, cls):
    """A class on the coarse grid of the block: 256 nm, every 4th slice from 0 to CUT. uint8 occupancy [z, y, x]."""
    a, zs = load256(red, cls); k = zs.index(CUT) + 1; return a[:k]


def png_crop(dl, cls, s, box):
    """Rows and columns box = (y0, y1, x0, x1) of one mask slice at full resolution, as bool."""
    im = Image.open(f'{dl}/masks/{cls}/{s:03d}.png'); return np.asarray(im.crop((box[2], box[0], box[3], box[1]))) > 127


def main(dl, red, out):
    fj = json.load(open(f'{out}/field.json')); FM = fj['M']; d = np.load(f'{out}/field_256.npz'); lab = d['lab']; nlab = d['nlab']; field = [int(x) for x in d['field']]
    log('start'); F = Frame(field); parts = {}; R = {}; cells = {r['cell']: r for r in FM['hepatocytes']['cells']}
    K2 = CUT // 4 + 1; S2 = (0.2, 0.256, 0.256); lab = lab[:K2]; nlab = nlab[:K2]
    block = [round((field[3] - field[2]) * 0.256, 1), round((field[1] - field[0]) * 0.256, 1), round(ZP, 2)]
    R['block'] = dict(size_um_x_y_z=block, slices=[0, CUT], front_plane='slice %d of 0..596; the block is seen from the side of the later slices' % CUT,
                      scene_axes='X = -x, Y = -y, Z = +z of the stack, centred; front plane at Z = +%.3f um' % (ZP / 2), opened_cells=dict(a=A, b=B))

    # ---------------------------------------------------------------- hepatocytes, closed (all but the two opened ones)
    hep = grid2(red, 'hepatocyte'); hep[(lab == A) | (lab == B)] = 0
    n_closed = len([c for c, r in cells.items() if c not in (A, B) and r['slices'][0] <= CUT])
    v, t = mc(blur(hep, 0.8), S2, (0, 0.128, 0.128)); parts['hepatocytes'] = finish(F, v, t, BUDGET['hepatocytes'])
    # the unmarked bands between the hepatocyte masks: how wide, in the slice plane
    hb = grid2(red, 'hepatocyte') > 127; widths = []; disk = ndi.generate_binary_structure(2, 1)
    for k in range(0, K2, 5):
        s = hb[k]; closed = ndi.binary_closing(np.pad(s, 20), structure=disk, iterations=16)[20:-20, 20:-20]; gap = closed & ~s
        dd = ndi.distance_transform_edt(~s) * 0.256; ridge = gap & (dd == ndi.maximum_filter(dd, size=5)) & (dd > 0.2); widths.append(2 * dd[ridge])
    widths = np.concatenate(widths)
    R['bands_between_hepatocyte_masks'] = dict(width_um_p10_p50_p90_p99=pct(widths, [10, 50, 90, 99]), widest_um=round(float(widths.max()), 2),
                                               rule='unmarked space enclosed by the hepatocyte mask (2-D closing by 4 um in each 20th slice); width = twice the distance to the nearest mask at the local maxima of that distance')
    del hb, hep; log('hepatocytes', len(parts['hepatocytes'][1]))

    # ---------------------------------------------------------------- nuclei of hepatocytes, whole
    nrows = {r['piece']: r for r in fj['nuclei']}; nuc, nzs = load256(red, 'nucleus'); nl_full = np.load(f'{out}/field_256.npz')['nlab']
    keep = [p for p, r in nrows.items() if r['volume_um3'] >= 60 and (nl_full[:K2] == p).sum() * 0.256 * 0.256 * 0.2 >= 20]
    sel = np.isin(nl_full, keep); kmax = int(np.argwhere(sel.any((1, 2))).max()) + 1
    fld = blur(np.where(sel[:kmax], nuc[:kmax], 0).astype(np.uint8), 0.8)
    v, t = mc(fld, S2, (0, 0.128, 0.128)); parts['nuclei'] = finish(F, v, t, BUDGET['nuclei'], objects=True, clamp=False)
    R['nuclei_shown'] = dict(pieces=len(keep), rule='pieces of the nucleus mask of 60 um3 or more with at least 20 um3 behind the front plane, drawn whole (those that cross the plane reach out in front of it)',
                             of_cell_a=[nrows[p] for p in cells[A]['nucleus_pieces']], of_cell_b=[nrows[p] for p in cells[B]['nucleus_pieces']])
    del nuc, sel, fld, nl_full; log('nuclei', len(parts['nuclei'][1]))

    # ---------------------------------------------------------------- capillary, endothelial cells, bile ductule, portal vein
    cap = grid2(red, 'sinusoid'); v, t = mc(blur(cap, 0.7), S2, (0, 0.128, 0.128)); parts['capillary'] = finish(F, v, t, BUDGET['capillary'])
    cb = cap > 127; win = []; zth = []
    for k in range(K2):
        l2, n2 = ndi.label(cb[k])
        if n2 == 0: continue
        dd = ndi.distance_transform_edt(cb[k]) * 0.256; mx = ndi.maximum(dd, l2, np.arange(1, n2 + 1)); ar = ndi.sum(cb[k], l2, np.arange(1, n2 + 1)) * 0.256 ** 2
        win += [2 * m for m, a_ in zip(np.atleast_1d(mx), np.atleast_1d(ar)) if a_ > 2.0]
    cbf = load256(red, 'sinusoid')[0] > 127; runs = cbf.sum(0)[cbf.any(0)] * 0.2
    R['capillary'] = dict(lumen_in_block_um3=round(float(cb.sum() * 0.256 * 0.256 * 0.2)), width_in_the_slice_plane_um_p10_p50_p90=pct(win, [10, 50, 90]),
                          thickness_along_the_stack_um_p10_p50_p90=pct(runs, [10, 50, 90]),
                          rule='in each slice read, the widest circle that fits in each cut through the lumen (cuts over 2 um2); along the stack, the marked height over each point of its outline (whole stack)')
    del cap, cb, cbf
    end = grid2(red, 'endothelial'); v, t = mc(blur(end, 0.7), S2, (0, 0.128, 0.128)); v, t = M.drop_small(v, t, min_area=6.0)
    parts['endothelial_cells'] = finish(F, v, t, BUDGET['endothelial_cells'], objects=True)
    el, en = ndi.label(end > 127); esz = np.bincount(el.ravel())[1:] * 0.256 * 0.256 * 0.2; R['endothelial_cells'] = dict(pieces_in_block_over_5_um3=int((esz > 5).sum())); del end, el
    bd = grid2(red, 'bileduct'); v, t = mc(blur(bd, 0.6), S2, (0, 0.128, 0.128)); parts['bile_duct_lumen'] = finish(F, v, t, BUDGET['bile_duct_lumen'])
    bb = bd > 127; win = []
    for k in range(K2):
        if bb[k].sum() * 0.256 ** 2 > 1.0: win.append(2 * ndi.distance_transform_edt(bb[k]).max() * 0.256)
    R['bile_ductule'] = dict(lumen_width_in_the_slice_plane_um_p10_p50_p90=pct(win, [10, 50, 90]), lumen_cross_section_um2_p50=round(float(np.median(bb.sum((1, 2))[bb.any((1, 2))]) * 0.256 ** 2), 1)); del bd, bb
    ch = grid2(red, 'cholangiocyte'); v, t = mc(blur(ch, 0.7), S2, (0, 0.128, 0.128)); v, t = M.drop_small(v, t, min_area=6.0)
    parts['cholangiocytes'] = finish(F, v, t, BUDGET['cholangiocytes'], objects=True)
    cl, cn = ndi.label(ch > 127); csz = np.bincount(cl.ravel())[1:] * 0.256 * 0.256 * 0.2
    front = np.unique(cl[K2 - 1]); R['bile_ductule'].update(cholangiocyte_pieces_in_block_over_20_um3=int((csz > 20).sum()), cholangiocyte_pieces_cut_by_front_plane=int((front > 0).sum())); del ch, cl
    pv = grid2(red, 'portalvein'); v, t = mc(blur(pv, 1.0), S2, (0, 0.128, 0.128)); parts['portal_vein'] = finish(F, v, t, BUDGET['portal_vein'])
    pb = pv[K2 - 1] > 127; dd = ndi.distance_transform_edt(pb) * 0.256
    R['portal_vein'] = dict(lumen_in_block_um3=round(float((pv > 127).sum() * 0.256 * 0.256 * 0.2)), cross_section_at_front_plane_um2=round(float(pb.sum() * 0.256 ** 2)), widest_circle_at_front_plane_um=round(float(2 * dd.max()), 1)); del pv
    log('vessels and ductule')

    # ---------------------------------------------------------------- the two opened cells (128 nm, every 2nd slice) and their mitochondria (64 nm)
    hz = json.load(open(f'{red}/hepatocyte_f16.json'))['slices']; K1 = hz.index(CUT) + 1; S1 = (0.1, 0.128, 0.128)
    mj = json.load(open(f'{red}/mito_f8_448_7104_1408_18816.json')); my0, _, mx0, _ = mj['crop_yx']; assert mj['slices'] == hz
    SM = (0.1, 0.064, 0.064); VM = 0.1 * 0.064 * 0.064
    lab_all = d['lab']; del lab, nlab                     # all slices, for the counts in whole cells
    def territory(c, kz0, kz1):
        """Cell c on the 128 nm grid between slice indices kz0..kz1 (every 2nd slice): its mask, and its mask grown by up to
        GROW into the unmarked band (not into another cell's mask, and no further than half way to it). Returns box, mask, territory."""
        r = cells[c]; y0, y1, x0, x1 = r['box_um_y0_y1_x0_x1']; pad = 1.6
        gy0, gy1 = max(int((y0 - pad) / 0.128), 0), min(int((y1 + pad) / 0.128) + 1, 1250); gx0, gx1 = max(int((x0 - pad) / 0.128), 0), min(int((x1 + pad) / 0.128) + 1, 1250)
        gy0 -= gy0 % 2; gx0 -= gx0 % 2; gy1 += gy1 % 2; gx1 += gx1 % 2
        hv = np.load(f'{red}/hepatocyte_f16.npy', mmap_mode='r'); hm = np.asarray(hv[kz0:kz1, gy0:gy1, gx0:gx1]) > 127; del hv
        lu = lab_all[kz0 // 2:(kz1 + 1) // 2 + 1, gy0 // 2:gy1 // 2, gx0 // 2:gx1 // 2]
        lu = np.repeat(np.repeat(np.repeat(lu, 2, 0), 2, 1), 2, 2)[kz0 % 2:kz0 % 2 + hm.shape[0], :hm.shape[1], :hm.shape[2]]
        me = hm & (lu == c); other = hm & ~me
        dc = edt(~me, S1, halo=12, core=24); do = edt(~other, S1, halo=12, core=24)       # exact up to 1.2 um, which is all that is used
        terr = me | ((dc <= GROW) & (dc < do) & ~other)
        return (kz0, gy0, gx0), me, terr

    def mito_crop(kz0, kz1, gy0, gx0, shape):
        """The mitochondria occupancy (64 nm) over the box of a 128 nm crop that starts at (gy0, gx0) and has `shape`; zero where the fine crop does not reach."""
        outm = np.zeros((kz1 - kz0, shape[1] * 2, shape[2] * 2), np.uint8); mv = np.load(f'{red}/mito_f8_448_7104_1408_18816.npy', mmap_mode='r')
        a0, b0 = (gy0 * 16 - my0) // 8, (gx0 * 16 - mx0) // 8; a1, b1 = a0 + shape[1] * 2, b0 + shape[2] * 2
        sa0, sb0, sa1, sb1 = max(a0, 0), max(b0, 0), min(a1, mv.shape[1]), min(b1, mv.shape[2])
        outm[:, sa0 - a0:sa1 - a0, sb0 - b0:sb1 - b0] = mv[kz0:kz1, sa0:sa1, sb0:sb1]
        return outm

    mparts = []; R['opened_cells'] = {}
    for key, c in (('a', A), ('b', B)):
        (kz0, gy0, gx0), me, terr = territory(c, 0, K1)
        # the shell: the territory, shrunk by one voxel in the slice plane so that two opened neighbours do not share a wall; open at the front plane
        sh = ndi.binary_erosion(terr, structure=np.ones((1, 3, 3), bool), border_value=1)
        fld = ndi.gaussian_filter(sh.astype(np.float32), (1.0, 1.2, 1.2))
        v, t = mc(fld, S1, (hz[kz0] * DZ, gy0 * 0.128 + 0.064, gx0 * 0.128 + 0.064), pad=(1, 0, 1, 1, 1, 1))
        v[:, 0] = np.where(v[:, 0] > (CUT * DZ - 1e-4), ZP, v[:, 0])
        k_, lb = M.components(v, t); big = np.argmax(np.bincount(lb)); t = t[lb == big]
        parts['hepatocyte_' + key] = finish(F, v, t, BUDGET['hepatocyte_' + key])
        r = cells[c]; vmask = float(me.sum() * 0.128 * 0.128 * 0.1); vterr = float(terr.sum() * 0.128 * 0.128 * 0.1)
        # mitochondria of this cell. Joined pieces of the mask at 64 nm (through faces), and single mitochondria by `split` at 128 nm
        m = mito_crop(kz0, K1, gy0, gx0, terr.shape)
        tu = np.repeat(np.repeat(terr, 2, 1), 2, 2); mb = m > 127
        ml, mn = ndi.label(mb); tot, ins = counts(ml, tu, mn); del ml, mb
        mine = (ins > 0.5 * tot) & (tot * VM >= 0.02); mine[0] = False; vols = tot[mine] * VM
        mvol = occsum(m, tu) * VM; mvol_mask = occsum(m, np.repeat(np.repeat(me, 2, 1), 2, 2)) * VM; del tu
        m1 = np.stack([down2(m[k]) for k in range(m.shape[0])]); del m
        sl, sn = split(m1 > 127, S1); stot, sins = counts(sl, terr, sn); V1 = 0.128 * 0.128 * 0.1
        smine = (sins > 0.5 * stot) & (stot * V1 >= 0.02); smine[0] = False; svol = stot[smine] * V1
        zmax = np.zeros(sn + 1, np.int32)
        for k in range(sl.shape[0]): zmax[np.unique(sl[k])] = k
        shown = smine & (zmax >= sl.shape[0] - 1 - int(round(MITO_DEPTH / 0.1)))
        by_depth = {str(dp): int((smine & (zmax >= sl.shape[0] - 1 - int(round(dp / 0.1)))).sum()) for dp in (2, 3, 4, 5, 6, 8)}
        R['opened_cells'][key] = dict(cell=c, nuclei=r['nuclei'], whole_region_um3_mask=r['volume_um3'], whole_region_slices=r['slices'], cut_by_the_stack=r['cut_by_stack_face'],
                                      behind_the_plane_um3_mask=round(vmask), behind_the_plane_um3_grown=round(vterr), ball_of_grown_volume_um=round(float((6 * vterr / np.pi) ** (1 / 3)), 1),
                                      depth_behind_plane_um=round((CUT - max(r['slices'][0], 0)) * DZ + DZ, 1),
                                      width_in_plane_um=[round(r['box_um_y0_y1_x0_x1'][3] - r['box_um_y0_y1_x0_x1'][2], 1), round(r['box_um_y0_y1_x0_x1'][1] - r['box_um_y0_y1_x0_x1'][0], 1)],
                                      mito_volume_um3=round(mvol, 1), mito_share_of_grown_cell=round(mvol / vterr, 4), mito_share_of_mask=round(mvol_mask / vmask, 4),
                                      joined_pieces_behind_plane=int(mine.sum()), joined_piece_volume_um3_p10_p50_p90=pct(vols, [10, 50, 90]), largest_joined_piece_um3=round(float(vols.max()), 1),
                                      mitochondria_behind_plane=int(smine.sum()), mitochondrion_volume_um3_p10_p50_p90=pct(svol, [10, 50, 90]), mitochondrion_volume_um3_mean=round(float(svol.mean()), 3),
                                      largest_mitochondrion_um3=round(float(svol.max()), 1), mitochondria_reaching_into_depth_um=by_depth, mitochondria_shown=int(shown.sum()))
        # the surfaces: the shown ones, each kept apart from its neighbours by emptying the voxels where two labels meet
        L = np.where(shown[sl], sl, 0); del sl
        occ = np.where(L > 0, m1, 0).astype(np.uint8); del m1
        for ax in range(3):
            a_ = [slice(None)] * 3; b_ = [slice(None)] * 3; a_[ax] = slice(0, -1); b_[ax] = slice(1, None)
            edge = (L[tuple(a_)] != L[tuple(b_)]) & (L[tuple(a_)] > 0) & (L[tuple(b_)] > 0); occ[tuple(a_)][edge] = 0
        del L
        fld = ndi.gaussian_filter(occ.astype(np.float32) * (1 / 255.0), (0.5, 0.6, 0.6)); del occ
        v, t = mc(fld, S1, (hz[kz0] * DZ, gy0 * 0.128 + 0.064, gx0 * 0.128 + 0.064), tile=180); del fld
        del me, terr, sh; nt = len(t); npc = int(shown.sum())
        mparts.append((v, t.astype(np.int32), npc)); del v, t
        log('opened cell', key, int(smine.sum()), 'mitochondria behind the plane,', npc, 'shown,', nt, 'triangles before thinning')
    ntot = sum(p[2] for p in mparts)
    mparts = [finish(F, v, t, int(BUDGET['mitochondria'] * npc / ntot), objects=True, tol=0.002) for v, t, npc in mparts]
    v, t = M.merge(mparts); del mparts; parts['mitochondria'] = (v.astype(np.float32), t.astype(np.uint32)); del v, t
    log('mitochondria', len(parts['mitochondria'][1]))

    # ---------------------------------------------------------------- mitochondria counted in the whole cells (all slices)
    rows = []
    for c in [c for c, r in cells.items() if r['whole']]:
        (kz0, gy0, gx0), me, terr = territory(c, 0, len(hz))
        m = mito_crop(0, len(hz), gy0, gx0, terr.shape)
        tu = np.repeat(np.repeat(terr, 2, 1), 2, 2); ml, mn = ndi.label(m > 127); tot, ins = counts(ml, tu, mn); del ml
        mine = (ins > 0.5 * tot) & (tot * VM >= 0.02); mine[0] = False; vols = tot[mine] * VM
        m1 = np.stack([down2(m[k]) for k in range(m.shape[0])]); sl, sn = split(m1 > 127, S1); stot, sins = counts(sl, terr, sn); del sl, m1
        smine = (sins > 0.5 * stot) & (stot * 0.128 * 0.128 * 0.1 >= 0.02); smine[0] = False; svol = stot[smine] * 0.128 * 0.128 * 0.1
        vterr = float(terr.sum() * 0.128 * 0.128 * 0.1); vmask = float(me.sum() * 0.128 * 0.128 * 0.1)
        rows.append(dict(cell=c, nuclei=cells[c]['nuclei'], mask_um3=round(vmask), grown_um3=round(vterr), ball_of_grown_volume_um=round(float((6 * vterr / np.pi) ** (1 / 3)), 1), extent_um_zyx=cells[c]['extent_um_zyx'],
                         joined_pieces=int(mine.sum()), mitochondria=int(smine.sum()), mitochondrion_volume_um3_p50=round(float(np.median(svol)), 3), mitochondrion_volume_um3_mean=round(float(svol.mean()), 3),
                         mito_share_of_grown_cell=round(occsum(m, tu) * VM / vterr, 4),
                         mito_share_of_mask=round(occsum(m, np.repeat(np.repeat(me, 2, 1), 2, 2)) * VM / vmask, 4),
                         piece_volume_um3_p50=round(float(np.median(vols)), 3), piece_volume_um3_mean=round(float(vols.mean()), 3)))
        del m, tu, me, terr; log('whole cell', c, rows[-1]['joined_pieces'], rows[-1]['mitochondria'])
    R['whole_hepatocytes'] = dict(cells=rows, rule='field.py: not touching the first or last slice or the edge of the field, a nucleus inside, 2,500 to 12,000 um3 of mask; joined pieces: pieces of the mitochondria mask at 64 x 64 x 100 nm, joined through faces, 0.02 um3 or more, most of their volume in the cell; mitochondria: the mask at 128 x 128 x 100 nm cut into single ones (every part at least %.1f um deep is a seed, grown back by a watershed on the depth), 0.02 um3 or more' % MITO_CORE,
                                  note='the mask of a cell stops short of its membrane; grown = the mask grown by up to %.1f um into the unmarked band' % GROW)

    # ---------------------------------------------------------------- endoplasmic reticulum: share in sample slices, and one window on the cut face of cell A
    (kz0, gy0, gx0), me, terr = territory(A, K1 - 1, K1); cellmask = me[0]
    nb = png_crop(dl, 'nucleus', CUT, (gy0 * 16, (gy0 + cellmask.shape[0]) * 16, gx0 * 16, (gx0 + cellmask.shape[1]) * 16))
    eb = png_crop(dl, 'er', CUT, (gy0 * 16, (gy0 + cellmask.shape[0]) * 16, gx0 * 16, (gx0 + cellmask.shape[1]) * 16))
    WY, WX, NS = 2.496, 3.008, 11; WD = NS * DZ; wy, wx = int(round(WY / PX)), int(round(WX / PX))       # the window: 2.5 um high, 3 um wide, 0.55 um deep (11 slices)
    cm = np.repeat(np.repeat(cellmask, 16, 0), 16, 1) & ~ndi.binary_dilation(nb[::8, ::8], iterations=16).repeat(8, 0).repeat(8, 1)[:nb.shape[0], :nb.shape[1]]
    ok = ndi.uniform_filter(cm.astype(np.float32), (wy, wx))[::32, ::32]; dens = ndi.uniform_filter(eb.astype(np.float32), (wy, wx))[::32, ::32]
    dens[ok < 0.999] = -1; iy, ix = np.unravel_index(np.argmax(dens), dens.shape)
    wy0 = gy0 * 16 + iy * 32 - wy // 2; wx0 = gx0 * 16 + ix * 32 - wx // 2; wy0 -= wy0 % 2; wx0 -= wx0 % 2; del cm, nb, eb, ok
    ers = np.stack([png_crop(dl, 'er', s, (wy0, wy0 + wy, wx0, wx0 + wx)) for s in range(CUT - NS + 1, CUT + 1)])
    share_win = float(ers.mean())
    e2 = ers.reshape(NS, wy // 2, 2, wx // 2, 2).mean((2, 4)).astype(np.float32)                 # 16 nm
    fld = ndi.gaussian_filter(e2, (0.35, 0.6, 0.6)); S0 = (DZ, 0.016, 0.016)
    v, t = mc(fld, S0, ((CUT - NS + 1) * DZ, wy0 * PX + 0.008, wx0 * PX + 0.008), level=0.4, tile=120); area = M.area(v, t); nraw = len(t)
    v, t = M.drop_small(v, t, min_area=0.02); parts['er'] = finish(F, v, t, BUDGET['er'], tol=0.0005)
    # thickness of the marked lines, in the slice plane
    dd = ndi.distance_transform_edt(ers[-1]) * PX; ridge = ers[-1] & (dd == ndi.maximum_filter(dd, size=3)); line = 2 * dd[ridge] - PX
    R['er'] = dict(window_um_x_y_depth=[WX, WY, WD], window_pixels_y0_x0=[int(wy0), int(wx0)], window_slices=[CUT - NS + 1, CUT], triangles_before_thinning=int(nraw), share_of_window_marked=round(share_win, 4),
                   surface_um2_per_um3_of_window=round(area / (WX * WY * NS * DZ), 2), marked_line_width_nm_p10_p50_p90=[round(1000 * x) for x in np.percentile(line, [10, 50, 90])],
                   window_centre_scene_um=[round(float(x), 2) for x in F(np.array([[CUT * DZ, (wy0 + wy / 2) * PX, (wx0 + wx / 2) * PX]]))[0]])
    del ers, e2, fld; log('er window', len(parts['er'][1]))
    tot_h = tot_e = tot_eh = 0; per = []
    for s in range(0, 597, 20):
        hfull = np.asarray(Image.open(f'{dl}/masks/hepatocyte/{s:03d}.png')); efull = np.asarray(Image.open(f'{dl}/masks/er/{s:03d}.png'))
        nh = ne = neh = 0
        for r0 in range(0, 20000, 2000):
            hbnd = hfull[r0:r0 + 2000] > 127; ebnd = efull[r0:r0 + 2000] > 127; nh += int(hbnd.sum()); ne += int(ebnd.sum()); neh += int((hbnd & ebnd).sum())
        del hfull, efull; tot_h += nh; tot_e += ne; tot_eh += neh; per.append(neh / max(nh, 1))
    R['er'].update(sample_slices='every 20th slice, 0 to 580 (30 slices), at full resolution', share_of_hepatocyte_mask_marked_er=round(tot_eh / tot_h, 4), by_slice_min_max=[round(min(per), 4), round(max(per), 4)],
                   share_of_er_mask_inside_hepatocyte_mask=round(tot_eh / tot_e, 3), note='the ER mask is drawn as lines along the membranes; the space inside a cisterna is not marked')
    log('er share')

    # ---------------------------------------------------------------- write
    tri = {k: int(len(f)) for k, (v_, f) in parts.items()}; R['triangles'] = tri; R['total_triangles'] = int(sum(tri.values()))
    allv = np.concatenate([v_ for v_, f in parts.values()]); R['scene_bounds_um'] = [[round(float(x), 2) for x in allv.min(0)], [round(float(x), 2) for x in allv.max(0)]]
    for k, (v_, f) in parts.items(): R.setdefault('mesh_check', {})[k] = dict(signed_volume_um3=round(M.signed_volume(v_, f), 1), area_um2=round(M.area(v_, f), 1))
    from common import save
    save(f'{out}/micro-liverhuman.glb', parts)
    import resource
    R['peak_memory_mb'] = dict(this_process=round(lowmem.peak_mb()), largest_child_process=round(resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / 1024.0))
    json.dump(dict(field=FM, block=R, nuclei=fj['nuclei']), open(f'{out}/measurements.json', 'w'), indent=1)
    print(json.dumps({k: v_ for k, v_ in R.items() if k not in ('nuclei_shown',)}, indent=1)); log('done')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3])
