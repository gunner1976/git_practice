"""One renal corpuscle at a time: its capsule as a surface seen from its centre (one radius for each direction),
and, inside that surface, what is dark (the urinary space) and what is not (the tuft)."""
import numpy as np, scipy.ndimage as ndi
from scipy.spatial import cKDTree


def sphere(n):
    """n directions spread evenly over the sphere (Fibonacci spiral)."""
    i = np.arange(n) + 0.5; z = 1 - 2 * i / n; ph = i * np.pi * (3 - 5 ** 0.5); s = np.sqrt(1 - z * z)
    return np.stack([s * np.cos(ph), s * np.sin(ph), z], 1)


DIRS = sphere(1500); TREE = cKDTree(DIRS); NB = TREE.query(DIRS, 13)[1]            # each direction and its 12 neighbours


def profiles(g, c, rmax, dr=0.5):
    """g sampled along every direction from c: [direction, radius step]."""
    r = np.arange(0, rmax, dr); p = c[None, None, :] + DIRS[:, None, :] * r[None, :, None]
    return ndi.map_coordinates(g, p.reshape(-1, 3).T, order=1, mode='nearest').reshape(len(DIRS), len(r)), r


def basis(d, deg):
    """All monomials x^a y^b z^c of degree <= deg at the unit vectors d: a smooth function on the sphere."""
    cols = [d[:, 0] ** a * d[:, 1] ** b * d[:, 2] ** c for a in range(deg + 1) for b in range(deg + 1 - a) for c in range(deg + 1 - a - b)]
    return np.stack(cols, 1)


B2, B4 = basis(DIRS, 2), basis(DIRS, 4)


def smooth_fit(B, R, w, rounds=4):
    """Least-squares fit of a smooth radius function to the radii R (weights w), dropping in each round the rays
    that lie further from the fit than 2.5 times the median distance (and at least 1.5 voxels)."""
    keep = w > 0; fit = np.full(len(R), np.median(R[keep]) if keep.any() else 0.0)
    for _ in range(rounds):
        if keep.sum() < B.shape[1] * 2: break
        co = np.linalg.lstsq(B[keep] * w[keep, None], R[keep] * w[keep], rcond=1e-6)[0]; fit = B @ co
        res = np.abs(R - fit); keep = (w > 0) & (res < max(1.5, 2.5 * np.median(res[keep])))
    return fit, keep


def capsule(g, c, rlo, rhi, rmax, dr=0.5):
    """The capsule of a corpuscle near c (voxels of g, a lightly smoothed volume) as a smooth surface seen from its
    centre. Along 1,500 rays the edge wanted is the one at which the grey level rises outwards (urinary space or tuft
    inside, the bright line of the capsule outside). First the radius R0 (between rlo and rhi) at which it does so most strongly on average
    over all rays; then on each ray the steepest rise within 35% of R0, a smooth surface (polynomial of degree 2 in
    the direction: about an ellipsoid) fitted to those with outliers dropped, the centre moved to the middle of the
    surface, three times; last, the steepest rise within 4 voxels of that surface on each ray and a surface of
    degree 4 fitted to them. Returns centre, radius for each direction, and how well the rays support the surface."""
    R0 = None
    for it in range(4):
        P, r = profiles(g, c, rmax, dr); D = ndi.gaussian_filter1d(P, 1.5, axis=1, order=1) / dr
        if it == 0:
            m = D.mean(0); ok = (r >= rlo) & (r <= rhi); R0 = float(r[np.nonzero(ok)[0][np.argmax(m[ok])]]); fit = np.full(len(DIRS), R0); half = 0.35 * R0
        lo = np.clip(np.searchsorted(r, fit - half), 0, len(r) - 2); hi = np.clip(np.searchsorted(r, fit + half), 1, len(r) - 1)
        idx = np.arange(len(r))[None, :]; Dm = np.where((idx >= lo[:, None]) & (idx <= hi[:, None]), D, -1e9); k = np.argmax(Dm, 1); R = r[k]; s = D[np.arange(len(R)), k]
        fit, keep = smooth_fit(B4 if it == 3 else B2, R, (s > 0).astype(float)); fit = np.clip(fit, 3.0, rmax - 2)
        if it < 2: c = c + (DIRS * fit[:, None] ** 4).sum(0) / (fit ** 3).sum() * 0.75
        half = 4.0
    on = D[np.arange(len(fit)), np.clip(np.searchsorted(r, fit), 0, len(r) - 1)]
    return c, fit, dict(R0=R0, support=float(keep.mean()), edge=float(np.median(on)), noise=float(np.std(D[:, r >= 8])), profile=P.mean(0))


def inside(shape, c, R, shrink=0.0):
    """The voxels of a box that lie inside the surface R(direction) round c."""
    ii = np.indices(shape).reshape(3, -1).T - c; d = np.linalg.norm(ii, axis=1); d[d == 0] = 1e-6
    _, j = TREE.query(ii / d[:, None]); return (d < R[j] - shrink).reshape(shape)
