"""Read neuroglancer multi-resolution draco meshes ("neuroglancer_multilod_draco", unsharded) from the public
OpenOrganelle bucket by HTTPS, one level of detail at a time, with byte-range requests so that the fine levels are
never downloaded. Everything fetched is cached under <dl>/meshes/<data set>/<label>/.

Format (https://github.com/google/neuroglancer/blob/master/src/datasource/precomputed/meshes.md): for each segment id
a manifest `<id>.index` (chunk shape, grid origin, number of levels, scale of each level, vertex offsets, number of
fragments of each level, then for each level the fragment positions [3, n] and the fragment sizes in bytes) and a
data file `<id>` that holds the draco fragments of level 0 (finest) first and the coarsest level last. A fragment's
vertices are quantized to `vertex_quantization_bits` inside its cell of the grid:
  position = grid_origin + vertex_offset[lod] + chunk_shape * 2**lod * (fragment_position + q / (2**bits - 1)).
The `transform` of these data sets is the identity, so positions are nanometres of the data set.
"""
import json, os, struct, urllib.request
import numpy as np

BUCKET = 'https://janelia-cosem-datasets.s3.amazonaws.com'


def _get(url, path, rng=None):
    if os.path.exists(path): return open(path, 'rb').read()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    req = urllib.request.Request(url)
    if rng is not None: req.add_header('Range', 'bytes=%d-%d' % (rng[0], rng[1] - 1))
    for attempt in range(4):
        try:
            data = urllib.request.urlopen(req, timeout=300).read(); break
        except Exception:
            if attempt == 3: raise
    if rng is not None and len(data) != rng[1] - rng[0]: raise IOError('short read of ' + url)
    with open(path + '.part', 'wb') as f: f.write(data)
    os.replace(path + '.part', path)
    return data


class Layer:
    """One mesh folder: <data set>/neuroglancer/mesh/<label>."""
    def __init__(self, dl, dataset, label):
        self.dataset, self.label = dataset, label
        self.url = '%s/%s/neuroglancer/mesh/%s' % (BUCKET, dataset, label)
        self.dir = os.path.join(dl, 'meshes', dataset, label)
        self.info = json.loads(_get(self.url + '/info', os.path.join(self.dir, 'info')))
        assert self.info['@type'] == 'neuroglancer_multilod_draco'
        t = np.array(self.info['transform'], np.float64).reshape(3, 4)
        assert np.allclose(t, np.eye(3, 4)), 'a transform that is not the identity'
        self.bits = self.info['vertex_quantization_bits']
        props = json.loads(_get(self.url + '/segment_properties/info', os.path.join(self.dir, 'segment_properties.json')))
        self.ids = [int(i) for i in props['inline']['ids']]

    def manifest(self, seg):
        b = _get('%s/%d.index' % (self.url, seg), os.path.join(self.dir, '%d.index' % seg))
        chunk = np.frombuffer(b, '<f4', 3, 0).astype(np.float64); origin = np.frombuffer(b, '<f4', 3, 12).astype(np.float64)
        n = struct.unpack_from('<I', b, 24)[0]; o = 28
        scales = np.frombuffer(b, '<f4', n, o); o += 4 * n
        voff = np.frombuffer(b, '<f4', 3 * n, o).reshape(n, 3).astype(np.float64); o += 12 * n
        nfrag = np.frombuffer(b, '<u4', n, o); o += 4 * n
        pos, size = [], []
        for k in range(n):
            pos.append(np.frombuffer(b, '<u4', 3 * nfrag[k], o).reshape(3, nfrag[k]).T); o += 12 * int(nfrag[k])
            size.append(np.frombuffer(b, '<u4', nfrag[k], o).astype(np.int64)); o += 4 * int(nfrag[k])
        assert o == len(b), 'manifest not read to its end'
        return dict(chunk=chunk, origin=origin, lods=n, scales=scales, voff=voff, pos=pos, size=size)

    def lod_bytes(self, seg):
        return [int(s.sum()) for s in self.manifest(seg)['size']]

    def mesh(self, seg, lod):
        """(vertices in nm float64, triangles) of one segment at one level (0 = finest); lod < 0 counts from the coarsest."""
        import DracoPy
        m = self.manifest(seg)
        if lod < 0: lod = m['lods'] + lod
        lod = max(0, min(lod, m['lods'] - 1))
        start = sum(int(m['size'][k].sum()) for k in range(lod)); nbytes = int(m['size'][lod].sum())
        if nbytes == 0: return np.zeros((0, 3)), np.zeros((0, 3), np.int64), lod
        blob = _get('%s/%d' % (self.url, seg), os.path.join(self.dir, '%d.lod%d.bin' % (seg, lod)), (start, start + nbytes))
        vs, fs, off, o = [], [], 0, 0
        cell = m['chunk'] * 2 ** lod; q = float(2 ** self.bits - 1)
        for p, s in zip(m['pos'][lod], m['size'][lod]):
            if s == 0: continue
            d = DracoPy.decode(blob[o:o + int(s)]); o += int(s)
            v = np.asarray(d.points, np.float64).reshape(-1, 3); f = np.asarray(d.faces, np.int64).reshape(-1, 3)
            if len(f) == 0: continue
            vs.append(m['origin'] + m['voff'][lod] + cell * (p.astype(np.float64) + v / q)); fs.append(f + off); off += len(v)
        if not vs: return np.zeros((0, 3)), np.zeros((0, 3), np.int64), lod
        return np.concatenate(vs), np.concatenate(fs), lod
