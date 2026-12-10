"""(A copy of pipeline/scans/lung/render.py.) A small software renderer to eyeball the meshes: orthographic, z-buffer by dense surface samples, two-sided Lambert
shading with a depth cue. render(parts, colours, az, el) -> image; the camera looks along -z of the rotated model."""
import numpy as np


def rot(az, el):
    a, e = np.radians(az), np.radians(el)
    ry = np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])
    rx = np.array([[1, 0, 0], [0, np.cos(e), -np.sin(e)], [0, np.sin(e), np.cos(e)]])
    return rx @ ry


def render(parts, colors, az=0, el=0, size=900, half=None, bg=(1, 1, 1)):
    R = rot(az, el); W = H = size
    if half is None: half = max(np.abs(v @ R.T).max() for v, f in parts.values()) * 1.02
    sc = (size / 2 - 4) / half
    zb = np.full(W * H, -1e30, np.float32); img = np.tile(np.array(bg, np.float32), (W * H, 1))
    L = np.array([0.3, 0.5, 0.8]); L /= np.linalg.norm(L)
    for name, (v, f) in parts.items():
        p = v.astype(np.float64) @ R.T; f = f.astype(np.int64)
        a, b, c = p[f[:, 0]], p[f[:, 1]], p[f[:, 2]]
        n = np.cross(b - a, c - a); nn = np.linalg.norm(n, axis=1); ok = nn > 1e-12
        a, b, c, n, nn = a[ok], b[ok], c[ok], n[ok], nn[ok]
        shade = 0.25 + 0.75 * np.abs(n @ L) / nn
        edge = np.maximum.reduce([np.linalg.norm((b - a)[:, :2], axis=1), np.linalg.norm((c - b)[:, :2], axis=1), np.linalg.norm((a - c)[:, :2], axis=1)]) * sc
        k = np.clip(np.ceil(edge * 1.5).astype(int) + 1, 2, 500)
        col = np.array(colors.get(name, (0.6, 0.6, 0.6)), np.float32)
        for kk in np.unique(k):
            m = k == kk
            i, j = np.meshgrid(np.arange(kk + 1), np.arange(kk + 1)); keep = i + j <= kk
            u = (i[keep] / kk)[None, :, None]; w = (j[keep] / kk)[None, :, None]
            pts = a[m][:, None, :] * (1 - u - w) + b[m][:, None, :] * u + c[m][:, None, :] * w
            px = np.round(pts[..., 0] * sc + W / 2).astype(int); py = np.round(H / 2 - pts[..., 1] * sc).astype(int)
            inside = (px >= 0) & (px < W) & (py >= 0) & (py < H)
            idx = (py * W + px)[inside]; z = pts[..., 2][inside].astype(np.float32)
            sh = np.broadcast_to(shade[m][:, None], px.shape)[inside]
            np.maximum.at(zb, idx, z)
            win = z >= zb[idx]
            img[idx[win]] = col[None, :] * sh[win][:, None]
    # depth cues: far is darker, and a pixel lying deeper than its surroundings is darkened (unsharp mask of the depth)
    from scipy import ndimage as ndi
    zb = zb.reshape(H, W); hit = zb > -1e29; img = img.reshape(H, W, 3)
    if hit.any():
        z0, z1 = zb[hit].min(), zb[hit].max(); zf = np.where(hit, zb, z0)
        cue = 0.35 + 0.65 * (zf - z0) / max(z1 - z0, 1e-6)
        occ = np.clip((ndi.gaussian_filter(zf, 7) - zf) / (0.06 * (z1 - z0) + 1e-6), 0, 1)
        img = np.where(hit[..., None], img * (cue * (1 - 0.55 * occ))[..., None], img)
    return np.clip(img, 0, 1)
