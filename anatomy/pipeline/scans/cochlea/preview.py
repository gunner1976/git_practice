"""preview.png: the nodes of micro-cochlea.glb from a few directions, to look at.
usage: python3 preview.py <cache dir of build.py> <out.png>      (reads <cache>/parts.npz; render.py is the small renderer of pipeline/scans/lung)"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, render
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Patch
z = np.load(os.path.join(sys.argv[1], 'parts.npz')); names = sorted({k[:-2] for k in z.files if k.endswith(('_v', '_f'))})
P = {n: (z[n + '_v'], z[n + '_f']) for n in names}
C = {'ihc_base': (0.75, 0.3, 0.25), 'ihc_middle': (0.3, 0.6, 0.3), 'ihc_apex': (0.25, 0.4, 0.8), 'sgn_base': (0.8, 0.7, 0.3), 'sgn_middle': (0.8, 0.7, 0.3), 'sgn_apex': (0.8, 0.7, 0.3),
     'spiral_ganglion': (0.8, 0.7, 0.3), 'ganglion_other': (0.6, 0.45, 0.65)}
sel = lambda *k: {n: P[n] for n in names if n.startswith(k)}
half = max(np.abs(v).max() for v, f in P.values()) * 1.05
views = [('everything from +z (front)', P, 0, 0), ('from above the front (the opening view)', P, 15, 40), ('straight down the axis from the apex', P, 0, 90),
         ('hair cells only, from above the front', sel('ihc'), 15, 40), ('from the right (+x)', P, -90, 0), ('from behind (-z)', P, 180, 15)]
fig, ax = plt.subplots(2, 3, figsize=(21, 14.6))
for a, (t, parts, az, el) in zip(ax.ravel(), views):
    a.imshow(render.render(parts, C, az, el, size=900, half=half)); a.set_title(t, fontsize=13); a.axis('off')
ax[0, 0].plot([60, 60 + 200 * (450 - 4) / half], [870, 870], 'k-', lw=3); ax[0, 0].text(60, 855, '200 um', fontsize=12)
fig.legend(handles=[Patch(color=C[n], label=n) for n in names], loc='lower center', ncol=7, fontsize=13, frameon=False)
plt.subplots_adjust(left=0.005, right=0.995, top=0.97, bottom=0.04, wspace=0.01, hspace=0.06); plt.savefig(sys.argv[2], dpi=70); plt.close(fig)
# a close look at one stretch of the row and the ganglion beside it
if len(sys.argv) > 3:
    v = P['ihc_apex'][0]; c = v[-len(v) // 6:].mean(0)                                   # near the apical end, where row and ganglion are closest
    near = {}
    for n, (vv, ff) in P.items():
        m = np.linalg.norm(vv - c, axis=1) < 170; keep = m[ff].all(1)
        if keep.any(): near[n] = (vv - c, ff[keep])
    fig, ax = plt.subplots(1, 2, figsize=(20, 10))
    for a, (az, el) in zip(ax, [(15, 40), (140, 10)]): a.imshow(render.render(near, C, az, el, size=1000, half=175)); a.axis('off')
    plt.tight_layout(); plt.savefig(sys.argv[3], dpi=70)
