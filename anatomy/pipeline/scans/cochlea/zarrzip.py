"""Read one level of an OME-Zarr (zarr v2, zlib chunks, '/' separator) straight out of its .zip, chunk by chunk.

Only what the CochleaNet label volumes need: unsigned 64-bit labels, C order, no filters. Nothing is executed from the
archive; members are read as bytes and decoded with zlib.
"""
import json, zipfile, zlib
import numpy as np


class Level:
    def __init__(self, path, level):
        self.zip = zipfile.ZipFile(path)
        names = self.zip.namelist()
        self.root = names[0].split('/')[0]
        self.attrs = json.loads(self.zip.read(f'{self.root}/.zattrs'))
        ms = self.attrs['multiscales'][0]
        self.axes = [a['name'] for a in ms['axes']]
        self.scale = next(d['coordinateTransformations'][0]['scale'] for d in ms['datasets'] if d['path'] == level)
        za = json.loads(self.zip.read(f'{self.root}/{level}/.zarray'))
        assert za['compressor']['id'] == 'zlib' and za['order'] == 'C' and not za['filters'], za
        self.shape, self.chunks, self.dtype, self.level = tuple(za['shape']), tuple(za['chunks']), np.dtype(za['dtype']), level
        pre = f'{self.root}/{level}/'
        self.keys = []
        for n in names:
            if n.startswith(pre) and not n.endswith('/'):
                p = n[len(pre):].split('/')
                if len(p) == 3 and all(q.isdigit() for q in p):
                    self.keys.append(tuple(int(q) for q in p))
        self.keys.sort()

    def chunk(self, key):
        raw = zlib.decompress(self.zip.read(f'{self.root}/{self.level}/{key[0]}/{key[1]}/{key[2]}'))
        return np.frombuffer(raw, self.dtype).reshape(self.chunks)

    def voxels(self):
        """Yield (labels, zyx voxel indices) for every stored chunk: only the voxels that carry a label."""
        cz, cy, cx = self.chunks
        for k in self.keys:
            a = self.chunk(k)
            nz = np.nonzero(a)
            if not len(nz[0]): continue
            lab = a[nz]
            idx = np.stack(nz, 1).astype(np.int32) + np.array([k[0] * cz, k[1] * cy, k[2] * cx], np.int32)
            ok = (idx < np.array(self.shape)).all(1)
            yield lab[ok], idx[ok]

    def dense(self, dtype=np.uint32):
        out = np.zeros(self.shape, dtype)
        cz, cy, cx = self.chunks
        for k in self.keys:
            a = self.chunk(k)
            z0, y0, x0 = k[0] * cz, k[1] * cy, k[2] * cx
            sub = out[z0:z0 + cz, y0:y0 + cy, x0:x0 + cx]
            sub[...] = a[:sub.shape[0], :sub.shape[1], :sub.shape[2]]
        return out
