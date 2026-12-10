"""preview-placenta.png from the meshes saved by build_placenta.py. usage: preview_placenta.py <work dir>"""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import render
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
w = sys.argv[1]; z = np.load(os.path.join(w, 'cache', 'placenta_meshes.npz'))
M = {k[:-2]: (z[k], z[k[:-2] + '_f']) for k in z.files if k.endswith('_v')}
col = dict(villi='#e3b2a7', villi_block_faces='#8c5a55', villi_cut='#e3b2a7', villi_cut_faces='#8c5a55', fetal_vessels='#c0392b')
fig, ax = plt.subplots(2, 3, figsize=(24, 16))
P = lambda *names: {n: M[n] for n in names}
render(ax[0, 0], P('villi', 'villi_block_faces'), col); ax[0, 0].set_title('villi + villi_block_faces (front, +z toward viewer)')
render(ax[0, 1], P('villi_cut', 'villi_cut_faces', 'fetal_vessels'), col); ax[0, 1].set_title('villi_cut + villi_cut_faces + fetal_vessels (front)')
render(ax[0, 2], P('fetal_vessels'), col); ax[0, 2].set_title('fetal_vessels only (front)')
render(ax[1, 0], P('villi', 'villi_block_faces'), col, yaw=-35, pitch=25); ax[1, 0].set_title('villi + block faces, oblique')
render(ax[1, 1], P('villi_cut', 'villi_cut_faces', 'fetal_vessels'), col, yaw=-35, pitch=25); ax[1, 1].set_title('cut + vessels, oblique')
render(ax[1, 2], P('villi_cut', 'fetal_vessels'), col, yaw=35, pitch=20); ax[1, 2].set_title('villi_cut WITHOUT the flat faces + vessels (back faces culled)')
for a in ax.ravel(): a.set_xlabel('micrometres')
plt.tight_layout(); plt.savefig(os.path.join(w, 'preview-placenta.png'), dpi=60)
