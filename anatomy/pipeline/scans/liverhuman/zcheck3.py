"""Slice spacing, check 3: the authors' skeleton of the bile duct lumen (thin, so sensitive) against the bile duct mask:
which spacing and which offset put most of its nodes inside the mask."""
import sys, os, json, zipfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np
dl, red = sys.argv[1], sys.argv[2]
z = zipfile.ZipFile(f'{dl}/rec/annotated.zip')
for key, cls in (('bile duct lumen', 'bileduct'), ('portal_vein', 'portalvein'), ('sinusoidal capillary', 'sinusoid'), ('endothelial cell', 'endothelial'), ('cholangiocyte', 'cholangiocyte')):
    p = f'{red}/{cls}_f16.npy'
    if not os.path.exists(p[:-4] + '.json'): continue
    vol = np.load(p, mmap_mode='r'); zs = np.array(json.load(open(p[:-4] + '.json'))['slices']); step = int(zs[1] - zs[0])
    pts = []
    for i in z.infolist():
        if not i.filename.split('/')[-1].lower().startswith(key): continue
        for line in z.read(i).decode('utf8', 'replace').splitlines():
            if line.startswith('#') or not line.strip(): continue
            q = line.split(); pts.append([float(q[2]), float(q[3]), float(q[4])])
    pts = np.array(pts); ix = np.clip(np.round(pts[:, 0] / 0.128).astype(int), 0, 1249); iy = np.clip(np.round(pts[:, 1] / 0.128).astype(int), 0, 1249)
    res = []
    for dz in (0.04, 0.045, 0.05, 0.055, 0.06, 0.07, 0.085, 0.1):
        for off in range(-300, 400, 2):
            s = np.round(pts[:, 2] / dz).astype(int) - off; ok = (s >= 0) & (s <= 596)
            if ok.sum() < 0.5 * len(pts): continue
            k = np.clip(np.round(s / step).astype(int), 0, len(zs) - 1)
            res.append(((vol[k[ok], iy[ok], ix[ok]] > 127).mean(), int(ok.sum()), dz, off))
    res.sort(reverse=True)
    print(key, 'nodes', len(pts), 'z %.2f-%.2f' % (pts[:, 2].min(), pts[:, 2].max()))
    for r in res[:5]: print('   in mask %.3f  nodes in range %d  dz %.3f  offset %d' % r)
    for dz in (0.05, 0.055, 0.085):
        b = max(r for r in res if r[2] == dz); print('   best for dz %.3f: %.3f at offset %d' % (dz, b[0], b[3]))
