"""preview.png from the meshes saved by build.py.   usage: python3 -I preview.py <work dir>"""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mitolib import render
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
w = sys.argv[1]; z = np.load(os.path.join(w, 'meshes.npz'))
M = {k[:-2]: (z[k], z[k[:-2] + '_f']) for k in z.files if k.endswith('_v')}
def finer(v, f, n=3):
    # for this drawing only: the long thin triangles of the flat faces are split, or the painter's sorting draws them over the chromatin
    for _ in range(n):
        a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]; k = len(v); m = len(f); v = np.concatenate([v, (a + b) / 2, (b + c) / 2, (c + a) / 2]); ab, bc, ca = k + np.arange(m), k + m + np.arange(m), k + 2 * m + np.arange(m)
        f = np.concatenate([np.stack([f[:, 0], ab, ca], 1), np.stack([ab, f[:, 1], bc], 1), np.stack([ca, bc, f[:, 2]], 1), np.stack([ab, bc, ca], 1)])
    return v, f
M = {k: (finer(*m) if k.startswith('cellcut') else m) for k, m in M.items()}
col = lambda n: '#7b4bb5' if n.startswith('chromatin') else '#55707f' if n.startswith('cellcut') else '#8fb3c7'
fig, ax = plt.subplots(4, 1, figsize=(22, 26))
render(ax[0], M, col); ax[0].set_title('all nodes, seen from +z (from above the glass): chromatin, cell (cut), cut face')
render(ax[1], M, col, yaw=0, pitch=-50); ax[1].set_title('tilted 50 degrees: looking from in front and above')
render(ax[2], {k: v for k, v in M.items() if not k.startswith('cellcut')}, col, pitch=-50); ax[2].set_title('without the cut faces: the open cell walls (back faces culled, so the inside of the wall is not drawn)')
render(ax[3], {k: v for k, v in M.items() if k.startswith('chromatin')}, col, pitch=-70); ax[3].set_title('chromatin only, tilted 70 degrees')
for a in ax: a.set_xlabel('micrometres')
plt.tight_layout(); plt.savefig(os.path.join(w, 'preview.png'), dpi=55)
