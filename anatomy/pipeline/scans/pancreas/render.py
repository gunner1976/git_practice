"""A small software renderer (orthographic, z-buffer, flat Lambert shading, two-sided) to eyeball the meshes.

Usage: render.py <glb or npz of parts> <out.png>   (as a module: render_views(parts, out))"""
import sys, os, json, struct
import numpy as np

COLORS = {'plasma_membrane': (0.80, 0.74, 0.62), 'nucleus': (0.45, 0.50, 0.85), 'nuclear_pores': (0.95, 0.35, 0.85), 'nucleolus': (0.30, 0.18, 0.55),
          'chromatin': (0.55, 0.60, 0.95), 'er': (0.95, 0.78, 0.20), 'golgi': (0.15, 0.65, 0.25), 'mitochondria': (0.88, 0.22, 0.18),
          'endosomes': (0.10, 0.75, 0.80), 'lysosomes': (0.55, 0.33, 0.10), 'lipid_droplets': (1.0, 0.60, 0.75), 'vesicles': (0.15, 0.15, 0.15),
          'microtubules': (1.0, 0.45, 0.0), 'centrosome': (0.0, 0.95, 0.3), 'ribosomes_bound': (0.6, 0.0, 0.1), 'ribosomes_free': (0.35, 0.35, 0.35),
          'context_cell_surface': (0.85, 0.80, 0.70), 'context_nucleus': (0.50, 0.55, 0.85), 'context_mitochondria': (0.85, 0.35, 0.30)}


def rot(az, el):
    a, e = np.radians(az), np.radians(el)
    ry = np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]])
    rx = np.array([[1, 0, 0], [0, np.cos(e), np.sin(e)], [0, -np.sin(e), np.cos(e)]])
    return rx @ ry


def render(parts, az=0, el=0, size=(1400, 900), bounds=None, skip=(), bg=1.0):
    """parts: {name: (v, f)}; camera looks along -z after rotating the model by azimuth (about y) then elevation (about x)."""
    R = rot(az, el); W, H = size
    allv = np.concatenate([v for n, (v, f) in parts.items() if n not in skip and len(v)]) @ R.T if bounds is None else None
    if bounds is None: lo, hi = allv.min(0), allv.max(0)
    else: lo, hi = bounds
    s = min((W - 20) / (hi[0] - lo[0]), (H - 20) / (hi[1] - lo[1])); cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
    img = np.full((H, W, 3), bg, np.float32); zb = np.full((H, W), -1e30, np.float32)
    L = np.array([0.35, 0.55, 0.75]); L /= np.linalg.norm(L)
    for name, (v, f) in parts.items():
        if name in skip or len(f) == 0: continue
        col = np.array(COLORS.get(name, (0.6, 0.6, 0.6)), np.float32)
        p = v.astype(np.float64) @ R.T
        x = (p[:, 0] - cx) * s + W / 2; y = H / 2 - (p[:, 1] - cy) * s; z = p[:, 2]
        a, b, c = f[:, 0], f[:, 1], f[:, 2]
        n = np.cross(p[b] - p[a], p[c] - p[a]); nn = np.linalg.norm(n, axis=1); ok = nn > 0
        shade = 0.35 + 0.65 * np.abs((n[ok] @ L) / nn[ok])
        fa, fb, fc = a[ok], b[ok], c[ok]
        x0 = np.floor(np.minimum(np.minimum(x[fa], x[fb]), x[fc])).astype(int); x1 = np.ceil(np.maximum(np.maximum(x[fa], x[fb]), x[fc])).astype(int)
        y0 = np.floor(np.minimum(np.minimum(y[fa], y[fb]), y[fc])).astype(int); y1 = np.ceil(np.maximum(np.maximum(y[fa], y[fb]), y[fc])).astype(int)
        for i in range(len(fa)):
            xa, xb, ya, yb = max(x0[i], 0), min(x1[i], W - 1), max(y0[i], 0), min(y1[i], H - 1)
            if xa > xb or ya > yb: continue
            ax_, ay_, bx_, by_, cx_, cy_ = x[fa[i]], y[fa[i]], x[fb[i]], y[fb[i]], x[fc[i]], y[fc[i]]
            den = (by_ - cy_) * (ax_ - cx_) + (cx_ - bx_) * (ay_ - cy_)
            if abs(den) < 1e-12: continue
            if xb - xa <= 1 and yb - ya <= 1:                      # sub-pixel triangle: one sample
                px, py = int(round((ax_ + bx_ + cx_) / 3)), int(round((ay_ + by_ + cy_) / 3))
                if 0 <= px < W and 0 <= py < H:
                    zz = (z[fa[i]] + z[fb[i]] + z[fc[i]]) / 3
                    if zz > zb[py, px]: zb[py, px] = zz; img[py, px] = col * shade[i]
                continue
            gx, gy = np.meshgrid(np.arange(xa, xb + 1), np.arange(ya, yb + 1))
            w0 = ((by_ - cy_) * (gx - cx_) + (cx_ - bx_) * (gy - cy_)) / den; w1 = ((cy_ - ay_) * (gx - cx_) + (ax_ - cx_) * (gy - cy_)) / den; w2 = 1 - w0 - w1
            m = (w0 >= -1e-6) & (w1 >= -1e-6) & (w2 >= -1e-6)
            if not m.any(): continue
            zz = w0 * z[fa[i]] + w1 * z[fb[i]] + w2 * z[fc[i]]
            sub = zb[ya:yb + 1, xa:xb + 1]; m &= zz > sub
            sub[m] = zz[m]; img[ya:yb + 1, xa:xb + 1][m] = col * shade[i]
    return np.clip(img, 0, 1)


def load_glb(path):
    """{node name: (vertices, triangles)} of a GLB written by glbwrite."""
    raw = open(path, 'rb').read(); jl = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + jl]); bin0 = 20 + jl + 8
    def acc(i):
        a = doc['accessors'][i]; bv = doc['bufferViews'][a['bufferView']]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]; nc = {'SCALAR': 1, 'VEC3': 3, 'VEC2': 2, 'VEC4': 4}[a['type']]
        off = bin0 + bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(raw, dt, a['count'] * nc, off).reshape(-1, nc) if nc > 1 else np.frombuffer(raw, dt, a['count'], off)
    out = {}
    for nd in doc['nodes']:
        if 'mesh' not in nd: continue
        vs, fs, off = [], [], 0
        for pr in doc['meshes'][nd['mesh']]['primitives']:
            v = acc(pr['attributes']['POSITION']); f = acc(pr['indices']).reshape(-1, 3).astype(np.int64)
            vs.append(v); fs.append(f + off); off += len(v)
        out[nd['name']] = (np.concatenate(vs), np.concatenate(fs))
    return out


def sheet(images, out, titles=None, cols=2, legend=None):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    rows = (len(images) + cols - 1) // cols
    h, w = images[0].shape[:2]
    fig, ax = plt.subplots(rows, cols, figsize=(cols * w / 100, rows * h / 100 + 0.3 * rows)); ax = np.atleast_1d(ax).ravel()
    for a in ax: a.axis('off')
    for a, im, t in zip(ax, images, titles or [''] * len(images)): a.imshow(im); a.set_title(t, fontsize=11)
    bottom = 0.0
    if legend:
        from matplotlib.patches import Patch
        fig.legend(handles=[Patch(color=c, label=n) for n, c in legend.items()], loc='lower center', ncol=7, fontsize=11, frameon=False); bottom = 0.05
    plt.subplots_adjust(left=0, right=1, top=0.97, bottom=bottom, wspace=0.01, hspace=0.06); plt.savefig(out, dpi=100); plt.close(fig)


if __name__ == '__main__':
    parts = load_glb(sys.argv[1])
    ims = [render(parts, 0, 0, skip=[n for n in parts if n.startswith('context')]), render(parts, 25, 25, skip=[n for n in parts if n.startswith('context')])]
    sheet(ims, sys.argv[2], ['front', 'oblique'], cols=1)
