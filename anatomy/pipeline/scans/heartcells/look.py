"""Pictures of sections of a renumbered label volume, to look at.  usage: look.py work 160130_2"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
out, stack = sys.argv[1:3]
vol = np.load(os.path.join(out, stack + '_labels.npy'), mmap_mode='r'); nz = vol.shape[0]
rng = np.random.default_rng(3); lut = rng.uniform(0.25, 1, (int(vol.max()) + 1, 3)); lut[0] = 0
fig, ax = plt.subplots(2, 3, figsize=(18, 12))
for a, k in zip(ax.ravel()[:4], [10, nz // 3, 2 * nz // 3, nz - 10]):
    a.imshow(lut[np.asarray(vol[k])]); a.set_title('z = %d (%.1f um)' % (k, k * 0.2)); a.axis('off')
ax[1, 1 + 0].set_title(ax[1, 0].get_title())
a = ax.ravel()[4]; a.imshow(lut[np.asarray(vol[:, 512, :])], aspect=1); a.set_title('y = 512 (x across, z down)')
a = ax.ravel()[5]; a.imshow(lut[np.asarray(vol[:, :, 512])], aspect=1); a.set_title('x = 512 (y across, z down)')
plt.tight_layout(); plt.savefig(os.path.join(out, stack + '_sections.png'), dpi=60)
