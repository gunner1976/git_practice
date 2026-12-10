"""A small software renderer (no GPU): triangles are covered with sample points in proportion to their size on screen,
drawn through a depth buffer with two-sided Lambert shading. Used for the preview pictures and for cross-sections.
"""
import numpy as np
from PIL import Image, ImageDraw


def rot(yaw, pitch):
    """view matrix rows = screen x, screen y, towards the viewer; yaw about y, then pitch about x (degrees)"""
    a, b = np.radians(yaw), np.radians(pitch)
    ry = np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]])
    rx = np.array([[1, 0, 0], [0, np.cos(b), -np.sin(b)], [0, np.sin(b), np.cos(b)]])
    return rx @ ry


def view(layers, yaw=0, pitch=0, size=800, lo=None, hi=None, bg=18, density=2.5, clip=None, light=(0.35, 0.55, 0.75)):
    """layers: [(vertices, triangles, rgb)]. clip=(normal, offset): only what has normal.x <= offset is drawn (a cut-away).
    -> HxWx3 uint8. The same scale is used for every picture given the same lo/hi (world box)."""
    R = rot(yaw, pitch)
    allv = np.vstack([np.asarray(v, float) for v, f, c in layers])
    lo = allv.min(0) if lo is None else np.asarray(lo, float); hi = allv.max(0) if hi is None else np.asarray(hi, float)
    mid = (lo + hi) / 2; rad = np.linalg.norm(hi - lo) / 2
    scale = (size - 16) / (2 * rad)
    img = np.full((size, size, 3), bg, np.uint8); zbuf = np.full(size * size, -np.inf)
    L = np.array(light, float); L /= np.linalg.norm(L)
    rng = np.random.default_rng(0)
    for v, f, col in layers:
        v = np.asarray(v, float); f = np.asarray(f, np.int64)
        if clip is not None:
            keep = (v[f].mean(1) @ np.asarray(clip[0], float)) <= clip[1]; f = f[keep]
            if not len(f): continue
        p = (v - mid) @ R.T * scale
        a, b, c = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]
        n = np.cross(b - a, c - a); area = np.linalg.norm(n, axis=1) / 2
        nn = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-30)
        cnt = np.ceil(area * density).astype(np.int64) + 1
        for s in range(0, len(f), 400000):
            sl = slice(s, s + 400000); k = cnt[sl]; idx = np.repeat(np.arange(len(k)), k)
            r1 = np.sqrt(rng.random(len(idx))); r2 = rng.random(len(idx))
            q = (1 - r1)[:, None] * a[sl][idx] + (r1 * (1 - r2))[:, None] * b[sl][idx] + (r1 * r2)[:, None] * c[sl][idx]
            px = np.round(q[:, 0] + size / 2).astype(np.int64); py = np.round(size / 2 - q[:, 1]).astype(np.int64)
            ok = (px >= 0) & (px < size) & (py >= 0) & (py < size); px, py, z, idx = px[ok], py[ok], q[ok, 2], idx[ok]
            pix = py * size + px
            order = np.lexsort((z, pix)); pix, z, idx = pix[order], z[order], idx[order]
            last = np.r_[pix[1:] != pix[:-1], True]; pix, z, idx = pix[last], z[last], idx[last]
            win = z > zbuf[pix]; pix, z, idx = pix[win], z[win], idx[win]
            zbuf[pix] = z
            nrm = nn[sl][idx]; facing = nrm[:, 2]
            shade = np.clip(np.abs(nrm @ L) * 0.72 + 0.28, 0, 1) * np.where(facing > 0, 1.0, 0.55)   # insides are darker
            img.reshape(-1, 3)[pix] = (np.clip(np.array(col, float)[None] * shade[:, None], 0, 1) * 255).astype(np.uint8)
    return img


def section(layers, axis=2, at=0.0, size=800, lo=None, hi=None, bg=18):
    """the outlines of every mesh where the plane (coordinate `axis` = at) cuts it"""
    allv = np.vstack([np.asarray(v, float) for v, f, c in layers])
    lo = allv.min(0) if lo is None else np.asarray(lo, float); hi = allv.max(0) if hi is None else np.asarray(hi, float)
    u, w = [k for k in range(3) if k != axis]; mid = (lo + hi) / 2; scale = (size - 16) / max(hi[u] - lo[u], hi[w] - lo[w])
    im = Image.new('RGB', (size, size), (bg,) * 3); d = ImageDraw.Draw(im)
    for v, f, col in layers:
        v = np.asarray(v, float); f = np.asarray(f, np.int64); s = v[:, axis] - at
        sf = s[f]; cut = (sf.min(1) < 0) & (sf.max(1) >= 0); ff = f[cut]
        segs = []
        for t in ff:
            pts = []
            for i in range(3):
                p, q = t[i], t[(i + 1) % 3]
                if (s[p] < 0) != (s[q] < 0):
                    k = s[p] / (s[p] - s[q]); pts.append(v[p] + k * (v[q] - v[p]))
            if len(pts) == 2: segs.append(pts)
        c = tuple(int(x * 255) for x in col)
        for p, q in segs:
            d.line([(size / 2 + (p[u] - mid[u]) * scale, size / 2 - (p[w] - mid[w]) * scale), (size / 2 + (q[u] - mid[u]) * scale, size / 2 - (q[w] - mid[w]) * scale)], fill=c, width=2)
    return np.asarray(im)


def sheet(path, tiles, cols=None, labels=None):
    """tiles side by side (rows of `cols`), optional caption on each"""
    cols = cols or len(tiles); rows = [np.concatenate(tiles[i:i + cols], axis=1) for i in range(0, len(tiles), cols)]
    w = max(r.shape[1] for r in rows); rows = [np.pad(r, ((0, 0), (0, w - r.shape[1]), (0, 0)), constant_values=18) for r in rows]
    im = Image.fromarray(np.concatenate(rows, axis=0))
    if labels:
        d = ImageDraw.Draw(im); s = tiles[0].shape[0]
        for i, t in enumerate(labels): d.text((8 + (i % cols) * tiles[0].shape[1], 6 + (i // cols) * s), t, fill=(235, 235, 235))
    im.save(path)
