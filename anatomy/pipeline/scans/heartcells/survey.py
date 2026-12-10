"""Step 1. Reads one label volume from human.zip section by section, renumbers the cells 1..n (0 stays 'not a
cardiomyocyte'), writes it as a uint16 .npy in the work directory and lists each cell: voxels, bounding box, and which
faces of the imaged volume it touches.  usage: survey.py human.zip 160130_2 outdir"""
import sys, os, json, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem, nrrdio
import numpy as np

zpath, stack, out = sys.argv[1:4]
z = zipfile.ZipFile(zpath)
with z.open('human/test/labels/%s.nrrd' % stack) as fh:
    vol = None; ids = {}
    for h, k, s in nrrdio.sections(fh):
        if vol is None:
            nx, ny, nz = (int(v) for v in h['sizes'].split()); vol = np.lib.format.open_memmap(os.path.join(out, stack + '_labels.npy'), 'w+', np.uint16, (nz, ny, nx)); print(h)
        u, inv = np.unique(s, return_inverse=True)
        m = np.zeros(len(u), np.uint16)
        for i, v in enumerate(u):
            v = int(v)
            if v == 0: continue
            if v not in ids: ids[v] = len(ids) + 1
            m[i] = ids[v]
        vol[k] = m[inv].reshape(s.shape)
vol.flush()
n = len(ids); nz, ny, nx = vol.shape
cnt = np.zeros(n + 1, np.int64); lo = np.full((n + 1, 3), 10 ** 6, np.int64); hi = np.full((n + 1, 3), -1, np.int64)
for k in range(nz):
    s = np.asarray(vol[k]); cnt += np.bincount(s.ravel(), minlength=n + 1)
    yy, xx = np.nonzero(s); l = s[yy, xx]
    for a, c in ((1, yy), (2, xx)):
        np.minimum.at(lo[:, a], l, c); np.maximum.at(hi[:, a], l, c)
    p = np.unique(l); lo[p, 0] = np.minimum(lo[p, 0], k); hi[p, 0] = np.maximum(hi[p, 0], k)
cells = []
for i in range(1, n + 1):
    faces = [f for f, t in (('z0', lo[i, 0] == 0), ('z1', hi[i, 0] == nz - 1), ('y0', lo[i, 1] == 0), ('y1', hi[i, 1] == ny - 1), ('x0', lo[i, 2] == 0), ('x1', hi[i, 2] == nx - 1)) if t]
    cells.append({'id': i, 'voxels': int(cnt[i]), 'lo_zyx': lo[i].tolist(), 'hi_zyx': hi[i].tolist(), 'faces': faces})
json.dump({'stack': stack, 'shape_zyx': [nz, ny, nx], 'original_ids': {str(v): k for k, v in ids.items()}, 'background_voxels': int(cnt[0]), 'cells': cells}, open(os.path.join(out, stack + '_survey.json'), 'w'))
V = 0.2 ** 3
whole = [c for c in cells if not c['faces']]
print(stack, 'shape', vol.shape, 'cells', n, 'myocyte fraction %.3f' % (1 - cnt[0] / cnt.sum()), 'whole', len(whole))
print('whole volumes um3', sorted(int(c['voxels'] * V) for c in whole))
print('only z faces', sum(1 for c in cells if c['faces'] and all(f[0] == 'z' for f in c['faces'])))
print('peak MB %.0f' % lowmem.peak_mb())
