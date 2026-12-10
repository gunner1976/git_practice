"""A small software renderer to eyeball the meshes: orthographic, z-buffer, flat two-sided Lambert shading. Triangles
are drawn as points sampled on them (enough for every pixel they cover), all in numpy.
Usage: render.py <file.glb> <out.png>      (as a module: view(parts, colours, ...), sheet(images, out))"""
import sys, json, struct
import numpy as np


def rot(az, el):
    a, e = np.radians(az), np.radians(el)
    ry = np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]])
    rx = np.array([[1, 0, 0], [0, np.cos(e), np.sin(e)], [0, -np.sin(e), np.cos(e)]])
    return rx @ ry


def view(parts, colours, az=0, el=0, size=(900, 900), bounds=None, bg=1.0):
    """parts: {name: (v, f)}; the model is turned by `az` about y then `el` about x and seen along -z
    (az > 0: from the right; el < 0: from above)."""
    R = rot(az, el); W, H = size
    P = {n: (np.asarray(v, np.float64) @ R.T, np.asarray(f, np.int64)) for n, (v, f) in parts.items() if len(f)}
    if bounds is None:
        allv = np.concatenate([v for v, f in P.values()]); lo, hi = allv.min(0), allv.max(0)
    else: lo, hi = bounds
    s = min((W - 20) / (hi[0] - lo[0]), (H - 20) / (hi[1] - lo[1])); cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
    img = np.full((H * W, 3), bg, np.float32); zb = np.full(H * W, -1e30)
    L = np.array([0.35, 0.55, 0.75]); L /= np.linalg.norm(L)
    for name, (p, f) in P.items():
        col = np.array(colours.get(name, (0.6, 0.6, 0.6)), np.float32)
        a, b, c = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]
        n = np.cross(b - a, c - a); nn = np.linalg.norm(n, axis=1); ok = nn > 0
        a, b, c, n, nn = a[ok], b[ok], c[ok], n[ok], nn[ok]
        shade = (0.3 + 0.7 * np.abs(n @ L) / nn).astype(np.float32)
        edge = np.maximum(np.linalg.norm(b - a, axis=1), np.maximum(np.linalg.norm(c - b, axis=1), np.linalg.norm(a - c, axis=1))) * s
        k = np.clip(np.ceil(edge * 1.5).astype(int), 1, 60)           # subdivisions along each edge
        for kk in np.unique(k):
            m = k == kk
            i, j = np.meshgrid(np.arange(kk + 1), np.arange(kk + 1)); keep = i + j <= kk
            u = (i[keep] + 1 / 3) / (kk + 1); w = (j[keep] + 1 / 3) / (kk + 1)
            pts = a[m][:, None] + (b[m] - a[m])[:, None] * u[None, :, None] + (c[m] - a[m])[:, None] * w[None, :, None]
            sh = np.repeat(shade[m], len(u)); pts = pts.reshape(-1, 3)
            x = np.round((pts[:, 0] - cx) * s + W / 2).astype(int); y = np.round(H / 2 - (pts[:, 1] - cy) * s).astype(int)
            inside = (x >= 0) & (x < W) & (y >= 0) & (y < H)
            pix = y[inside] * W + x[inside]; z = pts[inside, 2]; sh = sh[inside]
            order = np.argsort(z); pix, z, sh = pix[order], z[order], sh[order]      # the nearest written last
            win = z > zb[pix]; pix, z, sh = pix[win], z[win], sh[win]
            zb[pix] = z; img[pix] = col[None] * sh[:, None]
    return np.clip(img.reshape(H, W, 3), 0, 1)


def load_glb(path):
    raw = open(path, 'rb').read(); jl = struct.unpack('<I', raw[12:16])[0]; doc = json.loads(raw[20:20 + jl]); bin0 = 20 + jl + 8
    def acc(i):
        a = doc['accessors'][i]; bv = doc['bufferViews'][a['bufferView']]
        dt = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}[a['componentType']]; nc = {'SCALAR': 1, 'VEC3': 3}[a['type']]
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
    rows = (len(images) + cols - 1) // cols; h, w = images[0].shape[:2]
    fig, ax = plt.subplots(rows, cols, figsize=(cols * w / 100, rows * h / 100 + 0.3 * rows)); ax = np.atleast_1d(ax).ravel()
    for a in ax: a.axis('off')
    for a, im, t in zip(ax, images, titles or [''] * len(images)): a.imshow(im); a.set_title(t, fontsize=11)
    bottom = 0.0
    if legend:
        from matplotlib.patches import Patch
        fig.legend(handles=[Patch(color=c, label=n) for n, c in legend.items()], loc='lower center', ncol=5, fontsize=10, frameon=False); bottom = 0.06
    plt.subplots_adjust(left=0, right=1, top=0.97, bottom=bottom, wspace=0.01, hspace=0.06); plt.savefig(out, dpi=100); plt.close(fig)


PALETTE = [(0.85, 0.2, 0.2), (0.2, 0.45, 0.85), (0.2, 0.7, 0.3), (0.9, 0.6, 0.1), (0.6, 0.3, 0.75), (0.1, 0.7, 0.75), (0.5, 0.35, 0.2), (0.95, 0.4, 0.7), (0.4, 0.4, 0.4), (0.7, 0.75, 0.2)]

if __name__ == '__main__':
    parts = load_glb(sys.argv[1]); cols = {n: PALETTE[i % len(PALETTE)] for i, n in enumerate(parts)}
    ims = [view(parts, cols, az, el, size=(1000, 1000)) for az, el in ((0, 0), (30, -20), (90, 0), (0, -80))]
    sheet(ims, sys.argv[2], ['front', 'from the right and above', 'from the right', 'from above'], cols=2, legend=cols)
