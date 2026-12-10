"""preview.png: the nodes of micro-lungblock.glb from a few directions, to look at.   python3 preview.py <work dir>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, render
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Patch
W = sys.argv[1] if len(sys.argv) > 1 else '.'
z = np.load(os.path.join(W, 'cache', 'parts.npz')); names = sorted({k[:-2] for k in z.files})
P = {n: (z[n + '_v'], z[n + '_f']) for n in names}
C = {'walls_cut': (0.86, 0.60, 0.58), 'walls_cut_faces': (0.55, 0.33, 0.33), 'airspace_duct': (0.25, 0.5, 0.9), 'airspace_duct_next': (0.3, 0.75, 0.8),
     'airspace_side': (0.6, 0.8, 0.4), 'vessel': (0.8, 0.12, 0.12)}
sel = lambda *k: {n: P[n] for n in k if n in P}
half = 380 * 1.6; walls = ('walls_cut', 'walls_cut_faces')
views = [('everything, seen from +z (the cut plane faces you)', P, 0, 0), ('everything, turned', P, 30, 20),
         ('walls and their cut faces only, from +z', sel(*walls), 0, 0), ('walls, cut faces and vessel, turned', sel(*walls, 'vessel'), 30, 20),
         ('casts and vessel without the walls, turned', sel('airspace_duct', 'airspace_duct_next', 'airspace_side', 'vessel'), 30, 20),
         ('everything from behind (-z)', P, 200, 15)]
fig, ax = plt.subplots(2, 3, figsize=(21, 14.6))
for a, (t, parts, az, el) in zip(ax.ravel(), views):
    a.imshow(render.render(parts, C, az, el, size=900, half=half)); a.set_title(t, fontsize=13); a.axis('off')
ax[0, 0].plot([60, 60 + 200 * (450 - 4) / half], [870, 870], 'k-', lw=3); ax[0, 0].text(60, 855, '200 um', fontsize=12)
fig.legend(handles=[Patch(color=C[n], label=n) for n in C if n in P], loc='lower center', ncol=6, fontsize=13, frameon=False)
plt.subplots_adjust(left=0.005, right=0.995, top=0.97, bottom=0.04, wspace=0.01, hspace=0.06); plt.savefig(os.path.join(W, 'preview.png'), dpi=70); plt.close(fig)
