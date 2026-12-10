"""preview-fetalheart.png from the meshes saved by build_heart.py. usage: preview_heart.py <work dir>"""
import os, sys, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import render
import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
from matplotlib.patches import Patch
w = sys.argv[1]; z = np.load(os.path.join(w, 'cache', 'heart_meshes.npz'))
M = {k[:-2]: (z[k], z[k[:-2] + '_f']) for k in z.files if k.endswith('_v')}
col = dict(ivc='#3b6fd4', svc='#5b8def', left_pulmonary_artery='#7a5cc7', right_pulmonary_artery='#9b7fe0', aorta_ascending_and_arch='#d0342c',
           arterial_duct='#f2c200', aorta_descending='#a31d16', pulmonary_trunk='#5a3fb0', left_subclavian_artery='#e8743b', brachiocephalic_artery='#f08a4b',
           left_common_carotid_artery='#f5a06a', pulmonary_veins='#e2559a', azygos_vein='#2aa7a0', innominate_vein='#49c2d6', left_ventricle='#c94f4f',
           left_atrium='#e59a9a', right_ventricle='#4f6fc9', right_atrium='#9ab0e5', trachea='#bdbdbd')
fig, ax = plt.subplots(2, 3, figsize=(24, 17))
views = [('front (anterior, +z toward viewer; fetus\'s left is on the right)', 0, 0), ('from the fetus\'s left', -90, 0), ('back (posterior)', 180, 0), ('from above-front-left', -35, 30)]
for a, (t, yaw, pitch) in zip(ax.ravel(), views):
    render(a, M, col, yaw=yaw, pitch=pitch); a.set_title(t); a.set_xlabel('mm')
ves = {k: v for k, v in M.items() if k not in ('left_ventricle', 'right_ventricle', 'left_atrium', 'right_atrium', 'trachea')}
render(ax[1, 1], ves, col, yaw=-90, pitch=0); ax[1, 1].set_title('vessels only, from the fetus\'s left (duct joins pulmonary trunk to descending aorta)')
render(ax[1, 2], ves, col, yaw=0, pitch=0); ax[1, 2].set_title('vessels only, front')
fig.legend(handles=[Patch(color=c, label=n) for n, c in col.items()], loc='lower center', ncol=7, fontsize=11)
plt.tight_layout(rect=(0, 0.06, 1, 1)); plt.savefig(os.path.join(w, 'preview-fetalheart.png'), dpi=60)
