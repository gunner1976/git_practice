"""micro-fetalheart.glb: the fetal heart and great vessels (with the arterial duct) from an in-utero MRI atlas.

DATA    KCL fetal heart MRI atlas, "3D black blood T2w MRI atlases of congenital aortic arch anomalies and normal fetal
        heart" (Uus et al., J Cardiovasc Magn Reson 24:71, 2022), GIN repository kcl_cdb/fetal_heart_mri_atlases,
        licence CC0 1.0. Files: t2w_black_blood/t2w-heart-labels-normal-06.nii.gz (label map of the NORMAL atlas, the
        average of 29 fetuses of 29-34 weeks gestation; 166 x 178 x 182 voxels of 0.6 mm, axes R-A-S) and
        t2w_black_blood/Label-descriptions-normal.txt (ITK-SnAP label key: 19 labels).
WHAT IS DONE, per label
  1. marching cubes of the binary mask of that label at 0.5 (0.6 mm voxels), mask padded so the surface is closed;
  2. Taubin smoothing of the mesh (lambda 0.5, mu -0.53, 20 passes: removes the voxel staircase without shrinking);
  3. voxel -> millimetres with the NIfTI affine (R, A, S), then axes turned to x = left, y = superior (head up),
     z = anterior (front toward +z): a proper rotation; the centre of the bounding box of all labels moved to the origin;
  4. thinning with fast_simplification only if the file would exceed its budget.
No label reaches the edge of the atlas volume: every vessel ends where the manual label ends, and marching cubes
closes it there (a flat-ish cap, not anatomy).

usage: python3 -I build_heart.py <dl/kcl dir> <out dir>
"""
import json, os, re, sys
import numpy as np
from scipy import ndimage as ndi
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'molecules'))   # common.save (the GLB writer)
sys.path.insert(1, '/home/user/git_practice/anatomy/pipeline/molecules')
from lib import surface, thin, weld, area, volume   # noqa: E402

# node name for each label of Label-descriptions-normal.txt (the text of the key is kept in the report)
NODE = {1: 'ivc', 2: 'svc', 3: 'left_pulmonary_artery', 4: 'right_pulmonary_artery', 5: 'aorta_ascending_and_arch',
        6: 'arterial_duct', 7: 'aorta_descending', 8: 'pulmonary_trunk', 9: 'left_subclavian_artery',
        10: 'brachiocephalic_artery', 11: 'left_common_carotid_artery', 12: 'pulmonary_veins', 13: 'azygos_vein',
        14: 'innominate_vein', 18: 'left_ventricle', 19: 'left_atrium', 20: 'right_ventricle', 21: 'right_atrium',
        22: 'trachea'}
TUBES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 14, 22]
BUDGET = 100000
RAS_TO_OUT = np.array([[-1, 0, 0], [0, 0, 1], [0, 1, 0]], float)      # x = left, y = superior, z = anterior
assert round(np.linalg.det(RAS_TO_OUT)) == 1


def read_key(path):
    key = {}
    for line in open(path, encoding='utf8'):
        m = re.match(r'\s*(\d+)\s+\d+\s+\d+\s+\d+\s+[\d.]+\s+\d\s+\d\s+"(.*)"', line)
        if m and int(m.group(1)) > 0: key[int(m.group(1))] = re.sub(r'^\d+\s*-\s*', '', m.group(2))
    return key


def taubin(v, f, passes=20, lam=0.5, mu=-0.53):
    """Taubin smoothing with uniform (umbrella) weights."""
    v = np.asarray(v, np.float64).copy(); f = np.asarray(f, np.int64)
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.unique(np.sort(e, 1), axis=0)
    deg = np.bincount(e.ravel(), minlength=len(v)).astype(float)[:, None]
    def lap(p):
        s = np.zeros_like(p); np.add.at(s, e[:, 0], p[e[:, 1]]); np.add.at(s, e[:, 1], p[e[:, 0]])
        return s / np.maximum(deg, 1) - p
    for _ in range(passes):
        v += lam * lap(v); v += mu * lap(v)
    return v


def centreline(mask):
    """Longest path through the skeleton of a tubular mask: ordered voxel coordinates (float, lightly smoothed)."""
    from skimage.morphology import skeletonize
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import dijkstra
    sk = np.argwhere(skeletonize(mask))
    if len(sk) < 4: return None
    idx = {tuple(p): i for i, p in enumerate(sk)}
    r, c, w = [], [], []
    for i, p in enumerate(sk):
        for d in np.argwhere(np.ones((3, 3, 3))) - 1:
            j = idx.get(tuple(p + d))
            if j is not None and j != i: r.append(i); c.append(j); w.append(np.linalg.norm(d))
    g = coo_matrix((w, (r, c)), shape=(len(sk), len(sk))).tocsr()
    d0 = dijkstra(g, indices=0); d0[~np.isfinite(d0)] = -1; a = int(d0.argmax())
    da, pred = dijkstra(g, indices=a, return_predecessors=True); da[~np.isfinite(da)] = -1; b = int(da.argmax())
    path = [b]
    while path[-1] != a: path.append(int(pred[path[-1]]))
    p = sk[path].astype(float)
    k = 5; pad = np.pad(p, ((k // 2, k // 2), (0, 0)), mode='edge')
    return np.stack([np.convolve(pad[:, i], np.ones(k) / k, 'valid') for i in range(3)], 1)


def face_centroid(L, a, others):
    """Centre (voxel coordinates) of the voxel faces shared by label a and any label in `others`."""
    pts = []
    for ax in range(3):
        A = np.moveaxis(L, ax, 0)
        for lo, hi in ((A[:-1], A[1:]), (A[1:], A[:-1])):
            sel = (lo == a) & np.isin(hi, others)
            q = np.argwhere(sel).astype(float); q[:, 0] += 0.5
            full = np.zeros_like(q); rest = [i for i in range(3) if i != ax]
            full[:, ax] = q[:, 0]; full[:, rest[0]] = q[:, 1]; full[:, rest[1]] = q[:, 2]
            pts.append(full)
    return np.concatenate(pts).mean(0)


def section_calibres(mask, c, vox, step=0.25, n=60):
    """Equal-area diameter (mm) of the lumen on the plane perpendicular to the path `c` at each of its points: the mask
    is resampled on the plane (0.25 voxel = 0.15 mm grid, trilinear, level 0.5) and the connected patch at the centre
    gives an area A; the calibre is 2 sqrt(A / pi). NaN where the plane misses the mask."""
    fld = mask.astype(np.float32); g = np.arange(-n, n + 1) * step; out = np.full(len(c), np.nan)
    for i in range(len(c)):
        t = c[min(i + 3, len(c) - 1)] - c[max(i - 3, 0)]; t /= np.linalg.norm(t)
        u = np.cross(t, [1, 0, 0] if abs(t[0]) < 0.9 else [0, 1, 0]); u /= np.linalg.norm(u); w = np.cross(t, u)
        pts = c[i][:, None, None] + u[:, None, None] * g[None, :, None] + w[:, None, None] * g[None, None, :]
        lab, k = ndi.label(ndi.map_coordinates(fld, pts, order=1, mode='constant') >= 0.5)
        l0 = lab[n, n]
        if l0 == 0:
            ids = lab[n - 2:n + 3, n - 2:n + 3]; ids = ids[ids > 0]
            if len(ids) == 0: continue
            l0 = np.bincount(ids).argmax()
        out[i] = 2 * np.sqrt((lab == l0).sum() * (step * vox) ** 2 / np.pi)
    return out


def tube_stats(mask, vox, axis=None):
    """Length and calibre of a tubular label: the median, least and greatest of `section_calibres` along its
    centreline, leaving out the stations within 15 % of either end (ends, branchings)."""
    if axis is not None:                                             # straight axis between two given points
        c = np.linspace(axis[0], axis[1], 41)
    else:
        c = centreline(mask)
    if c is None or len(c) < 8: return None
    seg = np.linalg.norm(np.diff(c, axis=0), axis=1); s = np.concatenate([[0], np.cumsum(seg)]); L = s[-1] * vox
    d = section_calibres(mask, c, vox); mid = (s >= 0.15 * s[-1]) & (s <= 0.85 * s[-1]) & np.isfinite(d)
    if not mid.any(): return dict(length_mm=float(L))
    ds = d[mid]
    return dict(length_mm=float(L), calibre_median_mm=float(np.median(ds)), calibre_min_mm=float(ds.min()), calibre_max_mm=float(ds.max()), stations=int(len(ds)),
                volume_over_length_diameter_mm=float(2 * np.sqrt(mask.sum() * vox ** 3 / L / np.pi)))


def isthmus(L, vox):
    """The aortic isthmus: calibre along the whole aorta (labels 5 and 7 as one tube, so the hand-over is not an end),
    read within 6 mm either side of the place where the centreline passes from label 5 to label 7."""
    m = np.isin(L, [5, 7]); c = centreline(m)
    if c is None: return None
    lab = np.array([int(L[tuple(np.round(q).astype(int))]) for q in c])
    if lab[0] == 7: c = c[::-1]; lab = lab[::-1]                      # start at the heart
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]) * vox
    d = section_calibres(m, c, vox); j = int(np.argmax(lab == 7)); near = np.abs(s - s[j]) <= 6.0
    k = int(np.nanargmin(np.where(near, d, np.nan)))
    arch = (lab == 5) & (s >= 0.15 * s[j]) & (s <= s[j] - 6.0); below = (lab == 7) & (s >= s[j] + 6.0) & (s <= s[-1] * 0.9)
    return dict(least_calibre_mm=float(d[k]), at_mm_from_the_handover_of_labels=float(s[k] - s[j]), narrow_stretch_under_4mm_length_mm=float(np.ptp(s[near & (d < 4.0)])) if (near & (d < 4.0)).any() else 0.0,
                arch_before_it_median_mm=float(np.nanmedian(d[arch])), descending_after_it_median_mm=float(np.nanmedian(d[below])))


def main():
    import nibabel as nib
    src, out = sys.argv[1], sys.argv[2]
    im = nib.load(os.path.join(src, 't2w-heart-labels-normal-06.nii.gz'))
    L = np.asanyarray(im.dataobj).astype(np.int16); aff = im.affine; vox = float(im.header.get_zooms()[0])
    assert nib.aff2axcodes(aff) == ('R', 'A', 'S') and np.allclose(im.header.get_zooms()[:3], vox)
    key = read_key(os.path.join(src, 'Label-descriptions-normal.txt'))
    present = [int(x) for x in np.unique(L) if x > 0]
    assert set(present) == set(key) == set(NODE), (present, sorted(key))
    def world(ijk):                                                   # voxel index -> output mm (before centring)
        return (np.asarray(ijk, np.float64) @ aff[:3, :3].T + aff[:3, 3]) @ RAS_TO_OUT.T
    idx = np.argwhere(L > 0); bb = world(np.array([idx.min(0) - 0.5, idx.max(0) + 0.5]))
    centre = (bb.min(0) + bb.max(0)) / 2
    stats = dict(voxel_mm=vox, shape=list(L.shape), axes='x=left, y=superior, z=anterior (mm)', labels={})
    meshes = {}
    for l in present:
        m = L == l
        lo = np.maximum(np.argwhere(m).min(0) - 2, 0); hi = np.argwhere(m).max(0) + 3
        sub = m[lo[0]:hi[0], lo[1]:hi[1], lo[2]:hi[2]].astype(np.float32)
        v, f = surface(sub, 1.0, pad=True)                           # voxel units, index order (i, j, k) = (R, A, S)
        v, f = weld(v, f, 4)
        vol_mc = volume(v, f)
        v = taubin(v, f)
        vol_sm = volume(v, f)
        v = world(v + lo) - centre
        if volume(v, f) < 0: f = f[:, ::-1]
        meshes[NODE[l]] = (v.astype(np.float32), f.astype(np.uint32))
        idxl = np.argwhere(m); w = world(idxl) - centre
        comp = ndi.label(m, np.ones((3, 3, 3)))[1]
        d = dict(label=l, key_text=key[l], node=NODE[l], voxels=int(m.sum()), volume_ml=float(m.sum() * vox ** 3 / 1000), components=int(comp),
                 smoothing_volume_change=float(vol_sm / vol_mc - 1), mesh_volume_ml=float(abs(volume(v, f)) / 1000),
                 extent_mm_left_right=float(np.ptp(w[:, 0]) + vox), extent_mm_sup_inf=float(np.ptp(w[:, 1]) + vox), extent_mm_ant_post=float(np.ptp(w[:, 2]) + vox),
                 centroid_mm=[float(x) for x in w.mean(0)])
        # principal-axis sizes (useful for chambers): extent of the voxel cloud along its PCA axes
        cw = w - w.mean(0); ev, evec = np.linalg.eigh(np.cov(cw.T)); pr = cw @ evec[:, ::-1]
        d['principal_extents_mm'] = [float(np.ptp(pr[:, i]) + vox) for i in range(3)]
        if l in TUBES:
            if l == 8:      # pulmonary trunk: short and wide, so its axis is taken from the valve plane (contact with
                            # the right ventricle) to the bifurcation (contact with the duct and the branch arteries)
                ts = tube_stats(m, vox, axis=(face_centroid(L, 8, [20]), face_centroid(L, 8, [3, 4, 6])))
                d['axis'] = 'straight line from the centre of the contact with the right ventricle to the centre of the contact with duct and branch arteries'
            else:
                ts = tube_stats(m, vox)
            if ts: d.update(ts)
        stats['labels'][NODE[l]] = d
    total = sum(len(f) for v, f in meshes.values())
    stats['triangles_before_thinning'] = int(total)
    if total > BUDGET:
        k = BUDGET / total * 0.98
        meshes = {n: thin(v, f, max(int(len(f) * k), 200)) for n, (v, f) in meshes.items()}
    for n, (v, f) in meshes.items(): stats['labels'][n]['triangles'] = int(len(f))
    stats['total_triangles'] = int(sum(len(f) for v, f in meshes.values()))

    # whole-heart numbers: the four chambers together
    ch = np.isin(L, [18, 19, 20, 21]); w = world(np.argwhere(ch)) - centre
    cw = w - w.mean(0); ev, evec = np.linalg.eigh(np.cov(cw.T)); pr = cw @ evec[:, ::-1]
    stats['four_chambers'] = dict(volume_ml=float(ch.sum() * vox ** 3 / 1000), extent_mm_left_right=float(np.ptp(w[:, 0]) + vox), extent_mm_sup_inf=float(np.ptp(w[:, 1]) + vox),
                                  extent_mm_ant_post=float(np.ptp(w[:, 2]) + vox), principal_extents_mm=[float(np.ptp(pr[:, i]) + vox) for i in range(3)],
                                  long_axis_direction_xyz=[float(x) for x in evec[:, -1]])
    w = world(np.argwhere(L > 0)) - centre
    stats['all_labels_extent_mm'] = [float(np.ptp(w[:, i]) + vox) for i in range(3)]
    # contacts between labels: area of shared voxel faces (mm^2)
    contact = {}
    for ax in range(3):
        a = np.moveaxis(L, ax, 0)[:-1].ravel(); b = np.moveaxis(L, ax, 0)[1:].ravel()
        sel = (a != b) & (a > 0) & (b > 0)
        for p, q in zip(a[sel], b[sel]):
            k = tuple(sorted((int(p), int(q)))); contact[k] = contact.get(k, 0) + 1
    def gap(a, b):                                                    # smallest distance between two labels, mm
        return float(ndi.distance_transform_edt(L != a, sampling=vox)[L == b].min())
    stats['smallest_gap_mm'] = {'left_atrium | right_atrium': gap(19, 21), 'left_ventricle | right_ventricle': gap(18, 20),
                                'aorta_ascending_and_arch | pulmonary_trunk': gap(5, 8), 'left_atrium | left_ventricle': gap(19, 18)}
    lr = ndi.distance_transform_edt(L != 21, sampling=vox); la = L == 19
    stats['left_atrium_surface_within_1p5mm_of_right_atrium_voxels'] = int((la & (lr <= 1.5)).sum())
    stats['aortic_isthmus'] = isthmus(L, vox)
    stats['label_contacts_mm2'] = {f'{NODE[p]} | {NODE[q]}': round(n * vox ** 2, 2) for (p, q), n in sorted(contact.items(), key=lambda x: -x[1])}

    from common import save
    save(os.path.join(out, 'micro-fetalheart.glb'), meshes)
    os.makedirs(os.path.join(out, 'cache'), exist_ok=True)
    np.savez(os.path.join(out, 'cache', 'heart_meshes.npz'), **{k + '_v': a for k, (a, b) in meshes.items()}, **{k + '_f': b for k, (a, b) in meshes.items()})
    json.dump(stats, open(os.path.join(out, 'measure-fetalheart.json'), 'w'), indent=1)
    print(json.dumps(stats, indent=1))


if __name__ == '__main__':
    main()
