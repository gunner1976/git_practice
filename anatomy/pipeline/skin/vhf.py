"""The Visible Human Female, as published by the HuBMAP Human Reference Atlas (3D reference organs, CC BY 4.0):
the real female pelvis and what is in it. This module reads the parts used, puts them in our female body, and fits
the atlas's (male) pelvic bones onto the real female ones so that the map of space that carries the rest of the
atlas (female.py) takes the muscles, ligaments, vessels and nerves around the pelvis to the real bone."""
import json, os, pickle
import numpy as np, trimesh
from common import read_glb, merge
from wrap import wrap

BONES = {'hip-l': ['VH_F_ilium_compact_bone_L', 'VH_F_ischium_compact_bone_L', 'VH_F_pubis_compact_bone_L'],
         'hip-r': ['VH_F_ilium_compact_bone_R', 'VH_F_ischium_compact_bone_R', 'VH_F_pubis_compact_bone_R'],
         'sacrum': ['VH_F_sacrum'], 'coccyx': ['VH_F_coccyx']}


def simplify(v, f, target):
    if len(f) <= target: return v, f
    import fast_simplification
    v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int64), target_reduction=1 - target / len(f))
    return v2.astype(float), f2.astype(np.int64)


def weld(v, f, tol=1e-5):
    key = np.round(v / tol).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    f2 = inv.reshape(-1)[f]
    return v[first], f2[(f2[:, 0] != f2[:, 1]) & (f2[:, 1] != f2[:, 2]) & (f2[:, 0] != f2[:, 2])]


def sphere_fit(p):
    A = np.c_[2 * p, np.ones(len(p))]; x = np.linalg.lstsq(A, (p ** 2).sum(1), rcond=None)[0]
    return x[:3], float(np.sqrt(x[3] + x[:3] @ x[:3]))


def kabsch(src, dst, w=None):
    """rotation R and translation t with dst ~ src @ R.T + t (points weighted by w)"""
    w = np.ones(len(src)) if w is None else np.asarray(w, float)
    cs, cd = (src * w[:, None]).sum(0) / w.sum(), (dst * w[:, None]).sum(0) / w.sum()
    u, _, vt = np.linalg.svd(((src - cs) * w[:, None]).T @ (dst - cd)); d = np.sign(np.linalg.det(vt.T @ u.T))
    R = vt.T @ np.diag([1, 1, d]) @ u.T
    return R, cd - cs @ R.T


def pelvis_landmarks(hip_l, hip_r, sacrum, coccyx):
    """four points that any pelvis has: the middle of the top of the sacrum, the tip of the coccyx, the pubic symphysis"""
    top = sacrum[sacrum[:, 1] > np.percentile(sacrum[:, 1], 88)].mean(0)
    tip = coccyx[coccyx[:, 1] < np.percentile(coccyx[:, 1], 12)].mean(0)
    near = lambda h: h[np.abs(h[:, 0]) < np.abs(h[:, 0]).min() + 0.006].mean(0)
    return {'sacral base': top, 'coccyx tip': tip, 'symphysis': (near(hip_l) + near(hip_r)) / 2}


class VHF:
    def __init__(self, work):
        cache = os.path.join(work, 'vhf_parts.pkl')
        if os.path.exists(cache): self.parts = pickle.load(open(cache, 'rb'))
        else:
            self.parts = {}
            for file in ('3d-vh-f-united.glb', '3d-vh-f-pelvis.glb'):
                _, prims = read_glb(os.path.join(work, 'hra', file))
                by = {}
                for p in prims: by.setdefault(p['name'], []).append((p['v'], p['f']))
                for name, group in by.items():
                    if name not in self.parts: self.parts[name] = merge(group)
            pickle.dump(self.parts, open(cache, 'wb'))
        skin = self.parts['VH_F_skin'][0]
        self.stature = float(skin[:, 1].max() - skin[:, 1].min())
        self.T = None

    def raw(self, names):
        return merge([self.parts[n] for n in names])

    def get(self, names, target=None):
        """parts merged, in our female body's space"""
        v, f = self.raw(names)
        if target: v, f = simplify(v, f, target)
        return self.place(v), f

    def place(self, p):
        s, R, t = self.T
        return (np.atleast_2d(p) * s) @ R.T + t

    def hip_centres(self):
        out = {}
        for side, sign in (('l', 1), ('r', -1)):
            v = self.parts[f'VH_F_femur_{"L" if side == "l" else "R"}'][0] if f'VH_F_femur_{"L" if side == "l" else "R"}' in self.parts else self.raw([n for n in self.parts if n.startswith('VH_F_') and 'femur' in n and n.endswith('_L' if side == 'l' else '_R')])[0]
            score = v[:, 1] - sign * v[:, 0]                              # high and towards the midline: the head
            head = v[score > np.percentile(score, 93)]
            c, r = sphere_fit(head)
            out[side] = (c, r)
        return out

    def register(self, atlas_bones, atlas_hips, move, our_stature, report=print):
        """Put the Visible Human's pelvis where our female body's pelvis is: her own proportions, at our stature.
        atlas_bones: the atlas's hip bones, sacrum and coccyx (male); move: the female frame's map for the midline."""
        s = our_stature / self.stature
        vh = {k: self.raw(v)[0] for k, v in BONES.items()}
        lm_vh = pelvis_landmarks(vh['hip-l'], vh['hip-r'], vh['sacrum'], vh['coccyx'])
        hips = self.hip_centres()
        lm_at = pelvis_landmarks(atlas_bones['hip-bone-l'][0], atlas_bones['hip-bone-r'][0], atlas_bones['sacrum'][0], atlas_bones['coccyx'][0])
        keys = list(lm_vh)
        src = np.array([lm_vh[k] for k in keys] + [hips['l'][0], hips['r'][0]]) * s
        dst = np.array([move(lm_at[k]) for k in keys] + [atlas_hips['l'], atlas_hips['r']])
        # the spine has to meet the sacrum, so the sacrum counts for most; the hip joints give the pelvis its facing
        # (the legs are hung from her sockets afterwards, wherever those come to lie)
        R, t = kabsch(src, dst, [6, 1, 2, 0.5, 0.5])
        self.T = (s, R, t)
        res = np.linalg.norm(src @ R.T + t - dst, axis=1)
        report('Visible Human Female: stature %.3f m, taken at %.3f of her size; femoral heads %.0f and %.0f mm across' % (self.stature, s, hips['l'][1] * 2000, hips['r'][1] * 2000))
        report('  her pelvis against the frame our female body had (mm): ' + ', '.join(f'{k} {r * 1000:.0f}' for k, r in zip(keys + ['hip l', 'hip r'], res)))
        self.lm = {k: self.place(lm_vh[k])[0] for k in keys}
        self.hips = {k: self.place(c)[0] for k, (c, r) in hips.items()}
        self.lm_atlas = lm_at
        return self.hips

    def fit_bones(self, atlas_bones, stature_ratio, report=print):
        """The atlas's pelvic bones, vertex by vertex, onto the real female ones. -> (points on the male bones in the
        atlas's space, where each goes)"""
        keys = list(self.lm)
        src_lm = np.array([self.lm_atlas[k] for k in keys]) * stature_ratio
        dst_lm = np.array([self.lm[k] for k in keys])
        R, t = kabsch(src_lm, dst_lm)
        src, dst = [], []
        for zid, key in (('hip-bone-l', 'hip-l'), ('hip-bone-r', 'hip-r'), ('sacrum', 'sacrum'), ('coccyx', 'coccyx')):
            v, f = weld(*atlas_bones[zid])
            start = (v * stature_ratio) @ R.T + t
            tv, tf = self.get(BONES[key])
            target = trimesh.Trimesh(tv, tf, process=False)
            edges = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1), axis=0)
            used = np.unique(f)
            fitted = wrap(start, f, edges, used, target, np.array([], int), np.ones(len(v)), rounds=24, report=lambda *_: None)
            _, d, _ = trimesh.proximity.closest_point(target, fitted[used])
            report('  %-10s fitted to the real bone: median %.1f mm off, 95%% within %.1f mm' % (zid, np.median(d) * 1000, np.percentile(d, 95) * 1000))
            src.append(v[used]); dst.append(fitted[used])
        return np.concatenate(src), np.concatenate(dst)
