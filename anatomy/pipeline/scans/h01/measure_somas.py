"""Cell-body sizes by type: for a random sample of each class of somas.csv, count the voxels of its soma mask in the
`cell_bodies` label volume (0.256 x 0.256 x 2.112 um voxels) -> volume, diameter of the sphere of equal volume,
and bounding extents. Writes <dl>/soma_sizes.csv. Usage: measure_somas.py <dl> [n per type]"""
import sys, os, csv
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import h01

dl = sys.argv[1]
n_per = int(sys.argv[2]) if len(sys.argv) > 2 else 120
extra = [int(x) for x in sys.argv[3:]]          # soma ids always measured (the cells used in the scene)
rows = list(csv.DictReader(open(os.path.join(dl, 'somas.csv'))))
out = os.path.join(dl, 'soma_sizes.csv')
done = {}
if os.path.exists(out):
    done = {r['soma_id']: r for r in csv.DictReader(open(out))}
rng = np.random.default_rng(0)
pick = []
for typ in ['PYRAMIDAL', 'INTERNEURON', 'ASTROCYTE', 'OLIGO', 'MG_OPC', 'SPINY_STELLATE', 'SPINY_ATYPICAL']:
    cand = [r for r in rows if r['celltype'] == typ and 14 < float(r['z']) * 0.033 < 161]
    idx = rng.choice(len(cand), min(n_per, len(cand)), replace=False)
    pick += [cand[i] for i in idx]
pick += [r for r in rows if int(r['soma_id']) in extra]
cv = h01.volume('cell_bodies', mip=1, fill_missing=True)
res = np.array(cv.resolution) / 1000.0
size = np.array(cv.shape[:3])
new = not os.path.exists(out)
with open(out, 'a', newline='') as fh:
    w = csv.writer(fh)
    if new:
        w.writerow(['soma_id', 'celltype', 'layer', 'volume_um3', 'eq_diameter_um', 'ext_x_um', 'ext_y_um', 'ext_z_um', 'clipped'])
    for k, r in enumerate(pick):
        if r['soma_id'] in done:
            continue
        c = np.array([float(r['x']) * 8 / 1000, float(r['y']) * 8 / 1000, float(r['z']) * 33 / 1000])
        a = np.maximum(np.floor((c - 26) / res).astype(int), 0)
        b = np.minimum(np.ceil((c + 26) / res).astype(int), size)
        try:
            vol = np.asarray(cv[a[0]:b[0], a[1]:b[1], a[2]:b[2]])[..., 0]
        except Exception as e:
            print('ERR', r['soma_id'], repr(e)[:100], flush=True)
            continue
        m = vol == np.uint64(int(r['soma_id']))
        n = int(m.sum())
        if n == 0:
            w.writerow([r['soma_id'], r['celltype'], r['layer'], 0, 0, 0, 0, 0, 1]); continue
        idx = np.argwhere(m)
        ext = (idx.max(0) - idx.min(0) + 1) * res
        clip = int((idx.min(0)[:2] == 0).any() or (idx.max(0)[:2] == np.array(m.shape)[:2] - 1).any())
        v = n * res.prod()
        w.writerow([r['soma_id'], r['celltype'], r['layer'], round(v, 1), round((6 * v / np.pi) ** (1 / 3), 2)] + [round(x, 1) for x in ext] + [clip])
        done[r['soma_id']] = 1
        fh.flush()
        if k % 50 == 0:
            print(k, len(pick), flush=True)
print('done')
