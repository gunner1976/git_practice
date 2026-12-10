"""A small z-buffered point renderer in numpy, to look at meshes: every triangle is covered with random points shaded
by its normal; the nearest point wins each pixel. Orthographic; +z toward the viewer. Not used for any geometry."""
import numpy as np


def rot(yaw=0.0, pitch=0.0):
    cy, sy, cp, sp = np.cos(np.radians(yaw)), np.sin(np.radians(yaw)), np.cos(np.radians(pitch)), np.sin(np.radians(pitch))
    return np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])


def sample(v, f, per_area, rng, fcol=None, col=(150, 150, 150), cap=2500000):
    """Area-weighted random points on a mesh -> points float32, normals float32, colours uint8 (per face or one)."""
    v = np.asarray(v, np.float32); f = np.asarray(f, np.int64)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    n = np.cross(b - a, c - a); area = 0.5 * np.linalg.norm(n, axis=1)
    per_area = min(per_area, cap / max(float(area.sum()), 1e-9))
    idx = np.repeat(np.arange(len(f)), rng.poisson(area * per_area) + 1)
    r1 = np.sqrt(rng.random(len(idx), dtype=np.float32)); r2 = rng.random(len(idx), dtype=np.float32)
    p = (1 - r1)[:, None] * a[idx] + (r1 * (1 - r2))[:, None] * b[idx] + (r1 * r2)[:, None] * c[idx]
    nn = n[idx] / np.maximum(2 * area[idx], 1e-12)[:, None]
    cc = np.asarray(fcol, np.uint8)[idx] if fcol is not None else np.broadcast_to(np.asarray(col, np.uint8), (len(idx), 3))
    return p.astype(np.float32), nn.astype(np.float32), cc


def render(sets, size=1000, yaw=0.0, pitch=0.0, light=(0.35, 0.5, 0.8), lo=None, hi=None, fog=0.0):
    """sets: list of (points, normals, colours uint8 Nx3). Returns an image and the width of the frame in data units."""
    R = rot(yaw, pitch).astype(np.float32); L = np.array(light, np.float32); L /= np.linalg.norm(L)
    xs, zs, cs = [], [], []
    for p, n, col in sets:
        pr = p @ R.T; sh = 0.30 + 0.70 * np.abs((n @ R.T) @ L)
        xs.append(pr[:, :2]); zs.append(pr[:, 2]); cs.append(sh[:, None] * col.astype(np.float32))
    xy = np.concatenate(xs); z = np.concatenate(zs); col = np.concatenate(cs)
    if fog: t = (z - z.min()) / max(float(np.ptp(z)), 1e-9); col = col * (1 - fog + fog * t)[:, None] + 255 * (fog * (1 - t))[:, None] * 0.6
    col = np.clip(col, 0, 255).astype(np.uint8)
    a = xy.min(0) if lo is None else np.asarray(lo, np.float32); b = xy.max(0) if hi is None else np.asarray(hi, np.float32)
    span = float((b - a).max()); c = (a + b) / 2
    px = ((xy - c) / span + 0.5) * (size - 1)
    ix = np.round(px[:, 0]).astype(int); iy = np.round((size - 1) - px[:, 1]).astype(int)
    ok = (ix >= 0) & (ix < size - 1) & (iy >= 0) & (iy < size - 1); ix, iy, z, col = ix[ok], iy[ok], z[ok], col[ok]
    img = np.full((size, size, 3), 255, np.uint8); order = np.argsort(z); ix, iy, col = ix[order], iy[order], col[order]
    for dx in (0, 1):
        for dy in (0, 1): img[iy + dy, ix + dx] = col
    return img, span
