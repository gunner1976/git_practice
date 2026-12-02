"""Stage 1 of the skin build: put MakeHuman's body in the atlas's pose.

MakeHuman stands with the arms out and the palms down; the atlas stands in the anatomical position. Each limb
segment of MakeHuman's skeleton is carried onto the atlas's joint centres (turned, and stretched along its length);
the trunk and head are carried by a smooth map through the hip, shoulder and crown levels. The mesh follows its
skeleton through MakeHuman's own vertex weights.
"""
import json
import numpy as np

FINGERS = {2: 'index', 3: 'middle', 4: 'ring', 5: 'little'}


def unit(a): return a / max(np.linalg.norm(a), 1e-12)


def swing(a, b):
    """the smallest rotation that turns direction a onto direction b"""
    a, b = unit(a), unit(b); v = np.cross(a, b); c = float(a @ b)
    if c < -0.999999:
        p = unit(np.cross(a, [1, 0, 0]) if abs(a[0]) < 0.9 else np.cross(a, [0, 1, 0])); return 2 * np.outer(p, p) - np.eye(3)
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def frame(a, b):
    e1 = unit(a); e2 = unit(b - (b @ e1) * e1); return np.stack([e1, e2, np.cross(e1, e2)], axis=1)


def twist(axis, angle):
    u = unit(axis); k = np.array([[0, -u[2], u[1]], [u[2], 0, -u[0]], [-u[1], u[0], 0]])
    return np.eye(3) + np.sin(angle) * k + (1 - np.cos(angle)) * k @ k


def twist_angle(q, axis):
    """how far rotation q turns about the axis"""
    u = unit(axis); p = unit(np.cross(u, [0.3, 0.5, 0.8])); w = q @ p; w = w - (w @ u) * u
    return float(np.arctan2(u @ np.cross(p, w), p @ w))


class Atlas:
    """What the pose needs from the atlas: joint centres (from the app's movement rig) and a few bone ends."""

    def __init__(self, rig_json, manifest_json):
        self.j = {x['id'].split('-Proximal')[0].split('-First')[0]: np.array(x['centre']) for x in json.load(open(rig_json))['joints']}
        organs = json.load(open(manifest_json))['organs'].values()
        gl = lambda p: np.array([p[0], p[2], -p[1]])
        self.box = {}
        for o in organs:
            if o['role'] == 'organ' and o['system'] == 'skeletal':
                lo, hi = gl(o['bbox']['min']), gl(o['bbox']['max'])
                self.box[(o['name'], o['side'])] = (np.minimum(lo, hi), np.maximum(lo, hi))

    def centre(self, name, side): lo, hi = self.box[(name, side)]; return (lo + hi) / 2

    def tip(self, name, side, joint):
        """the far end of a last phalanx: as far beyond its centre as the centre is beyond the joint"""
        c = self.centre(name, side); return c + (c - joint) * 0.9


def pose(mh, v, atlas, crown):
    """-> (posed vertices, per-vertex rotation 3x3, G dict) for a shaped MakeHuman mesh `v`; `crown` is the height
    of the top of the atlas's head without hair."""
    J = mh.joints(v)
    head_of = lambda b: J[b][0]
    tail_of = lambda b: J[b][1]
    body = np.unique([c[0] for i in mh.body for c in mh.faces[i]])
    # ---- the trunk and head: a smooth map through three levels
    y_hip, y_sh, y_top = head_of('upperleg01.L')[1], head_of('upperarm01.L')[1], v[body][:, 1].max()
    zh = {s: atlas.j[f'hip-{s}'] for s in 'lr'}; zs = {s: atlas.j[f'shoulder-{s}'] for s in 'lr'}
    Y_hip, Y_sh = (zh['l'][1] + zh['r'][1]) / 2, (zs['l'][1] + zs['r'][1]) / 2
    sx_hip = (zh['l'][0] - zh['r'][0]) / (head_of('upperleg01.L')[0] - head_of('upperleg01.R')[0])
    sx_sh = (zs['l'][0] - zs['r'][0]) / (head_of('upperarm01.L')[0] - head_of('upperarm01.R')[0])
    s_head = (crown - Y_sh) / (y_top - y_sh)
    dz_hip = (zh['l'][2] + zh['r'][2]) / 2 - sx_hip * head_of('upperleg01.L')[2]
    dz_sh = (zs['l'][2] + zs['r'][2]) / 2 - sx_sh * head_of('upperarm01.L')[2]

    def trunk(p):
        p = np.atleast_2d(p); y = p[:, 1]
        t = np.clip((y - y_hip) / (y_sh - y_hip), -0.6, 1.0)            # below the hips the lower map carries on
        up = np.clip((y - y_sh) / (y_top - y_sh), 0, 1)
        sx = sx_hip + (sx_sh - sx_hip) * np.clip(t, 0, 1); sx = sx + (s_head - sx) * np.minimum(up * 4, 1)
        Y = np.where(y <= y_sh, Y_hip + (y - y_hip) * (Y_sh - Y_hip) / (y_sh - y_hip), Y_sh + (y - y_sh) * s_head)
        dz = dz_hip + (dz_sh - dz_hip) * np.clip(t, 0, 1)
        return np.stack([p[:, 0] * sx, Y, p[:, 2] * sx + dz], axis=1)

    G = {}                                                                # bone -> (h, h', R, s_len, s_perp, d)

    def seg(bones, h, t, h2, t2, R, s_perp=1.0, s_len=None):
        d = unit(t - h); s_len = np.linalg.norm(t2 - h2) / np.linalg.norm(t - h) if s_len is None else s_len
        for b in bones: G[b] = (h, h2, R, s_len, s_perp, d)

    def carry(b, x):
        h, h2, R, s_len, s_perp, d = G[b]; r = x - h; along = (r @ d)
        return h2 + (R @ (s_perp * (r - np.outer(along, d)) + s_len * np.outer(along, d)).T).T if r.ndim == 2 else h2 + R @ (s_perp * (r - along * d) + s_len * along * d)

    I = np.eye(3)
    for X, s in (('L', 'l'), ('R', 'r')):
        # ---- arm
        gh, el, wr = atlas.j[f'shoulder-{s}'], atlas.j[f'elbow-{s}'], atlas.j[f'wrist-{s}']
        m_gh, m_el, m_wr = head_of(f'upperarm01.{X}'), tail_of(f'upperarm02.{X}'), tail_of(f'lowerarm02.{X}')
        c_h = head_of(f'clavicle.{X}'); c_h2 = trunk(c_h)[0]
        share = np.linalg.norm(tail_of(f'clavicle.{X}') - c_h) / (np.linalg.norm(tail_of(f'clavicle.{X}') - c_h) + np.linalg.norm(m_gh - tail_of(f'clavicle.{X}')))
        c_t2 = c_h2 + share * (gh - c_h2)
        R_cl = swing(tail_of(f'clavicle.{X}') - c_h, c_t2 - c_h2)
        seg([f'clavicle.{X}'], c_h, tail_of(f'clavicle.{X}'), c_h2, c_t2, R_cl)
        seg([f'shoulder01.{X}'], tail_of(f'clavicle.{X}'), m_gh, c_t2, gh, swing(R_cl @ (m_gh - tail_of(f'clavicle.{X}')), gh - c_t2) @ R_cl)
        # the upper arm is turned so that the plane in which the elbow bends lands on the atlas's
        R_ua = frame(el - gh, wr - el) @ frame(m_el - m_gh, m_wr - m_el).T
        seg([f'upperarm01.{X}', f'upperarm02.{X}'], m_gh, m_el, gh, el, R_ua)
        # ---- hand: the frame of the wrist and the knuckles
        mcp = {k: atlas.j[f'{n}-{s}-0'] for k, n in FINGERS.items()}
        m_mcp = {k: head_of(f'finger{k}-1.{X}') for k in FINGERS}
        R_hand = frame(mcp[3] - wr, mcp[2] - mcp[5]) @ frame(m_mcp[3] - m_wr, m_mcp[2] - m_mcp[5]).T
        s_hand = np.linalg.norm(mcp[3] - wr) / np.linalg.norm(m_mcp[3] - m_wr)
        # ---- forearm: follows the upper arm, and takes most of the turn of the hand
        R_fa = swing(R_ua @ (m_wr - m_el), wr - el) @ R_ua
        tau = twist_angle(R_hand @ R_fa.T, wr - el)
        mid = head_of(f'lowerarm02.{X}'); frac = np.linalg.norm(mid - m_el) / np.linalg.norm(m_wr - m_el)
        seg([f'lowerarm01.{X}'], m_el, mid, el, el + frac * (wr - el), twist(wr - el, tau * 0.3) @ R_fa)
        seg([f'lowerarm02.{X}'], mid, m_wr, el + frac * (wr - el), wr, twist(wr - el, tau * 0.8) @ R_fa)
        seg([f'wrist.{X}'], m_wr, tail_of(f'wrist.{X}'), wr, wr, R_hand, s_hand, s_hand)
        for k, n in FINGERS.items():
            mc = f'metacarpal{k - 1}.{X}'; h = head_of(mc); h2 = carry(f'wrist.{X}', h)
            R = swing(R_hand @ (m_mcp[k] - h), mcp[k] - h2) @ R_hand
            seg([mc], h, m_mcp[k], h2, mcp[k], R, s_hand)
            pts = [mcp[k], atlas.j[f'{n}-{s}-1'], atlas.j[f'{n}-{s}-2']]
            ordinal = {2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth'}[k]
            pts.append(atlas.tip(f'Distal phalanx of {ordinal} finger of hand', s, pts[2]))
            for i in range(3):
                b = f'finger{k}-{i + 1}.{X}'; R = swing(R @ (tail_of(b) - head_of(b)), pts[i + 1] - pts[i]) @ R
                seg([b], head_of(b), tail_of(b), pts[i], pts[i + 1], R, s_hand)
        pts = [atlas.j[f'thumb-{s}-0'], atlas.j[f'thumb-{s}-1'], atlas.j[f'thumb-{s}-2']]
        pts.append(atlas.tip('Distal phalanx of first finger of hand', s, pts[2]))
        R = R_hand
        for i in range(3):
            b = f'finger1-{i + 1}.{X}'; R = swing(R @ (tail_of(b) - head_of(b)), pts[i + 1] - pts[i]) @ R
            seg([b], head_of(b), tail_of(b), pts[i], pts[i + 1], R, s_hand)
        # ---- leg
        hip, kn, an = atlas.j[f'hip-{s}'], atlas.j[f'knee-{s}'], atlas.j[f'ankle-{s}']
        m_hip, m_kn, m_an = head_of(f'upperleg01.{X}'), tail_of(f'upperleg02.{X}'), tail_of(f'lowerleg02.{X}')
        p_h = head_of(f'pelvis.{X}'); p_h2 = trunk(p_h)[0]
        seg([f'pelvis.{X}'], p_h, m_hip, p_h2, hip, swing(m_hip - p_h, hip - p_h2))
        R_th = swing(m_kn - m_hip, kn - hip)
        seg([f'upperleg01.{X}', f'upperleg02.{X}'], m_hip, m_kn, hip, kn, R_th)
        R_lg = swing(R_th @ (m_an - m_kn), an - kn) @ R_th
        seg([f'lowerleg01.{X}', f'lowerleg02.{X}'], m_kn, m_an, kn, an, R_lg)
        t1, t5 = atlas.centre('Proximal phalanx of first finger of foot', s), atlas.centre('Proximal phalanx of fifth finger of foot', s)
        m1, m5 = (head_of(f'toe1-1.{X}') + tail_of(f'toe1-1.{X}')) / 2, (head_of(f'toe5-1.{X}') + tail_of(f'toe5-1.{X}')) / 2
        R_ft = frame((t1 + t5) / 2 - an, t1 - t5) @ frame((m1 + m5) / 2 - m_an, m1 - m5).T
        s_ft = np.linalg.norm((t1 + t5) / 2 - an) / np.linalg.norm((m1 + m5) / 2 - m_an)
        seg([f'foot.{X}'] + [b for b in mh.bone_names if b.startswith('toe') and b.endswith(X)], m_an, m_an + (m1 - m_an), an, an, R_ft, s_ft, s_ft)

    # ---- the mesh follows through its weights; whatever weight is on a bone not carried above follows the trunk map
    limb = [mh.bone_names.index(b) for b in G]
    out = np.zeros_like(v); rot = np.zeros((len(v), 3, 3)); w_limb = np.zeros(len(v))
    for b in G:
        w = mh.W[:, mh.bone_names.index(b)]; on = w > 0
        if on.any():
            out[on] += w[on, None] * carry(b, v[on]); rot[on] += w[on, None, None] * G[b][2]; w_limb[on] += w[on]
    rest = 1 - w_limb
    # (a vertex with no weights at all, such as the helper geometry, follows the trunk map whole)
    out += rest[:, None] * trunk(v); rot += rest[:, None, None] * I
    u, _, vt = np.linalg.svd(rot); rot = u @ vt                           # blended rotations, made rotations again
    return out, rot, G, trunk
