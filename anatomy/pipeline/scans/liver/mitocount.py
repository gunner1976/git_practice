"""Stage 1b: every labelled mitochondrion of the imaged volume (mito_seg at 128 nm): its volume and centre, and the cell
it lies in. Usage: python3 -I mitocount.py <dl dir> <out dir>"""
import sys, os, json, time
import numpy as np
from scipy import ndimage as ndi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import lowmem, n5


def table(dl):
    p = os.path.join(dl, 'cache', 'mito_table.npz')
    if os.path.exists(p): z = np.load(p); return z['ids'], z['count'], z['centre_nm']
    a = n5.attrs(dl, 'labels/mito_seg', 's3'); dims = a['dimensions']; I, C, S = [], [], []
    for x0 in range(0, dims[0], 64):
        blk = n5.read(dl, 'labels/mito_seg', 's3', [x0, 0, 0], [min(x0 + 64, dims[0]), dims[1], dims[2]])
        nz = np.nonzero(blk); ids = blk[nz]
        u, inv, cnt = np.unique(ids, return_inverse=True, return_counts=True)
        I.append(u); C.append(cnt); S.append(np.stack([np.bincount(inv, nz[0] + x0), np.bincount(inv, nz[1]), np.bincount(inv, nz[2])], 1))
    I = np.concatenate(I); C = np.concatenate(C); S = np.concatenate(S)
    u, inv = np.unique(I, return_inverse=True); cnt = np.bincount(inv, C); s = np.stack([np.bincount(inv, S[:, k]) for k in range(3)], 1)
    cen = (s / cnt[:, None]) * 128.0 + 56.0
    os.makedirs(os.path.dirname(p), exist_ok=True); np.savez_compressed(p, ids=u, count=cnt, centre_nm=cen); return u, cnt, cen


def main(dl, out):
    t = time.time(); ids, cnt, cen = table(dl); vol = cnt * 0.128 ** 3
    f = np.load(os.path.join(dl, 'field_256.npz')); lab = f['lab']
    idx = np.clip(np.round((cen - 126.0) / 256.0).astype(int), 0, np.array(lab.shape) - 1); cell = lab[idx[:, 0], idx[:, 1], idx[:, 2]]
    J = json.load(open(os.path.join(out, 'field.json'))); whole = [r['cell'] for r in J['M']['hepatocytes']['cells']]
    pct = lambda a, q: [round(float(x), 3) for x in np.percentile(a, q)]
    rows = {}
    for c in whole:
        m = (cell == c) & (vol >= 0.02); rows[c] = dict(mitochondria=int(m.sum()), smaller_than_0p02_um3_left_out=int(((cell == c) & (vol < 0.02)).sum()), volume_um3_p10_p50_p90=pct(vol[m], [10, 50, 90]), total_um3=float(vol[cell == c].sum()))
    n = [r['mitochondria'] for r in rows.values()]
    big = vol >= 0.02
    M = dict(labelled_objects_in_volume=int(len(ids)), of_at_least_0p02_um3=int(big.sum()), volume_um3_p10_p50_p90_max=pct(vol[big], [10, 50, 90, 100]),
             equivalent_ball_diameter_um_p50=float((6 * np.median(vol[big]) / np.pi) ** (1 / 3)),
             per_whole_hepatocyte_min_mean_max=[min(n), round(float(np.mean(n))), max(n)], per_cell=rows,
             rule='one mitochondrion = one id of mito_seg at 128 nm, of at least 0.02 um3 (10 voxels); it belongs to the cell that holds its centre')
    json.dump(M, open(os.path.join(out, 'mito.json'), 'w'), indent=1); print(json.dumps({k: v for k, v in M.items() if k != 'per_cell'}, indent=1)); print({c: r['mitochondria'] for c, r in rows.items()}); print(round(time.time() - t), 's, peak memory', round(lowmem.peak_mb()), 'MB')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
