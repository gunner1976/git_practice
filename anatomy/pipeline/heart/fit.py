"""The heart of the Visible Human Male (HuBMAP Human Reference Atlas, 3D reference organs, CC BY 4.0), fitted into
this body: where the atlas's own heart is, and to its outer shape, so that the atlas's coronary vessels still lie on
it and the great vessels still meet it.

    python3 fit.py <work dir>      work dir holds heart-m.glb (the reference organ) and atlas.json (the atlas's
                                   heart and the vessels on it, from web/scripts/export-meshes.mjs)

The scanned heart keeps its own shape: it is the better anatomy (the atlas's atria are little more than boxes).
Two steps. First a rigid placement with one scale, from the middles of the four chambers and of three valves. Then
a gentle flow, of the ventricles only and only at the scale of centimetres: their outer surface is drawn towards
that of the atlas's ventricles in a few smooth steps, each a displacement of all of space near them, so that the
walls, cavities, valves, papillary muscles and atria go along and nothing folds or roughens. What difference is left
is taken up by the vessels (vessels.py), not by the heart. Writes <work>/fitted.npz and pictures to judge it by.
"""
import json, os, sys
import numpy as np, trimesh
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'skin'))
from common import read_glb, merge, sample_surface, preview

VENTRICLES = ['VH_M_heart_left_ventricle', 'VH_M_heart_right_ventricle', 'VH_M_interventricular_septum']
ATRIA = ['VH_M_left_cardiac_atrium', 'VH_M_right_cardiac_atrium']
# the same places in both hearts: (scanned parts, atlas parts, weight)
PAIRS = [(['VH_M_heart_left_ventricle', 'VH_M_interventricular_septum'], ['left-ventricle'], 1.0), (['VH_M_heart_right_ventricle'], ['right-ventricle'], 1.0),
         (['VH_M_left_cardiac_atrium'], ['left-atrium'], 0.6), (['VH_M_right_cardiac_atrium'], ['right-atrium'], 1.0),
         (['VH_M_aortic_valve'], ['left-coronary-leaflet', 'non-coronary-leaflet', 'right-coronary-leaflet'], 1.5),
         (['VH_M_pulmonary_valve'], ['anterior-semilunar-leaflet-of-pulmonary-valve', 'left-semilunar-leaflet-of-pulmonary-valve', 'right-semilunar-leaflet-of-pulmonary-valve'], 1.5),
         (['VH_M_tricuspid_valve'], ['inferior-leaflet-of-right-atrioventricular-valve', 'septal-leaflet-of-right-atrioventricular-valve'], 0.6)]
VALVES = PAIRS[4:6]                                                       # the two the great arteries leave by: held where the atlas has them


def load(work):
    _, prims = read_glb(os.path.join(work, 'heart-m.glb'))
    by = {}
    for p in prims: by.setdefault(p['name'], []).append((p['v'], p['f']))
    vh = {n: merge(l) for n, l in by.items()}
    a = json.load(open(os.path.join(work, 'atlas.json')))
    atlas = {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3)) for k, o in a.items()}
    return vh, atlas


def centre(parts, names):
    """the middle of some parts, by surface (not by vertex count)"""
    v, f = merge([parts[n] for n in names])
    return sample_surface(v, f, 20000)[0].mean(0)


def similarity(src, dst, w):
    """scale s, rotation R, translation t with dst ~ s * src @ R.T + t"""
    w = np.asarray(w, float); cs, cd = (src * w[:, None]).sum(0) / w.sum(), (dst * w[:, None]).sum(0) / w.sum()
    a, b = src - cs, dst - cd
    u, sv, vt = np.linalg.svd((a * w[:, None]).T @ b); d = np.sign(np.linalg.det(vt.T @ u.T))
    R = vt.T @ np.diag([1, 1, d]) @ u.T
    s = (sv * [1, 1, d]).sum() / ((a ** 2).sum(1) * w).sum()
    return s, R, cd - s * cs @ R.T


def envelope(v, f, count=24000, seed=1):
    """points of the surface that can be seen from outside, with their normals: rays from all round, first hits"""
    rng = np.random.default_rng(seed)
    lo, hi = v.min(0), v.max(0); c = (lo + hi) / 2; r = np.linalg.norm(hi - lo)
    d = rng.normal(size=(count, 3)); d /= np.linalg.norm(d, axis=1)[:, None]
    target = c + (rng.random((count, 3)) - 0.5) * (hi - lo) * 0.7
    origin = target + d * r; ray = -d
    tm = trimesh.Trimesh(v, f, process=False)
    locs, nors = [], []
    for at in range(0, count, 1000):                                    # in batches: the ray caster's memory grows with rays times triangles
        o, r = origin[at:at + 1000], ray[at:at + 1000]
        loc, ray_i, tri = tm.ray.intersects_location(o, r, multiple_hits=False)
        n = tm.face_normals[tri]
        locs.append(loc); nors.append(np.where(((n * r[ray_i]).sum(1) > 0)[:, None], -n, n))   # facing the eye
    return np.concatenate(locs), np.concatenate(nors)


def flow(P, Pn, Pc, Q, Qn, Qc, marks, steps=14, report=print):
    """Draw the points P (normals Pn, class Pc) onto Q, class to class, by smooth steps. Returns the list of steps as
    (sample positions, sample displacements, kernel width): applied in order to any point by `carry`."""
    P = P.copy(); out = []
    for it in range(steps):
        sigma = 0.035 * (0.018 / 0.035) ** (it / (steps - 1))                # never finer than 18 mm: the shape of the scan is kept
        xs, ds = [], []
        for cls in (0,):
            p, q = P[Pc == cls], Q[Qc == cls]; pn, qn = Pn[Pc == cls], Qn[Qc == cls]
            tq, tp = cKDTree(q), cKDTree(p)
            d, i = tq.query(p); ok = ((pn * qn[i]).sum(1) > 0.2) & (d < 0.03)
            xs.append(p[ok]); ds.append(q[i[ok]] - p[ok])
            d, i = tp.query(q); ok = ((qn * pn[i]).sum(1) > 0.2) & (d < 0.03)
            xs.append(p[i[ok]]); ds.append(q[ok] - p[i[ok]])
        for src, dst in marks:                                         # the valves: many copies of one pair, so that they are obeyed
            m = carry(src[None], out)[0]
            xs.append(np.tile(m, (60, 1)) + np.random.default_rng(it).normal(scale=0.004, size=(60, 3))); ds.append(np.tile(dst - m, (60, 1)))
        xs, ds = np.concatenate(xs), np.concatenate(ds)
        pick = np.random.default_rng(it).choice(len(xs), min(len(xs), 5000), replace=False); xs, ds = xs[pick], ds[pick]   # few enough that the kernel spans many
        step = (xs, ds * 0.45, sigma)
        P = P + smooth(P, *step)
        out.append(step)
        if it % 8 == 0 or it == steps - 1:
            d = cKDTree(Q[Qc == 0]).query(P[Pc == 0])[0]
            report(f'  step {it:2d}: kernel {sigma * 1000:4.1f} mm, surface to surface {d.mean() * 1000:.2f} mm mean, {np.percentile(d, 95) * 1000:.2f} mm at the 95th percentile')
    return out


def smooth(x, xs, ds, sigma, k=320):
    """the displacement at x: a weighted mean of the samples around it (far from all of them, of the nearest: what
    is beside the ventricles goes with them)"""
    out = np.zeros_like(x)
    tree = cKDTree(xs)
    for at in range(0, len(x), 20000):
        d, i = tree.query(x[at:at + 20000], k=min(k, len(xs)))
        w = np.exp(-((d - d[:, :1]) / sigma) ** 2)
        out[at:at + 20000] = (ds[i] * w[..., None]).sum(1) / w.sum(1)[:, None]
    return out


def carry(x, steps):
    x = np.array(x, float)
    for xs, ds, sigma in steps: x = x + smooth(x, xs, ds, sigma)
    return x


def gaps(points, v, f):
    """how far points are from a surface, signed: positive outside"""
    tm = trimesh.Trimesh(v, f, process=False)
    _, d, tri = trimesh.proximity.closest_point(tm, points)
    return d


def main(work):
    vh, atlas = load(work)
    src = np.array([centre(vh, a) for a, _, _ in PAIRS]); dst = np.array([centre(atlas, b) for _, b, _ in PAIRS])
    s, R, t = similarity(src, dst, [w for _, _, w in PAIRS])
    print(f'placed: scale {s:.3f}, turned {np.degrees(np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))):.1f} degrees; landmarks off by {np.round(np.linalg.norm(s * src @ R.T + t - dst, axis=1) * 1000, 1)} mm')
    placed = {n: (s * v @ R.T + t, f) for n, (v, f) in vh.items()}
    walls = ['left-ventricle', 'right-ventricle', 'left-atrium', 'right-atrium']
    av, af = merge([atlas[n] for n in walls])
    vessels = [n for n in atlas if 'coronary' in n or 'interventricular' in n or 'circumflex' in n or 'cardiac-vein' in n]
    cor = np.concatenate([atlas[n][0] for n in vessels])
    hv, hf = merge([placed[n] for n in VENTRICLES + ATRIA])
    g0, g1 = gaps(cor, av, af), gaps(cor, hv, hf)
    print(f'coronary vessels to the heart surface: atlas heart {g0.mean() * 1000:.1f} mm mean ({np.percentile(g0, 95) * 1000:.1f} at the 95th percentile); scanned heart, placed: {g1.mean() * 1000:.1f} ({np.percentile(g1, 95) * 1000:.1f})')

    # the flow, ventricles to ventricles and atria to atria
    P, Pn, Pc, Q, Qn, Qc = [], [], [], [], [], []
    for cls, (mine, theirs) in enumerate([(VENTRICLES, walls[:2]), (ATRIA, walls[2:])]):
        v, f = merge([placed[n] for n in mine])
        import fast_simplification
        v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int64), target_reduction=1 - 12000 / len(f)) if len(f) > 12000 else (v, f)
        p, n = envelope(np.asarray(v2, float), np.asarray(f2), 16000, seed=cls); P.append(p); Pn.append(n); Pc.append(np.full(len(p), cls))
        v, f = merge([atlas[n] for n in theirs])
        q, n = envelope(v, f, 16000, seed=cls + 7); Q.append(q); Qn.append(n); Qc.append(np.full(len(q), cls))
    P, Pn, Pc, Q, Qn, Qc = (np.concatenate(x) for x in (P, Pn, Pc, Q, Qn, Qc))
    print(f'outer surfaces: {len(P)} points on the scanned heart, {len(Q)} on the atlas heart')
    marks = [(centre(placed, a), centre(atlas, b)) for a, b, _ in VALVES]
    steps = flow(P, Pn, Pc, Q, Qn, Qc, marks)
    fitted = {n: (carry(v, steps), f) for n, (v, f) in placed.items()}
    hv, hf = merge([fitted[n] for n in VENTRICLES + ATRIA])
    g2 = gaps(cor, hv, hf)
    moved = np.concatenate([np.linalg.norm(fitted[n][0] - placed[n][0], axis=1) for n in fitted])
    print(f'fitted: coronary vessels to the surface {g2.mean() * 1000:.1f} mm mean ({np.percentile(g2, 95) * 1000:.1f}); the flow moved points {moved.mean() * 1000:.1f} mm on average, {moved.max() * 1000:.1f} mm at most')
    for (a, b, _), (m, d) in zip(VALVES, marks): print(f'  {a[0]}: {np.linalg.norm(centre(fitted, a) - d) * 1000:.1f} mm from the atlas valve')
    # volumes before and after: a fit that crushed or blew up a chamber would show here
    for n in VENTRICLES + ['VH_M_left_cardiac_atrium']:
        a, b = abs(trimesh.Trimesh(*placed[n], process=False).volume), abs(trimesh.Trimesh(*fitted[n], process=False).volume)
        print(f'  {n}: wall volume {a * 1e6:.0f} -> {b * 1e6:.0f} ml')
    np.savez_compressed(os.path.join(work, 'fitted.npz'), **{f'{n}|v': v for n, (v, f) in fitted.items()}, **{f'{n}|f': f for n, (v, f) in fitted.items()})
    json.dump({'scale': s, 'R': R.tolist(), 't': t.tolist()}, open(os.path.join(work, 'placement.json'), 'w'))
    lo, hi = av.min(0) - 0.02, av.max(0) + 0.02
    cv, cf = merge([atlas[n] for n in vessels + ['ascending-aorta', 'pulmonary-trunk', 'superior-vena-cava'] + [n for n in atlas if 'pulmonary-vein' in n]])
    pv, pf = merge([placed[n] for n in VENTRICLES + ATRIA])
    preview(os.path.join(work, 'fit_atlas.png'), [(av, af, (0.75, 0.35, 0.3)), (cv, cf, (0.3, 0.5, 0.9))], views=('front', 'side', 'back'), box=(lo, hi), height=620)
    preview(os.path.join(work, 'fit_placed.png'), [(pv, pf, (0.75, 0.35, 0.3)), (cv, cf, (0.3, 0.5, 0.9))], views=('front', 'side', 'back'), box=(lo, hi), height=620)
    preview(os.path.join(work, 'fit_fitted.png'), [(hv, hf, (0.75, 0.35, 0.3)), (cv, cf, (0.3, 0.5, 0.9))], views=('front', 'side', 'back'), box=(lo, hi), height=620)


if __name__ == '__main__':
    main(sys.argv[1])
