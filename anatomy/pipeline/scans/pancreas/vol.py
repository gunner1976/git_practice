"""The downloaded slices as one small volume. Each slice (1942 x 1900, 16 bit, 0.65 um) is read on its own, binned 4 x 4
in its plane (mean) and stored as 8 bit; every 4th slice was downloaded, so the grid is 2.6 um in all three directions.
Five arrays (z, y, x), all uint8:  grey = (mean - LO) / (HI - LO) * 255, clipped to 1..255;  fine = the standard
deviation of the 16 pixels of each 4 x 4 cell, / 40 (the fine grain: noise in paraffin, more in tissue);
dark, bright = how many of the 16 pixels of the cell, after a Gaussian blur of 1 pixel, are below DARK or above BRIGHT
(the dark gaps and bright cells of acinar tissue; an islet has almost no dark pixels, paraffin has neither);
inside = 1 where the authors' mask left the core (raw value not 0 in at least 12 of the 16 pixels).
  vol.py <raw-dir> <first> <last> <step> <out.npz>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
import scipy.ndimage as ndi
from PIL import Image
LO, HI, BIN, VOX = 10000.0, 56000.0, 4, 0.65
DARK, BRIGHT = 24500.0, 36000.0
def read(path):
    a = np.asarray(Image.open(path)); assert a.shape == (1942, 1900) and a.dtype == np.uint16, (path, a.shape, a.dtype); return a
def cells(a):
    h, w = a.shape[0] // BIN * BIN, a.shape[1] // BIN * BIN
    return a[:h, :w].reshape(h // BIN, BIN, w // BIN, BIN).transpose(0, 2, 1, 3).reshape(h // BIN, w // BIN, BIN * BIN)
def binned(a):
    b = cells(a).astype(np.float32)
    m = b.mean(2); s = b.std(2); ins = (b > 0).sum(2) >= 12
    g = np.clip((m - LO) / (HI - LO) * 255, 1, 255).astype(np.uint8); g[~ins] = 0
    sm = ndi.gaussian_filter(a.astype(np.float32), 1.0)
    dk = cells(sm < DARK).sum(2).astype(np.uint8); br = cells(sm > BRIGHT).sum(2).astype(np.uint8); dk[~ins] = 0; br[~ins] = 0
    return g, np.clip(s / 40, 0, 255).astype(np.uint8), ins.astype(np.uint8), dk, br
if __name__ == '__main__':
    d, a, b, st, out = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
    ks = list(range(a, b + 1, st)); G = F = I = D = B = None
    for i, k in enumerate(ks):
        g, f, ins, dk, br = binned(read(os.path.join(d, 'slice_%04d.tiff' % k)))
        if G is None: G = np.zeros((len(ks),) + g.shape, np.uint8); F = np.zeros_like(G); I = np.zeros_like(G); D = np.zeros_like(G); B = np.zeros_like(G)
        G[i], F[i], I[i], D[i], B[i] = g, f, ins, dk, br
    np.savez_compressed(out, grey=G, fine=F, inside=I, dark=D, bright=B, slices=np.array(ks), voxel_um=VOX * BIN, step_um=VOX * st)
    print(G.shape, 'peak MB', round(lowmem.peak_mb()))
