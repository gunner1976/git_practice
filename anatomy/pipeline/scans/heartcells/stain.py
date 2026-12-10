"""Step 4. How bright the stain (wheat germ agglutinin, which marks the sugar coat of the cell surface and the
connective tissue) is in the gap between two neighbouring cells: the authors' normalised image is read section by
section from the zip and averaged over the mid-surface voxels of every pair (gap at most GAP voxels), and over all
labelled and all unlabelled voxels of each section for comparison.  usage: stain.py human.zip work 160130_2"""
import sys, os, json, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem, nrrdio
import numpy as np
zpath, out, stack = sys.argv[1:4]; GAP = 8
exp = np.load(os.path.join(out, stack + '_expanded.npy'), mmap_mode='r'); dist = np.load(os.path.join(out, stack + '_dist.npy'), mmap_mode='r'); vol = np.load(os.path.join(out, stack + '_labels.npy'), mmap_mode='r')
n = int(vol.max()) + 1; S = {}; sec = []
with zipfile.ZipFile(zpath).open('human/test/imgs_norm/%s.nrrd' % stack) as fh:
    for h, k, im in nrrdio.sections(fh):
        e = np.asarray(exp[k]).astype(np.int64); d = np.asarray(dist[k]).astype(np.float32) / 10; lab = np.asarray(vol[k])
        sec.append([float(im[lab > 0].mean()), float(im[lab == 0].mean()), float(np.percentile(im[::4, ::4], 99))])
        for ax in (0, 1):
            a = [slice(None)] * 2; b = [slice(None)] * 2; a[ax] = slice(0, -1); b[ax] = slice(1, None); a, b = tuple(a), tuple(b)
            m = (e[a] != e[b]) & (e[a] > 0) & (e[b] > 0) & (d[a] + d[b] <= GAP)
            if not m.any(): continue
            key = np.minimum(e[a][m], e[b][m]) * n + np.maximum(e[a][m], e[b][m])
            # the darker... no: the voxel further from its cell lies nearer the middle of the gap
            val = np.where(d[a][m] >= d[b][m], im[a][m], im[b][m]).astype(np.float64)
            u, inv = np.unique(key, return_inverse=True); s = np.bincount(inv, val); c = np.bincount(inv)
            for kk, ss, cc in zip(u.tolist(), s.tolist(), c.tolist()):
                r = S.setdefault(kk, [0.0, 0]); r[0] += ss; r[1] += cc
sec = np.array(sec)
json.dump({'gap_voxels': GAP, 'pairs': {str(k): [v[0] / v[1], v[1]] for k, v in S.items()}, 'mean_in_cells': float(sec[:, 0].mean()), 'mean_outside_cells': float(sec[:, 1].mean()), 'sections': sec.round(1).tolist()}, open(os.path.join(out, stack + '_stain.json'), 'w'))
print('in cells %.0f, outside %.0f, 99th %.0f; pairs %d; peak MB %.0f' % (sec[:, 0].mean(), sec[:, 1].mean(), sec[:, 2].mean(), len(S), lowmem.peak_mb()))
print('by depth in/out:', [(round(a), round(b)) for a, b, c in sec[::40]])
