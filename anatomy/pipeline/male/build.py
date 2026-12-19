"""The male external genitalia and perineum, on the atlas's own organs: the testes brought to adult size, and what the
atlas leaves out, modelled to published sizes.

    python3 build.py <work dir>     writes <work>/male.glb, male_organs.json, skin.json (the scrotal skin's new shape) and pictures
    python3 install.py <work dir>   then (cd ../../web):
        node scripts/remove-organs.mjs reproductive $(cat <work>/male_remove_reproductive.txt)
        node scripts/remove-organs.mjs cardiovascular $(cat <work>/male_remove_cardiovascular.txt)
        node scripts/set-positions.mjs integumentary <work>/skin.json
        node scripts/set-positions.mjs urinary <work>/urinary.json
        node scripts/optimize.mjs male

The atlas's testes (BodyParts3D's) hold about 7 mL each, a boy's. Each is enlarged about its upper pole (it hangs from
the cord, so it grows downwards) to the mean adult volume used by the microscope scene of the seminiferous tubules
(18.6 mL, Condorelli et al. 2013) with the published length (4 to 5 cm); its epididymis goes with it, and so do the
lower ends of the ductus deferens and the testicular vessels and the skin of the scrotum round it, fading out up the
cord. The left testis hangs lower than the right. Everything else is modelled (see each description): the scrotum's
dartos layer, the tunica vaginalis, the pampiniform plexus, the cremaster, the bulbospongiosus and ischiocavernosus
muscles, the external urethral sphincter and the bulbourethral glands. No third-party model or image is used for them.
"""
import json, os, sys
import numpy as np
import trimesh
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'skin'))
sys.path.insert(0, os.path.join(HERE, '..', 'gut'))
from common import merge, preview
from wrap import vertex_normals
from glbwrite import Writer
from female_parts import tube, spline, join, blob
from build import centreline, sleeve, run_length, tidy                   # (pipeline/gut/build.py)

unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
src = lambda p: [p[0], -p[2], p[1]]
ATLAS = ' Atlas model (Z-Anatomy, from BodyParts3D).'
MODELLED = ' Modelled on the atlas\'s organs to published sizes; not from a scan, so its exact shape is approximate.'

# ---- sizes (metres, mL). Sources named; *_DRAWN is chosen, inside what is published
TESTIS_ML = 18.6                 # mean adult testis volume, Condorelli et al. 2013 (as micro/tubules.ts); published normal 15-25 mL (Gray's)
TESTIS_LENGTH = 0.045            # 4 to 5 cm long (Gray's Anatomy 42e); the two short axes take what the volume leaves (2 to 3 cm)
LEFT_LOWER_DRAWN = 0.010         # the left testis hangs about 1 cm lower than the right (textbook; its vein drains to the renal vein)
CORD_FADE_DRAWN = 0.040          # how far up the cord the testis's move fades out
SKIN_NEAR_DRAWN, SKIN_FAR_DRAWN = 0.012, 0.030   # the scrotal skin this close to the old testis moves with it in full; this far, not at all
SEPTUM_BLEND_DRAWN = 0.016       # ... and blended between the two testes' moves over this width at the midline
SKIN_HOLD_DRAWN = 0.012          # ... and it moves in full only this far from where it meets the skin's other patches
TUNICA_GAP_DRAWN = 0.0012        # the tunica vaginalis (its parietal layer) drawn this far round the testis
DARTOS_IN_DRAWN = 0.0006         # the dartos layer drawn this far inside the skin's inner face
SCROTUM_REACH_DRAWN = 0.016      # ... over the skin's inner face this close to the testes and epididymides
PLEXUS_VEINS = 8                 # the pampiniform plexus: 8 to 12 veins round the testicular artery (Moore; Kenhub)
PLEXUS_R = 0.0008                # each under 2 mm across: wider than 2 to 3 mm, on ultrasound, is a varicocele
PLEXUS_SPREAD_DRAWN = 0.0035     # how far from the middle of the cord the veins wind
CREMASTER_LOOPS_DRAWN = 6        # loops of the cremaster round the cord between the superficial ring and the testis
CREMASTER_R_DRAWN = 0.0065       # their radius round the cord (the cord is about 1 to 1.5 cm across)
SUP_RING_ABOVE_DRAWN = 0.008     # the superficial inguinal ring this far above the pubic crest (it lies just above the pubic tubercle)
BULB_LENGTH_DRAWN = 0.040        # the bulbospongiosus covers the bulb and the back 4 cm of the corpus spongiosum
BS_THICK_DRAWN = 0.003           # the perineal muscles drawn 3 mm thick
IC_THICK_DRAWN = 0.0025
EUS_THICK_DRAWN = 0.003          # the external urethral sphincter round the membranous urethra (1 to 2 cm long, Gray's), 3 mm thick
BU_GLAND_R = 0.0045              # bulbourethral glands, pea-sized (about 1 cm; Gray's)
OUTSIDE_DRAWN = 0.0004
CRUS_APART_DRAWN = 0.009         # the crus: where the middle of each corpus cavernosum is this far off the midline (they have parted)
EUS_UP_DRAWN = 0.006             # the external urethral sphincter: from this far up the apex of the prostate (its fibres climb onto it) down to the bulb
# The membranous urethra, from the apex of the prostate to where it enters the bulb of the penis, on MRI: median 15 mm
# (IQR 13 to 16) in 95 men before prostatectomy (Simonato et al. 2025, Cancers 17:3004, doi 10.3390/cancers17183004,
# CC BY; abstract opened on Europe PMC); Gray's gives 1 to 2 cm. In the atlas its urethra leaves the apex 5 mm above the
# bulb and runs forwards over it, its wall 0 to 3 mm off the bulb's surface, for 15.8 mm before it enters it: no room for
# the sphincter round it. The bulb is moved down and back (fading out forwards along the corpus spongiosum) by as much as
# makes that run, measured the same way, MUL_PUBLISHED long; the urethra's spongy part goes with it, and its membranous
# part is stretched between the apex and the bulb.
MUL_PUBLISHED = 0.015
BULB_SHIFT_ANGLE_DRAWN = 0.6     # the bulb moved down and this many radians backwards from straight down (the membranous urethra runs down and forwards)
BULB_FADE_DRAWN = (0.012, 0.045) # ... in full behind this z (the bulb, between the crura), not at all in front of this (the root of the penis, under the symphysis)
PB_M_HEIGHT_DRAWN, PB_M_WIDTH_DRAWN = 0.015, 0.014   # the male perineal body: no measurement found; drawn smaller than the female's (Asfour 2020: 22.5 mm high); front to back it fills the gap between the bulb and the sphincter
PB_M_OVERLAP_DRAWN = 0.001       # ... reaching this far onto the bulb and the sphincter it joins
STP_WIDTH_DRAWN, STP_THICK_DRAWN = 0.007, 0.0018   # the superficial transverse perineal muscle: a narrow, thin strap (Moore), drawn
# what must lie between a testis and the inner face of the scrotal skin: the tunica vaginalis (TUNICA_GAP_DRAWN), the
# internal spermatic fascia, the cremaster and the external spermatic fascia (drawn together as 1 mm), and the dartos
# (DARTOS_IN_DRAWN); between an epididymis (not covered by the tunica) and the skin, the dartos
# and 1 mm. The layers are those of Gray's and Moore; their thicknesses are drawn
LAYERS_FASCIAE_DRAWN = 0.001
LAYERS_TESTIS_DRAWN = TUNICA_GAP_DRAWN + LAYERS_FASCIAE_DRAWN + DARTOS_IN_DRAWN
LAYERS_EPI_DRAWN = LAYERS_FASCIAE_DRAWN + DARTOS_IN_DRAWN
PUSH_MAX_DRAWN = 0.015           # no point of the skin pushed farther than this
MIDLINE_DRAWN, SEAM_SNAP_DRAWN = 0.003, 0.005   # the patches' edge points this near the midline are joined to the other side's edge, if within the second
MIDLINE_WALL_DRAWN = 0.0015      # a triangle of the inner primitives with all its points this near the median plane, facing across it, is the midline wall
BARY_GRID = 6                    # each face of the skin checked at a grid of points this many to a side
# the surface of the testis is the tunica albuginea, a dense, bluish-white fibrous capsule (Gray's; Moore): drawn in the
# fascia class, a little bluer than it (colour drawn)
TUNICA_ALBUGINEA = ('fascia', [0.80, 0.82, 0.86])
# ... and so is the surface of the corpora cavernosa and the corpus spongiosum (Gray's): drawn the same; the glans stays mucosa
CORPORA = ('corpus-cavernosum-of-penis', 'corpus-spongiosum-of-penis')
SKIN_THICK = 0.0028              # the skin's inner wall lies this far under its outer face (pipeline/skin/build.py THICK)
PENILE_BLEND_DRAWN = 0.008       # the penile skin: where it is this much nearer the penis than the testes, smoothed in full
PENILE_SPREAD_DRAWN = 0.006     # ... its distance from the corpora averaged over about this radius (Gaussian)


def weld(v, f):
    u, inv = np.unique(np.round(v, 7), axis=0, return_inverse=True); return u, inv.reshape(-1)[f]


def volume_ml(v, f):
    m = trimesh.Trimesh(*weld(v, f), process=True)
    vol = abs(m.volume) if m.is_watertight else m.convex_hull.volume
    return vol * 1e6, m.is_watertight


def axes(v):
    c = v.mean(0); _, s, vt = np.linalg.svd(v - c); return c, vt


def arc_sleeve(path, r_in, r_out, open_dir, span_deg=270, seg=18):
    """a cuff that wraps `span_deg` of the way round a path, open towards open_dir (unit, per point or one)"""
    n = len(path); r_in = np.broadcast_to(np.asarray(r_in, float), (n,)); r_out = np.broadcast_to(np.asarray(r_out, float), (n,))
    od = np.broadcast_to(np.asarray(open_dir, float), (n, 3))
    ang = np.radians(np.linspace(-span_deg / 2, span_deg / 2, seg)) + np.pi          # centred on the side away from the opening
    V = []
    for i in range(n):
        t = unit(path[min(i + 1, n - 1)] - path[max(i - 1, 0)])
        a = unit(od[i] - t * (od[i] @ t)); b = np.cross(t, a)
        for rr in (r_out[i], r_in[i]):
            V += [path[i] + (a * np.cos(x) + b * np.sin(x)) * rr for x in ang]
    V = np.array(V); F = []
    idx = lambda i, layer, k: (i * 2 + layer) * seg + k
    for i in range(n - 1):
        for k in range(seg - 1):
            for layer, flip in ((0, False), (1, True)):
                a, b, c, d = idx(i, layer, k), idx(i, layer, k + 1), idx(i + 1, layer, k + 1), idx(i + 1, layer, k)
                F += [[a, c, b], [a, d, c]] if flip else [[a, b, c], [a, c, d]]
        for k in (0, seg - 1):                                          # the two long edges
            a, b, c, d = idx(i, 0, k), idx(i, 1, k), idx(i + 1, 1, k), idx(i + 1, 0, k)
            F += [[a, b, c], [a, c, d]] if k == 0 else [[a, c, b], [a, d, c]]
    for i in (0, n - 1):                                                # the two ends
        for k in range(seg - 1):
            a, b, c, d = idx(i, 0, k), idx(i, 0, k + 1), idx(i, 1, k + 1), idx(i, 1, k)
            F += [[a, c, b], [a, d, c]] if i == 0 else [[a, b, c], [a, c, d]]
    return tidy(V, np.array(F))


def local_radius(v, path, axis_pts=None, pct=80, reach=0.006):
    """the radius of a tube-like mesh round each point of its centreline"""
    out = []
    for i, p in enumerate(path):
        t = unit(path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)])
        q = v[np.linalg.norm(v - p, axis=1) < reach * 2]
        q = q[np.abs((q - p) @ t) < reach * 0.5] if len(q) else q
        out.append(np.percentile(np.linalg.norm((q - p) - np.outer((q - p) @ t, t), axis=1), pct) if len(q) > 3 else np.nan)
    out = np.array(out); good = np.isfinite(out)
    return np.interp(np.arange(len(out)), np.nonzero(good)[0], out[good]) if good.any() else np.full(len(out), 0.004)


def shape_skin(skin_out, A, moved, penis, report=print):
    """The atlas's skin of the external genitalia, after the testes have been enlarged (in place, on skin_out):
    1. the skin of the penis smoothed (the atlas's mesh is coarse, with a lump at mid-shaft), held where it meets the
       scrotum and the other patches;
    2. the skin pushed out wherever its inner face lies closer to a testis than the layers between them need (the
       tunica vaginalis, the spermatic fasciae and cremaster, the dartos: LAYERS_* below), or closer to an epididymis or
       the corpora than the dartos and a little room, so that nothing inside shows through the dartos or the skin;
    3. the two sides' patches made to meet exactly along the median raphe, with one set of normals across it (each
       side's own normals made a crease, seen as a light line down the penis and the scrotum)."""
    zs = list(skin_out)
    V = np.vstack([skin_out[z]['v'] for z in zs]); at = np.cumsum([0] + [len(skin_out[z]['v']) for z in zs])
    kind = np.zeros(len(V), int)                                       # 1 outer face, 2 inner face, 3 the rim (the wall round the patch's edge)
    F_out, F_in, F_rim = [], [], []
    for k, z in enumerate(zs):
        sk = skin_out[z]
        walls = [p for p in sk['prims'] if p['material'] != 'tissue_skin']; rim = min(walls, key=lambda p: p['count']) if len(walls) > 1 else None
        for p in sk['prims']:
            ff = sk['f'][p['first']:p['first'] + p['count']] + at[k]
            if p['material'] == 'tissue_skin': kind[np.unique(ff)] = 1; F_out.append(ff)
            elif p is rim: kind[np.unique(ff)] = 3; F_rim.append(ff)
            else: kind[np.unique(ff)] = 2; F_in.append(ff)
    V_start = V.copy()
    F_out, F_in = np.vstack(F_out), np.vstack(F_in)
    hold = np.clip(cKDTree(A['skin-neighbours'][0]).query(V)[0] / SKIN_HOLD_DRAWN, 0, 1); hold = hold * hold * (3 - 2 * hold)
    t_pen = cKDTree(np.vstack(list(penis.values())))
    tes = np.vstack([moved['testis-l'][0], moved['testis-r'][0]]); t_tes = cKDTree(tes)
    dp, dt = t_pen.query(V)[0], t_tes.query(V)[0]
    # the two sides' outer faces along the midline: the atlas's two patches do not share their points there (they are up
    # to 4 mm apart, so a crack showed as a light line down the penis, and the app, which shares normals between patches
    # only where their points coincide, shaded the two edges apart). Each side's edge point and its nearest on the other
    # side, where each is the other's nearest, become one point; a point left over is laid on the other side's edge
    V = V.copy()
    def rim_edges(F):
        e = np.sort(np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); u, c = np.unique(e, axis=0, return_counts=True); return u[c == 1]
    side_F = [F_out[(F_out >= at[k]).all(1) & (F_out < at[k + 1]).all(1)] for k in (0, 1)]
    edge = [rim_edges(F) for F in side_F]
    bpts = [np.unique(e)[np.abs(V[np.unique(e), 0]) < MIDLINE_DRAWN] for e in edge]
    paired = set()
    if len(bpts[0]) and len(bpts[1]):
        d01, i01 = cKDTree(V[bpts[1]]).query(V[bpts[0]]); d10, i10 = cKDTree(V[bpts[0]]).query(V[bpts[1]])
        for a_i, (dd, j) in enumerate(zip(d01, i01)):
            if dd < SEAM_SNAP_DRAWN and i10[j] == a_i:
                pa_, pb_ = bpts[0][a_i], bpts[1][j]; m = (V[pa_] + V[pb_]) / 2; m[0] = 0.0; V[pa_] = m; V[pb_] = m; paired |= {pa_, pb_}
    def lay_leftovers():
        for a_, b_ in ((0, 1), (1, 0)):
            eb = edge[b_][(np.abs(V_mid0[edge[b_]][:, :, 0]) < MIDLINE_DRAWN).all(1)]
            if not len(eb): continue
            P0, P1 = V[eb[:, 0]], V[eb[:, 1]]
            for i in bpts[a_]:
                if i in paired: continue
                d = P1 - P0; t = np.clip(((V[i] - P0) * d).sum(1) / np.maximum((d * d).sum(1), 1e-12), 0, 1); q = P0 + d * t[:, None]
                k = np.argmin(np.linalg.norm(q - V[i], axis=1))
                if np.linalg.norm(q[k] - V[i]) < SEAM_SNAP_DRAWN: V[i] = q[k]
    V_mid0 = V.copy()
    lay_leftovers()
    report(f'midline: {len(paired) // 2} pairs of edge points made one; {len(bpts[0]) + len(bpts[1]) - len(paired)} left over, laid on the other side\'s edge')
    rep_ = np.arange(len(V)); tree = cKDTree(V)
    for i, j in tree.query_pairs(0.0004):
        if kind[i] == kind[j] and (i < at[1]) != (j < at[1]): rep_[max(i, j)] = rep_[min(i, j)]
    for j in np.nonzero(rep_ != np.arange(len(V)))[0]: m = (V[j] + V[rep_[j]]) / 2; V[j] = m; V[rep_[j]] = m
    # 1. the penile skin: its distance from the corpora smoothed over the shaft (the atlas's triangles are up to 3 cm
    #    long, too coarse to smooth the points themselves), each point kept on its line from the corpora
    pw = np.clip((dt - dp) / PENILE_BLEND_DRAWN, 0, 1) * (dp < 0.015) * hold
    outer = np.nonzero(kind == 1)[0]
    W0 = V.copy()
    pen_pts = np.vstack(list(penis.values()))
    sel = outer[pw[outer] > 0]
    if len(sel):
        d_, i_ = t_pen.query(V[sel]); q_ = pen_pts[i_]; dirn = (V[sel] - q_) / np.maximum(d_, 1e-9)[:, None]
        g = np.exp(-((V[sel][:, None] - V[sel][None]) ** 2).sum(2) / (2 * PENILE_SPREAD_DRAWN ** 2)) * pw[sel][None]
        ds = (g @ d_) / g.sum(1)
        V[sel] = q_ + dirn * (d_ + (ds - d_) * pw[sel])[:, None]
        V[rep_ != np.arange(len(V))] = V[rep_[rep_ != np.arange(len(V))]]
    d_out = V - W0
    # the inner face goes with the outer face nearest it
    inner = np.nonzero(kind == 2)[0]
    if len(outer) and len(inner):
        dd, ii = cKDTree(W0[outer]).query(W0[inner], k=3); wgt = 1 / np.maximum(dd, 1e-5); wgt /= wgt.sum(1, keepdims=True)
        V[inner] += (d_out[outer][ii] * wgt[..., None]).sum(1)
    report(f'penile skin smoothed: {int((pw > 0.5).sum())} points, moved up to {np.linalg.norm(V - W0, axis=1).max() * 1000:.1f} mm; its outer face {np.percentile(t_pen.query(V[sel])[0], 5) * 1000:.1f} to {np.percentile(t_pen.query(V[sel])[0], 95) * 1000:.1f} mm from the corpora (5th to 95th centile; {np.percentile(dp[sel], 5) * 1000:.1f} to {np.percentile(dp[sel], 95) * 1000:.1f} before)')
    # 2. pushed clear of what lies inside
    def surf(vs, fs):
        v_, f_ = weld(np.vstack(vs), np.vstack([f + sum(len(x) for x in vs[:i]) for i, f in enumerate(fs)])); return v_, vertex_normals(v_, f_)
    obst = [surf([moved['testis-l'][0], moved['testis-r'][0]], [A['testis-l'][1], A['testis-r'][1]]) + (LAYERS_TESTIS_DRAWN,),
            surf([moved['epididymis-l'][0], moved['epididymis-r'][0]], [A['epididymis-l'][1], A['epididymis-r'][1]]) + (LAYERS_EPI_DRAWN,),
]   # (not the corpora: at the root of the penis the atlas's corpora run on into the body, under skin that is not the penis's)
    trees = [cKDTree(o[0]) for o in obst]
    # the faces are flat and coarse (the app divides them without rounding): what is checked is a grid of points over
    # each face, not only its corners; a point short of room pushes its face's corners by their barycentric shares
    g_ = BARY_GRID; bary = np.array([(i, j, g_ - i - j) for i in range(g_ + 1) for j in range(g_ + 1 - i)], float) / g_
    def deficits(P, F, extra):
        """for each point of the grid on each face: how far short of room it is, and the push (along the face's outward
        normal). Only what lies behind the face counts: in the fold between the penis and the scrotum, the skin under the
        penis faces the scrotum, and is not pushed by the testis it faces"""
        T = P[rep_[F]]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
        S = np.einsum('kb,fbc->fkc', bary, T).reshape(-1, 3); N_ = np.repeat(fn, len(bary), 0)
        t0 = cKDTree(obst[0][0]); d0, i0 = t0.query(S); near = d0 < 0.02
        if near.any() and ((S[near] - obst[0][0][i0[near]]) * N_[near]).sum(1).mean() < 0: N_ = -N_      # (the inner face's triangles face inwards)
        best = np.zeros(len(S)); vec = np.zeros((len(S), 3))
        for (ov, on, req), t in zip(obst, trees):
            d, i = t.query(S); q = ov[i]; n_ = on[i]
            inside = ((S - q) * n_).sum(1) < 0
            behind = np.where(inside, (n_ * N_).sum(1) > 0, ((S - q) * N_).sum(1) > 0)
            need = np.where(inside, req + extra + d, req + extra - d) * behind
            take = need > best; best[take] = need[take]; vec[take] = N_[take] * need[take, None]
        return best, vec
    U = np.zeros_like(V); worst0 = deficits(V, F_in, 0)[0].max(); left = {}
    for F, extra, name in ((F_in, 0.0, 'inner'), (F_out, SKIN_THICK, 'outer')):
        Fw = rep_[F]
        for it in range(60):
            need, vec = deficits(V + U, F, extra)
            if need.max() < 5e-5: break
            share = np.tile(bary, (len(F), 1)) * (need > 0)[:, None]
            num = np.zeros_like(V); den = np.zeros(len(V))
            for k in range(3):
                np.add.at(num, Fw.repeat(len(bary), 0)[:, k], vec * share[:, k:k + 1] ** 2)
                np.add.at(den, Fw.repeat(len(bary), 0)[:, k], share[:, k] ** 2)
            step = num / np.maximum(den, 1e-12)[:, None] * hold[:, None]
            U += 1.2 * step; U[rep_ != np.arange(len(V))] = U[rep_[rep_ != np.arange(len(V))]]
            n_u = np.linalg.norm(U, axis=1, keepdims=True); U *= np.minimum(1, PUSH_MAX_DRAWN / np.maximum(n_u, 1e-12))
        left[name] = deficits(V + U, F, extra)[0].max()
    V = V + U
    need = np.array([max(left.values())])
    report(f'skin pushed out by up to {np.linalg.norm(U, axis=1).max() * 1000:.1f} mm (inner face short of the layers inside by {worst0 * 1000:.1f} mm at worst before, {left["inner"] * 1000:.2f} mm after; the outer face, {SKIN_THICK * 1000:.1f} mm farther out, short by {left["outer"] * 1000:.2f} mm)')
    # 3. normals: one set across both patches (the welded points share them)
    for F in (F_out, F_in):
        Fw = rep_[F]; n_ = vertex_normals(V, Fw)
        used = np.unique(F); src = rep_[used]
        for k, z in enumerate(zs):
            mine = used[(used >= at[k]) & (used < at[k + 1])]
            skin_out[z]['n'][mine - at[k]] = n_[rep_[mine]]
    lay_leftovers()                                                       # (again: the smoothing and the push moved the edges)
    # the rim follows the faces it joins: each of its points moves as the nearest point of the faces did
    rim = np.nonzero(kind == 3)[0]; face = np.nonzero((kind == 1) | (kind == 2))[0]
    if len(rim): V[rim] = V_start[rim] + (V - V_start)[face[cKDTree(V_start[face]).query(V_start[rim])[1]]]
    # ... except along the midline, where the two patches meet: there the wall is not needed (the other side covers the
    # edge) and, standing a fraction of a millimetre proud where the two sides' edges differ, it showed as a light line;
    # it is folded flat onto its own top edge (each of its points onto the nearest point of the same patch's edge, so
    # that its triangles have no area)
    for k in (0, 1):
        mine = np.arange(at[k], at[k + 1]); mr = mine[(kind[mine] == 3) & (np.abs(V_start[mine, 0]) < MIDLINE_DRAWN)]; mo = bpts[k]   # (onto the edge's own points, so that its triangles lie along the edge)
        if len(mr):                                                       # (and every point of a wall triangle that touches them)
            Fr = np.vstack(F_rim); touch = np.isin(Fr, mr).any(1); mr = np.union1d(mr, np.unique(Fr[touch]))
        if len(mr) and len(mo): V[mr] = V[mo[cKDTree(V_start[mo]).query(V_start[mr])[1]]]
    # The wall that actually runs down the midline is not in the rim primitive (that one is the short wall where the patch
    # meets its other neighbours, off the midline): it is filed with the inner face. Each side's midline wall is a
    # sheet 2.8 mm deep in the median plane, facing the other side. Where one side's outer edge stands a fraction of a
    # millimetre proud of the other's outer face, the top of the other side's wall showed through: an inner surface,
    # drawn in the pale class of the skin's inner wall (the white sliver at the tip and the pale specks down the shaft;
    # found by an id render of the white pixels). Along the penis it is folded flat onto its own lower edge, where it
    # meets the inner face: each of its points that the inner face does not use goes onto the nearest that it does, so
    # its triangles have no area.
    for k in (0, 1):
        Fk = [F[(F >= at[k]).all(1) & (F < at[k + 1]).all(1)] for F in (F_in,)][0]
        T = V[Fk]; fn = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
        wall = (np.abs(T[:, :, 0]).max(1) < MIDLINE_WALL_DRAWN) & (np.abs(fn[:, 0]) > 0.8) & (pw[Fk] > 0.5).all(1)   # (on the penis only: over the scrotum it showed nothing, and folding it there opened a line to the inner face)
        if not wall.any(): continue
        wv = np.unique(Fk[wall]); keep = np.isin(wv, Fk[~wall]); top, bottom = wv[~keep], wv[keep]
        if len(top) and len(bottom): V[top] = V[bottom[cKDTree(V[bottom]).query(V[top])[1]]]
        report(f'midline wall {"lr"[k]}: {int(wall.sum())} triangles folded onto the inner face ({len(top)} points moved)')
    for k, z in enumerate(zs): skin_out[z]['v'] = V[at[k]:at[k + 1]]
    return need.max()


def lower_bulb(A, report=print):
    """Move the bulb of the penis down and back so that the membranous urethra is MUL_PUBLISHED long (see there). Changes
    A['corpus-spongiosum-of-penis'] and A['urethra'] in place; -> (the shift, metres; the urethra's centre line, finely
    sampled, as moved; the indices on it of the exit from the prostate and the entry to the bulb)"""
    def solid(k, v=None):
        m = trimesh.Trimesh(*weld(A[k][0] if v is None else v, A[k][1]), process=False); return m
    uv, uf, up = A['urethra']; spv, spf, spp = A['corpus-spongiosum-of-penis']; glans = A['glans-penis'][0].mean(0)
    ucl = centreline(uv, uf, uv[uv[:, 1].argmax()], uv[np.argmin(np.linalg.norm(uv - glans, axis=1))], 0.0025)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ucl, axis=0), axis=1))])
    sf = np.arange(0, s[-1], 0.0002); fine = np.array([np.interp(sf, s, ucl[:, k]) for k in range(3)]).T
    inp = solid('prostate').contains(fine)
    ia = int(np.nonzero(inp)[0].max())                                           # where it leaves the prostate (the apex)
    entry = lambda line, sp: ia + int(np.argmax(solid('corpus-spongiosum-of-penis', sp).contains(line[ia:])))
    ie = entry(fine, spv); sa, se = sf[ia], sf[ie]
    fade = lambda p: (lambda t: t * t * (3 - 2 * t))(np.clip((BULB_FADE_DRAWN[1] - p[:, 2]) / (BULB_FADE_DRAWN[1] - BULB_FADE_DRAWN[0]), 0, 1))
    direction = np.array([0.0, -np.cos(BULB_SHIFT_ANGLE_DRAWN), -np.sin(BULB_SHIFT_ANGLE_DRAWN)])
    w_entry = fade(fine[ie:ie + 1])[0]
    def along(p, sp_):                                                             # the urethra's share of the move: none in the prostate, stretched across the membranous part
        return np.where(sp_ <= sa, 0.0, np.where(sp_ >= se, fade(p), np.clip((sp_ - sa) / (se - sa), 0, 1) * w_entry))
    su = sf[cKDTree(fine).query(uv)[1]]
    def moved_by(mag):
        T = direction * mag
        sp2 = spv + T * fade(spv)[:, None]; line = fine + T * along(fine, sf)[:, None]
        k = entry(line, sp2)
        return sp2, line, k, np.linalg.norm(np.diff(line[ia:k + 1], axis=0), axis=1).sum()
    before = moved_by(0.0)[3]; clear0 = trimesh.proximity.closest_point(solid('corpus-spongiosum-of-penis'), fine[ia:ie])[1]
    lo, hi = 0.0, 0.02
    for _ in range(24):                                                            # (bisection: the run lengthens as the bulb moves)
        mid = (lo + hi) / 2
        if moved_by(mid)[3] < MUL_PUBLISHED: lo = mid
        else: hi = mid
    mag = (lo + hi) / 2; sp2, line, k, L = moved_by(mag)
    A['corpus-spongiosum-of-penis'] = (sp2, spf, spp)
    A['urethra'] = (uv + direction * mag * along(uv, su)[:, None], uf, up)
    clear = trimesh.proximity.closest_point(solid('corpus-spongiosum-of-penis'), line[ia:k])[1]
    report(f'membranous urethra: {before * 1000:.1f} mm from the apex of the prostate to the bulb in the atlas, its middle line {clear0.min() * 1000:.1f} to {clear0.max() * 1000:.1f} mm off the bulb; '
           f'the bulb moved {mag * 1000:.1f} mm ({mag * np.cos(BULB_SHIFT_ANGLE_DRAWN) * 1000:.1f} down, {mag * np.sin(BULB_SHIFT_ANGLE_DRAWN) * 1000:.1f} back): now {L * 1000:.1f} mm (published median {MUL_PUBLISHED * 1000:.0f}), '
           f'{np.degrees(np.arctan2(line[k, 2] - line[ia, 2], line[ia, 1] - line[k, 1])):.0f} degrees forwards of straight down, its middle line up to {clear.max() * 1000:.1f} mm off the bulb (the middle {clear[len(clear) // 2] * 1000:.1f})')
    return mag, line, ia, k


def main(work, report=print):
    data = json.load(open(os.path.join(HERE, '..', 'data', 'atlas_male.json')))   # (skin-neighbours: the points of the skin's patches round the urogenital region)
    A = {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3), o.get('prims')) for k, o in data.items()}
    old = json.load(open(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'manifest.json')))['organs']
    new, moved, skin_out = {}, {}, {}
    PERI, ABD = old['external-anal-sphincter-l']['parents'], old['internal-abdominal-oblique-muscle-l']['parents']   # (filed as the atlas files its perineal and abdominal muscles)
    T = {}
    bulb_shift, uline, i_apex_line, i_bulb_line = lower_bulb(A, report)

    # ---------------- the testes: to adult size about the upper pole; the left lower
    for s in 'lr':
        v, f, _ = A[f'testis-{s}']
        ml0, tight = volume_ml(v, f)
        c, vt = axes(v); L = vt[0] * (1 if vt[0][1] > 0 else -1)          # the long axis, upwards
        top = c + L * ((v - c) @ L).max()
        length0 = np.ptp((v - c) @ L)
        k_long = TESTIS_LENGTH / length0
        k_short = np.sqrt(TESTIS_ML / ml0 / k_long)
        S = np.eye(3) + (k_long - 1) * np.outer(L, L) + (k_short - 1) * (np.eye(3) - np.outer(L, L))
        drop = np.array([0, -LEFT_LOWER_DRAWN if s == 'l' else 0.0, 0])
        T[s] = (lambda S, top, drop: (lambda p: (p - top) @ S.T + top + drop))(S, top, drop)
        v2 = T[s](v)
        ml1, _ = volume_ml(v2, f)
        ext = np.ptp((v2 - c) @ vt.T, axis=0)
        report(f'testis {s}: {ml0:.1f} mL{"" if tight else " (closed hull)"}, {length0 * 1000:.0f} mm long, as the atlas has it; now {ml1:.1f} mL, {ext[0] * 1000:.0f} x {ext[1] * 1000:.0f} x {ext[2] * 1000:.0f} mm'
               + (f', {LEFT_LOWER_DRAWN * 1000:.0f} mm lower' if s == 'l' else ''))
        moved[f'testis-{s}'] = (v2, f, 'reproductive', None)
        ev, ef, _ = A[f'epididymis-{s}']; moved[f'epididymis-{s}'] = (T[s](ev), ef, 'reproductive', None)
    tl, tr = moved['testis-l'][0], moved['testis-r'][0]
    others = {k: A[k][0] for k in ('glans-penis', 'corpus-cavernosum-of-penis', 'corpus-spongiosum-of-penis')}
    report('clearances now: the testes {:.1f} mm apart; from the penis {:.1f} (left), {:.1f} mm (right)'.format(
        cKDTree(tl).query(tr)[0].min() * 1000, min(cKDTree(o).query(tl)[0].min() for o in others.values()) * 1000, min(cKDTree(o).query(tr)[0].min() for o in others.values()) * 1000))

    # ---------------- what hangs with them: the lower ends of the ductus deferens and of the testicular vessels
    def carry(v, s, ref):
        top_y = ref[:, 1].max() + 0.002
        w = np.clip(1 - (v[:, 1] - top_y) / CORD_FADE_DRAWN, 0, 1); w = w * w * (3 - 2 * w)
        return v + (T[s](v) - v) * w[:, None]
    for s, dd, art, vein in (('l', 'ductus-deferens-l', 'left-testicular-artery', 'left-testicular-vein'), ('r', 'ductus-deferens-r', 'right-testicular-artery-r', 'right-testicular-vein')):
        ref = np.vstack([A[f'testis-{s}'][0], A[f'epididymis-{s}'][0]])
        for z, sysm in ((dd, 'reproductive'), (art, 'cardiovascular'), (vein, 'cardiovascular')):
            v, f, _ = A[z]; moved[z] = (carry(v, s, ref), f, sysm, None)
    # the corpora: unchanged in shape, but their surface is the tunica albuginea, so they are drawn as the testis's is
    for z in CORPORA: v, f, _ = A[z]; moved[z] = (v, f, 'reproductive', None)

    # ---------------- the scrotal skin (the atlas's, in the skin's file): carried with the testes, fading out
    pen = cKDTree(np.vstack(list(others.values())))
    for z in ('urogenital-region-l', 'urogenital-region-r'):
        v, f, prims = A[z]
        d = {s: cKDTree(A[f'testis-{s}'][0]).query(v)[0] for s in 'lr'}
        dn = np.minimum(d['l'], d['r'])
        w = np.clip((SKIN_FAR_DRAWN - dn) / (SKIN_FAR_DRAWN - SKIN_NEAR_DRAWN), 0, 1)
        w *= np.clip((pen.query(v)[0] - dn * 0.5) / 0.006, 0, 1)        # (not the skin of the penis, which is nearer the penis than the testis)
        # held where this patch meets the skin's other patches (no seam may open at rest), and eased in from there
        w *= np.clip(cKDTree(A['skin-neighbours'][0]).query(v)[0] / SKIN_HOLD_DRAWN, 0, 1)
        w = w * w * (3 - 2 * w)
        # the two sides' moves blended across the midline (the left testis hangs lower), so the raphe goes with both
        al = np.clip(0.5 + v[:, 0] / SEPTUM_BLEND_DRAWN, 0, 1); al = al * al * (3 - 2 * al)
        v2 = v + ((T['l'](v) - v) * al[:, None] + (T['r'](v) - v) * (1 - al)[:, None]) * w[:, None]
        nn = np.zeros_like(v2)
        for p in prims:                                                 # normals per primitive (the outer face and the inner wall)
            ff = f[p['first']:p['first'] + p['count']]; used = np.unique(ff)
            nn[used] = vertex_normals(v2, ff)[used]
        skin_out[z] = {'v': v2, 'n': nn, 'f': f, 'w': w, 'prims': prims}
        report(f'{z}: {int((w > 0.5).sum())} of {len(v)} points carried with the testes')
    shape_skin(skin_out, A, moved, others, report)
    # the testes inside it?
    inner = [(sk['v'], sk['f'][p['first']:p['first'] + p['count']]) for sk in skin_out.values() for p in sk['prims'] if p['material'] == 'tissue_skin_in']
    iv, iff = merge(inner)
    scro = trimesh.Trimesh(*weld(*merge([(sk['v'], sk['f'][p['first']:p['first'] + p['count']]) for sk in skin_out.values() for p in sk['prims'] if p['material'] == 'tissue_skin'])), process=False)
    for s, tv in (('l', tl), ('r', tr)):
        gap = cKDTree(iv).query(tv)[0]
        report(f'testis {s}: {gap.min() * 1000:.1f} mm from the inner face of the scrotal skin at the closest')

    # ---------------- the scrotum (dartos layer) and the tunica vaginalis
    parts = []
    near_t = cKDTree(np.vstack([tl, tr, moved['epididymis-l'][0], moved['epididymis-r'][0]]))
    for sk in skin_out.values():
        for p in sk['prims']:
            if p['material'] != 'tissue_skin_in': continue
            ff = sk['f'][p['first']:p['first'] + p['count']]
            keep = near_t.query(sk['v'][ff].mean(1))[0] < SCROTUM_REACH_DRAWN       # the skin's inner face round the testes: the scrotal wall
            if keep.any(): parts.append((sk['v'] + sk['n'] * DARTOS_IN_DRAWN, ff[keep][:, ::-1]))
    dv_, df_ = merge(parts); used = np.unique(df_); remap = -np.ones(len(dv_), int); remap[used] = np.arange(len(used)); dv_, df_ = dv_[used], remap[df_]
    new['scrotum'] = ('Scrotum', ['Coverings of testis.g'], 'muscle', (dv_, df_),
                      'The pouch of skin and smooth muscle (the dartos) that holds the testes outside the body, divided in two by a septum. Kept 2 to 4 °C below core temperature, as sperm need: the dartos wrinkles the skin and the cremaster lifts the testes in the cold, and the pampiniform plexus cools the incoming arterial blood. Drawn here as its dartos layer just inside the skin (the skin itself is the atlas\'s, carried with the enlarged testes), filed with the fasciae so that it does not hide the testes in the views of the reproductive system.' + MODELLED, {'system': 'fascia'})
    for s, tv in (('l', tl), ('r', tr)):
        f = A[f'testis-{s}'][1]; v, f = weld(tv, f)
        n = vertex_normals(v, f); c = v.mean(0)
        epi = moved[f'epididymis-{s}'][0].mean(0)
        bare = ((v - c) @ unit(epi - c)) > np.percentile((v - c) @ unit(epi - c), 80)     # where the epididymis and vessels attach: not covered
        keep = ~bare[f].any(1)
        tv2 = v + n * TUNICA_GAP_DRAWN
        new[f'tunica-vaginalis-{s}'] = ('Tunica vaginalis', ['Coverings of testis.g'], 'fascia', (tv2, f[keep]),
                                        'A closed sac of serous membrane, a pinched-off piece of the peritoneum (the processus vaginalis) that came down with the testis: it covers the front and sides of the testis, so the testis can slide inside the scrotum. Fluid gathering in it is a hydrocele; if the processus stays open, an indirect inguinal hernia can follow the same path.' + MODELLED + ' Drawn as its outer (parietal) layer, filed with the fasciae so that it does not hide the testis in the views of the reproductive system.', {'side': s, 'system': 'fascia'})

    # does anything inside show through the dartos? Rays from the middle of each testis through the points of its tunica
    # and of its epididymis: the dartos must be met farther out than the point itself
    from trimesh.ray.ray_triangle import RayMeshIntersector
    dart = RayMeshIntersector(trimesh.Trimesh(*new['scrotum'][3], process=False))
    for s in 'lr':
        pts = np.vstack([new[f'tunica-vaginalis-{s}'][3][0], moved[f'epididymis-{s}'][0], moved[f'testis-{s}'][0]]); c = moved[f'testis-{s}'][0].mean(0)
        dirs = (pts - c) / np.linalg.norm(pts - c, axis=1, keepdims=True)
        loc, ri, _ = dart.intersects_location(np.tile(c, (len(pts), 1)), dirs, multiple_hits=True)
        reach = np.full(len(pts), np.inf); along = ((loc - c) * dirs[ri]).sum(1)
        np.minimum.at(reach, ri[along > 0], along[along > 0])
        margin = reach - np.linalg.norm(pts - c, axis=1)
        report(f'testis {s}: tunica, testis and epididymis inside the dartos by {np.nanmin(margin[np.isfinite(margin)]) * 1000:.1f} mm at the closest; {int((margin < 0).sum())} of {len(pts)} points outside')

    # ---------------- the spermatic cord: pampiniform plexus and cremaster, round the ductus deferens and testicular artery
    hip = np.vstack([A['hip-bone-l'][0], A['hip-bone-r'][0]])
    crest = hip[np.abs(hip[:, 0]) < 0.02][:, 1].max()                      # the top of the pubic bones at the symphysis
    ring_y = crest + SUP_RING_ABOVE_DRAWN
    cord = {}
    for s, dd, art, vein in (('l', 'ductus-deferens-l', 'left-testicular-artery', 'left-testicular-vein'), ('r', 'ductus-deferens-r', 'right-testicular-artery-r', 'right-testicular-vein')):
        dv, df, _, _ = moved[dd]
        low = dv[dv[:, 1].argmin()]
        sg = A[f'seminal-gland-{s}'][0].mean(0)
        cl = centreline(dv, df, low, dv[np.argmin(np.linalg.norm(dv - sg, axis=1))], 0.002)
        i_ring = int(np.argmax(cl[:, 1] >= ring_y)) if (cl[:, 1] >= ring_y).any() else len(cl) - 1
        epi_top = moved[f'epididymis-{s}'][0][:, 1].max()
        i0 = int(np.argmax(cl[:, 1] >= epi_top - 0.004))
        dd_line = cl[i0:i_ring + 1]
        av = moved[art][0]; at = cKDTree(av)
        axis = (dd_line + av[at.query(dd_line)[1]]) / 2
        axis = spline(axis[::max(1, len(axis) // 8)], per=6)
        cord[s] = axis
        report(f'spermatic cord {s}: {run_length(axis) * 1000:.0f} mm from the top of the testis to the superficial ring (drawn {SUP_RING_ABOVE_DRAWN * 1000:.0f} mm above the pubic crest); the ductus deferens {np.linalg.norm(dd_line[0] - av[at.query(dd_line[0])[1]]) * 1000:.0f} mm from the artery at its foot')
        # the testicular vein: cut at the superficial ring; below that the plexus takes over
        vv, vf, _, _ = moved[vein]
        keep = vv[vf].mean(1)[:, 1] > ring_y
        used = np.unique(vf[keep]); rm = -np.ones(len(vv), int); rm[used] = np.arange(len(used))
        moved[vein] = (vv[used], rm[vf[keep]], 'cardiovascular', None)
        vend = vv[used][np.argmin(vv[used][:, 1])]
        # the plexus: veins wound round the cord's middle from the back of the testis up to the ring, gathered into the vein
        rng = np.random.default_rng(7 if s == 'l' else 8)
        t_back = moved[f'testis-{s}'][0]; tc = t_back.mean(0)
        veins = []
        n = len(axis); tt = np.linspace(0, 1, n)
        tan = np.array([unit(axis[min(i + 1, n - 1)] - axis[max(i - 1, 0)]) for i in range(n)])
        ref = np.cross(tan, [1.0, 0, 0]); ref /= np.linalg.norm(ref, axis=1)[:, None]; ref2 = np.cross(tan, ref)
        for k in range(PLEXUS_VEINS):
            th = 2 * np.pi * k / PLEXUS_VEINS + 1.8 * np.pi * tt + 0.3 * np.sin(5 * tt + k)
            rad = PLEXUS_SPREAD_DRAWN * (0.75 + 0.35 * rng.random()) * np.clip((1 - tt) / 0.15, 0, 1) ** 0.5
            p = axis + (ref * np.cos(th)[:, None] + ref2 * np.sin(th)[:, None]) * rad[:, None]
            start = t_back[np.argmin(np.linalg.norm(t_back - (axis[0] + (ref[0] * np.cos(th[0]) + ref2[0] * np.sin(th[0])) * 0.008), axis=1))]
            path = np.vstack([start, p[1:], vend])
            veins.append(tube(spline(path[::2], per=4), PLEXUS_R, 6))
        new[f'pampiniform-plexus-{s}'] = ('Pampiniform plexus', ['Left testicular vein' if s == 'l' else 'Right testicular vein', 'Systemic veins.g', 'Venous system.g'], 'vein', join(veins),
                                          f'A net of {PLEXUS_VEINS} to 12 veins from the testis that wind round the testicular artery in the spermatic cord; in the inguinal canal they merge into three or four veins, which form the testicular vein above the deep inguinal ring. The cooler venous blood takes heat from the arterial blood running down beside it (countercurrent exchange), so the testis is about 2 to 4 °C below core temperature. Dilated, twisted veins here are a varicocele, far commoner on the left, whose testicular vein enters the left renal vein at a right angle.' + MODELLED + f' Each vein about {2 * PLEXUS_R * 1000:.1f} mm across.', {'side': s, 'system': 'cardiovascular'})
        # the cremaster: loops round the cord
        hel = []
        for i in range(n):
            th = 2 * np.pi * CREMASTER_LOOPS_DRAWN * tt[i]
            hel.append(axis[i] + (ref[i] * np.cos(th) + ref2[i] * np.sin(th)) * CREMASTER_R_DRAWN)
        hel = spline(np.array(hel), per=3)
        new[f'cremaster-muscle-{s}'] = ('Cremaster muscle', ['Internal abdominal oblique muscle'] + ABD, 'muscle', tube(hel, 0.0011, 6, flat=0.0004),
                                        'Loops of skeletal muscle on the spermatic cord, continued from the internal oblique muscle. It lifts the testis towards the body in the cold and in the cremasteric reflex: stroking the inner thigh (L1 and L2, through the genitofemoral nerve) draws up the testis of that side. The reflex is lost when the testis has twisted on its cord (torsion).' + MODELLED + ' Drawn as loops round the cord below the superficial inguinal ring.', {'side': s, 'system': 'muscular'})

    # ---------------- the perineal muscles, on the atlas's corpora
    spv, spf, _ = A['corpus-spongiosum-of-penis']; cav, caf, _ = A['corpus-cavernosum-of-penis']
    back = spv[spv[:, 2].argmin()]; glans = A['glans-penis'][0].mean(0)
    scl = centreline(spv, spf, back, spv[np.argmin(np.linalg.norm(spv - glans, axis=1))], 0.008)
    ss = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(scl, axis=0), axis=1))])
    bulb = scl[ss <= BULB_LENGTH_DRAWN]
    bulb = np.vstack([bulb[0] - unit(bulb[1] - bulb[0]) * 0.002, bulb])
    rb = local_radius(spv, bulb, pct=80, reach=0.01); rb = np.convolve(np.pad(rb, 2, mode='edge'), np.ones(5) / 5, mode='valid')
    up = np.array([0.0, 1.0, 0.0])                                      # the bulb's upper face, against the perineal membrane: left open
    new['bulbospongiosus-muscle'] = ('Bulbospongiosus muscle', PERI, 'muscle', arc_sleeve(bulb, rb + OUTSIDE_DRAWN, rb + OUTSIDE_DRAWN + BS_THICK_DRAWN, up, 280),
                                     'Wraps the bulb of the penis and the back of the corpus spongiosum, its two halves meeting in a midline raphe under it. Its rhythmic contractions (pudendal nerve, S2 to S4) expel semen in ejaculation and the last drops of urine after voiding, and it helps erection by pressing on the bulb.' + MODELLED + f' About {BULB_LENGTH_DRAWN * 100:.0f} cm of the corpus spongiosum covered, {BS_THICK_DRAWN * 1000:.0f} mm thick.', {})
    report(f'bulbospongiosus: over {run_length(bulb) * 1000:.0f} mm of the corpus spongiosum from its back end, which is {2 * rb.mean() * 1000:.0f} mm across there')
    for s, sign in (('l', 1), ('r', -1)):
        # the crus: the back part of the corpus cavernosum where the two halves have parted, on this side
        side = cav[(cav[:, 0] * sign) > 0.003]
        zs = np.linspace(side[:, 2].min(), side[:, 2].max(), 40); path = []
        for z in zs:
            q = side[np.abs(side[:, 2] - z) < 0.003]
            if len(q) > 4 and abs(q.mean(0)[0]) > CRUS_APART_DRAWN: path.append(q.mean(0))
        path = np.array(path)
        if len(path) < 3: report(f'crus {s}: not found'); continue
        path = path[np.argsort(path[:, 2])]
        path = spline(path[::max(1, len(path) // 6)], per=4)
        rc = local_radius(side, path, pct=60); rc = np.convolve(np.pad(rc, 2, mode='edge'), np.ones(5) / 5, mode='valid')   # (smoothed along it)
        bone = A[f'hip-bone-{s}'][0]; tb = cKDTree(bone)
        to_bone = unit(np.mean([unit(bone[tb.query(p)[1]] - p) for p in path], axis=0))   # left open: the crus lies on the ischiopubic ramus
        new[f'ischiocavernosus-muscle-{s}'] = ('Ischiocavernosus muscle', PERI, 'muscle', arc_sleeve(path, rc + OUTSIDE_DRAWN, rc + OUTSIDE_DRAWN + IC_THICK_DRAWN, to_bone, 230),
                                               'Covers the crus of the penis, from the ischial tuberosity and the ischiopubic ramus forwards to where the two crura join. By squeezing the crus it holds blood in the corpus cavernosum and keeps the erection rigid (pudendal nerve, S2 to S4).' + MODELLED + f' {IC_THICK_DRAWN * 1000:.1f} mm thick.', {'side': s})
        report(f'ischiocavernosus {s}: {run_length(path) * 1000:.0f} mm along the crus, {tb.query(path)[0].mean() * 1000:.0f} mm from the bone (mean)')

    # ---------------- the external urethral sphincter and the bulbourethral glands, at the membranous urethra
    uv, uf, _ = A['urethra']
    # the sphincter round the membranous urethra (as lower_bulb left it), from a little up the apex of the prostate to the bulb
    su = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(uline, axis=0), axis=1))]); sa = su[i_apex_line]
    seg = uline[(su >= sa - EUS_UP_DRAWN) & (su <= su[i_bulb_line])][::5]
    ucl = uline
    ru = local_radius(uv, seg, pct=90)
    eus = sleeve(spline(seg, per=2), np.interp(np.linspace(0, 1, (len(seg) - 1) * 2 + 1), np.linspace(0, 1, len(seg)), ru) + OUTSIDE_DRAWN,
                 np.interp(np.linspace(0, 1, (len(seg) - 1) * 2 + 1), np.linspace(0, 1, len(seg)), ru) + OUTSIDE_DRAWN + EUS_THICK_DRAWN)
    mul = su[i_bulb_line] - sa
    report(f'external urethral sphincter: drawn over {run_length(seg) * 1000:.0f} mm, round the {mul * 1000:.1f} mm membranous urethra and {EUS_UP_DRAWN * 1000:.0f} mm up the apex')
    cen = eus[0].mean(0); k_ = np.argmin(np.linalg.norm(ucl - cen, axis=1))
    report(f'external urethral sphincter: its middle is {su[k_] * 1000:.1f} mm down the urethra from its top (the bladder neck); urinary.ts EXT_SPHINCTER_M')
    new['external-urethral-sphincter'] = ('External urethral sphincter', PERI, 'muscle', eus,
                                          'Skeletal muscle (the rhabdosphincter) round the membranous urethra, between the apex of the prostate and the bulb of the penis, in the deep perineal pouch; its fibres climb onto the front of the prostate. It is under voluntary control (pudendal nerve, S2 to S4): it keeps urine in when the bladder contracts unbidden, and it relaxes to let voiding begin. Damage to it, as in surgery on the prostate, causes incontinence.' + MODELLED + f' About {EUS_THICK_DRAWN * 1000:.0f} mm thick. The membranous urethra it surrounds is {mul * 1000:.0f} mm long here (on MRI the median is 15 mm, Simonato et al. 2025; Gray\'s: 1 to 2 cm): the atlas\'s bulb, which lay almost against the apex of the prostate, is moved {bulb_shift * 1000:.0f} mm down and back to make room for it.', {})
    mid = seg[len(seg) // 2]; tng = unit(seg[-1] - seg[0]); lat = np.array([1.0, 0, 0]); lat = unit(lat - tng * (lat @ tng)); back_ = unit(np.cross(tng, lat))
    if back_[2] > 0: back_ = -back_
    for s, sign in (('l', 1), ('r', -1)):
        c = mid + lat * sign * (ru.mean() + EUS_THICK_DRAWN + BU_GLAND_R * 0.6) + back_ * 0.002
        new[f'bulbourethral-gland-{s}'] = ('Bulbourethral gland', ['Male internal genitalia.g', 'Male genital system.g', 'Genital systems.g'], 'gland', blob(c, [BU_GLAND_R, BU_GLAND_R * 0.85, BU_GLAND_R]),
                                           'A pea-sized gland (Cowper\'s gland) beside the membranous urethra, in the deep perineal pouch. On arousal its duct, which opens into the spongy urethra, releases a clear mucus (pre-ejaculate) that lubricates and neutralises traces of acid urine in the urethra before ejaculation.' + MODELLED + ' Its duct is not drawn.', {'side': s})

    # ---------------- the perineal body and the superficial transverse perineal muscles: between the bulb and the anus
    eas = np.vstack([np.array(o['v'], float).reshape(-1, 3) for o in json.load(open(os.path.join(HERE, '..', 'data', 'atlas_eas_m.json'))).values()])   # the atlas's external anal sphincter (muscular.opt.glb, by export-meshes.mjs)
    bulb_back = spv[spv[:, 2].argmin()]; eas_front = eas[eas[:, 2].argmax()]
    gap = bulb_back[2] - eas_front[2]
    pb_len = max(0.004, gap + 2 * PB_M_OVERLAP_DRAWN)
    pb_c = np.array([0.0, (bulb_back[1] + eas_front[1]) / 2 + PB_M_HEIGHT_DRAWN * 0.15, (bulb_back[2] + eas_front[2]) / 2])
    bv, bf = blob(np.zeros(3), [1, 1, 1], 14); taper = 1 - 0.35 * (bv[:, 1] + 1) / 2
    bv = np.c_[bv[:, 0] * PB_M_WIDTH_DRAWN / 2 * taper, bv[:, 1] * PB_M_HEIGHT_DRAWN / 2, bv[:, 2] * pb_len / 2 * taper] + pb_c
    new['perineal-body'] = ('Perineal body', PERI, 'tendon', (bv, bf),
        'The central tendon of the perineum: a knot of fibrous tissue and muscle in the midline between the bulb of the penis and the anus, where the bulbospongiosus, the superficial and deep transverse perineal muscles, the external anal sphincter and fibres of the levator ani meet; it anchors the muscles of the perineum. In the female it lies between the vagina and the anus and is larger; it is the part torn or cut (episiotomy) in childbirth.'
        + MODELLED + f' Its size is drawn ({PB_M_HEIGHT_DRAWN * 1000:.0f} mm high, {pb_len * 1000:.0f} mm front to back, {PB_M_WIDTH_DRAWN * 1000:.0f} mm wide), to fill the {gap * 1000:.0f} mm this atlas leaves between the back of the bulb and the front of the external anal sphincter; no measurement in men was found.', {'system': 'muscular'})   # (filed with the perineal muscles, as on the female body: it was under reproductive by the default for what is not muscle)
    report(f'perineal body (male): {gap * 1000:.0f} mm between the bulb and the external anal sphincter; drawn {pb_len * 1000:.0f} mm front to back')
    for s, sign in (('l', 1), ('r', -1)):
        bone = A[f'hip-bone-{s}'][0]
        q = bone[(bone[:, 0] * sign > 0.03) & (bone[:, 2] < bulb_back[2] + 0.02)]
        tub = q[q[:, 1] < q[:, 1].min() + 0.004].mean(0)
        end = pb_c + np.array([sign * PB_M_WIDTH_DRAWN * 0.35, -PB_M_HEIGHT_DRAWN * 0.25, 0])
        near = bone[np.linalg.norm(bone - tub, axis=1) < 0.015]; origin = near[np.argmin(np.linalg.norm(near - end, axis=1))]
        path = spline(np.array([origin, (origin + end) / 2 + np.array([0, -0.002, 0]), end]), per=6)
        new[f'superficial-transverse-perineal-muscle-{s}'] = ('Superficial transverse perineal muscle', PERI, 'muscle', tube(path, STP_WIDTH_DRAWN / 2, 8, up=[0, 0, 1], flat=STP_THICK_DRAWN / 2),
            'A narrow, variable strip of muscle from the inner face of the ischial tuberosity to the perineal body, along the back edge of the perineal membrane; with its partner it steadies the perineal body. Pudendal nerve (perineal branch), S2 to S4.'
            + MODELLED + f' Drawn {STP_WIDTH_DRAWN * 1000:.0f} mm wide and {STP_THICK_DRAWN * 1000:.1f} mm thick; {run_length(path) * 1000:.0f} mm long on this body.', {'side': s})
        report(f'superficial transverse perineal {s}: {run_length(path) * 1000:.0f} mm from the ischial tuberosity')

    # ---------------- write
    w = Writer(); organs, changed = {}, {}
    bbox = lambda v: (lambda lo, hi: {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]})(src(v.min(0)), src(v.max(0)))
    for zid, (name, parents, tissue, (v, f), desc, extra) in new.items():
        v, f = np.asarray(v, float), np.asarray(f)
        w.node(zid, [(w.material('tissue_' + tissue), v, vertex_normals(v, f), None, f)])
        extra = dict(extra); system = extra.pop('system', 'reproductive' if tissue != 'muscle' or zid == 'scrotum' else 'muscular')
        organs[zid] = {'id': zid, 'name': name, 'source_name': name, 'side': extra.pop('side', None), 'role': 'organ', 'system': system, 'parents': parents, 'tissue': tissue, 'tissues': [tissue],
                       'source_material': 'male', 'optional': False, 'tris_source': int(len(f)), 'tris': int(len(f)), 'description': desc, 'file': 'male.glb', 'sex': 'm', **extra, 'bbox': bbox(v)}
    for zid, (v, f, sysm, _) in moved.items():
        albuginea = zid.startswith('testis-') or zid in CORPORA
        tissue = TUNICA_ALBUGINEA[0] if albuginea else old[zid]['tissue']
        w.node(zid, [(w.material('tissue_' + tissue), v, vertex_normals(v, f), None, f)])
        changed[zid] = {'file': 'male.glb', 'tris': int(len(f)), 'bbox': bbox(v)}
        if albuginea: changed[zid].update({'tissue': tissue, 'tissues': [tissue], 'color': TUNICA_ALBUGINEA[1]})
    for s in 'lr':
        changed[f'testis-{s}']['description'] = ('The male gonad, in the scrotum: its seminiferous tubules make sperm (about 64 days from spermatogonium to sperm), and the Leydig cells between them make testosterone under LH; Sertoli cells, under FSH, nurse the germ cells and make inhibin. An adult testis is about 4 to 5 cm long and holds 15 to 25 mL. It lies outside the body because sperm form best 2 to 4 °C below core temperature; the left usually hangs lower than the right.'
                                                 + ATLAS + f' The atlas\'s testis holds about 7 mL; it is enlarged here about its upper pole to the mean adult volume ({TESTIS_ML} mL, Condorelli et al. 2013, the figure the microscope scene of the tubules uses) and {TESTIS_LENGTH * 1000:.0f} mm long' + (f', and hung {LEFT_LOWER_DRAWN * 1000:.0f} mm lower than the right.' if s == 'l' else '.'))
        changed[f'epididymis-{s}']['description'] = ('A single coiled duct, about 6 m long, packed into a comma-shaped body on the back of the testis: head, body and tail. Sperm take from a few days to about 2 weeks to pass through it (estimates vary), gain the ability to swim, and are stored in its tail until ejaculation, when they go on up the ductus deferens.' + ATLAS + ' Enlarged and moved with its testis.')
    for z in ('left-testicular-vein', 'right-testicular-vein'):
        changed[z]['description'] = (old[z]['description'] or '').split(' Atlas model')[0] + ATLAS + ' Below the superficial inguinal ring it is drawn as the pampiniform plexus.'
    w.save(os.path.join(work, 'male.glb'))
    json.dump({'organs': organs, 'moved': changed}, open(os.path.join(work, 'male_organs.json'), 'w'))
    json.dump({z: {'v': np.round(sk['v'], 6).reshape(-1).tolist(), 'n': np.round(sk['n'], 4).reshape(-1).tolist()} for z, sk in skin_out.items()}, open(os.path.join(work, 'skin.json'), 'w'))
    # the atlas's urethra keeps its place in the urinary file; only its points move (set-positions.mjs), its normals taken
    # over the welded surface (the atlas's vertices are split along its seams)
    uv, uf, _ = A['urethra']; wu, wi = np.unique(np.round(uv, 7), axis=0, return_inverse=True); wi = wi.reshape(-1)
    un = vertex_normals(wu, wi[uf])[wi]
    json.dump({'urethra': {'v': np.round(uv, 6).reshape(-1).tolist(), 'n': np.round(un, 4).reshape(-1).tolist()}}, open(os.path.join(work, 'urinary.json'), 'w'))
    json.dump({'urethra': {'bbox': bbox(uv)}}, open(os.path.join(work, 'male_positions.json'), 'w'))
    report(f'male: {len(organs)} new structures, {len(changed)} atlas meshes changed, {os.path.getsize(os.path.join(work, "male.glb")) / 1e6:.1f} MB')

    # pictures
    skin = [(sk['v'], sk['f'], (0.85, 0.7, 0.6)) for sk in skin_out.values()]
    inner_layers = [(*new[z][3], c) for z, c in (('scrotum', (0.7, 0.4, 0.35)),)]
    deep = [(moved[z][0], moved[z][1], c) for z, c in (('testis-l', (0.3, 0.5, 1)), ('testis-r', (0.3, 0.5, 1)), ('epididymis-l', (1, 0.7, 0.2)), ('epididymis-r', (1, 0.7, 0.2)),
                                                       ('ductus-deferens-l', (0.9, 0.9, 0.3)), ('ductus-deferens-r', (0.9, 0.9, 0.3)), ('left-testicular-artery', (0.9, 0.1, 0.1)), ('right-testicular-artery-r', (0.9, 0.1, 0.1)),
                                                       ('left-testicular-vein', (0.2, 0.2, 0.9)), ('right-testicular-vein', (0.2, 0.2, 0.9)))]
    deep += [(*new[z][3], c) for z, c in (('pampiniform-plexus-l', (0.3, 0.3, 1)), ('pampiniform-plexus-r', (0.3, 0.3, 1)), ('cremaster-muscle-l', (0.7, 0.2, 0.2)), ('cremaster-muscle-r', (0.7, 0.2, 0.2)))]
    pen_l = [(A[z][0], A[z][1], (0.8, 0.45, 0.45)) for z in ('glans-penis', 'corpus-cavernosum-of-penis', 'corpus-spongiosum-of-penis')]
    box = (np.array([-0.07, 0.66, -0.03]), np.array([0.07, 0.86, 0.13]))
    preview(os.path.join(work, 'scrotum.png'), skin + deep + pen_l, views=('front', 'side'), box=box, height=600)
    preview(os.path.join(work, 'cord.png'), deep + pen_l + [(*new[z][3], (0.8, 0.8, 0.75)) for z in ('tunica-vaginalis-l',)], views=('front', 'side'), box=box, height=600)
    fl = np.array([1, -1, 1.0])
    mus = [(*new[z][3], (0.75, 0.2, 0.2)) for z in ('bulbospongiosus-muscle', 'ischiocavernosus-muscle-l', 'ischiocavernosus-muscle-r', 'external-urethral-sphincter')] + [(*new[z][3], (0.9, 0.9, 0.4)) for z in ('bulbourethral-gland-l', 'bulbourethral-gland-r')]
    base = [(A[z][0], A[z][1], c) for z, c in (('corpus-cavernosum-of-penis', (0.9, 0.6, 0.6)), ('corpus-spongiosum-of-penis', (0.5, 0.6, 0.95)), ('prostate', (0.9, 0.8, 0.3)), ('urethra', (1, 1, 0.5)), ('hip-bone-l', (0.85, 0.85, 0.75)), ('hip-bone-r', (0.85, 0.85, 0.75)))]
    preview(os.path.join(work, 'perineum_below.png'), [(v * fl, f[:, ::-1], c) for v, f, c in base + mus], views=('top',), box=(np.array([-0.08, -0.86, -0.06]), np.array([0.08, -0.70, 0.12])), height=600)
    preview(os.path.join(work, 'perineum_side.png'), base + mus, views=('side',), box=(np.array([-0.08, 0.72, -0.06]), np.array([0.08, 0.86, 0.12])), height=500)


if __name__ == '__main__':
    main(sys.argv[1])
