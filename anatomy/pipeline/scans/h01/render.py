"""Tiny orthographic painter's-algorithm renderer (matplotlib PolyCollection) for eyeballing meshes."""
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection


def view_matrix(yaw=0.0, pitch=0.0):
    """Camera looking down -z at yaw=pitch=0 (so the +z face of the model is seen); yaw about y, pitch about x."""
    cy, sy, cp, sp = np.cos(np.deg2rad(yaw)), np.sin(np.deg2rad(yaw)), np.cos(np.deg2rad(pitch)), np.sin(np.deg2rad(pitch))
    ry = np.array([[cy, 0, -sy], [0, 1, 0], [sy, 0, cy]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    return rx @ ry


def draw(ax, parts, colours, yaw=0.0, pitch=0.0, light=(0.3, 0.5, 0.8), two_sided=True, lw=0.0):
    r = view_matrix(yaw, pitch)
    light = np.asarray(light) / np.linalg.norm(light)
    polys, cols, depth = [], [], []
    for name, (v, f) in parts.items():
        p = np.asarray(v, dtype=np.float64) @ r.T
        t = p[np.asarray(f, dtype=np.int64)]
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        ln = np.linalg.norm(n, axis=1); ln[ln == 0] = 1
        n = n / ln[:, None]
        s = n @ light
        s = np.abs(s) if two_sided else np.clip(s, 0, 1)
        if not two_sided:
            keep = n[:, 2] > 0          # back-face culling: shows inside-out meshes as holes
            t, s = t[keep], s[keep]
        c = np.asarray(matplotlib.colors.to_rgb(colours[name]))
        cols.append(np.clip(c[None, :] * (0.35 + 0.65 * s[:, None]), 0, 1))
        polys.append(t[:, :, :2]); depth.append(t[:, :, 2].mean(1))
    polys = np.concatenate(polys); cols = np.concatenate(cols); depth = np.concatenate(depth)
    o = np.argsort(depth)
    ax.add_collection(PolyCollection(polys[o], facecolors=cols[o], edgecolors=cols[o] if lw else 'none', linewidths=lw))
    ax.set_aspect('equal'); ax.autoscale_view()


def figure(path, parts, colours, views, size=(16, 12), dpi=110, title=None, **kw):
    fig, axes = plt.subplots(1, len(views), figsize=size)
    axes = np.atleast_1d(axes)
    for ax, (label, yaw, pitch) in zip(axes, views):
        draw(ax, parts, colours, yaw, pitch, **kw)
        ax.set_title(label, fontsize=10); ax.tick_params(labelsize=7)
    if title:
        fig.suptitle(title, fontsize=11)
    fig.tight_layout()
    fig.savefig(path, dpi=dpi)
    plt.close(fig)
