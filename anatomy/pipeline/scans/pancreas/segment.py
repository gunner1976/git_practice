"""Parts the small volume (vol.py) into: 0 outside the core, 1 tissue that is not islet (exocrine tissue with its
ducts, vessels and connective tissue), 2 paraffin-filled space, 3 islet. Rules, not labels:
 paraffin: the fine grain (spread of the 16 pixels of a cell) is at the noise level;
 islet:    tissue with almost no dark pixels (acinar tissue has dark gaps between its bright cells, connective
           tissue has dark lines; an islet is even grey with small bright dots), in a compact piece at least MIN_UM
           across. The share of dark pixels is taken over the tissue within a cube of WIN voxels.
  segment.py <vol.npz> <out.npz>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, scipy.ndimage as ndi
FINE_PARAFFIN = 42        # smoothed fine grain below this: paraffin (tissue about 55 to 80, paraffin about 28)
WIN = 9                   # window of the dark share, voxels (23 um)
SEED, GROW = 0.030, 0.045 # an islet starts where the share of dark pixels is under SEED, and grows to GROW
                          # (measured: islets 0.014 and 0.023; connective tissue 0.08 to 0.13; acinar tissue 0.055 to 0.16)
EDGE, REACH = 0.075, 5    # then its edge is moved out to where the share is EDGE (half way to the tissue round it), at most REACH voxels
MIN_UM = 40.0             # smallest piece kept as an islet: diameter of the ball of equal volume
def ball(r):
    z, y, x = np.ogrid[-r:r + 1, -r:r + 1, -r:r + 1]; return (x * x + y * y + z * z) <= r * r + 0.5
def run(F, I, D, vox, seed_t=SEED, grow_t=GROW, edge_t=EDGE, reach=REACH, fine_t=FINE_PARAFFIN):
    inside = ndi.binary_erosion(I > 0, np.ones((1, 9, 9), bool))          # 10 um in from the masked rim of the core
    fs = ndi.gaussian_filter(F.astype(np.float32), 1.0)
    par = (fs < fine_t) & inside; del fs
    par = ndi.binary_opening(par, ball(1)); par = ndi.binary_closing(par, ball(1)) & inside
    tissue = inside & ~par
    num = ndi.uniform_filter(np.where(tissue, D, 0).astype(np.float32) / 16, WIN); den = ndi.uniform_filter(tissue.astype(np.float32), WIN)
    share = np.where(den > 0.6, num / np.maximum(den, 1e-3), 1.0).astype(np.float32); del num, den
    seed = ndi.binary_opening((share < seed_t) & tissue, ball(3))
    grow = (share < grow_t) & tissue
    lab, n = ndi.label(grow); keep = np.unique(lab[seed]); keep = keep[keep > 0]
    isl = np.isin(lab, keep); del lab
    isl = ndi.binary_opening(isl, ball(3)); isl = ndi.binary_closing(isl, ball(2)) & tissue
    isl = ndi.binary_dilation(isl, ball(reach)) & (share < edge_t) & tissue
    isl = ndi.binary_opening(isl, ball(2)); isl = ndi.binary_closing(isl, ball(2))
    isl = ndi.binary_fill_holes(isl) & inside
    lab, n = ndi.label(isl); vol = ndi.sum(isl, lab, np.arange(1, n + 1)) * vox ** 3
    ok = np.flatnonzero((6 * vol / np.pi) ** (1 / 3) >= MIN_UM) + 1
    isl = np.isin(lab, ok)
    out = np.zeros(F.shape, np.uint8); out[inside] = 1; out[par & ~isl] = 2; out[isl] = 3
    return out, share
if __name__ == '__main__':
    d = np.load(sys.argv[1]); out, share = run(d['fine'], d['inside'], d['dark'], float(d['voxel_um']))
    np.savez_compressed(sys.argv[2], label=out, share=(np.clip(share * 4, 0, 1) * 255).astype(np.uint8))
    n = [int((out == k).sum()) for k in range(4)]; print('voxels outside/tissue/paraffin/islet', n, 'peak MB', round(lowmem.peak_mb()))
