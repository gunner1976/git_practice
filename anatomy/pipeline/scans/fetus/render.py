"""A small orthographic renderer for eyeballing meshes: area-weighted point samples of every triangle, z-buffered,
Lambert-shaded by the face normal. No GPU, numpy only."""
import numpy as np
from PIL import Image, ImageDraw

def view_matrix(az, el):
    """Rows = screen right, screen up, towards the viewer. az=0, el=0 looks from +z towards the origin with y up."""
    a, e = np.radians(az), np.radians(el)
    fwd = np.array([np.sin(a) * np.cos(e), np.sin(e), np.cos(a) * np.cos(e)])     # from origin to the camera
    right = np.cross([0, 1, 0], fwd); right /= np.linalg.norm(right); up = np.cross(fwd, right)
    return np.stack([right, up, fwd])

def render(parts, az=0, el=0, size=(1000, 800), bg=(255, 255, 255), bounds=None, density=6.0, seed=0, light=(0.35, 0.5, 0.8)):
    """parts: list of (vertices, triangles, rgb). Returns a PIL image and the (lo, scale) used."""
    R = view_matrix(az, el); rng = np.random.default_rng(seed)
    allp = np.vstack([v for v, f, c in parts]) @ R.T
    lo, hi = (allp.min(0), allp.max(0)) if bounds is None else bounds
    W, H = size; pad = 0.04
    s = min(W * (1 - 2 * pad) / max(hi[0] - lo[0], 1e-9), H * (1 - 2 * pad) / max(hi[1] - lo[1], 1e-9))
    ox = (W - s * (hi[0] - lo[0])) / 2; oy = (H - s * (hi[1] - lo[1])) / 2
    zbuf = np.full(W * H, -np.inf); img = np.tile(np.array(bg, np.float32), (W * H, 1))
    L = np.array(light, float); L /= np.linalg.norm(L)
    for v, f, col in parts:
        p = (v @ R.T).astype(np.float64); t = p[f]
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); area2 = np.abs(n[:, 2]) * s * s / 2 + np.linalg.norm(n, axis=1) * s * s / 2 * 0.3
        nn = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-20)
        k = np.maximum(1, np.ceil(area2 * density)).astype(int); k = np.minimum(k, 4000)
        idx = np.repeat(np.arange(len(f)), k)
        r1 = np.sqrt(rng.random(len(idx))); r2 = rng.random(len(idx))
        q = (1 - r1)[:, None] * t[idx, 0] + (r1 * (1 - r2))[:, None] * t[idx, 1] + (r1 * r2)[:, None] * t[idx, 2]
        lam = np.abs(nn @ L)                                       # two-sided
        shade = (0.30 + 0.70 * lam)[idx]
        px = np.clip(((q[:, 0] - lo[0]) * s + ox).astype(int), 0, W - 1); py = np.clip((H - 1 - ((q[:, 1] - lo[1]) * s + oy)).astype(int), 0, H - 1)
        pid = py * W + px
        order = np.argsort(q[:, 2]); pid, z, sh = pid[order], q[order, 2], shade[order]
        # last write wins = nearest
        better = z > zbuf[pid]
        pid, z, sh = pid[better], z[better], sh[better]
        zbuf[pid] = z; img[pid] = np.array(col, np.float32)[None] * sh[:, None]
    return Image.fromarray(np.clip(img.reshape(H, W, 3), 0, 255).astype(np.uint8)), (lo, s)

def sheet(images, labels=None, cols=3, bg=(255, 255, 255)):
    w, h = images[0].size; rows = (len(images) + cols - 1) // cols
    out = Image.new('RGB', (w * cols, h * rows), bg); d = ImageDraw.Draw(out)
    for i, im in enumerate(images):
        out.paste(im, ((i % cols) * w, (i // cols) * h))
        if labels: d.text(((i % cols) * w + 8, (i // cols) * h + 6), labels[i], fill=(0, 0, 0))
    return out
