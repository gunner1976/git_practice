"""Read crops of the Human Organ Atlas N5 volumes (uint16, blosc/zstd, 128-voxel blocks) from the public bucket.

Blocks are fetched over anonymous HTTPS into a local cache directory (dl/n5/...) and decoded with numcodecs.
N5 block layout: big-endian header (mode u16, ndim u16, ndim x u32 block size), then the compressed payload,
which decodes to big-endian samples with x running fastest. Arrays are returned indexed [x, y, z].
"""
import os, struct, json, urllib.request, concurrent.futures as cf
import numpy as np
from numcodecs import Blosc

BUCKET = 'https://storage.googleapis.com/ucl-hip-ct-35a68e99feaae8932b1d44da0358940b/'


def _get(url, path):
    if os.path.exists(path): return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=120) as r: data = r.read()
            tmp = path + '.part'
            with open(tmp, 'wb') as f: f.write(data)
            os.replace(tmp, path); return path
        except urllib.error.HTTPError as e:
            if e.code == 404:
                open(path + '.missing', 'w').close(); return None
            if attempt == 3: raise
        except Exception:
            if attempt == 3: raise
    return None


def attrs(dataset, level, cache):
    p = _get(f'{BUCKET}{dataset}/s{level}/attributes.json', os.path.join(cache, dataset, f's{level}', 'attributes.json'))
    return json.load(open(p))


def read(dataset, level, lo, hi, cache, threads=16, log=None):
    """The voxels lo <= (x, y, z) < hi of pyramid level `level`, as uint16 [x, y, z]."""
    a = attrs(dataset, level, cache); bs = a['blockSize']; dims = a['dimensions']
    lo = [max(0, int(v)) for v in lo]; hi = [min(int(v), d) for v, d in zip(hi, dims)]
    out = np.zeros([h - l for l, h in zip(lo, hi)], np.uint16)
    idx = [(i, j, k) for i in range(lo[0] // bs[0], (hi[0] - 1) // bs[0] + 1)
           for j in range(lo[1] // bs[1], (hi[1] - 1) // bs[1] + 1) for k in range(lo[2] // bs[2], (hi[2] - 1) // bs[2] + 1)]
    codec = Blosc()

    def one(ijk):
        i, j, k = ijk
        path = os.path.join(cache, dataset, f's{level}', str(i), str(j), str(k))
        if os.path.exists(path + '.missing'): return ijk, None
        p = _get(f'{BUCKET}{dataset}/s{level}/{i}/{j}/{k}', path)
        if p is None: return ijk, None
        raw = open(p, 'rb').read()
        mode, nd = struct.unpack('>HH', raw[:4]); shape = struct.unpack('>' + 'I' * nd, raw[4:4 + 4 * nd])
        blk = np.frombuffer(codec.decode(raw[4 + 4 * nd:]), '>u2').reshape(shape, order='F')
        return ijk, blk
    nbytes = 0
    with cf.ThreadPoolExecutor(threads) as ex:
        for (i, j, k), blk in ex.map(one, idx):
            if blk is None: continue
            o = (i * bs[0], j * bs[1], k * bs[2])
            s = [max(l, oo) for l, oo in zip(lo, o)]; e = [min(h, oo + n) for h, oo, n in zip(hi, o, blk.shape)]
            out[s[0] - lo[0]:e[0] - lo[0], s[1] - lo[1]:e[1] - lo[1], s[2] - lo[2]:e[2] - lo[2]] = \
                blk[s[0] - o[0]:e[0] - o[0], s[1] - o[1]:e[1] - o[1], s[2] - o[2]:e[2] - o[2]]
    if log: log(f'{dataset} s{level} {lo}..{hi}: {len(idx)} blocks')
    return out
