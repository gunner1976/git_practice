"""Optional check, not used for the meshes: the outlines of the two masks over the fluorescence stacks of some time
points, at four heights, and how much of the DNA signal lies inside the chromatin mask.
    python3 -I check_raw.py <work dir>/dl <out.png> 1 12 16 19 20 24 40
What it showed for this cell: the masks follow the images; at T19 (27.0 min) the images show two sets of chromosomes
already apart while the mask is one piece; the cell mask is smoother than the furrow seen in the dextran channel."""
import sys, numpy as np, tifffile
from skimage import measure
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
D, out = sys.argv[1], sys.argv[2]; ts = [int(x) for x in sys.argv[3:]]
fig, ax = plt.subplots(4, len(ts) * 2, figsize=(3.2 * len(ts) * 2, 13), squeeze=False)
for i, t in enumerate(ts):
    raw = tifffile.imread(f'{D}/raw/T{t:04d}.tif').reshape(3, 31, 256, 256); m = tifffile.imread(f'{D}/mask/T{t:04d}.tif').reshape(2, 31, 256, 256)   # raw channels: POI, NUC, NEG_Dextran
    zc = int(round(np.average(np.arange(31), weights=m[0].sum((1, 2)))))
    ys, xs = np.nonzero(m[1].any(0)); y0, y1, x0, x1 = max(ys.min() - 8, 0), ys.max() + 8, max(xs.min() - 8, 0), xs.max() + 8
    for r, z in enumerate([3, max(zc - 4, 0), zc, min(zc + 5, 30)]):
        for c, (ch, mk, nm) in enumerate(((1, 0, 'DNA + NUC mask'), (2, 1, 'dextran + CELL mask'))):
            a = ax[r, 2 * i + c]; a.imshow(raw[ch, z, y0:y1, x0:x1], cmap='gray'); a.axis('off'); a.set_title(f'T{t} slice {z} {nm}', fontsize=8)
            for cn in measure.find_contours(m[mk, z, y0:y1, x0:x1].astype(float), 0.5): a.plot(cn[:, 1], cn[:, 0], 'r-', lw=0.8)
    dna = raw[1].astype(float); s = np.clip(dna - np.median(dna[m[1] == 0]), 0, None); dex = raw[2].astype(float)
    print('T%02d: %.0f %% of the DNA signal of the cell (above the background outside it) lies inside the chromatin mask; mean DNA signal inside the mask %.0f, in the rest of the cell %.0f; dextran inside the cell mask %.0f, outside %.0f'
          % (t, 100 * s[m[0] > 0].sum() / s[m[1] > 0].sum(), dna[m[0] > 0].mean(), dna[(m[1] > 0) & (m[0] == 0)].mean(), dex[m[1] > 0].mean(), dex[m[1] == 0].mean()))
fig.savefig(out, dpi=70, bbox_inches='tight')
