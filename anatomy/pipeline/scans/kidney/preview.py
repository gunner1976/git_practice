"""preview.png: the nodes of micro-cortexkidney.glb from a few directions, to look at.   python3 -I preview.py <work dir>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, render
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Patch
W = sys.argv[1] if len(sys.argv) > 1 else '.'
z = np.load(os.path.join(W, 'cache', 'parts.npz')); names = sorted({k[:-2] for k in z.files})
P = {n: (z[n + '_v'], z[n + '_f']) for n in names}
C = {'tufts': (0.8, 0.2, 0.18), 'capsules': (0.85, 0.7, 0.5), 'solid_bodies': (0.55, 0.5, 0.6), 'artery_lumen': (0.6, 0.05, 0.1), 'artery_wall': (0.9, 0.55, 0.55), 'tubule_lumens': (0.75, 0.6, 0.35),
     'lumen_cut_faces': (0.45, 0.35, 0.2), 'lumen_a': (0.25, 0.5, 0.9), 'lumen_b': (0.3, 0.72, 0.45), 'lumen_c': (0.85, 0.75, 0.2)}
sel = lambda *k: {n: P[n] for n in k if n in P}
half = 1150.0
views = [('everything, seen from +z', P, 0, 0), ('everything, turned', P, 35, 20), ('tufts, capsules, solid bodies', sel('tufts', 'capsules', 'solid_bodies'), 0, 0),
         ('tufts in their cups, closer', sel('tufts', 'capsules', 'solid_bodies'), 15, 10), ('lumens, followed lumens, artery', sel('tubule_lumens', 'lumen_cut_faces', 'lumen_a', 'lumen_b', 'lumen_c', 'artery_lumen', 'artery_wall'), 35, 20), ('everything from behind (-z)', P, 200, 15)]
fig, ax = plt.subplots(2, 3, figsize=(21, 14.6))
for k, (a, (t, parts, az, el)) in enumerate(zip(ax.ravel(), views)):
    a.imshow(render.render(parts, C, az, el, size=900, half=half if k != 3 else 600.0)); a.set_title(t, fontsize=13); a.axis('off')
ax[0, 0].plot([60, 60 + 500 * (450 - 4) / half], [870, 870], 'k-', lw=3); ax[0, 0].text(60, 855, '500 um', fontsize=12)
fig.legend(handles=[Patch(color=C[n], label=n) for n in C if n in P], loc='lower center', ncol=10, fontsize=12, frameon=False)
plt.subplots_adjust(left=0.005, right=0.995, top=0.97, bottom=0.04, wspace=0.01, hspace=0.06); plt.savefig(os.path.join(W, 'preview.png'), dpi=70); plt.close(fig)
print('peak MB', lowmem.peak_mb())
