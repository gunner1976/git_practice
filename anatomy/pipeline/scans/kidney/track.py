"""Following a tube through a binary volume by its cross-section.

From a seed deep inside the mask, step along the tube's axis. At each step the plane across the direction of travel is
sampled; the part of the mask in that plane that contains the centre (inside a disc that limits how far it may spread)
is the cross-section: its area, its centroid (the new centre) and its two principal widths are recorded, its voxels are
given to the track, and the direction is turned toward the way the centre has been moving. A step is "clean" when the
cross-section stays clear of the rim of the disc (the tube is not fused there with a neighbour, or with its own next
loop); a track ends when it leaves the volume, runs into a voxel that a track already owns, loses the mask, or has
been unclean for more than a set stretch. Units: voxels of the grid, except where `vox` converts to real units.
"""
import numpy as np
from scipy import ndimage as ndi

H = 0.5                 # voxels: spacing of the samples in the plane
STEP = 1.0              # voxels: one step along the axis
LIM0 = 1.45             # the disc that limits a cross-section has this many times the radius of the last clean one ...
LIM_MIN, LIM_MAX = 10.0, 22.0   # ... but at least and at most these radii (voxels)
RIM = 0.12              # a cross-section is unclean if more than this share of the disc's rim lies in it
UNCLEAN_MAX = 14        # steps: a track ends after this many unclean steps in a row
BACK = 5                # steps: the direction follows the movement of the centre over this many steps
K = 46                  # the plane is sampled on (2K+1) x (2K+1) points


def frame(t):
    """Two unit vectors that span the plane across t."""
    a = np.array([1.0, 0, 0]) if abs(t[0]) < 0.8 else np.array([0, 1.0, 0])
    u = np.cross(t, a); u /= np.linalg.norm(u); v = np.cross(t, u)
    return u, v


def section(ms, c, t, lim):
    """The cross-section at centre c across direction t: (ok, area in voxel^2, centroid xyz, minor and major width, rim share,
    the sample points of the section)."""
    u, v = frame(t); g = np.arange(-K, K + 1) * H; A, B = np.meshgrid(g, g, indexing='ij')
    pts = c[None, None, :] + A[..., None] * u + B[..., None] * v
    val = ndi.map_coordinates(ms, pts.reshape(-1, 3).T, order=1, mode='constant', cval=0.0).reshape(A.shape) > 0.5
    r = np.hypot(A, B); val &= r <= lim
    if not val[K, K]:
        # the centre itself may sit in a small gap: accept the nearest mask sample within 2 voxels
        d = np.where(val, r, 1e9); j = np.unravel_index(np.argmin(d), d.shape)
        if d[j] > 2.0: return None
        seed = j
    else: seed = (K, K)
    lab, n = ndi.label(val); reg = lab == lab[seed]
    area = reg.sum() * H * H
    a, b = A[reg], B[reg]; ca, cb = a.mean(), b.mean()
    cov = np.cov(np.c_[a - ca, b - cb].T) if reg.sum() > 3 else np.eye(2)
    ev = np.sort(np.linalg.eigvalsh(cov)); wmin, wmaj = 4 * np.sqrt(max(ev[0], 0)), 4 * np.sqrt(max(ev[1], 0))
    rim = (r > lim - 1.0) & (r <= lim); rimshare = float(reg[rim].mean()) if rim.any() else 0.0
    cen = c + ca * u + cb * v
    return area, cen, wmin, wmaj, rimshare, pts[reg]


def first_direction(ms, c, n=40):
    """The direction across which the cross-section is smallest: the tube's axis at c."""
    best = None
    for k in range(n):
        y = 1 - (k + 0.5) / n; rr = np.sqrt(1 - y * y); a = k * 2.399963; t = np.array([np.cos(a) * rr, y, np.sin(a) * rr])
        s = section(ms, c, t, LIM_MAX)
        if s is None: continue
        if best is None or s[0] < best[0]: best = (s[0], t)
    return None if best is None else best[1]


def follow(ms, owned, tid, c0, t0, r_start, shape):
    """One direction of a track. Returns the list of steps (centre, area, wmin, wmaj, clean) and why it ended."""
    c = np.array(c0, float); t = np.array(t0, float); steps = []; unclean = 0; r_last = r_start; hist = [c.copy()]
    n = np.array(shape)
    while True:
        if np.any(c < 1) or np.any(c > n - 2): why = 'left the cube'; break
        o = owned[tuple(np.round(c).astype(int))]
        if o != 0 and (o != tid or len(steps) > 3 and not _recent(steps, c)): why = 'met a track'; break
        lim = float(np.clip(LIM0 * r_last, LIM_MIN, LIM_MAX))
        s = section(ms, c, t, lim)
        if s is None: why = 'lost the mask'; break
        area, cen, wmin, wmaj, rimshare, pts = s
        clean = rimshare <= RIM
        if clean: unclean = 0; r_last = np.sqrt(area / np.pi)
        else:
            unclean += 1
            if unclean > UNCLEAN_MAX: why = 'fused with a neighbour'; break
        steps.append((cen.copy(), area, wmin, wmaj, clean, pts))
        cnew = cen if clean else c + 0.3 * (cen - c)
        hist.append(cnew.copy())
        ref = hist[max(0, len(hist) - 1 - BACK)]; d = cnew - ref
        if np.linalg.norm(d) > 1e-6:
            d /= np.linalg.norm(d); t = 0.5 * t + 0.5 * d; t /= np.linalg.norm(t)
        c = cnew + STEP * t
        if len(steps) > 4000: why = 'too long'; break
    return steps, why


def _recent(steps, c, k=12):
    return any(np.linalg.norm(s[0] - c) < 3.0 for s in steps[-k:])


def paint(owned, tid, steps, t_guess=None):
    """Give the voxels of the cross-sections to the track."""
    sh = np.array(owned.shape) - 1
    for cen, area, wmin, wmaj, clean, pts in steps:
        for off in (-0.5, 0.0, 0.5):
            q = np.round(pts + off * (t_guess if t_guess is not None else 0)).astype(int)
            q = q[np.all((q >= 0) & (q <= sh), 1)]
            cur = owned[tuple(q.T)]; q = q[cur == 0]; owned[tuple(q.T)] = tid


def run(m2, D2, r_seed, max_tracks=400, min_steps=12, log=None):
    """Tracks through the whole mask. m2: the mask; D2: depth inside it (any unit; only the order matters for seeds and
    r_seed is the smallest depth at which a seed may start). Returns the tracks and the array that says which voxel belongs to which."""
    ms = ndi.gaussian_filter(m2.astype(np.float32), 1.0); owned = np.zeros(m2.shape, np.int16)
    order = np.argsort(-D2, axis=None); tracks = []; tid = 0; tried = 0
    seeds = np.c_[np.unravel_index(order[:int((D2 >= r_seed).sum())], D2.shape)]
    blocked = np.zeros(m2.shape, bool)
    for s in seeds:
        if owned[tuple(s)] != 0 or blocked[tuple(s)]: continue
        tried += 1
        c0 = s.astype(float); t0 = first_direction(ms, c0)
        lo = np.maximum(s - 6, 0); hi = s + 7; blocked[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]] = True      # do not start again next to a seed that was tried
        if t0 is None: continue
        s0 = section(ms, c0, t0, LIM_MAX)
        if s0 is None or s0[4] > RIM: continue
        r0 = np.sqrt(s0[0] / np.pi); tid += 1
        fw, why_f = follow(ms, owned, tid, c0, t0, r0, m2.shape)
        paint(owned, tid, fw)
        bw, why_b = follow(ms, owned, tid, c0 - STEP * t0, -t0, r0, m2.shape)
        paint(owned, tid, bw)
        steps = bw[::-1] + fw
        if len(steps) < min_steps:
            owned[owned == tid] = -1; tid -= 1; continue       # too short to be a track; its voxels stay taken
        tracks.append({'id': tid, 'centres': np.array([q[0] for q in steps]), 'area': np.array([q[1] for q in steps]), 'wmin': np.array([q[2] for q in steps]),
                       'wmaj': np.array([q[3] for q in steps]), 'clean': np.array([q[4] for q in steps]), 'ends': (why_b, why_f)})
        if log and tid % 20 == 0: log(f'track {tid}: {len(steps)} steps; ends {why_b} / {why_f}')
        if tid >= max_tracks: break
    return tracks, owned
