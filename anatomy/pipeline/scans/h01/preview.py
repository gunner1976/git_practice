"""preview.png from the finished GLB (read back from the file, so the picture shows what was actually written).
Usage: python3 preview.py <glb> <png>"""
import sys, os, json, struct
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import render

COL = {'pyramidal': '#1f5fbf', 'interneurons': '#e07b00', 'astrocytes': '#2a9d3a', 'oligodendrocytes': '#8e44ad',
       'microglia': '#c2185b', 'capillaries': '#d62728', 'layers': '#888888',
       'somas_pyramidal': '#1f5fbf', 'somas_interneuron': '#e07b00', 'somas_other_neurons': '#17becf', 'somas_astrocyte': '#2a9d3a',
       'somas_oligodendrocyte': '#8e44ad', 'somas_microglia_opc': '#c2185b'}


def read_glb(path):
    """Minimal GLB reader: {node name: (vertices, triangles)} with node translations/scales applied."""
    b = open(path, 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    doc = json.loads(b[20:20 + n])
    bin_ = b[20 + n + 8:]
    def acc(i):
        a = doc['accessors'][i]; bv = doc['bufferViews'][a['bufferView']]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]
        k = {'SCALAR': 1, 'VEC3': 3, 'VEC2': 2, 'VEC4': 4}[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(bin_, dtype=dt, count=a['count'] * k, offset=off).reshape(-1, k)
    out = {}
    for node in doc['nodes']:
        if 'mesh' not in node:
            continue
        vs, fs, off = [], [], 0
        for p in doc['meshes'][node['mesh']]['primitives']:
            v = acc(p['attributes']['POSITION']).astype(np.float64)
            f = acc(p['indices']).reshape(-1, 3).astype(np.int64)
            vs.append(v); fs.append(f + off); off += len(v)
        v = np.vstack(vs) * np.array(node.get('scale', [1, 1, 1])) + np.array(node.get('translation', [0, 0, 0]))
        out[node['name']] = (v, np.vstack(fs))
    return out


def crop(parts, lo, hi):
    out = {}
    for k, (v, f) in parts.items():
        m = ((v >= lo) & (v <= hi)).all(1)[f].all(1)
        if m.any():
            out[k] = (v, f[m])
    return out


if __name__ == '__main__':
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    parts = read_glb(sys.argv[1])
    for k, (v, f) in parts.items():
        print('%-18s %7d triangles  x %7.1f..%7.1f  y %8.1f..%8.1f  z %6.1f..%6.1f' % (k, len(f), *np.ravel(np.column_stack([v.min(0), v.max(0)]))))
    marks = {k: v for k, v in parts.items() if k.startswith('somas_')}
    parts = {k: v for k, v in parts.items() if not k.startswith('somas_')}
    fig = plt.figure(figsize=(30, 27))
    gs = fig.add_gridspec(3, 6, width_ratios=[1, 1, 1, 1, 1.7, 1.7], height_ratios=[1, 1, 0.8])
    cells = {k: parts[k] for k in parts if k not in ('capillaries',)}
    ax = fig.add_subplot(gs[:2, 0]); render.draw(ax, parts, COL); ax.set_title('whole block from +z (um)')
    ax = fig.add_subplot(gs[:2, 1]); render.draw(ax, cells, COL); ax.set_title('the same without the capillaries')
    if marks:
        ax = fig.add_subplot(gs[:2, 2]); render.draw(ax, marks, COL); ax.set_title('cell-body markers, all classes (%d cells)' % (sum(len(f) for v, f in marks.values()) // 8))
        ax = fig.add_subplot(gs[:2, 3]); render.draw(ax, {k: marks[k] for k in ('somas_pyramidal', 'somas_interneuron', 'somas_other_neurons') if k in marks}, COL); ax.set_title('neurons only (other neurons in cyan)')
    ax = fig.add_subplot(gs[0, 4]); render.draw(ax, crop(cells, [-330, 150, -90], [330, 800, 90]), COL); ax.set_title('layers 2-3, no capillaries')
    ax = fig.add_subplot(gs[0, 5]); render.draw(ax, crop(parts, [-330, 620, -90], [330, 1160, 90]), COL, two_sided=False); ax.set_title('layer 1 and the surface, back faces culled')
    ax = fig.add_subplot(gs[1, 4]); render.draw(ax, crop(cells, [-330, -1000, -90], [330, -380, 90]), COL, two_sided=False); ax.set_title('layers 5-6, no capillaries, back faces culled')
    ax = fig.add_subplot(gs[1, 5]); render.draw(ax, crop(parts, [-330, -700, -90], [330, -250, 90]), COL, yaw=35, pitch=15); ax.set_title('layer 5 turned 35 degrees, everything')
    def close(ax, c, h, title, what=None, **kw):
        c = np.array(c, dtype=float)
        render.draw(ax, crop(what or cells, c - h, c + h), COL, **kw); ax.set_title(title)
    close(fig.add_subplot(gs[2, 0]), [-248, 175, 37], 60, 'astrocyte (layer 3)', two_sided=False)
    close(fig.add_subplot(gs[2, 1]), [-32, -410, 48], 45, 'layer 5 pyramidal cell body', two_sided=False)
    close(fig.add_subplot(gs[2, 4]), [-175, -340, 0], [95, 75, 90], 'oligodendrocyte (purple), microglial cell (magenta), layer 5', two_sided=False)
    close(fig.add_subplot(gs[2, 5]), [0, 300, 0], [150, 110, 90], 'capillaries, layer 2-3, turned 30 degrees', what={'capillaries': parts['capillaries']}, yaw=30, pitch=10, two_sided=False)
    if marks:
        both = dict(cells); both.update(marks); both.pop('layers', None)
        close(fig.add_subplot(gs[2, 2]), [-32, -410, 48], [70, 70, 40], 'full cells and markers round the layer 5 pyramidal cell (z slab 80 um)', what=both, two_sided=False)
        close(fig.add_subplot(gs[2, 3]), [0, 600, 0], [320, 200, 90], 'markers, layers 1-2 border (y 748), turned 25 degrees', what=marks, yaw=25, pitch=10, two_sided=False)
    handles = [plt.Line2D([0], [0], color=c, lw=6, label=k) for k, c in COL.items() if k in parts]
    handles.append(plt.Line2D([0], [0], color=COL['somas_other_neurons'], lw=6, label='somas_other_neurons (markers of the other classes share their class colour)'))
    fig.legend(handles=handles, loc='lower center', ncol=8, fontsize=12)
    fig.tight_layout(rect=[0, 0.03, 1, 1])
    fig.savefig(sys.argv[2], dpi=75)
