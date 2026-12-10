"""Draws micro-spleenreal.glb (read back from the GLB itself) so that the meshes can be looked at: the whole layout,
then each of the three pieces from the front (+z) and obliquely. A small z-buffered point renderer in numpy: every
triangle is covered with random points shaded by its normal. Not used for any geometry.

usage: python3 -I preview.py <micro-spleenreal.glb> <out.png>
"""
import sys
import numpy as np
import trimesh
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Patch


def rot(yaw=0.0, pitch=0.0):
    cy, sy, cp, sp = np.cos(np.radians(yaw)), np.sin(np.radians(yaw)), np.cos(np.radians(pitch)), np.sin(np.radians(pitch))
    return np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])


def sample_surface(v, f, per_um2, rng):
    """Area-weighted random points on a triangle mesh, with the normal of the triangle each lies on."""
    v = np.asarray(v, np.float64); f = np.asarray(f, np.int64)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    n = np.cross(b - a, c - a)
    area = 0.5 * np.linalg.norm(n, axis=1)
    idx = np.repeat(np.arange(len(f)), rng.poisson(area * per_um2) + 1)
    r1 = np.sqrt(rng.random(len(idx))); r2 = rng.random(len(idx))
    p = (1 - r1)[:, None] * a[idx] + (r1 * (1 - r2))[:, None] * b[idx] + (r1 * r2)[:, None] * c[idx]
    return p.astype(np.float32), (n[idx] / np.maximum(2 * area[idx], 1e-12)[:, None]).astype(np.float32)


def render_points(sets, size=1000, yaw=0.0, pitch=0.0, light=(0.35, 0.5, 0.8)):
    """sets: list of (points, normals, rgb). Orthographic; +z is toward the viewer after the rotation."""
    R = rot(yaw, pitch).astype(np.float32); L = np.array(light, np.float32); L /= np.linalg.norm(L)
    xs, zs, cs = [], [], []
    for p, n, rgb in sets:
        pr = p @ R.T
        sh = 0.30 + 0.70 * np.abs((n @ R.T) @ L)
        xs.append(pr[:, :2]); zs.append(pr[:, 2]); cs.append(np.clip(sh[:, None] * np.asarray(rgb, np.float32)[None, :], 0, 255))
    xy = np.concatenate(xs); z = np.concatenate(zs); col = np.concatenate(cs).astype(np.uint8)
    lo, hi = xy.min(0), xy.max(0); span = float((hi - lo).max()); c = (lo + hi) / 2
    px = ((xy - c) / span + 0.5) * (size - 1)
    ix = np.round(px[:, 0]).astype(int); iy = np.round((size - 1) - px[:, 1]).astype(int)
    img = np.full((size, size, 3), 255, np.uint8)
    order = np.argsort(z)
    ix, iy, col = ix[order], iy[order], col[order]
    for dx in (0, 1):
        for dy in (0, 1):
            x = np.clip(ix + dx, 0, size - 1); y = np.clip(iy + dy, 0, size - 1)
            img[y, x] = col
    return img, span


COL = {'rp_sinuses_cd141': (190, 160, 60), 'rp_capillaries_cd34': (40, 60, 200), 'rp_capillary_open_ends_cd34': (230, 30, 30),
       'rp_capillary_sheaths_cd271': (40, 170, 60),
       'wp_follicle_fdc_cd271': (30, 150, 50), 'wp_central_artery_cd34': (30, 40, 170), 'wp_small_artery_cd34': (0, 150, 200),
       'wp_perifollicular_capillaries_cd34': (230, 30, 30), 'wp_perifollicular_open_ends_cd34': (235, 200, 0),
       'wp_capillary_sheaths_cd271': (140, 210, 140),
       'art_terminal_arterioles_cd34': (40, 60, 200), 'art_capillary_sheaths_cd271': (40, 170, 60), 'art_b_cells_cd20': (225, 70, 70)}


def main():
    scene = trimesh.load(sys.argv[1], process=False)
    meshes = {}
    for node in scene.graph.nodes_geometry:
        T, g = scene.graph[node]
        m = scene.geometry[g]
        meshes[node] = (trimesh.transform_points(m.vertices, T), np.asarray(m.faces))
    print(len(meshes), 'nodes,', sum(len(f) for v, f in meshes.values()), 'triangles')
    rng = np.random.default_rng(1)

    def panel(names, yaw, pitch, size=1000):
        allv = np.concatenate([meshes[n][0] for n in names])
        span = np.ptp(allv, axis=0).max(); c = (allv.min(0) + allv.max(0)) / 2
        sets = []
        for n in names:
            area = trimesh.Trimesh(meshes[n][0], meshes[n][1], process=False).area
            d = min((size / span) ** 2 * 1.5, 3.0e6 / max(area, 1.0))       # at most about 3 million points a mesh
            p, nn = sample_surface(meshes[n][0] - c, meshes[n][1], d, rng)
            sets.append((p, nn, COL[n]))
        return render_points(sets, size=size, yaw=yaw, pitch=pitch)

    rp = [n for n in COL if n.startswith('rp_')]; wp = [n for n in COL if n.startswith('wp_')]; ar = [n for n in COL if n.startswith('art_')]
    rows = [('all three pieces', [list(COL), list(COL), rp, rp]),
            ('white pulp', [wp, wp, wp[:3], wp[3:]]),
            ('red pulp', [rp[1:], rp[1:], ['rp_sinuses_cd141'], ['rp_sinuses_cd141']]),
            ('arterioles', [ar, ar, ar[:2], ar[:1]])]
    views = [(0, 0), (35, 20), (0, 0), (35, 20)]
    fig, ax = plt.subplots(4, 4, figsize=(26, 26), dpi=80)
    for r, (title, sel) in enumerate(rows):
        for c in range(4):
            img, sp = panel(sel[c], *views[c])
            ax[r, c].imshow(img); ax[r, c].set_xticks([]); ax[r, c].set_yticks([])
            ax[r, c].set_title(f'{title}: {"front (+z)" if views[c] == (0, 0) else "oblique"}, frame {sp:.0f} um', fontsize=11)
            ax[r, c].legend(handles=[Patch(color=np.array(COL[n]) / 255, label=f'{n} ({len(meshes[n][1])})') for n in sel[c]], loc='lower left', fontsize=7, framealpha=0.85)
    plt.tight_layout()
    plt.savefig(sys.argv[2])


main()
