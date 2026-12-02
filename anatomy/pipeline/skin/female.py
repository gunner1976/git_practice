"""The female body: the atlas's frame carried to female proportions, and the 3D warp that takes the atlas with it.

The atlas is one male body. A female skin over it would have to cover male shoulders and arms, so instead the whole
atlas is reshaped when female is chosen: its joints are carried to a female frame (shorter, narrower at the
shoulders, about as wide at the hips), MakeHuman's female flesh is put on that frame, and everything under the skin
follows by a smooth map of space. Where the female is slimmer than the male the tissues under the skin are drawn in
with it; where she is fuller (breasts, hips, thighs) they stay, and the difference is the fat under the skin.

The ratios are common adult anthropometry, not a measurement of anyone: stature 0.93 of the male's, distance between
the shoulder joints 0.90, between the hip joints 0.98.
"""
import numpy as np
from scipy.spatial import cKDTree

STATURE, SHOULDERS, HIPS = 0.93, 0.90, 0.98


class FemaleFrame:
    """The atlas's joints and bone ends, moved to the female frame. Same interface as pose.Atlas."""

    def __init__(self, atlas):
        self.a = atlas; s = STATURE
        self.root, self.root2, self.scale = {}, {}, {}
        for side in 'lr':
            for limb, joint, width in (('arm', f'shoulder-{side}', SHOULDERS), ('leg', f'hip-{side}', HIPS)):
                p = atlas.j[joint]; self.root[(limb, side)] = p; self.root2[(limb, side)] = np.array([p[0] * width, p[1] * s, p[2] * s])
        self.j = {k: self.move(v, self.limb_of(k)) for k, v in atlas.j.items()}

    def set_leg_roots(self, hips):
        """hang the legs from these hip joint centres (those of the real female pelvis) instead"""
        for side in 'lr':
            self.root2[('leg', side)] = np.asarray(hips[side])
            self.scale[('leg', side)] = float(hips[side][1] / self.root[('leg', side)][1])   # as long as it takes to stand on the floor
        self.j = {k: self.move(v, self.limb_of(k)) for k, v in self.a.j.items()}

    @staticmethod
    def limb_of(joint):
        side = 'l' if joint.endswith('-l') or '-l-' in joint else 'r' if joint.endswith('-r') or '-r-' in joint else None
        if side is None: return None
        return ('leg' if joint.split('-')[0] in ('hip', 'knee', 'ankle') or joint.startswith('toe') else 'arm', side)

    def move(self, p, limb):
        """a limb hangs from its root joint and is scaled about it; the midline is scaled about the floor"""
        if limb is None: return np.asarray(p) * STATURE
        return self.root2[limb] + (np.asarray(p) - self.root[limb]) * self.scale.get(limb, STATURE)

    def centre(self, name, side): return self.move(self.a.centre(name, side), ('leg' if 'foot' in name else 'arm', side))

    def tip(self, name, side, joint):
        c = self.centre(name, side); return c + (c - joint) * 0.9


def warp_field(src, dst, step=0.012, pad=0.05, neighbours=64, report=print):
    """A map of space that carries the points `src` to `dst` and is smooth in between: at every node of a grid, the
    affine map that best fits the nearby pairs (nearer pairs counting for more). Returns (origin, step, displacement
    grid [nx, ny, nz, 3])."""
    lo, hi = src.min(0) - pad, src.max(0) + pad
    dims = np.ceil((hi - lo) / step).astype(int) + 1
    gx, gy, gz = (lo[k] + step * np.arange(dims[k]) for k in range(3))
    nodes = np.stack(np.meshgrid(gx, gy, gz, indexing='ij'), axis=-1).reshape(-1, 3)
    tree = cKDTree(src); out = np.zeros_like(nodes)
    for start in range(0, len(nodes), 20000):
        q = nodes[start:start + 20000]
        d, i = tree.query(q, k=neighbours)
        h = np.maximum(0.013, 1.3 * d[:, :1])                            # the kernel widens with depth under the skin
        w = np.exp(-(d / h) ** 2) + 1e-9
        X = np.concatenate([src[i] - q[:, None, :], np.ones((len(q), neighbours, 1))], axis=2)      # centred on the node
        Y = dst[i] - src[i]
        XtW = X.transpose(0, 2, 1) * w[:, None, :]
        A = XtW @ X + np.eye(4) * 1e-7
        B = XtW @ Y
        sol = np.linalg.solve(A, B)                                       # [n, 4, 3]: the last row is the value at the node
        fit = sol[:, 3, :]
        # far outside the body the fit is an extrapolation: there, fall back on the nearest pair
        far = np.clip((d[:, 0] - 0.03) / 0.03, 0, 1)[:, None]
        out[start:start + 20000] = fit * (1 - far) + (dst[i[:, 0]] - src[i[:, 0]]) * far
    report(f'  warp grid {tuple(dims)} at {step * 1000:.0f} mm, largest shift {np.abs(out).max() * 1000:.0f} mm')
    return lo, step, out.reshape(*dims, 3)


def sample(field, p):
    """displacement of the points p under a field (trilinear)"""
    lo, step, grid = field
    g = (p - lo) / step; dims = np.array(grid.shape[:3])
    g = np.clip(g, 0, dims - 1.001); i = np.floor(g).astype(int); f = g - i
    out = np.zeros_like(p)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out += w[:, None] * grid[i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz]
    return out
