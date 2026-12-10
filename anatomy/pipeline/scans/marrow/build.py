"""micro-marrowreal.glb: one real block of HUMAN bone marrow (iliac crest), its microvessels, fat cells and a trabecula
of bone, as named meshes (unit: micrometres).

DATA
  B. S. Steiniger, V. Stachniss, V. Wilhelmi, A. Seiler, K. Lampp, A. Neff, M. Guthe, O. Lobachev: "Three-dimensional
  arrangement of human bone marrow microvessels revealed by immunohistology in undecalcified sections", PLoS ONE
  11(12): e0168173 (2016), doi 10.1371/journal.pone.0168173 (CC BY). One specimen: iliac crest of a healthy man of 53,
  left over after bone was taken for facial reconstructive surgery (written informed consent; ethics committee of
  the Medical Faculty of Marburg, AZ 35/12). Fixed in formol, NOT decalcified, embedded in methacrylate (Technovit
  9100); 21 serial sections, taken as 7 um each (5 to 10 um); every section stained brown with a MIXTURE of two
  antibodies, to CD34 and to CD141 (thrombomodulin), which together mark the lining of all microvessels; scanned at
  0.28 um a pixel; four regions (R1 to R4) of 3500 x 3500 pixels = 980 x 980 um registered and modelled.
  The data sit in several Zenodo records, all CC BY 4.0 ("Creative Commons Attribution 4.0 International"):
    * 10.5281/zenodo.129037  "final data": the authors' own surface meshes R<n>_diameter.ply and R<n>_overview.ply.
      USED: R4_diameter.ply (869,062 vertices, 1,736,390 triangles; a shape diameter stored at every vertex).
    * 10.5281/zenodo.128996  "registered sections (input data)": R<n>.zip, the 21 registered RGB sections of a
      region. USED: R4.zip, for the fat cells and the bone, which are not stained but can be seen.
    * 10.5281/zenodo.128884  "final volumes": R<n>_final.nrrd, the filtered volumes the meshes were made from
      (3500 x 3500 x 140 voxels of 0.28 x 0.28 x 1 um). Read and compared with the mesh (check_volume.py: the mesh lies
      on the volume with x = -column * 0.28, y = -row * 0.28, z = slice; check_overlay.py: its outline lies on the
      brown stain of the registered sections); NOT meshed here, since the authors' own meshes exist.
    * 127180 (diameter videos), 129038 (overview videos), 128861, 141383, 163967 (quality control): not used.

WHAT THE AUTHORS' MESH IS
  The outer surface of the stained vessel wall, hollow filled: they turned the stain into a grey volume (saturation),
  interpolated 7 slices of 1 um between neighbouring sections by optical flow, thresholded, closed (10 voxels),
  filled holes, dilated (3 voxels), closed (5), blurred, ran marching cubes, repaired (PolyMender), smoothed (Taubin),
  made solid (MeshMixer); for the "diameter" mesh they removed inner contours and every unconnected piece under
  70 um. Voxels are 0.28 x 0.28 x 1 um, so those filters reach 3.5 times further ACROSS the sections than within
  them: the authors say vessels come out slightly too wide and that sinuses and single cells are drawn out along z.
  The unit is the micrometre (x and y run 0..-980 = 3500 x 0.28; z runs 1.5..136 of the 140 slices).
  The stain does NOT tell a capillary from a sinus, nor an artery from a vein; the authors tell them apart by
  calibre alone and warn that this cannot be done vessel by vessel. They saw no arteries and very few arterioles in
  the four regions (by smooth-muscle actin on neighbouring sections, not part of the models).

WHAT THIS SCRIPT DOES
  1. reads R4_diameter.ply;
  2. OUR SPLIT BY CALIBRE (not the authors' label): a vessel counts as WIDE (sinus) where a flat disc T = 16 um
     across fits inside it in some direction, and NARROW (capillary) elsewhere. Because of the smear across the
     sections the test is made in a frame where z is shortened by 16/30, so an upright disc has to be 30 um high:
     a thin vessel lying in one section does not pass, a flat sinus that runs through four or more sections does.
     (coin test: the mesh is made solid on a grid of 1.4 um, eroded and re-grown with discs in 24 directions.)
     Then wide pieces under 4,000 cubic um become narrow; the wide part is grown back by 3 voxels (4 um; twice that
     across the sections) inside its vessel, to take in the thin edges and corners that no disc reaches; and narrow
     pieces under 1,500 cubic um that touch a wide vessel (buds, single cells stuck to the wall, necks shorter than
     about 40 um) become wide;
  3. cuts one block of 500 x 500 um out of the region (CROP), through all the sections, by an exact plane clip; the
     cut vessels are left open (to be drawn two-sided);
  4. thins the surface (quadric edge collapse), then gives every triangle the class of the solid just under it,
     smooths that label over the surface (majority of the three neighbours, three times; patches under 150 square
     um go with their surround) and splits the surface in two parts along it: the label is averaged onto the
     corners, and the triangles it changes in are cut along the half-way line, so that the seam is smooth. Nothing
     is moved: the two parts share their border points, so they still fit;
  5. FAT CELLS AND BONE, OURS, from the registered sections (tissue.py): on every section, at 1.12 um, a fat cell is
     an even, neutral white disc and bone a pale, faintly warm and textured area that stays in place through the
     sections. The 21 outlines are joined into solids by interpolating their signed distance between sections
     (2.33 um steps), blurred by one voxel, and meshed by marching cubes, closed where the block cuts them. The
     fat is split into cells by a watershed on its distance map (seeds at least 18 um apart); ONLY THE FAT CELLS
     WHOSE MIDDLE LIES IN THE BACK OF THE BLOCK (data z >= FAT_FROM) ARE EXPORTED, because fat fills about four
     tenths of the block and would hide the vessels; fat "cells" that lie against bone for a fifth of their
     surface are left out (the white shrinkage gap round a trabecula looks like fat to the classifier);
  6. turns everything by 180 degrees about y (x -> -x, z -> -z; no mirroring), which shows the block as in the
     authors' section images with section 1 toward the viewer, and centres it;
  7. measures (measurements.json): shares of the block, widths (profiles on the real sections; the widest ball that
     fits; the authors' own shape diameter), distances from the blood-forming tissue to the
     nearest vessel, fat cell size, and how the narrow vessels join the wide ones.
  Nothing is modelled by hand.

WHAT TO DOUBT
  One man, one bone, one block. Sections, not a volume scan: 7 um steps (assumed, 5 to 10), filled in by
  interpolation, so shapes are sharp within a section and soft across them. Widths include the vessel wall and the
  authors' dilation and closing. Capillaries were collapsed by immersion fixation (the authors: down to about 2 um)
  and some are broken in the model. Our split at 16 um is a convention: the calibres form one continuous spread
  with no gap between two kinds, and a limit of 12 or of 20 um would move about a fifth of the vessel volume from
  one part to the other (see measurements.json, "sensitivity"). The authors' statement
  that capillary networks and sinus networks have few connections is about whole networks in fat and in
  blood-forming areas; our narrow part also holds thin stretches inside the sinus network. Fat and bone are our
  automatic reading of unstained tissue; the edge of the bone is good to a few um; some "fat" is empty cracks.
  Whether the stack is seen from above or below (handedness) cannot be checked from the data.

usage: python3 -I build.py <dl dir made by fetch.sh> <out dir>
       writes <out dir>/micro-marrowreal.glb and <out dir>/measurements.json; preview.py draws the result.
       Every stage stays under 3 GB (lowmem.py caps the address space; measured peak 1.6 GB); about 6 minutes on
       one core. check_volume.py and check_overlay.py are checks that were run once and are not part of the build.
       numpy, scipy, scikit-image, trimesh, fast_simplification, Pillow.
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import lowmem                                                    # noqa: E402  (first: caps memory, one thread)
for _p in (os.path.join(HERE, '..', '..', 'molecules'), '/home/user/git_practice/anatomy/pipeline/molecules'):
    if os.path.isdir(_p): sys.path.insert(1, _p); break         # common.save (the GLB writer)

import numpy as np                                               # noqa: E402
from scipy import ndimage                                        # noqa: E402
import meshlib                                                   # noqa: E402
import widths                                                    # noqa: E402
import tissue                                                    # noqa: E402
import sections                                                  # noqa: E402

ROI = 'R4'
PX = 0.28                 # um per pixel of the scans
SECTION = 7.0             # um per section, as the authors assume
SIDE = 980.0              # um: 3500 pixels
DEPTH = 140.0             # um: 20 steps of 7 um between the first and the last of the 21 sections
CROP_U = (280.0, 780.0)   # um from the left edge of the authors' section image
CROP_W = (70.0, 570.0)    # um from its top edge
Z_OK = (5.0, 133.0)       # the slices where the model is complete (it starts at 1.5 and ends at 136)
T_WIDE = 16.0             # um: the disc that must fit inside a wide vessel
T_UP = 30.0               # um: its height when it stands across the sections
H_CLASS = 1.4             # um: grid of the coin test
GROW = 3                  # voxels of that grid by which the wide part is grown back into the thin edges of the vessel it lies in
N_VESSEL = 100000         # triangles for the vessels before the cut between the two parts adds a few thousand
N_FAT = 32000
N_BONE = 6000
FAT_FROM = 88.0           # um: fat cells are exported when their middle lies at data z >= this (the back of the block)
G = 2.24                  # um: in-plane grid of the fat and bone solids (2 x 2 blocks of 4 x 4 pixels)
DZ = SECTION / 3          # um: their grid across the sections


def log(*a):
    print(*a, f'[peak {lowmem.peak_mb():.0f} MB]', flush=True)


# ------------------------------------------------------------------------------------------------ the calibre classes
def classify(v, f, T=T_WIDE, up=T_UP, h=H_CLASS, clean=True):
    """-> near: uint8 volume [x, y, z'] on a grid of h in the frame where z is shortened by T/up; every voxel holds
    the class of the nearest vessel voxel (1 narrow, 2 wide); solid: the vessel voxels; and zs, lo for look-ups."""
    zs = T / up; lo = np.array([-SIDE, -SIDE, 0.0]); n = int(np.ceil(SIDE / h)); nz = int(np.ceil(DEPTH * zs / h)) + 1
    vc = v.copy(); vc[:, 2] *= zs
    solid = meshlib.voxelise(vc, f, lo, (n, n, nz), h)
    wide = widths.coin(solid, h, T, 24)
    vox = h * h * h / zs; st = np.ones((3, 3, 3), bool)
    if clean:
        lab, m = ndimage.label(wide, st); size = ndimage.sum(wide, lab, np.arange(1, m + 1)) * vox
        wide &= ~np.isin(lab, np.flatnonzero(size < 4000) + 1)
        wide = ndimage.binary_dilation(wide, st, iterations=GROW, mask=solid)       # the thin edges and corners of a wide vessel
        nar = solid & ~wide; lab, m = ndimage.label(nar, st); size = ndimage.sum(nar, lab, np.arange(1, m + 1)) * vox
        touch = np.unique(lab[ndimage.binary_dilation(wide, st) & nar])
        wide |= np.isin(lab, np.intersect1d(np.flatnonzero(size < 1500) + 1, touch))
        del lab, nar
    cls = np.where(wide, 2, np.where(solid, 1, 0)).astype(np.uint8)
    share = float(wide.sum() / solid.sum())
    del wide
    ind = ndimage.distance_transform_edt(cls == 0, return_distances=False, return_indices=True)
    near = cls[ind[0], ind[1], ind[2]]
    del ind
    return dict(near=near, solid=solid, zs=zs, lo=lo, h=h, wide_share=share)


def class_at(C, pts):
    """The class (1 narrow, 2 wide) of the vessel nearest to each point (data coordinates, um)."""
    p = np.asarray(pts, np.float64).copy(); p[:, 2] *= C['zs']
    ijk = np.clip(((p - C['lo']) / C['h']).astype(np.int64), 0, np.array(C['near'].shape) - 1)
    return C['near'][ijk[:, 0], ijk[:, 1], ijk[:, 2]]


def face_normals(v, f):
    n = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]).astype(np.float64)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def face_classes(C, v, f, inset=1.0):
    """The class under every triangle: looked up `inset` um inside the surface."""
    return class_at(C, v[f].mean(1) - inset * face_normals(v, f))


def neighbours(f):
    """For every triangle, the triangles across its three edges (-1 where the edge is open or shared by more than two)."""
    e = np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1).astype(np.int64)
    key = e[:, 0] * (int(f.max()) + 1) + e[:, 1]; order = np.argsort(key, kind='stable'); ks = key[order]
    fa = np.tile(np.arange(len(f)), 3)[order]; nb = np.full(len(key), -1, np.int64)
    same = ks[1:] == ks[:-1]
    first = np.flatnonzero(same & np.r_[True, ~same[:-1]] & np.r_[~same[1:], True])       # pairs exactly
    nb[order[first]] = fa[first + 1]; nb[order[first + 1]] = fa[first]
    return nb.reshape(3, len(f)).T


def smooth_labels(v, f, lab, rounds=3, min_area=150.0):
    """Majority of each triangle and its three neighbours; then patches under min_area go with their surround."""
    from scipy import sparse
    from scipy.sparse.csgraph import connected_components
    nb = neighbours(f); ok = nb >= 0; lab = lab.copy()
    for _ in range(rounds):
        w = (lab == 2).astype(np.int32); s = w + (np.where(ok, w[np.clip(nb, 0, None)], 0)).sum(1); cnt = 1 + ok.sum(1)
        lab = np.where(s * 2 > cnt, 2, np.where(s * 2 < cnt, 1, lab)).astype(np.uint8)
    area = meshlib.face_area(v, f)
    for _ in range(2):
        i = np.repeat(np.arange(len(f)), 3)[ok.ravel()]; j = nb.ravel()[ok.ravel()]; same = lab[i] == lab[j]
        g = sparse.coo_matrix((np.ones(same.sum(), np.int8), (i[same], j[same])), shape=(len(f), len(f)))
        m, comp = connected_components(g, directed=False); a = np.bincount(comp, area, m)
        bordered = np.zeros(m, bool); bordered[comp[i[~same]]] = True          # an island touches the other class
        flip = (a[comp] < min_area) & bordered[comp]
        lab = np.where(flip, 3 - lab, lab).astype(np.uint8)
    return lab


def cut_surface(v, f, lab, rounds=2, level=0.5):
    """Splits a surface in two along a smooth line where the triangle labels (1 narrow, 2 wide) change: the labels are
    averaged onto the vertices and over their neighbours, and the triangles that the level one half runs through are
    cut there. -> vertices (the old ones and the new border points), triangles of the wide part, of the narrow part."""
    from scipy import sparse
    area = meshlib.face_area(v, f); nv = len(v); w = np.zeros(nv); a = np.zeros(nv)
    for k in range(3): np.add.at(w, f[:, k], area * (lab == 2)); np.add.at(a, f[:, k], area)
    sc = w / np.maximum(a, 1e-12)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); adj = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nv, nv)).tocsr()
    adj = ((adj + adj.T) > 0).astype(np.float64); deg = np.asarray(adj.sum(1)).ravel()
    for _ in range(rounds): sc = 0.5 * sc + 0.5 * (adj @ sc) / np.maximum(deg, 1)
    up = sc[f] >= level; cnt = up.sum(1)
    wide = [f[cnt == 3]]; nar = [f[cnt == 0]]
    mx = np.flatnonzero((cnt == 1) | (cnt == 2)); lone_up = cnt[mx] == 1
    k = np.argmax(up[mx] == lone_up[:, None], axis=1)
    tri = np.take_along_axis(f[mx], (k[:, None] + np.arange(3)[None, :]) % 3, 1)               # the lone corner first; the turn is kept
    ed = np.concatenate([tri[:, [0, 1]], tri[:, [0, 2]]]); key = np.sort(ed, 1)
    uq, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.reshape(-1)
    t = np.clip((level - sc[uq[:, 0]]) / (sc[uq[:, 1]] - sc[uq[:, 0]]), 0.08, 0.92)
    newv = v[uq[:, 0]] + t[:, None] * (v[uq[:, 1]] - v[uq[:, 0]])
    q1 = nv + inv[:len(tri)]; q2 = nv + inv[len(tri):]
    lone = np.stack([tri[:, 0], q1, q2], 1); quad = np.concatenate([np.stack([q1, tri[:, 1], tri[:, 2]], 1), np.stack([q1, tri[:, 2], q2], 1)])
    wide += [lone[lone_up], quad[np.tile(~lone_up, 2)]]; nar += [lone[~lone_up], quad[np.tile(lone_up, 2)]]
    return np.concatenate([v, newv]).astype(np.float32), np.concatenate(wide), np.concatenate(nar)


def joins(f, lab):
    """How the narrow part meets the wide part on the surface: the separate narrow stretches, how many of them touch
    a wide vessel, and the number of separate seams between the two parts."""
    from scipy import sparse
    from scipy.sparse.csgraph import connected_components
    nb = neighbours(f); ok = nb >= 0
    i = np.repeat(np.arange(len(f)), 3)[ok.ravel()]; j = nb.ravel()[ok.ravel()]; same = lab[i] == lab[j]
    g = sparse.coo_matrix((np.ones(same.sum(), np.int8), (i[same], j[same])), shape=(len(f), len(f)))
    m, comp = connected_components(g, directed=False)
    is_nar = np.zeros(m, bool); is_nar[comp[lab == 1]] = True; is_wide = np.zeros(m, bool); is_wide[comp[lab == 2]] = True
    seam = (~same) & (lab[i] == 1)                                             # edges with a narrow and a wide side
    touching = np.zeros(m, bool); touching[comp[i[seam]]] = True
    # seams: connected groups of seam edges (two seam edges are joined when they share a vertex)
    fi = i[seam]; fj = j[seam]
    shared = np.array([np.intersect1d(f[a], f[b])[:2] for a, b in zip(fi, fj)], np.int64) if len(fi) else np.zeros((0, 2), np.int64)
    nseam = 0; pairs = np.zeros(m, np.int64)
    if len(shared):
        nv = int(f.max()) + 1
        gg = sparse.coo_matrix((np.ones(len(shared), np.int8), (shared[:, 0], shared[:, 1])), shape=(nv, nv))
        k, vl = connected_components(gg, directed=False); used = np.unique(vl[shared.ravel()]); nseam = int(len(used))
        per = np.unique(np.stack([comp[fi], vl[shared[:, 0]]], 1), axis=0)                 # (narrow stretch, seam)
        pairs = np.bincount(per[:, 0], minlength=m)
    return dict(narrow_stretches=int(is_nar.sum()), wide_pieces=int(is_wide.sum()), narrow_stretches_touching_wide=int((is_nar & touching).sum()),
                narrow_stretches_joined_at_two_or_more_places=int((is_nar & (pairs >= 2)).sum()), seams=nseam)


# ------------------------------------------------------------------------------------------- fat and bone as solids
def between_sections(mask, steps=3):
    """Outlines on the sections [n, h, w] -> a solid [(n - 1) * steps + 1, h, w]: the signed distance to the outline
    is interpolated linearly between neighbouring sections ('shape-based interpolation')."""
    def sd(m):
        return (ndimage.distance_transform_edt(m) - ndimage.distance_transform_edt(~m)).astype(np.float32)
    n = len(mask); out = np.zeros(((n - 1) * steps + 1,) + mask.shape[1:], np.float32); a = sd(mask[0])
    for k in range(n - 1):
        b = sd(mask[k + 1])
        for s in range(steps): out[k * steps + s] = a + (b - a) * (s / steps)
        a = b
    out[-1] = a
    return out


def to_mesh(solid, origin, spacing, target, blur=1.0):
    """A closed surface of a solid [z, row, col] (blurred by `blur` voxels, level one half, zero beyond the block)
    -> vertices in data coordinates (x = -u, y = -w, z), outward triangles."""
    from skimage import measure
    s = ndimage.gaussian_filter(np.pad(solid.astype(np.float32), 1), blur)
    s[0] = s[-1] = 0; s[:, 0] = s[:, -1] = 0; s[:, :, 0] = s[:, :, -1] = 0
    v, f, _, _ = measure.marching_cubes(s, 0.5)
    v = v - 1.0                                                                # undo the padding
    z = origin[0] + v[:, 0] * spacing[0]; w = origin[1] + (v[:, 1] + 0.5) * spacing[1]; u = origin[2] + (v[:, 2] + 0.5) * spacing[2]
    p = np.stack([-u, -w, z], 1).astype(np.float32); f = f.astype(np.int64)
    if meshlib.volume(p, f) < 0: f = f[:, ::-1]
    return meshlib.decimate(p, f, target)


def place(v):
    """Data coordinates -> the file: a half turn about y, centred on the block; y up, section 1 toward +z."""
    uc = sum(CROP_U) / 2; wc = sum(CROP_W) / 2
    return np.stack([-v[:, 0] - uc, v[:, 1] + wc, DEPTH / 2 - v[:, 2]], 1).astype(np.float32)


def pct(x, qs=(10, 25, 50, 75, 90)):
    x = np.asarray(x, float)
    if not len(x): return {'n': 0}
    return {f'p{q}': round(float(np.percentile(x, q)), 1) for q in qs} | {'n': int(len(x)), 'mean': round(float(x.mean()), 1)}


def main():
    dl, out = sys.argv[1], sys.argv[2]; os.makedirs(out, exist_ok=True)
    M = {'unit': 'micrometres', 'region': ROI, 'crop_um_from_top_left_of_section_image': {'u': CROP_U, 'w': CROP_W, 'z': (0, DEPTH)},
         'block_um': [CROP_U[1] - CROP_U[0], CROP_W[1] - CROP_W[0], DEPTH]}
    v, f, q = meshlib.load(os.path.join(dl, 'z129037', f'{ROI}_diameter.ply'))
    log('mesh', len(v), len(f))
    zlo, zhi = float(v[:, 2].min()), float(v[:, 2].max())
    M['authors_mesh'] = {'vertices': int(len(v)), 'triangles': int(len(f)), 'z_range': [round(zlo, 2), round(zhi, 2)],
                         'volume_um3': round(meshlib.volume(v, f)), 'area_um2': round(float(meshlib.face_area(v, f).sum())),
                         'vessel_share_of_region': round(meshlib.volume(v, f) / (SIDE * SIDE * (zhi - zlo)), 4),
                         'shape_diameter_by_area_authors': pct(q, (10, 25, 50, 75, 90))}

    # ---- 2. classes
    C = classify(v, f); log('classes: wide share of vessel volume in the whole region', round(C['wide_share'], 3))
    M['split'] = {'rule': f'wide where a flat disc {T_WIDE:g} um across fits inside the vessel (standing across the sections: {T_UP:g} um high); grid {H_CLASS} um; 24 directions',
                  'wide_share_of_vessel_volume_whole_region': round(C['wide_share'], 3)}

    # ---- 3./4. the block: clip, thin, label, split
    lo = np.array([-CROP_U[1], -CROP_W[1], -1.0]); hi = np.array([-CROP_U[0], -CROP_W[0], DEPTH + 1.0])
    fc_full = face_classes(C, v, f)
    cen = v[f].mean(1); inside = ((cen >= lo) & (cen <= hi)).all(1); a_full = meshlib.face_area(v, f)
    qf = q[f].mean(1)
    def wq(x, w, qs=(25, 50, 75)):
        o = np.argsort(x); c = np.cumsum(w[o]); return [round(float(x[o][np.searchsorted(c, c[-1] * p / 100)]), 1) for p in qs]
    M['authors_shape_diameter_in_block_by_area'] = {'narrow_p25_p50_p75': wq(qf[inside & (fc_full == 1)], a_full[inside & (fc_full == 1)]),
                                                     'wide_p25_p50_p75': wq(qf[inside & (fc_full == 2)], a_full[inside & (fc_full == 2)]),
                                                     'note': "the authors' own shape diameter (rays cast inward from every vertex), read off their mesh for our two classes"}
    cv, cf = meshlib.clip_box(v, f, lo, hi); cv, cf = meshlib.weld(cv, cf); n_clip = len(cf)
    dv, df = meshlib.decimate(cv, cf, N_VESSEL); df = df.astype(np.int64)
    lab = smooth_labels(dv, df, face_classes(C, dv, df))
    area = meshlib.face_area(dv, df)
    M['surface_in_block'] = {'triangles_before_thinning': int(n_clip), 'triangles_after': int(len(df)),
                             'area_um2': round(float(area.sum())), 'wide_share_of_area': round(float(area[lab == 2].sum() / area.sum()), 3)}
    M['joins_on_the_exported_surface'] = joins(df, lab)
    xv, wf, nf = cut_surface(dv, df, lab)
    sv, sf = meshlib.compact(xv, wf); kv, kf = meshlib.compact(xv, nf)
    log('block surface', n_clip, '->', len(df), 'wide', len(sf), 'narrow', len(kf), M['joins_on_the_exported_surface'])
    del cv, cf

    # ---- 7a. the block as voxels of 1 um (with a margin of 20 um): shares, widths
    h = 1.0; mar = 20.0
    o1 = np.array([-CROP_U[1] - mar, -CROP_W[1] - mar, 0.0]); shp = (int((CROP_U[1] - CROP_U[0] + 2 * mar) / h), int((CROP_W[1] - CROP_W[0] + 2 * mar) / h), int(DEPTH / h))
    solid = meshlib.voxelise(v, f, o1, shp, h); log('solid at 1 um', solid.shape, round(float(solid.mean()), 4))
    m = int(mar / h); inner = np.zeros(shp, bool); inner[m:-m, m:-m, int(Z_OK[0]):int(Z_OK[1])] = True
    ins = np.argwhere(solid & inner); cls_vox = class_at(C, o1 + (ins + 0.5) * h); nin = int(inner.sum())
    M['shares_of_block_volume'] = {'vessels': round(len(ins) / nin, 4), 'wide': round(float((cls_vox == 2).sum()) / nin, 4), 'narrow': round(float((cls_vox == 1).sum()) / nin, 4),
                                   'wide_share_of_vessel_volume': round(float((cls_vox == 2).mean()), 3),
                                   'note': 'vessel = inside the authors\' surface (wall and hollow together); slices 5 to 133'}
    # profiles on the real sections, as a histologist would measure them
    from skimage import measure
    prof = {1: [], 2: []}
    cvol = np.zeros(shp, np.uint8); cvol[ins[:, 0], ins[:, 1], ins[:, 2]] = cls_vox
    for k in range(1, 20):
        z = int(round(k * SECTION)); sl = solid[:, :, z]; lab2, n2 = ndimage.label(sl)
        for r in measure.regionprops(lab2):
            cy, cx = r.centroid
            if not (m <= cy < shp[0] - m and m <= cx < shp[1] - m) or r.area < 12: continue
            cc = cvol[:, :, z][lab2 == r.label]; kcls = 2 if (cc == 2).mean() >= 0.5 else 1
            prof[kcls].append((r.axis_minor_length, r.axis_major_length, 2 * np.sqrt(r.area / np.pi)))
    M['profiles_on_the_sections'] = {name: {'count': len(prof[k]), 'narrow_side': pct([p[0] for p in prof[k]]), 'long_side': pct([p[1] for p in prof[k]]), 'equal_area_circle': pct([p[2] for p in prof[k]])}
                                     for k, name in ((1, 'narrow'), (2, 'wide'))}
    M['profiles_on_the_sections']['note'] = 'cross-sections of the solid at the planes of sections 2 to 20, each profile given the class of most of its area; axes of the ellipse with the same second moments'
    del cvol, ins, cls_vox, inner
    log('profiles', M['profiles_on_the_sections']['narrow']['narrow_side'], M['profiles_on_the_sections']['wide']['narrow_side'])

    # ---- 5. fat and bone from the registered sections
    mean, spread, names = sections.reduce_zip(os.path.join(dl, 'z128996', f'{ROI}.zip')); log('sections', len(names))
    fat, bone = tissue.classify_stack(mean, spread); del mean, spread
    b = PX * 4                                                                   # 1.12 um blocks
    r0, r1 = int(round(CROP_W[0] / b)), int(round(CROP_W[1] / b)); c0, c1 = int(round(CROP_U[0] / b)), int(round(CROP_U[1] / b))
    r1 -= (r1 - r0) % 2; c1 -= (c1 - c0) % 2
    fatc = fat[:, r0:r1, c0:c1]; bonec = bone[:, r0:r1, c0:c1]
    # the vessels on the same planes: from the 1 um solid
    ves = np.zeros(fatc.shape, bool); wide_pl = np.zeros(fatc.shape, bool)
    rr = np.arange(r0, r1); cc_ = np.arange(c0, c1)
    xi = np.clip(((-(cc_ + 0.5) * b) - o1[0]) / h, 0, shp[0] - 1).astype(int); yi = np.clip(((-(rr + 0.5) * b) - o1[1]) / h, 0, shp[1] - 1).astype(int)
    for k in range(len(fatc)):
        z = min(int(round(k * SECTION)), shp[2] - 1); ves[k] = solid[:, :, z][np.ix_(xi, yi)].T
    haem = ~fatc & ~bonec & ~ves
    use = slice(1, 20)                                                            # sections 2 to 20: where the model is complete
    tot = float(fatc[use].size)
    M['tissue_shares_in_block'] = {'fat': round(float((fatc[use] & ~ves[use]).sum()) / tot, 3), 'bone': round(float((bonec[use] & ~ves[use]).sum()) / tot, 3),
                                   'vessels': round(float(ves[use].sum()) / tot, 3), 'rest_blood_forming_tissue': round(float(haem[use].sum()) / tot, 3),
                                   'fat_per_section_min_max': [round(float(fatc[k].mean()), 3) for k in (int(np.argmin(fatc.mean((1, 2)))), int(np.argmax(fatc.mean((1, 2)))))],
                                   'whole_region': {'fat': round(float(fat.mean()), 3), 'bone': round(float(bone.mean()), 3)},
                                   'note': 'by area on sections 2 to 20 at 1.12 um; fat and bone are our automatic reading (tissue.py); the rest is everything that is not fat, bone or vessel: blood-forming cells with their stroma, and some empty cracks'}
    log('tissue', M['tissue_shares_in_block'])

    # ---- 7b. distances from the blood-forming tissue to the nearest vessel: 3D, on a grid of 2 um over the whole region
    h2 = 2.0; n2 = int(SIDE / h2); nz2 = int(DEPTH / h2); o2 = np.array([-SIDE, -SIDE, 0.0])
    s2 = meshlib.voxelise(v, f, o2, (n2, n2, nz2), h2); pts = np.argwhere(s2); c2 = class_at(C, o2 + (pts + 0.5) * h2)
    w2 = np.zeros(s2.shape, bool); w2[pts[c2 == 2, 0], pts[c2 == 2, 1], pts[c2 == 2, 2]] = True
    d_any = ndimage.distance_transform_edt(~s2, sampling=h2).astype(np.float32); d_wide = ndimage.distance_transform_edt(~w2, sampling=h2).astype(np.float32)
    # the narrowest way through a vessel: the widest ball that fits and covers each voxel (2 um voxels), in the block
    bx = (slice(int((SIDE - CROP_U[1]) / h2) - 20, int((SIDE - CROP_U[0]) / h2) + 20), slice(int((SIDE - CROP_W[1]) / h2) - 20, int((SIDE - CROP_W[0]) / h2) + 20), slice(None))
    lt, _ = widths.ball(s2[bx], h2, np.arange(2.0, 41.0, 1.0)); core = np.zeros(lt.shape, bool); core[20:-20, 20:-20, 3:-3] = True
    sel = core & s2[bx]; wsel = w2[bx][sel]
    M['width_widest_ball_by_volume'] = {'narrow': pct(lt[sel][~wsel]), 'wide': pct(lt[sel][wsel]),
                                        'note': 'at every vessel voxel of the block (2 um voxels) the diameter of the widest ball that fits inside the vessel and covers it, in steps of 2 um: the SMALLEST width of the vessel there, wall and filtering included'}
    del s2, w2, pts, lt, sel, core
    da, dw, df_, zz = [], [], [], []
    xi2 = np.clip(((-(cc_ + 0.5) * b) - o2[0]) / h2, 0, n2 - 1).astype(int); yi2 = np.clip(((-(rr + 0.5) * b) - o2[1]) / h2, 0, n2 - 1).astype(int)
    for k in range(5, 16):                                                        # sections 6 to 16: at least 35 um inside the stack
        z = int(k * SECTION / h2); A = d_any[:, :, z][np.ix_(xi2, yi2)].T; Wd = d_wide[:, :, z][np.ix_(xi2, yi2)].T
        da.append(A[haem[k]]); dw.append(Wd[haem[k]]); df_.append(Wd[fatc[k] & ~ves[k]])
    da = np.concatenate(da); dw = np.concatenate(dw); df_ = np.concatenate(df_)
    M['distance_from_blood_forming_tissue'] = {'to_nearest_vessel': pct(da, (10, 25, 50, 75, 90, 99)) | {'max': round(float(da.max()), 1)},
                                               'to_nearest_wide_vessel': pct(dw, (10, 25, 50, 75, 90, 99)) | {'max': round(float(dw.max()), 1), 'share_over_35um': round(float((dw > 35).mean()), 3)},
                                               'note': 'straight distance in three dimensions from every point of the tissue that is neither fat, bone nor vessel (sections 6 to 16 of the block, so that the faces of the stack are at least 35 um away) to the outer surface of the nearest vessel; distances over 35 um may be too long, because a nearer vessel may lie outside the stack'}
    del d_any, d_wide
    log('distance', M['distance_from_blood_forming_tissue']['to_nearest_wide_vessel'])

    # ---- 5b. solids of fat and bone in the block
    def binned(mk):
        n, hh, ww = mk.shape; return mk.reshape(n, hh // 2, 2, ww // 2, 2).mean((2, 4)) >= 0.5
    fat3 = between_sections(binned(fatc)) > 0; bone3 = between_sections(binned(bonec)) > 0
    org = (0.0, r0 * b, c0 * b); spc = (DZ, G, G)
    bv, bf = to_mesh(bone3, org, spc, N_BONE, blur=1.2)
    # fat cells: watershed on the distance map
    from skimage.segmentation import watershed
    from skimage.feature import peak_local_max
    dist = ndimage.distance_transform_edt(fat3, sampling=spc).astype(np.float32); dsm = ndimage.gaussian_filter(dist, 1.0)
    pk = peak_local_max(dsm, min_distance=int(18 / G), labels=fat3.astype(np.int32), exclude_border=False)
    mk = np.zeros(fat3.shape, np.int32); mk[pk[:, 0], pk[:, 1], pk[:, 2]] = np.arange(1, len(pk) + 1)
    cells = watershed(-dsm, mk, mask=fat3, watershed_line=True); ncell = int(cells.max())
    ids = np.arange(1, ncell + 1); vol = ndimage.sum(fat3, cells, ids) * DZ * G * G
    cz = np.array(ndimage.center_of_mass(fat3, cells, ids))[:, 0] * DZ if ncell else np.zeros(0)
    near_bone = ndimage.binary_dilation(bone3, iterations=2); surf = fat3 & ~ndimage.binary_erosion(fat3)
    on_bone = ndimage.sum(surf & near_bone, cells, ids) / np.maximum(ndimage.sum(surf, cells, ids), 1)
    # size: the largest profile of each cell on a real section (not the first or the last)
    prof_d = []
    for i, sl in enumerate(ndimage.find_objects(cells)):
        if sl is None: continue
        sub = cells[sl] == i + 1; a = sub.reshape(sub.shape[0], -1).sum(1) * G * G; zk = np.arange(sl[0].start, sl[0].stop)
        real = (zk % 3 == 0); k = int(np.argmax(np.where(real, a, 0)))
        edge = sl[1].start == 0 or sl[2].start == 0 or sl[1].stop == cells.shape[1] or sl[2].stop == cells.shape[2]
        if real.any() and 0 < zk[k] < cells.shape[0] - 1 and not edge and vol[i] > 4000 and on_bone[i] < 0.2: prof_d.append(2 * np.sqrt(a[k] / np.pi))
    keep = ids[(cz >= FAT_FROM) & (vol > 4000) & (on_bone < 0.2)]
    M['fat_cells'] = {'pieces_after_watershed': ncell, 'exported': int(len(keep)), 'exported_where': f'middle at data z >= {FAT_FROM:g} um (the back of the block as shown)',
                      'largest_profile_equal_area_circle_um': pct(prof_d), 'volume_as_ball_um': pct(np.cbrt(6 * vol[(vol > 4000) & (on_bone < 0.2)] / np.pi)),
                      'note': 'cells as cut out by a watershed on the distance map of the fat solid (seeds at least 18 um apart): a convention; the profile figure is the largest cross-section of each such cell on a real section, for cells not cut by a side of the block and not at its first or last section; the ball figure includes cells cut by the faces, so it is too small'}
    fv, ff = to_mesh(np.isin(cells, keep), org, spc, N_FAT, blur=1.0)
    M['bone'] = {'share_of_block': M['tissue_shares_in_block']['bone'], 'triangles': int(len(bf))}
    log('fat cells', ncell, 'exported', len(keep), M['fat_cells']['largest_profile_equal_area_circle_um'])
    del fat3, bone3, cells, dist, dsm

    # ---- sensitivity of the split, and the other regions
    sens = {}
    for T in (12.0, 20.0):
        C2 = classify(v, f, T=T, up=T * T_UP / T_WIDE); sens[f'T{T:g}'] = round(C2['wide_share'], 3); del C2
    C3 = classify(v, f, clean=False); sens['T16_without_the_cleaning'] = round(C3['wide_share'], 3); del C3
    C4 = classify(v, f, h=2.0); sens['T16_on_a_grid_of_2um'] = round(C4['wide_share'], 3); del C4
    sens['T16'] = round(C['wide_share'], 3)
    M['split']['sensitivity_wide_share_of_vessel_volume_whole_region'] = sens
    regs = {}
    for r in ('R1', 'R2', 'R3', 'R4'):
        p = os.path.join(dl, 'z129037', f'{r}_diameter.ply')
        if os.path.exists(p):
            rv, rf, rq = meshlib.load(p); z0, z1 = float(rv[:, 2].min()), float(rv[:, 2].max()); ext = np.ptp(rv[:, :2], axis=0)
            regs[r] = {'vessel_share': round(abs(meshlib.volume(rv, rf)) / (SIDE * SIDE * (z1 - z0)), 4), 'shape_diameter_median_by_vertex': round(float(np.median(rq)), 1)}
            del rv, rf, rq
    M['all_regions_authors_meshes'] = regs
    log('sensitivity', sens, regs)

    # ---- 6. write
    import common
    parts = {'sinuses_wide': (place(sv), sf.astype(np.uint32)), 'capillaries_narrow': (place(kv), kf.astype(np.uint32)),
             'fat_cells_back': (place(fv), ff.astype(np.uint32)), 'bone_trabecula': (place(bv), bf.astype(np.uint32))}
    common.save(os.path.join(out, 'micro-marrowreal.glb'), parts)
    M['nodes'] = {k: {'triangles': int(len(t)), 'box_min': np.round(p.min(0), 1).tolist(), 'box_max': np.round(p.max(0), 1).tolist()} for k, (p, t) in parts.items()}
    M['triangles'] = int(sum(len(t) for _, t in parts.values()))
    M['peak_memory_mb'] = round(lowmem.peak_mb())
    json.dump(M, open(os.path.join(out, 'measurements.json'), 'w'), indent=1)
    log('done', M['triangles'], 'triangles')


if __name__ == '__main__':
    main()
