"""preview.png: the nodes of micro-tubules.glb from a few directions, to look at.   python3 preview.py <work dir>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, render
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Patch
W = sys.argv[1] if len(sys.argv) > 1 else '.'
z = np.load(os.path.join(W, 'cache', 'parts.npz')); names = sorted({k[:-2] for k in z.files})
P = {n: (z[n + '_v'], z[n + '_f']) for n in names}
C = {'tubules_cut': (0.80, 0.62, 0.50), 'tubules_cut_faces': (0.52, 0.36, 0.30), 'tubule_a': (0.25, 0.5, 0.9), 'tubule_b': (0.3, 0.72, 0.45), 'tubule_c': (0.85, 0.7, 0.2),
     'interstitium': (0.62, 0.62, 0.7), 'vessels': (0.8, 0.12, 0.12)}
sel = lambda *k: {n: P[n] for n in k if n in P}
half = 1000.0; fol = ('tubule_a', 'tubule_b', 'tubule_c')
views = [('everything, seen from +z (the cut plane faces you)', P, 0, 0), ('everything, turned', P, 35, 20),
         ('packed tubules and their cut faces only', sel('tubules_cut', 'tubules_cut_faces'), 35, 20), ('followed tubules and vessels only', sel(*fol, 'vessels'), 35, 20),
         ('interstitium and vessels only', sel('interstitium', 'vessels'), 35, 20), ('everything from behind (-z)', P, 200, 15)]
fig, ax = plt.subplots(2, 3, figsize=(21, 14.6))
for a, (t, parts, az, el) in zip(ax.ravel(), views):
    a.imshow(render.render(parts, C, az, el, size=900, half=half)); a.set_title(t, fontsize=13); a.axis('off')
ax[0, 0].plot([60, 60 + 500 * (450 - 4) / half], [870, 870], 'k-', lw=3); ax[0, 0].text(60, 855, '500 um', fontsize=12)
fig.legend(handles=[Patch(color=C[n], label=n) for n in C if n in P], loc='lower center', ncol=7, fontsize=13, frameon=False)
plt.subplots_adjust(left=0.005, right=0.995, top=0.97, bottom=0.04, wspace=0.01, hspace=0.06); plt.savefig(os.path.join(W, 'preview.png'), dpi=70); plt.close(fig)
print('peak MB', lowmem.peak_mb())
