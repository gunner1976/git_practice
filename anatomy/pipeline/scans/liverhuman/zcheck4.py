"""Slice spacing, check 4: mitochondria point every way, so over many of them the mean extent along the stack axis should
equal the mean extent along x and along y. Mitochondria of a 32 x 32 um window read at 32 nm in x, y and every second slice."""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
from scipy import ndimage as ndi
red = sys.argv[1]
m = np.load(f'{red}/mito_f4_4000_8000_9000_13000.npy', mmap_mode='r')
b = np.asarray(m[:, :512, :512]) > 127; print(b.shape, 'share %.3f' % b.mean())
lab, n = ndi.label(b); obj = ndi.find_objects(lab); cnt = np.concatenate([[0], ndi.sum_labels(b, lab, np.arange(1, n + 1))])
rows = []
for i, sl in enumerate(obj):
    if sl[0].start == 0 or sl[0].stop == b.shape[0] or sl[1].start == 0 or sl[1].stop == b.shape[1] or sl[2].start == 0 or sl[2].stop == b.shape[2]: continue
    v = cnt[i + 1] * 0.032 * 0.032 * 0.1
    if v < 0.05: continue
    rows.append((v, (sl[0].stop - sl[0].start) * 2, (sl[1].stop - sl[1].start) * 0.032, (sl[2].stop - sl[2].start) * 0.032))
r = np.array(rows); print('whole pieces', len(r), 'median volume at 50 nm %.2f um3' % np.median(r[:, 0]))
for lo, hi in ((0.05, 0.5), (0.5, 2), (2, 1e9), (0.05, 1e9)):
    s = r[(r[:, 0] >= lo) & (r[:, 0] < hi)]
    if len(s) < 5: continue
    print('volume %.2f-%.0f um3: n %4d  mean slices %.1f  mean y %.3f um  mean x %.3f um  -> nm per slice for equal extents: %.1f (mean), %.1f (medians)' % (lo, hi, len(s), s[:, 1].mean(), s[:, 2].mean(), s[:, 3].mean(),
          1000 * (s[:, 2].mean() + s[:, 3].mean()) / 2 / s[:, 1].mean(), 1000 * (np.median(s[:, 2]) + np.median(s[:, 3])) / 2 / np.median(s[:, 1])))
print('peak MB', lowmem.peak_mb())
