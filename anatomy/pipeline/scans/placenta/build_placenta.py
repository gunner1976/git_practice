"""micro-villi.glb (first delivered as micro-placenta.glb): real human placental villi and the fetal vessels inside them, from synchrotron micro-CT.

DATA    BioImage Archive S-BIAD4303, "Human Placenta Data, Crops and Tissue Segmentation of Synchrotron micro-CT images"
        (licence CC0), scan DAPHNE-61_167971 (placenta DAPHNE-61: normal outcome, normal histopathology; dual perfusion,
        fetal vessels filled with resin; wax-embedded punch biopsy; Diamond Light Source beamline I13-2). Two label
        volumes of 2010 x 1610 x 2010 voxels at 0.81 um ("Voxel Size" column of the study's file tables):
          VILLI_SEGMENTATION/DAPHNE-61_167971-CROP_VILLI.tif             1 = villous tissue (vessel lumen included)
          VASCULATURE_SEGMENTATION/DAPHNE-61_167971-CROP_VASCULATURE.tif 1 = fetal vessel lumen
WHAT IS DONE
  1. a block of 640^3 voxels (518.4 um cube) is read from both files (BLOCK below);
  2. both masks are binned 2x2x2 (1.62 um); specks are removed (villi components under 4000 um^3, vessel components
     under 500 um^3); the vessel mask is added to the villi mask so the villi are solid;
  3. each binned mask is blurred lightly (Gaussian, sigma 2.4 um for villi, 1.6 um for vessels) and meshed by marching
     cubes at 0.5, after padding with zeros so the surface is closed where tissue meets the block faces;
  4. for the cut version the blurred villi field is set to zero in front of one plane BEFORE meshing, so the cut is
     closed by a flat face;
  5. meshes are welded, thinned with fast_simplification, and the flat faces lying on the block faces / cut plane are
     put in nodes of their own (they are cuts through tissue, not villous surface);
  6. axes are permuted (a proper rotation) and the block centre moved to the origin. Unit: micrometres.
Nothing is modelled: every vertex comes from the two label volumes.

usage: python3 -I build_placenta.py <dl/biad dir> <out dir> [--measure | --measure-only]
"""
import json, os, sys
import numpy as np
from scipy import ndimage as ndi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'molecules'))   # common.save (the GLB writer)
sys.path.insert(1, '/home/user/git_practice/anatomy/pipeline/molecules')
from lib import read_block, bin_mean, surface, thin, weld, area, volume, opening   # noqa: E402

VOXEL = 0.81                                    # um, from the S-BIAD4303 file tables
BLOCK = (400, 1040, 0, 640, 100, 740)           # z0 z1 y0 y1 x0 x1 in voxels of the CROP volume
BIN = 2
# output (X, Y, Z) from data (z, y, x):  X = x,  Y = -y,  Z = z   (a proper rotation: determinant +1)
AXES = np.array([[0, 0, 1], [0, -1, 0], [1, 0, 0]], float)
assert round(np.linalg.det(AXES)) == 1
CUT_Z = 40.0                                    # um: villi in front of this output-Z plane are removed in villi_cut
BUDGET = dict(villi=56000, villi_cut=40000, fetal_vessels=48000)


def clean(mask, min_um3, h):
    lab, n = ndi.label(mask)
    if n == 0: return mask, 0, 0.0
    size = np.bincount(lab.ravel())
    small = size * h ** 3 < min_um3; small[0] = False
    return mask & ~small[lab], int(small.sum()), float(size[small].sum() / max(mask.sum(), 1))


def to_out(v_zyx, shape, h):
    """Vertices in (z, y, x) um measured from the block corner -> output axes, block centre at the origin."""
    c = np.array(shape, float) * h / 2.0 - h / 2.0           # centre of the block in vertex coordinates
    return ((np.asarray(v_zyx, np.float64) - c) @ AXES.T).astype(np.float32)


def split_faces(v, f, half, cut_z=None, tol=1.0):
    """Separate the flat triangles lying on a block face (|coordinate| = half) or on the cut plane from the rest."""
    v = np.asarray(v, np.float64); f = np.asarray(f, np.int64); t = v[f]
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    flat = np.zeros(len(f), bool)
    for ax in range(3):
        for s in (-1, 1):
            flat |= (np.abs(t[:, :, ax] - s * half[ax]) < tol).all(1) & (np.abs(n[:, ax]) > 0.9)
    if cut_z is not None:
        flat |= (np.abs(t[:, :, 2] - cut_z) < tol).all(1) & (np.abs(n[:, 2]) > 0.9)
    def sub(sel):
        idx, inv = np.unique(f[sel], return_inverse=True)
        return v[idx].astype(np.float32), inv.reshape(-1, 3).astype(np.uint32)
    return sub(~flat), sub(flat)


def main():
    src, out = sys.argv[1], sys.argv[2]
    h = VOXEL * BIN
    V = read_block(os.path.join(src, 'DAPHNE-61_167971-CROP_VILLI.tif'), *BLOCK)
    B = read_block(os.path.join(src, 'DAPHNE-61_167971-CROP_VASCULATURE.tif'), *BLOCK)
    assert set(np.unique(V)) <= {0, 1} and set(np.unique(B)) <= {0, 1}
    stats = dict(voxel_um=VOXEL, block_voxels=list(V.shape), block_um=[s * VOXEL for s in V.shape],
                 raw_villi_fraction=float(V.mean()), raw_vessel_fraction=float(B.mean()),
                 vessel_voxels_outside_villi_label=float((B & (1 - V)).sum() / B.sum()))
    fv = bin_mean(V | B, BIN); fb = bin_mean(B, BIN)
    mv, nv, sv = clean(fv >= 0.5, 4000.0, h); mb, nb, sb = clean(fb >= 0.5, 500.0, h)
    stats.update(villi_specks_removed=nv, villi_speck_volume_share=sv, vessel_specks_removed=nb, vessel_speck_volume_share=sb)
    fv = ndi.gaussian_filter(np.where(ndi.binary_dilation(mv, iterations=2), fv, 0), 1.5)
    fb = ndi.gaussian_filter(np.where(ndi.binary_dilation(mb, iterations=2), fb, 0), 1.0)
    shape = fv.shape; half = np.abs(AXES @ (np.array(shape, float) * h / 2.0))

    if '--measure-only' in sys.argv:
        # only the numbers: the mesh entries of an existing measure-placenta.json (triangle counts, cut plane) are kept
        f = os.path.join(out, 'measure-placenta.json'); old = json.load(open(f)) if os.path.exists(f) else {}
        old.update(stats); old.update(measure(V, B, mv, mb, fv, fb, h)); json.dump(old, open(f, 'w'), indent=1); print(json.dumps(old, indent=1)); return
    meshes, raw = {}, {}
    v, f = surface(fv, h); raw['villi'] = len(f)
    v, f = thin(to_out(v, shape, h), f, BUDGET['villi'])
    (meshes['villi'], meshes['villi_block_faces']) = split_faces(v, f, half)

    # the cut: zero the field where output Z > CUT_Z (Z runs along the data z axis)
    zc = (np.arange(shape[0]) * h - (shape[0] * h / 2.0 - h / 2.0)) * AXES[2, 0]
    fc = fv.copy(); fc[zc > CUT_Z] = 0
    v, f = surface(fc, h); raw['villi_cut'] = len(f)
    v = to_out(v, shape, h)
    cut_plane = float(v[:, 2].max())                                      # where marching cubes put the flat cut face
    v, f = thin(v, f, BUDGET['villi_cut'])
    (meshes['villi_cut'], meshes['villi_cut_faces']) = split_faces(v, f, half, cut_plane)

    v, f = surface(fb, h); raw['fetal_vessels'] = len(f)
    meshes['fetal_vessels'] = thin(to_out(v, shape, h), f, BUDGET['fetal_vessels'])

    from common import save
    save(os.path.join(out, 'micro-villi.glb'), {k: (np.asarray(a, np.float32), np.asarray(b, np.uint32)) for k, (a, b) in meshes.items()})
    stats['cut_plane_z_um'] = cut_plane
    stats['triangles'] = {k: int(len(b)) for k, (a, b) in meshes.items()}; stats['triangles_before_thinning'] = raw
    stats['total_triangles'] = int(sum(stats['triangles'].values()))
    stats['bbox_um'] = {k: [np.asarray(a).min(0).round(1).tolist(), np.asarray(a).max(0).round(1).tolist()] for k, (a, b) in meshes.items()}
    os.makedirs(os.path.join(out, 'cache'), exist_ok=True)
    np.savez(os.path.join(out, 'cache', 'placenta_meshes.npz'), **{k + '_v': a for k, (a, b) in meshes.items()}, **{k + '_f': b for k, (a, b) in meshes.items()})

    if '--measure' in sys.argv:
        stats.update(measure(V, B, mv, mb, fv, fb, h))
    json.dump(stats, open(os.path.join(out, 'measure-placenta.json'), 'w'), indent=1)
    print(json.dumps(stats, indent=1))


def measure(V, B, mv, mb, fv, fb, h):
    """Numbers from the block.

    Calibres are LOCAL THICKNESS, volume-weighted: a voxel has calibre >= D if it lies inside some ball of diameter D
    that fits in the mask (a morphological opening, done with distance transforms). In voxel terms a tube d voxels wide
    survives an opening of radius r when d > 2r - 1, so the radius used for a calibre D is (D / voxel + 1) / 2.
    (A skeleton-based version was tried and dropped: the masks are rough and the skeleton is mostly spurs.)"""
    m = {}
    block_um3 = float(np.prod(np.array(mv.shape) * h))
    m['block_volume_mm3'] = block_um3 * 1e-9
    m['villous_volume_fraction'] = float(mv.mean())
    m['vessel_share_of_villous_volume'] = float(mb.sum() / mv.sum())
    m['intervillous_space_fraction'] = float(1 - mv.mean())
    vv = mv.sum() * h ** 3; vb = mb.sum() * h ** 3
    # villous surface (boundary with the intervillous space only: no padding, so block faces add nothing)
    v, f = surface(fv, h, pad=False); a = area(v, f)
    m['villous_surface_mm2'] = a * 1e-6
    m['villous_surface_per_block_volume_mm2_per_mm3'] = a / block_um3 * 1e3
    m['villous_surface_per_villous_volume_mm2_per_mm3'] = a / vv * 1e3
    m['villus_mean_calibre_4V_over_S_um'] = float(4 * vv / a)
    v, f = surface(fb, h, pad=False); ab = area(v, f)
    m['vessel_lumen_volume_mm3'] = float(vb * 1e-9); m['vessel_lumen_surface_mm2'] = ab * 1e-6
    m['vessel_mean_calibre_4V_over_S_um'] = float(4 * vb / ab)
    m['vessel_length_mm_if_uniform_cylinders_S2_over_4piV'] = float(ab ** 2 / (4 * np.pi * vb) * 1e-3)
    lab, n = ndi.label(mb); m['vessel_components'] = int(n)
    size = np.bincount(lab.ravel())[1:]; m['largest_vessel_component_share'] = float(size.max() / size.sum())
    lab, n = ndi.label(mv); size = np.bincount(lab.ravel())[1:]
    m['villi_components'] = int(n); m['largest_villi_component_share'] = float(size.max() / size.sum())
    del lab

    def median_from(cum):                       # cum: {D: share of volume with calibre >= D}; D where the share is 0.5
        D = np.array(sorted(cum)); sh = np.array([cum[d] for d in D])
        if sh[0] < 0.5: return None
        return float(np.interp(0.5, sh[::-1], D[::-1]))

    # villi, on the 2x-binned mask (1.62 um)
    d = ndi.distance_transform_edt(mv)
    m['thickest_villus_inscribed_diameter_um'] = float((2 * d.max() - 1) * h)
    cum = {}
    for D in (20, 30, 40, 50, 60, 80, 100, 125, 150, 200):
        r = (D / h + 1) / 2
        o = (ndi.distance_transform_edt(~(d > r)) <= r) & mv
        cum[D] = float(o.sum() / mv.sum())
        if D == 80: thick = o
    # how much of the thick villi (calibre at least 80 um) and of the thin ones the vessel label fills
    m['vessel_share_of_villi_with_calibre_at_least_80um'] = float((mb & thick).sum() / thick.sum())
    m['vessel_share_of_villi_with_calibre_under_80um'] = float((mb & mv & ~thick).sum() / (mv & ~thick).sum())
    m['villous_volume_share_with_calibre_at_least_um'] = cum
    m['villus_calibre_volume_weighted_median_um'] = median_from(cum)
    m['villous_volume_share_by_calibre'] = {'under_40um': 1 - cum[40], '40_to_80um': cum[40] - cum[80], '80_to_150um': cum[80] - cum[150], 'over_150um': cum[150]}
    del d

    # vessels: fine calibres at full resolution (0.81 um) in 64 tiles with a 24-voxel halo (exact for radii under 12
    # voxels); coarse calibres on the 2x-binned mask
    Bc = B.astype(bool)
    lab, n = ndi.label(Bc); size = np.bincount(lab.ravel()); small = size * VOXEL ** 3 < 500.0; small[0] = False; Bc &= ~small[lab]
    del lab
    fine = (4, 5, 6, 8, 10, 12.5, 15); T, halo = 160, 24            # 64 tiles: keeps the peak memory near 2.5 GB
    kept = {D: 0 for D in fine}; total = int(Bc.sum())
    for z0 in range(0, Bc.shape[0], T):
        for y0 in range(0, Bc.shape[1], T):
            for x0 in range(0, Bc.shape[2], T):
                lo = np.maximum(np.array([z0, y0, x0]) - halo, 0); hi = np.minimum(np.array([z0, y0, x0]) + T + halo, Bc.shape)
                sub = Bc[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]]
                core = tuple(slice(o - l, o - l + T) for o, l in zip((z0, y0, x0), lo))
                d = ndi.distance_transform_edt(sub).astype(np.float32)
                for D in fine:
                    r = (D / VOXEL + 1) / 2
                    kept[D] += int(((ndi.distance_transform_edt(~(d > r)) <= r) & sub)[core].sum())
                del d
    cum = {D: kept[D] / total for D in fine}
    d = ndi.distance_transform_edt(mb)
    m['widest_vessel_inscribed_diameter_um'] = float((2 * d.max() - 1) * h)
    for D in (20, 30, 40, 50, 60):
        r = (D / h + 1) / 2
        cum[D] = float(((ndi.distance_transform_edt(~(d > r)) <= r) & mb).sum() / mb.sum())
    m['vessel_volume_share_with_calibre_at_least_um'] = cum
    m['vessel_calibre_volume_weighted_median_um'] = median_from(cum)
    m['vessel_volume_share_by_calibre'] = {'under_5um': 1 - cum[5], '5_to_10um': cum[5] - cum[10], '10_to_20um': cum[10] - cum[20], '20_to_50um': cum[20] - cum[50], 'over_50um': cum[50]}
    return m


if __name__ == '__main__':
    main()
