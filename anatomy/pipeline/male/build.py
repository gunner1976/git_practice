"""The male external genitalia and perineum, on the atlas's own organs: the testes brought to adult size, and what the
atlas leaves out, modelled to published sizes.

    python3 build.py <work dir>     writes <work>/male.glb, male_organs.json, skin.json (the scrotal skin's new shape) and pictures
    python3 install.py <work dir>   then (cd ../../web):
        node scripts/remove-organs.mjs reproductive $(cat <work>/male_remove_reproductive.txt)
        node scripts/remove-organs.mjs cardiovascular $(cat <work>/male_remove_cardiovascular.txt)
        node scripts/set-positions.mjs integumentary <work>/skin.json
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
EUS_SPAN_DRAWN = (0.008, 0.006)  # the external urethral sphincter: this far up the apex of the prostate, and this far beyond it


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


def main(work, report=print):
    data = json.load(open(os.path.join(HERE, '..', 'data', 'atlas_male.json')))   # (skin-neighbours: the points of the skin's patches round the urogenital region)
    A = {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3), o.get('prims')) for k, o in data.items()}
    old = json.load(open(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'manifest.json')))['organs']
    new, moved, skin_out = {}, {}, {}
    PERI, ABD = old['external-anal-sphincter-l']['parents'], old['internal-abdominal-oblique-muscle-l']['parents']   # (filed as the atlas files its perineal and abdominal muscles)
    T = {}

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
                      'The pouch of skin and smooth muscle (the dartos) that holds the testes outside the body, divided in two by a septum. Kept 2 to 3 °C below core temperature, as sperm need: the dartos wrinkles the skin and the cremaster lifts the testes in the cold, and the pampiniform plexus cools the incoming arterial blood. Drawn here as its dartos layer just inside the skin (the skin itself is the atlas\'s, carried with the enlarged testes), filed with the fasciae so that it does not hide the testes in the views of the reproductive system.' + MODELLED, {'system': 'fascia'})
    for s, tv in (('l', tl), ('r', tr)):
        f = A[f'testis-{s}'][1]; v, f = weld(tv, f)
        n = vertex_normals(v, f); c = v.mean(0)
        epi = moved[f'epididymis-{s}'][0].mean(0)
        bare = ((v - c) @ unit(epi - c)) > np.percentile((v - c) @ unit(epi - c), 80)     # where the epididymis and vessels attach: not covered
        keep = ~bare[f].any(1)
        tv2 = v + n * TUNICA_GAP_DRAWN
        new[f'tunica-vaginalis-{s}'] = ('Tunica vaginalis', ['Coverings of testis.g'], 'fascia', (tv2, f[keep]),
                                        'A closed sac of serous membrane, a pinched-off piece of the peritoneum (the processus vaginalis) that came down with the testis: it covers the front and sides of the testis, so the testis can slide inside the scrotum. Fluid gathering in it is a hydrocele; if the processus stays open, an indirect inguinal hernia can follow the same path.' + MODELLED + ' Drawn as its outer (parietal) layer, filed with the fasciae so that it does not hide the testis in the views of the reproductive system.', {'side': s, 'system': 'fascia'})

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
                                          f'A net of {PLEXUS_VEINS} to 12 veins from the testis that wind round the testicular artery in the spermatic cord; in the inguinal canal they merge into three or four veins, which form the testicular vein above the deep inguinal ring. The cooler venous blood takes heat from the arterial blood running down beside it (countercurrent exchange), so the testis is about 2 to 3 °C below core temperature. Dilated, twisted veins here are a varicocele, far commoner on the left, whose testicular vein enters the left renal vein at a right angle.' + MODELLED + f' Each vein about {2 * PLEXUS_R * 1000:.1f} mm across.', {'side': s, 'system': 'cardiovascular'})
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
    uv, uf, _ = A['urethra']; pv = A['prostate'][0]
    ucl = centreline(uv, uf, uv[uv[:, 1].argmax()], uv[np.argmin(np.linalg.norm(uv - glans, axis=1))], 0.0025)
    lo_p, hi_p = pv.min(0) - 0.001, pv.max(0) + 0.001
    inside_p = np.all((ucl >= lo_p) & (ucl <= hi_p), axis=1) & (cKDTree(pv).query(ucl)[0] < 0.012)   # (in the prostate's box and near its middle)
    run_end = 0
    while run_end < len(ucl) and inside_p[run_end]: run_end += 1          # the first stretch from the bladder, in the prostate
    i_apex = max(run_end - 1, 0)
    dsp = cKDTree(spv).query(ucl)[0]
    # the atlas's prostate sits right on the bulb, so its membranous urethra is short; the sphincter is drawn from up the
    # apex of the prostate (the rhabdosphincter climbs onto it) to a little past it: EUS_SPAN_DRAWN
    su = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ucl, axis=0), axis=1))]); sa = su[i_apex]
    seg = ucl[(su >= sa - EUS_SPAN_DRAWN[0]) & (su <= sa + EUS_SPAN_DRAWN[1])]
    i_bulb = i_apex + int(np.argmax(cKDTree(spv).query(ucl[i_apex:])[0] < 0.005))
    ru = local_radius(uv, seg, pct=90)
    eus = sleeve(spline(seg, per=2), np.interp(np.linspace(0, 1, (len(seg) - 1) * 2 + 1), np.linspace(0, 1, len(seg)), ru) + OUTSIDE_DRAWN,
                 np.interp(np.linspace(0, 1, (len(seg) - 1) * 2 + 1), np.linspace(0, 1, len(seg)), ru) + OUTSIDE_DRAWN + EUS_THICK_DRAWN)
    report(f'membranous urethra: the atlas\'s urethra leaves the prostate {cKDTree(spv).query(ucl[i_apex])[0] * 1000:.1f} mm from the corpus spongiosum (published: 1 to 2 cm of membranous urethra); the sphincter drawn over {run_length(seg) * 1000:.0f} mm')
    new['external-urethral-sphincter'] = ('External urethral sphincter', PERI, 'muscle', eus,
                                          'Skeletal muscle (the rhabdosphincter) round the membranous urethra, between the apex of the prostate and the bulb of the penis, in the deep perineal pouch; its fibres climb onto the front of the prostate. It is under voluntary control (pudendal nerve, S2 to S4): it keeps urine in when the bladder contracts unbidden, and it relaxes to let voiding begin. Damage to it, as in surgery on the prostate, causes incontinence.' + MODELLED + f' About {EUS_THICK_DRAWN * 1000:.0f} mm thick. In the atlas the apex of the prostate sits almost on the bulb, so the membranous urethra it surrounds is shorter here than the 1 to 2 cm of life.', {})
    mid = seg[len(seg) // 2]; tng = unit(seg[-1] - seg[0]); lat = np.array([1.0, 0, 0]); lat = unit(lat - tng * (lat @ tng)); back_ = unit(np.cross(tng, lat))
    if back_[2] > 0: back_ = -back_
    for s, sign in (('l', 1), ('r', -1)):
        c = mid + lat * sign * (ru.mean() + EUS_THICK_DRAWN + BU_GLAND_R * 0.6) + back_ * 0.002
        new[f'bulbourethral-gland-{s}'] = ('Bulbourethral gland', ['Male internal genitalia.g', 'Male genital system.g', 'Genital systems.g'], 'gland', blob(c, [BU_GLAND_R, BU_GLAND_R * 0.85, BU_GLAND_R]),
                                           'A pea-sized gland (Cowper\'s gland) beside the membranous urethra, in the deep perineal pouch. On arousal its duct, which opens into the spongy urethra, releases a clear mucus (pre-ejaculate) that lubricates and neutralises traces of acid urine in the urethra before ejaculation.' + MODELLED + ' Its duct is not drawn.', {'side': s})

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
        w.node(zid, [(w.material('tissue_' + old[zid]['tissue']), v, vertex_normals(v, f), None, f)])
        changed[zid] = {'file': 'male.glb', 'tris': int(len(f)), 'bbox': bbox(v)}
    for s in 'lr':
        changed[f'testis-{s}']['description'] = ('The male gonad, in the scrotum: its seminiferous tubules make sperm (about 64 days from spermatogonium to sperm), and the Leydig cells between them make testosterone under LH; Sertoli cells, under FSH, nurse the germ cells and make inhibin. An adult testis is about 4 to 5 cm long and holds 15 to 25 mL. It lies outside the body because sperm form best 2 to 3 °C below core temperature; the left usually hangs lower than the right.'
                                                 + ATLAS + f' The atlas\'s testis holds about 7 mL; it is enlarged here about its upper pole to the mean adult volume ({TESTIS_ML} mL, Condorelli et al. 2013, the figure the microscope scene of the tubules uses) and {TESTIS_LENGTH * 1000:.0f} mm long' + (f', and hung {LEFT_LOWER_DRAWN * 1000:.0f} mm lower than the right.' if s == 'l' else '.'))
        changed[f'epididymis-{s}']['description'] = ('A single coiled duct, about 6 m long, packed into a comma-shaped body on the back of the testis: head, body and tail. Sperm take from a few days to about 2 weeks to pass through it (estimates vary), gain the ability to swim, and are stored in its tail until ejaculation, when they go on up the ductus deferens.' + ATLAS + ' Enlarged and moved with its testis.')
    for z in ('left-testicular-vein', 'right-testicular-vein'):
        changed[z]['description'] = (old[z]['description'] or '').split(' Atlas model')[0] + ATLAS + ' Below the superficial inguinal ring it is drawn as the pampiniform plexus.'
    w.save(os.path.join(work, 'male.glb'))
    json.dump({'organs': organs, 'moved': changed}, open(os.path.join(work, 'male_organs.json'), 'w'))
    json.dump({z: {'v': np.round(sk['v'], 6).reshape(-1).tolist(), 'n': np.round(sk['n'], 4).reshape(-1).tolist()} for z, sk in skin_out.items()}, open(os.path.join(work, 'skin.json'), 'w'))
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
