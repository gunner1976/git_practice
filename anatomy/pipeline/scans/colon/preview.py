"""preview.png: the nodes of micro-crypts.glb from a few directions, to look at.   python3 -I preview.py <work dir>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, render
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Patch
W = sys.argv[1] if len(sys.argv) > 1 else '.'
z = np.load(os.path.join(W, 'cache', 'parts.npz')); names = sorted({k[:-2] for k in z.files})
P = {n: (z[n + '_v'], z[n + '_f']) for n in names}
C = {'mucosa': (0.80, 0.56, 0.52), 'crypts': (0.85, 0.72, 0.25), 'band': (0.35, 0.65, 0.4), 'submucosa': (0.75, 0.75, 0.82), 'vessels': (0.8, 0.15, 0.15), 'muscle': (0.6, 0.3, 0.3)}
sel = lambda *k: {n: P[n] for n in k if n in P}
half = 1500.0
views = [('everything, seen from +z', P, 0, 0), ('everything, turned, from above', P, 35, 30),
         ('crypts and band only, from +z', sel('crypts', 'band'), 0, 10), ('mucosa only, from above and front', sel('mucosa'), 20, 50),
         ('band, vessels, muscle', sel('band', 'vessels', 'muscle'), 35, 20), ('everything from behind (-z), from above', P, 200, 35)]
fig, ax = plt.subplots(2, 3, figsize=(21, 14.6))
for a, (t, parts, az, el) in zip(ax.ravel(), views):
    a.imshow(render.render(parts, C, az, el, size=900, half=half)); a.set_title(t, fontsize=13); a.axis('off')
ax[0, 0].plot([60, 60 + 500 * (450 - 4) / half], [870, 870], 'k-', lw=3); ax[0, 0].text(60, 855, '500 um', fontsize=12)
fig.legend(handles=[Patch(color=C[n], label=n) for n in C if n in P], loc='lower center', ncol=7, fontsize=13, frameon=False)
plt.subplots_adjust(left=0.005, right=0.995, top=0.97, bottom=0.04, wspace=0.01, hspace=0.06); plt.savefig(os.path.join(W, 'preview.png'), dpi=70); plt.close(fig)
# a close view of the mucosa
fig, ax = plt.subplots(1, 2, figsize=(20, 10))
top = {n: (v[0] - np.array([0, 900, 0], np.float32), v[1]) for n, v in sel('mucosa', 'crypts', 'band').items()}
for a, (t, az, el) in zip(ax, (('mucosa, crypts, band: from +z', 0, 5), ('from above and the right', 40, 40))):
    a.imshow(render.render(top, C, az, el, size=1100, half=720)); a.set_title(t); a.axis('off')
plt.subplots_adjust(left=0.005, right=0.995, top=0.96, bottom=0.01, wspace=0.01); plt.savefig(os.path.join(W, 'preview_top.png'), dpi=70); plt.close(fig)
print('peak MB', lowmem.peak_mb())
