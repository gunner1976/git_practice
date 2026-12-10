"""Read back a GLB written by the pipeline: {node name: (vertices, triangles)} (node translations applied if any)."""
import json, struct, numpy as np
CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}
def read(path):
    b = open(path, 'rb').read(); assert b[:4] == b'glTF'
    n = struct.unpack('<I', b[12:16])[0]; doc = json.loads(b[20:20 + n]); o = 20 + n; m = struct.unpack('<I', b[o:o + 4])[0]; bin_ = b[o + 8:o + 8 + m]
    def acc(i):
        a = doc['accessors'][i]; bv = doc['bufferViews'][a['bufferView']]; off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(bin_, CT[a['componentType']], a['count'] * NC[a['type']], off).reshape(a['count'], NC[a['type']])
    out = {}
    for node in doc['nodes']:
        if 'mesh' not in node: continue
        vs, fs, k = [], [], 0
        for p in doc['meshes'][node['mesh']]['primitives']:
            v = acc(p['attributes']['POSITION']).astype(np.float64) + np.array(node.get('translation', [0, 0, 0])); f = acc(p['indices']).reshape(-1, 3).astype(np.int64)
            vs.append(v); fs.append(f + k); k += len(v)
        out[node['name']] = (np.vstack(vs), np.vstack(fs))
    return out, doc
