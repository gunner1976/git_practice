"""Survey only (not a source of any mesh): reads the authors' own coarse copy of core P_6_10_2 from the WEBKNOSSOS
server that the data set's record links to for looking before downloading (zarr stream, 32-voxel chunks, raw uint16),
to find where along the core the islets lie.   wk_survey.py <mag 8|16> <outdir>"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem
import numpy as np, requests, json, time
mag = int(sys.argv[1]); out = sys.argv[2]; os.makedirs(out, exist_ok=True)
U = 'https://webknossos.embl-hamburg.de/data/zarr/6931b1260100006c39edaff3/xray/%d-%d-%d/' % (mag, mag, mag)
s = requests.Session(); z = s.get(U + '.zarray', timeout=60).json(); _, X, Y, Z = z['shape']
vol = np.zeros((X, Y, Z), np.uint16); n = 0
for i in range(-(-X // 32)):
    for j in range(-(-Y // 32)):
        for k in range(-(-Z // 32)):
            for a in range(5):
                try:
                    r = s.get(U + '0.%d.%d.%d' % (i, j, k), timeout=60)
                    if r.status_code == 404: b = None; break
                    r.raise_for_status(); b = r.content; break
                except Exception as e: time.sleep(1 + a); b = None
            if not b: continue
            n += len(b); c = np.frombuffer(b, '<u2').reshape((32, 32, 32), order='F')
            x0, y0, z0 = i * 32, j * 32, k * 32; w = vol[x0:x0 + 32, y0:y0 + 32, z0:z0 + 32]; w[...] = c[:w.shape[0], :w.shape[1], :w.shape[2]]
np.save(os.path.join(out, 'mag%d.npy' % mag), vol); print(vol.shape, n / 1e6, 'MB', 'peak', lowmem.peak_mb())
