"""A small GLB writer: one node per organ id, each with primitives that name a tissue material; textures embedded."""
import json, struct
import numpy as np


class Writer:
    def __init__(self):
        self.doc = {'asset': {'version': '2.0', 'generator': 'anatomy/pipeline/skin'}, 'scene': 0, 'scenes': [{'name': 'Scene', 'nodes': []}], 'nodes': [], 'meshes': [],
                    'accessors': [], 'bufferViews': [], 'materials': [], 'buffers': [{}]}
        self.bin = bytearray(); self.mat = {}

    def view(self, data, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if target: v['target'] = target
        self.bin += data; self.doc['bufferViews'].append(v); return len(self.doc['bufferViews']) - 1

    def accessor(self, arr, kind, target=None, bounds=False):
        arr = np.ascontiguousarray(arr)
        ct = {np.dtype('float32'): 5126, np.dtype('uint32'): 5125, np.dtype('uint16'): 5123}[arr.dtype]
        a = {'bufferView': self.view(arr.tobytes(), target), 'componentType': ct, 'count': len(arr), 'type': kind}
        if bounds: a['min'], a['max'] = arr.min(0).tolist(), arr.max(0).tolist()
        self.doc['accessors'].append(a); return len(self.doc['accessors']) - 1

    def image(self, path, name):
        data = open(path, 'rb').read(); mime = 'image/jpeg' if path.lower().endswith(('.jpg', '.jpeg')) else 'image/png'
        self.doc.setdefault('images', []).append({'bufferView': self.view(data), 'mimeType': mime, 'name': name})
        self.doc.setdefault('samplers', [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497}])
        self.doc.setdefault('textures', []).append({'sampler': 0, 'source': len(self.doc['images']) - 1})
        return len(self.doc['textures']) - 1

    def material(self, name, texture=None, alpha=None, double=False):
        if name not in self.mat:
            m = {'name': name, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.6}, 'extras': {'tissue': name.replace('tissue_', '')}}
            if texture is not None: m['pbrMetallicRoughness']['baseColorTexture'] = {'index': texture, 'texCoord': 0}
            if alpha: m['alphaMode'] = alpha; m['alphaCutoff'] = 0.4
            if double: m['doubleSided'] = True
            self.doc['materials'].append(m); self.mat[name] = len(self.doc['materials']) - 1
        return self.mat[name]

    def node(self, zid, prims):
        """prims: [(material index, positions, normals, uvs or None, triangles)]"""
        out = []
        for mat, v, n, uv, f in prims:
            if not len(f): continue
            att = {'POSITION': self.accessor(v.astype(np.float32), 'VEC3', 34962, True), 'NORMAL': self.accessor(n.astype(np.float32), 'VEC3', 34962)}
            if uv is not None: att['TEXCOORD_0'] = self.accessor(uv.astype(np.float32), 'VEC2', 34962)
            out.append({'attributes': att, 'indices': self.accessor(f.astype(np.uint32).reshape(-1), 'SCALAR', 34963), 'material': mat})
        if not out: return
        self.doc['meshes'].append({'name': zid, 'primitives': out})
        self.doc['nodes'].append({'name': zid, 'mesh': len(self.doc['meshes']) - 1, 'extras': {'zid': zid}})
        self.doc['scenes'][0]['nodes'].append(len(self.doc['nodes']) - 1)

    def save(self, path):
        while len(self.bin) % 4: self.bin.append(0)
        self.doc['buffers'][0]['byteLength'] = len(self.bin)
        js = json.dumps(self.doc, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(js) + 8 + len(self.bin)))
            f.write(struct.pack('<I4s', len(js), b'JSON')); f.write(js)
            f.write(struct.pack('<I4s', len(self.bin), b'BIN\x00')); f.write(bytes(self.bin))
