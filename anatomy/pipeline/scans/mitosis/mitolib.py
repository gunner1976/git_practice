"""Reading the mask stacks of IDR idr0052 and measuring them. Lengths in micrometres; arrays are (z, y, x)."""
import re, numpy as np, tifffile
from scipy import ndimage as ndi


def header(path):
    """Voxel size (z, y, x) in micrometres, time step in seconds and channel names, read from the OME header of the TIFF."""
    with tifffile.TiffFile(path) as t: d = t.pages[0].tags['ImageDescription'].value
    g = lambda k: re.search(r'\b' + k + r'="([^"]+)"', d).group(1)
    assert g('PhysicalSizeXUnit') == 'µm' and g('PhysicalSizeZUnit') == 'µm' and g('TimeIncrementUnit') == 's' and g('DimensionOrder') == 'XYZCT'
    return dict(vox=np.array([float(g('PhysicalSizeZ')), float(g('PhysicalSizeY')), float(g('PhysicalSizeX'))]), dt=float(g('TimeIncrement')),
                size=(int(g('SizeZ')), int(g('SizeY')), int(g('SizeX'))), channels=re.findall(r'<Channel ID="[^"]+" Name="([^"]+)"', d))


def load(folder, t):
    """The two masks of time point t (1 to 40): chromatin labels (0, 1, 2) and cell (0, 1)."""
    p = f'{folder}/T{t:04d}.tif'; h = header(p); nz = h['size'][0]
    a = tifffile.imread(p); assert a.shape == (2 * nz,) + h['size'][1:] and h['channels'] == ['NUC', 'CELL']
    return a[:nz], a[nz:], h


def coords(mask, vox):
    """Centres of the voxels of a mask, in micrometres, columns (x, y, z) of the STACK (y is the row, downward in the image)."""
    z, y, x = np.nonzero(mask); return np.stack([(x + 0.5) * vox[2], (y + 0.5) * vox[1], (z + 0.5) * vox[0]], 1)


def pca(p):
    """Centre, unit axes (rows, longest first) and standard deviations of a cloud of points."""
    c = p.mean(0); w, v = np.linalg.eigh(np.cov((p - c).T)); o = np.argsort(w)[::-1]; return c, v[:, o].T, np.sqrt(w[o])


def span(p, c, axis, lo=2.5, hi=97.5):
    """Extent of a cloud along an axis: the full range and the range holding the middle 95 %."""
    s = (p - c) @ axis; return float(s.max() - s.min()), float(np.percentile(s, hi) - np.percentile(s, lo))


def profile(p, c, axis, voxvol, step=0.5):
    """Cross-section area (square um) of a cloud of voxels in slabs `step` thick along an axis through c. Returns positions, areas."""
    s = (p - c) @ axis; e = np.arange(np.floor(s.min() / step) * step, s.max() + step, step); n, _ = np.histogram(s, e)
    return (e[:-1] + e[1:]) / 2, n * voxvol / step


def feret_xy(mask, vox):
    """Longest and (perpendicular to it) the other extent of the outline seen from above (um), and the angle of the long one from the stack's x."""
    yx = np.argwhere(mask.any(0)).astype(float); yx = (yx + 0.5) * vox[1]
    best = (0, 0, 0)
    for a in np.radians(np.arange(0, 180, 2.0)):
        u = np.array([np.sin(a), np.cos(a)]); s = yx @ u; L = s.max() - s.min() + vox[1]
        if L > best[0]: v = np.array([np.cos(a), -np.sin(a)]); q = yx @ v; best = (L, q.max() - q.min() + vox[1], np.degrees(a))
    return best


def render(ax, parts, colours, yaw=0.0, pitch=0.0, light=(0.3, 0.5, 0.8)):
    """Orthographic painter's drawing of {name: (v, f)}; the camera looks down -z at yaw = pitch = 0, so the +z side is
    what is seen. Back faces are culled, so an inside-out mesh shows as holes."""
    import matplotlib
    from matplotlib.collections import PolyCollection
    cy, sy, cp, sp = np.cos(np.deg2rad(yaw)), np.sin(np.deg2rad(yaw)), np.cos(np.deg2rad(pitch)), np.sin(np.deg2rad(pitch))
    r = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    light = np.asarray(light, float) / np.linalg.norm(light); polys, cols, depth = [], [], []
    for name, (v, f) in parts.items():
        p = np.asarray(v, np.float64) @ r.T; t = p[np.asarray(f, np.int64)]
        n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); ln = np.linalg.norm(n, axis=1); ln[ln == 0] = 1; n /= ln[:, None]
        keep = n[:, 2] > 0; t, n = t[keep], n[keep]
        c = np.asarray(matplotlib.colors.to_rgb(colours(name))); rgb = np.clip(c[None] * (0.35 + 0.65 * np.clip(n @ light, 0, 1)[:, None]), 0, 1)
        cols.append(rgb); polys.append(t[:, :, :2]); depth.append(t[:, :, 2].mean(1))
    polys = np.concatenate(polys); cols = np.concatenate(cols); o = np.argsort(np.concatenate(depth))
    ax.add_collection(PolyCollection(polys[o], facecolors=cols[o], edgecolors='none', antialiaseds=False)); ax.set_aspect('equal'); ax.autoscale_view()
