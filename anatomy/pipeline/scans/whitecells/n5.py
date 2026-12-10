"""Minimal reader for the N5 label pyramids in the public bucket s3://janelia-cosem-datasets (anonymous HTTPS).

An N5 dataset is a folder of chunks `<scale>/<ix>/<iy>/<iz>`; each chunk is a small big-endian header (mode, ndim, dims)
followed by gzip-compressed big-endian samples with x running fastest. Chunks that are entirely zero are simply absent.
Every chunk fetched is kept under <dl>/n5/<data set>/... so a rebuild needs no network. (The same reader as
pipeline/scans/openorganelle/n5.py, with the data set as an argument.)
"""
import os, sys, json, gzip, struct, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from s3ls import ls, B

_DT = {'uint8': '>u1', 'uint16': '>u2', 'uint32': '>u4', 'uint64': '>u8', 'float32': '>f4', 'int16': '>i2', 'int32': '>i4', 'int64': '>i8'}


def root(ds): return f'{ds}/{ds}.n5'


def _get(key, path, tries=4):
    if os.path.exists(path): return True
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for t in range(tries):
        try:
            data = urllib.request.urlopen(B + '/' + key, timeout=120).read()
            with open(path + '.part', 'wb') as f: f.write(data)
            os.replace(path + '.part', path); return True
        except urllib.error.HTTPError as e:
            if e.code in (403, 404): return False
        except Exception:
            pass
    raise IOError('failed ' + key)


def attrs(dl, ds, name, scale=None):
    rel = f'{name}/{scale}/attributes.json' if scale else f'{name}/attributes.json'
    p = os.path.join(dl, 'n5', ds, rel)
    if not _get(f'{root(ds)}/{rel}', p): return None
    return json.load(open(p))


def chunk_index(dl, ds, name, scale):
    """The set of chunks that exist for this dataset (listed once, cached)."""
    p = os.path.join(dl, 'n5', ds, name, scale, '_index.json')
    if os.path.exists(p): return {tuple(c) for c in json.load(open(p))}
    pre = f'{root(ds)}/{name}/{scale}/'
    _, keys = ls(pre, recursive=True)
    out = []
    for k, _s in keys:
        parts = k[len(pre):].split('/')
        if len(parts) == 3 and all(x.isdigit() for x in parts): out.append([int(x) for x in parts])
    os.makedirs(os.path.dirname(p), exist_ok=True)
    json.dump(out, open(p, 'w'))
    return {tuple(c) for c in out}


def _decode(path, dtype):
    raw = open(path, 'rb').read()
    mode, nd = struct.unpack('>HH', raw[:4]); dims = struct.unpack('>' + 'I' * nd, raw[4:4 + 4 * nd]); off = 4 + 4 * nd
    if mode == 1: off += 4
    a = np.frombuffer(gzip.decompress(raw[off:]), dtype=_DT[dtype])
    return a.reshape(dims[::-1]).transpose(2, 1, 0)            # -> [x, y, z]


def read(dl, ds, name, scale, lo=None, hi=None, workers=24, out_dtype=None, func=None):
    """Voxels lo..hi (exclusive) of dataset `<name>` (e.g. 'labels/mito_seg') of data set `ds` at `scale`, as an array indexed [x, y, z]."""
    a = attrs(dl, ds, name, scale)
    dims = a['dimensions']; bs = a['blockSize']; dt = a['dataType']
    lo = [0, 0, 0] if lo is None else [max(0, int(v)) for v in lo]
    hi = dims if hi is None else [min(int(v), d) for v, d in zip(hi, dims)]
    have = chunk_index(dl, ds, name, scale)
    want = [(i, j, k) for i in range(lo[0] // bs[0], (hi[0] - 1) // bs[0] + 1) for j in range(lo[1] // bs[1], (hi[1] - 1) // bs[1] + 1)
            for k in range(lo[2] // bs[2], (hi[2] - 1) // bs[2] + 1) if (i, j, k) in have]
    path = lambda c: os.path.join(dl, 'n5', ds, name, scale, *map(str, c))
    with ThreadPoolExecutor(workers) as ex:
        list(ex.map(lambda c: _get(f'{root(ds)}/{name}/{scale}/{c[0]}/{c[1]}/{c[2]}', path(c)), want))
    out = np.zeros([h - l for l, h in zip(lo, hi)], out_dtype or np.dtype(_DT[dt]).newbyteorder('='))
    for c in want:
        blk = _decode(path(c), dt)
        if func is not None: blk = func(blk)
        o = [c[d] * bs[d] for d in range(3)]
        s = [max(lo[d], o[d]) for d in range(3)]; e = [min(hi[d], o[d] + blk.shape[d]) for d in range(3)]
        if any(e[d] <= s[d] for d in range(3)): continue
        out[s[0] - lo[0]:e[0] - lo[0], s[1] - lo[1]:e[1] - lo[1], s[2] - lo[2]:e[2] - lo[2]] = \
            blk[s[0] - o[0]:e[0] - o[0], s[1] - o[1]:e[1] - o[1], s[2] - o[2]:e[2] - o[2]]
    return out


def res(dl, ds, name, scale):
    """Voxel size (nm; x, y, z) of this level."""
    return np.array(attrs(dl, ds, name, scale)['pixelResolution']['dimensions'], float)
