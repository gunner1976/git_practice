"""Survey only: on the coarse copy (mag 8, 5.2 um) mark places whose local spread of grey is between that of paraffin
and that of acinar tissue, and list the compact pieces: candidate islets, to choose which slices to download."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, scipy.ndimage as ndi, json
v = np.load(sys.argv[1], mmap_mode='r'); X, Y, Z = v.shape
cand = np.zeros(v.shape, bool)
for z0 in range(0, Z, 64):
    a, b = max(0, z0 - 8), min(Z, z0 + 64 + 8)
    s = np.asarray(v[:, :, a:b]).astype(np.float32)
    m = ndi.uniform_filter(s, 5); sd = np.sqrt(np.maximum(ndi.uniform_filter(s * s, 5) - m * m, 0))
    sd2 = ndi.uniform_filter(sd, 5)
    c = (sd2 > 1300) & (sd2 < 3000) & (m > 29000) & (m < 32500) & (ndi.minimum_filter(s, 9) > 0)
    cand[:, :, z0:z0 + 64] = c[:, :, z0 - a:z0 - a + 64]
cand = ndi.binary_opening(cand, np.ones((5, 5, 5), bool))
lab, n = ndi.label(cand); idx = np.arange(1, n + 1); vol = ndi.sum(cand, lab, idx); com = ndi.center_of_mass(cand, lab, idx); sl = ndi.find_objects(lab)
out = []
for i in np.argsort(-vol):
    if vol[i] < 150: break
    d = (6 * vol[i] / np.pi) ** (1 / 3) * 5.2
    out.append({'vox': int(vol[i]), 'eq_diam_um': round(d), 'centre_full_xyz': [int(c * 8) for c in com[i]], 'bbox_um': [round((s.stop - s.start) * 5.2) for s in sl[i]]})
    print(out[-1])
np.save(sys.argv[2], cand); print('peak', lowmem.peak_mb())
