"""The female perineal muscles and the perineal body, modelled on the female body's own structures (the scanned pelvis of
the Visible Human Female and the in-house clitoris, bulbs, glands and urethra of female_parts.py), to published sizes.

    cd ../../web
    node scripts/export-meshes.mjs female <work>/f_parts.json hip-bone-l-f hip-bone-r-f bulb-of-vestibule-l bulb-of-vestibule-r \
        crus-of-clitoris-l crus-of-clitoris-r body-of-clitoris glans-of-clitoris greater-vestibular-gland-l greater-vestibular-gland-r \
        female-urethra vagina-f anal-canal-f rectum-f coccyx-f labium-minus-l labium-minus-r
    node scripts/export-meshes.mjs integumentary.f <work>/f_skin.json vaginal-orifice anus vestibule-of-vagina external-urethral-orifice \
        labium-majus-l labium-majus-r urogenital-region-l urogenital-region-r anal-region-l anal-region-r mons-pubis \
        prepuce-of-clitoris anterior-region-of-thigh-l anterior-region-of-thigh-r posterior-region-of-thigh-l \
        posterior-region-of-thigh-r gluteal-region-l gluteal-region-r
    node scripts/export-meshes.mjs muscular <work>/f_eas.json external-anal-sphincter-l external-anal-sphincter-r
    python3 perineal_muscles.py <work>          writes <work>/perineal_f.glb, perineal_f_organs.json and pictures
    python3 perineal_muscles.py <work> --install  ... and puts them in the app's assets and manifest; then
        node scripts/optimize.mjs perineal_f

BodyParts3D (CC BY 4.0, taken directly elsewhere in this app) is the body of a man and has no perineal muscles of either
sex in its part lists (only the external anal sphincter; checked in partof_element_parts.txt of release 4.0), and the
atlas (Z-Anatomy) has none for the female; so these are drawn here, as the male ones are (pipeline/male/build.py), on the
structures they cover. No third-party model or image is used. Every size is a constant below with its source, or
named ..._DRAWN where it is chosen.

The coordinates are the app's (y up, z forwards, x to the body's left), in metres, in the female frame (`frame: 'f'`:
not carried by the warp).
"""
import importlib.util, json, os, sys
import numpy as np
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from common import preview
from wrap import vertex_normals
from glbwrite import Writer
from female_parts import tube, spline, join, blob
_spec = importlib.util.spec_from_file_location('male_build', os.path.join(HERE, '..', 'male', 'build.py'))
MB = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(MB)
arc_sleeve, local_radius, sleeve, tidy, run_length = MB.arc_sleeve, MB.local_radius, MB.sleeve, MB.tidy, MB.run_length

unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
MODELLED = ' Modelled in-house on this body\'s structures to published sizes; not from a scan, so its exact shape is approximate.'

# ---- sizes (metres). Sources named; *_DRAWN is chosen, inside what is published or, where nothing was found, by eye
# The perineal body on transperineal ultrasound of 22 nulliparous women: height (craniocaudal) 22.5 +/- 3.3 mm, length
# (front to back) 17.4 +/- 2.7 mm (Asfour, Digesu, Fernando and Khullar 2020, Int Urogynecol J 31:1197, PMC7270988; opened)
PB_HEIGHT, PB_LENGTH = 0.0225, 0.0174
PB_WIDTH_DRAWN = 0.016            # side to side: not measured there; drawn a little less than its height
PB_BELOW_SKIN_DRAWN = 0.004       # its lower end this far above the skin between the vagina and the anus (the subcutaneous fat)
PB_INTO_EAS_DRAWN = 0.0005        # its back face set this far into the front of the external anal sphincter (they are continuous)
PB_INTO_BS_DRAWN = 0.001          # its lower front edge this far in front of where the bulbospongiosus leaves the gland
PB_APEX_DRAWN, PB_APEX_W_DRAWN = 0.3, 0.55   # front-to-back length and width at its top, as shares of those at its base (a wedge, blunted)
CLEAR_DRAWN = 0.0008              # each muscle drawn this far off the organ it covers
BS_SPAN_DRAWN = 250             # degrees of the bulb's circumference the bulbospongiosus covers
BS_THICK_DRAWN = 0.0025           # bulbospongiosus; no published thickness found (an MRI study of its volume, Int Urogynecol J 2026, gives no thickness in its abstract)
IC_THICK_DRAWN = 0.002            # ischiocavernosus
STP_WIDTH_DRAWN, STP_THICK_DRAWN = 0.007, 0.0018   # superficial transverse perineal: a narrow, thin band (Moore: "narrow strap"; variable, often scanty)
DTP_WIDTH_DRAWN, DTP_THICK_DRAWN = 0.008, 0.0015   # deep transverse perineal: thin; in women largely smooth muscle (Moore; Stein and DeLancey 2008)
DTP_ABOVE_DRAWN = 0.008           # the deep transverse perineal drawn this far above the superficial one (the perineal membrane between them)
SKIN_CLEAR_DRAWN = 0.0006        # every muscle kept at least this far under the skin and the mucosa of the vulva (where the sleeve round a bulb would reach through it)
GLAND_REACH_DRAWN = 0.004         # the bulbospongiosus drawn this far past the back of the bulb, over the greater vestibular gland
BS_INTO_PB_DRAWN, BS_END_SHARE_DRAWN = 0.002, 0.6   # ... then on into the perineal body, this far past its front face, narrowing to this share of its width
# The striated urogenital sphincter of the female: the sphincter urethrae round the middle of the urethra, then, nearer the
# orifice, the compressor urethrae (an arch over the front of the urethra from each ischiopubic ramus) and the
# urethrovaginal sphincter (round the urethra and the front and sides of the vagina). The female urethra is about 4 cm
# long (Moore). Shares of its length from the bladder neck: the "middle third" of the textbooks for the sphincter
# urethrae, and the part beyond it, short of the orifice, for the other two (after Oelrich 1983 and DeLancey 1986,
# Obstet Gynecol 68:91, not opened: the spans themselves are drawn)
SU_SPAN_DRAWN = (0.25, 0.6)
CU_AT_DRAWN, UVS_AT_DRAWN = 0.7, 0.8
EUS_THICK_DRAWN = 0.002
CU_WIDTH_DRAWN, UVS_WIDTH_DRAWN = 0.004, 0.0035


def load(path):
    return {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3)) for k, o in json.load(open(path)).items()}


def surface(path):
    """the outer face of the skin (and the mucosa of the vestibule) of an exported file: points and their outward normals"""
    P, N = [], []
    for k, o in json.load(open(path)).items():
        if k in ('vaginal-orifice', 'external-urethral-orifice', 'anus'): continue     # (linings of openings, not a surface over the muscles)
        v = np.array(o['v'], float).reshape(-1, 3); t = np.array(o['t']).reshape(-1, 3)
        for p in o['prims']:
            if p['material'] not in ('tissue_skin', 'tissue_mucosa'): continue
            ff = t[p['first']:p['first'] + p['count']]; n = vertex_normals(v, ff); u = np.unique(ff); P.append(v[u]); N.append(n[u])
    return np.vstack(P), np.vstack(N)


def wedge(ys, back, front, width, m=20, power=3.0):
    """a closed body from rings at heights ys: each ring a rounded rectangle (superellipse) in the horizontal plane, from
    z = back to z = front and `width` across; the top and bottom are closed by a slightly inset ring and a centre point"""
    ang = np.linspace(0, 2 * np.pi, m, endpoint=False)
    cx, sz = np.cos(ang), np.sin(ang)
    sx = np.sign(cx) * np.abs(cx) ** (2 / power); sy = np.sign(sz) * np.abs(sz) ** (2 / power)
    rings = []
    for y, b, f, w in zip(ys, back, front, width):
        rings.append(np.c_[sx * w / 2, np.full(m, y), (b + f) / 2 + sy * (f - b) / 2])
    # rounded ends: an inset ring a millimetre beyond each end
    def inset(r, dy, k=0.6):
        c = r.mean(0); return c + (r - c) * k + np.array([0, dy, 0])
    rings = [inset(rings[0], -0.001)] + rings + [inset(rings[-1], 0.001)]
    v = np.vstack(rings); n = len(rings); f = []
    for i in range(n - 1):
        for k in range(m):
            p, q = i * m + k, i * m + (k + 1) % m
            f += [[p, q, q + m], [p, q + m, p + m]]
    s_, e_ = len(v), len(v) + 1
    v = np.vstack([v, rings[0].mean(0), rings[-1].mean(0)])
    for k in range(m):
        f += [[s_, (k + 1) % m, k], [e_, (n - 1) * m + k, (n - 1) * m + (k + 1) % m]]
    return v, np.array(f)


def female_eas(work):
    """the atlas's external anal sphincter (exported from muscular.opt.glb to <work>/f_eas.json), carried to the female
    body by the same map of space the app applies (web/src/sex.ts, Warp.move)"""
    assets = os.path.join(HERE, '..', '..', 'web', 'public', 'assets')
    meta = json.load(open(os.path.join(assets, 'manifest.json')))['female']
    nx, ny, nz = meta['dims']
    grid = np.fromfile(os.path.join(assets, meta['warp']), dtype=np.int16).reshape(nz, ny, nx, 3)
    p = np.vstack([o[0] for o in load(os.path.join(work, 'f_eas.json')).values()])
    g = np.clip((p - np.array(meta['origin'])) / meta['step'], 0, np.array([nx, ny, nz]) - 1.001); i = np.floor(g).astype(int); fr = g - i
    out = np.zeros_like(p)
    for c in range(8):
        ax, ay, az = c & 1, (c >> 1) & 1, c >> 2
        w = (fr[:, 0] if ax else 1 - fr[:, 0]) * (fr[:, 1] if ay else 1 - fr[:, 1]) * (fr[:, 2] if az else 1 - fr[:, 2])
        out += w[:, None] * grid[i[:, 2] + az, i[:, 1] + ay, i[:, 0] + ax]
    return p + out * meta['unit']


def long_path(v, n=8, ends=0.04):
    """a line down the middle of an elongated mesh: the centroids of slices along its main axis"""
    c = v.mean(0); _, _, vt = np.linalg.svd(v - c); ax = vt[0]
    t = (v - c) @ ax; lo, hi = np.percentile(t, [ends * 100, 100 - ends * 100])
    pts = [v[np.abs(t - x) < (hi - lo) / n].mean(0) for x in np.linspace(lo, hi, n)]
    return np.array(pts)


def lowest(bone, sign):
    """the ischial tuberosity of one side: the lowest part of the hip bone behind the pubis"""
    q = bone[(bone[:, 0] * sign > 0.03) & (bone[:, 2] < 0.0)]
    low = q[q[:, 1] < q[:, 1].min() + 0.004]
    return low.mean(0)


def main(work, install=False, report=print):
    P = {**load(os.path.join(work, 'f_parts.json')), **load(os.path.join(work, 'f_skin.json'))}
    new = {}
    ure, vag, anal = P['female-urethra'][0], P['vagina-f'][0], P['anal-canal-f'][0]
    # the skin and the mucosa of the vulva: every muscle is kept under them
    sp, sn = surface(os.path.join(work, 'f_skin.json'))
    ts = cKDTree(sp)
    t_vag, t_anal = cKDTree(vag), cKDTree(anal)

    # ---------------- the perineal body: a fibromuscular wedge between the vestibule and the anal canal. Its back face is
    # set on the front of the external anal sphincter (the atlas's, carried to the female body), whose anterior fibres
    # insert into it; its lower front edge reaches just behind the greater vestibular glands, and the bulbospongiosus
    # (built below over the bulb and the gland) runs on into its sides, as the transverse perinei do. In a sagittal section it is a triangle: long at its base, above the skin between
    # the vagina and the anus, and narrowing upwards into the rectovaginal septum.
    orif, anus = P['vaginal-orifice'][0], P['anus'][0]
    fourchette = orif[orif[:, 2].argmin()]                                   # the back of the vaginal opening
    anus_front = anus[anus[:, 2].argmax()]
    skin_y = max(fourchette[1], anus_front[1])
    bottom = skin_y + PB_BELOW_SKIN_DRAWN
    eas = female_eas(work)
    ys = np.linspace(bottom, bottom + PB_HEIGHT, 9)
    def eas_front(y):                                                        # the front of the sphincter near the midline at a height (below its lower edge: its lowest front)
        e = eas[np.abs(eas[:, 0]) < 0.006]
        lo = e[:, 1].min()
        band = e[np.abs(e[:, 1] - max(y, lo + 0.0015)) < 0.0015]
        return band[:, 2].max()
    back = np.array([eas_front(y) for y in ys]) - PB_INTO_EAS_DRAWN
    gland_back = min(P[f'greater-vestibular-gland-{s}'][0][:, 2].min() for s in 'lr') - GLAND_REACH_DRAWN   # where the bulbospongiosus leaves the gland behind
    base_len = gland_back + PB_INTO_BS_DRAWN - back[0]
    h = (ys - bottom) / PB_HEIGHT
    front = back + base_len * (1 - (1 - PB_APEX_DRAWN) * h)                  # a triangle in the sagittal plane (blunted at the apex)
    width = PB_WIDTH_DRAWN * (1 - (1 - PB_APEX_W_DRAWN) * h)
    bv, bf = wedge(ys, back, front, width)
    pb_c = np.array([0.0, bottom + PB_HEIGHT / 2, (back[4] + front[4]) / 2])
    pb_front_low = front[1]                                                  # (the bulbospongiosus runs into it here, below)
    length = base_len
    pb_eas = cKDTree(eas).query(bv)[0].min()
    new['perineal-body-f'] = ('Perineal body', 'tendon', (bv, bf),
        'The central tendon of the perineum: a wedge of fibrous tissue and muscle between the vaginal opening and the anus, where the bulbospongiosus, the superficial and deep transverse perineal muscles, the external anal sphincter and fibres of the levator ani meet. It supports the back wall of the vagina and the pelvic floor. It is stretched and often torn in childbirth: a tear into it is second degree, one into the external anal sphincter third degree (obstetric anal sphincter injury, OASI), and an episiotomy is a cut made to widen the outlet, in the UK and Europe usually mediolateral (cut at 60 degrees from the midline at crowning) so that it runs away from the sphincter, while in the United States the midline cut has been the more common. A short or torn perineal body goes with prolapse of the back wall of the vagina.'
        + MODELLED + f' Its height is the mean measured by ultrasound in nulliparous women ({PB_HEIGHT * 1000:.1f} mm, Asfour et al. 2020). Front to back it is drawn {length * 1000:.0f} mm at its base, from the front of the external anal sphincter to just behind the greater vestibular glands on this body (Asfour: {PB_LENGTH * 1000:.1f} mm), narrowing upwards; its width is drawn.', {})
    report(f'perineal body: a wedge {PB_HEIGHT * 1000:.1f} mm high, {length * 1000:.1f} mm front to back at its base (Asfour 2020: {PB_LENGTH * 1000:.1f} +/- 2.7), '
           f'{(front[-1] - back[-1]) * 1000:.1f} mm at its top; back face {PB_INTO_EAS_DRAWN * 1000:.1f} mm into the external anal sphincter (nearest surface gap {pb_eas * 1000:.1f} mm); from {PB_BELOW_SKIN_DRAWN * 1000:.0f} mm above the skin')
    pb_side = lambda s: pb_c + np.array([s * PB_WIDTH_DRAWN * 0.35, -PB_HEIGHT * 0.25, 0.0])

    hip = {s: P[f'hip-bone-{s}-f'][0] for s in 'lr'}
    for s, sign in (('l', 1), ('r', -1)):
        bone = hip[s]; tb = cKDTree(bone)
        # ---------------- bulbospongiosus: over the bulb of the vestibule (and the gland behind it), open towards the vestibule
        bulb = P[f'bulb-of-vestibule-{s}'][0]; gland = P[f'greater-vestibular-gland-{s}'][0]
        path = long_path(bulb, 9)
        if path[0, 2] < path[-1, 2]: path = path[::-1]                   # front to back
        path = np.vstack([path, path[-1] + unit(path[-1] - path[-2]) * GLAND_REACH_DRAWN])
        path = spline(path, per=3)
        both = np.vstack([bulb, gland])
        r = local_radius(both, path, pct=85, reach=0.008); r = np.convolve(np.pad(r, 2, mode='edge'), np.ones(5) / 5, mode='valid')
        # ... and on, narrowing, into the side of the perineal body, from which its fibres arise
        into = np.array([sign * PB_WIDTH_DRAWN * 0.25, path[-1][1], pb_front_low - BS_INTO_PB_DRAWN])
        if into[2] < path[-1][2] - 0.001:
            k = max(2, int(np.ceil(np.linalg.norm(into - path[-1]) / 0.002)))
            ext = path[-1] + np.outer(np.linspace(0, 1, k + 1)[1:], into - path[-1])
            path = np.vstack([path, ext]); r = np.concatenate([r, r[-1] * np.linspace(1, BS_END_SHARE_DRAWN, k)])
        open_dir = unit(np.array([-sign, 0.6, 0.0]))                     # the deep (medial, upper) side faces the vagina and the vestibule
        new[f'bulbospongiosus-muscle-{s}-f'] = ('Bulbospongiosus muscle', 'muscle', arc_sleeve(path, r + CLEAR_DRAWN, r + CLEAR_DRAWN + BS_THICK_DRAWN, open_dir, BS_SPAN_DRAWN),
            'In the female the bulbospongiosus is in two halves, one each side of the vaginal opening (the halves meet in the male under the bulb of the penis). Each runs from the perineal body forwards over the bulb of the vestibule and the greater vestibular (Bartholin\'s) gland to the body of the clitoris. It narrows the vaginal opening (a weak sphincter of the vagina), presses blood from the bulb into the clitoris in arousal, and contracts rhythmically in orgasm. Pudendal nerve (perineal branch), S2 to S4. It is cut by a mediolateral episiotomy and torn in second-degree tears.'
            + MODELLED + f' Drawn {BS_THICK_DRAWN * 1000:.1f} mm thick over this body\'s modelled bulb.', {'side': s, '_path': path})
        report(f'bulbospongiosus {s}: {run_length(path) * 1000:.0f} mm long over a bulb {2 * r.mean() * 1000:.0f} mm across')
        # ---------------- ischiocavernosus: over the crus of the clitoris, open towards the bone
        crus = P[f'crus-of-clitoris-{s}'][0]
        side = crus[crus[:, 0] * sign > 0.003]
        path = long_path(side, 8)
        if path[0, 2] < path[-1, 2]: path = path[::-1]
        path = spline(path, per=3)
        rc = local_radius(side, path, pct=70, reach=0.006); rc = np.convolve(np.pad(rc, 2, mode='edge'), np.ones(5) / 5, mode='valid')
        to_bone = unit(np.mean([unit(bone[tb.query(p)[1]] - p) for p in path], axis=0))
        new[f'ischiocavernosus-muscle-{s}-f'] = ('Ischiocavernosus muscle', 'muscle', arc_sleeve(path, rc + CLEAR_DRAWN, rc + CLEAR_DRAWN + IC_THICK_DRAWN, to_bone, 230),
            'Covers the crus of the clitoris, from the ischial tuberosity and the ischiopubic ramus forwards to the body of the clitoris. It holds blood in the erectile tissue in arousal. Smaller in the female than in the male. Pudendal nerve (perineal branch), S2 to S4.'
            + MODELLED + f' Drawn {IC_THICK_DRAWN * 1000:.1f} mm thick over this body\'s modelled crus.', {'side': s, '_path': path})
        report(f'ischiocavernosus {s}: {run_length(path) * 1000:.0f} mm along the crus, {tb.query(path)[0].mean() * 1000:.0f} mm from the bone (mean)')
        # ---------------- superficial transverse perineal: from the ischial tuberosity to the perineal body
        tub = lowest(bone, sign)
        near = bone[np.linalg.norm(bone - tub, axis=1) < 0.015]
        origin = near[np.argmin(np.linalg.norm(near - pb_side(sign), axis=1))]   # the medial face of the tuberosity, towards the perineal body
        end = pb_side(sign)
        mid = (origin + end) / 2 + np.array([0, -0.002, 0])
        path = spline(np.array([origin, mid, end]), per=6)
        new[f'superficial-transverse-perineal-muscle-{s}-f'] = ('Superficial transverse perineal muscle', 'muscle', tube(path, STP_WIDTH_DRAWN / 2, 8, up=[0, 0, 1], flat=STP_THICK_DRAWN / 2),
            'A narrow, variable strip of muscle from the inner face of the ischial tuberosity to the perineal body, along the back edge of the perineal membrane. With its partner it steadies the perineal body. Pudendal nerve (perineal branch), S2 to S4. Its fibres are cut in a mediolateral episiotomy and torn in second-degree tears.'
            + MODELLED + f' Drawn {STP_WIDTH_DRAWN * 1000:.0f} mm wide and {STP_THICK_DRAWN * 1000:.1f} mm thick; {run_length(path) * 1000:.0f} mm long on this body.', {'side': s, '_path': path})
        report(f'superficial transverse perineal {s}: from the tuberosity at {np.round(origin, 3)}, {run_length(path) * 1000:.0f} mm')
        # ---------------- deep transverse perineal: from the ischial ramus, above the membrane, to the perineal body
        up_end = pb_c + np.array([sign * PB_WIDTH_DRAWN * 0.3, PB_HEIGHT * 0.1, 0])
        ram = bone[(bone[:, 1] > origin[1] + DTP_ABOVE_DRAWN - 0.004) & (bone[:, 1] < origin[1] + DTP_ABOVE_DRAWN + 0.004)]
        o2 = ram[np.argmin(np.linalg.norm(ram - up_end, axis=1))] if len(ram) else origin + np.array([0, DTP_ABOVE_DRAWN, 0])
        path = spline(np.array([o2, (o2 + up_end) / 2, up_end]), per=6)
        new[f'deep-transverse-perineal-muscle-{s}-f'] = ('Deep transverse perineal muscle', 'muscle', tube(path, DTP_WIDTH_DRAWN / 2, 8, up=[0, 0, 1], flat=DTP_THICK_DRAWN / 2),
            'A thin sheet above the perineal membrane, in the deep perineal pouch, from the ischial ramus to the perineal body and the side of the vagina. In women it is thin and largely smooth muscle; its existence as a separate muscle is debated. Pudendal nerve (perineal branch), S2 to S4.'
            + MODELLED + f' Drawn as a band {DTP_WIDTH_DRAWN * 1000:.0f} mm wide, {DTP_ABOVE_DRAWN * 1000:.0f} mm above the superficial one.', {'side': s, '_path': path})

    # ---------------- the striated urogenital sphincter round the urethra (and the vagina)
    top = ure[ure[:, 1].argmax()]; bot = ure[ure[:, 1].argmin()]
    ucl = long_path(ure, 12, 0.02)
    if ucl[0, 1] < ucl[-1, 1]: ucl = ucl[::-1]                              # from the bladder neck down
    ucl = np.vstack([top * 0.5 + ucl[0] * 0.5, ucl, bot * 0.5 + ucl[-1] * 0.5])
    ucl = spline(ucl, per=3)
    su = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(ucl, axis=0), axis=1))]); L = su[-1]
    at = lambda f: np.array([np.interp(f * L, su, ucl[:, k]) for k in range(3)])
    seg = np.array([at(f) for f in np.linspace(*SU_SPAN_DRAWN, 10)])
    ru = local_radius(ure, seg, pct=90, reach=0.005)
    new['external-urethral-sphincter-f'] = ('External urethral sphincter', 'muscle', sleeve(seg, ru + CLEAR_DRAWN, ru + CLEAR_DRAWN + EUS_THICK_DRAWN),
        'The voluntary (striated) sphincter of the urethra: in the female, the sphincter urethrae, a ring round the middle of the urethra, with the compressor urethrae and the urethrovaginal sphincter below it, nearer the opening. It keeps urine in when the bladder contracts unbidden or abdominal pressure rises, and relaxes to let voiding begin; the internal sphincter at the bladder neck is smooth muscle and involuntary. Pudendal nerve (perineal branch), S2 to S4, from Onuf\'s nucleus. Weakened by childbirth (stress incontinence).'
        + MODELLED + f' On this body\'s urethra ({L * 1000:.0f} mm long; about 4 cm in life) it is drawn from {SU_SPAN_DRAWN[0] * 100:.0f} to {SU_SPAN_DRAWN[1] * 100:.0f} % of its length from the bladder neck, {EUS_THICK_DRAWN * 1000:.0f} mm thick.', {'_path': seg})
    report(f'female urethra: {L * 1000:.0f} mm along the modelled urethra; sphincter urethrae over {run_length(seg) * 1000:.0f} mm')
    # compressor urethrae: an arch over the front of the urethra from each ischiopubic ramus
    c_at = at(CU_AT_DRAWN); rr = local_radius(ure, np.array([c_at]), pct=90, reach=0.005)[0]
    ends = []
    for s, sign in (('l', 1), ('r', -1)):
        b = hip[s]; q = b[np.abs(b[:, 1] - c_at[1]) < 0.006]
        ends.append(q[np.argmin(np.linalg.norm(q - c_at, axis=1))] if len(q) else c_at + np.array([sign * 0.03, 0, 0]))
    front = c_at + np.array([0, 0, rr + CLEAR_DRAWN + 0.0015])
    arch = spline(np.array([ends[0], (ends[0] + front) / 2 + np.array([0, 0, 0.002]), front, (ends[1] + front) / 2 + np.array([0, 0, 0.002]), ends[1]]), per=5)
    new['compressor-urethrae-f'] = ('Compressor urethrae', 'muscle', tube(arch, CU_WIDTH_DRAWN / 2, 8, up=[0, 1, 0], flat=0.0008),
        'Part of the female striated urethral sphincter: a flat arch from the ischiopubic ramus of each side across the front of the urethra, near its lower end. Contracting, it presses the urethra back against the vagina. Pudendal nerve, S2 to S4.'
        + MODELLED + f' Drawn {CU_AT_DRAWN * 100:.0f} % of the way down the urethra, {CU_WIDTH_DRAWN * 1000:.0f} mm wide.', {'_path': arch})
    # urethrovaginal sphincter: a loop round the urethra and the front and sides of the vagina
    u_at = at(UVS_AT_DRAWN); vz = vag[np.abs(vag[:, 1] - u_at[1]) < 0.003]
    vback = vz[:, 2].min() if len(vz) else u_at[2] - 0.02; vhalf = (np.abs(vz[:, 0]).max() if len(vz) else 0.012) + CLEAR_DRAWN + 0.001
    zf = u_at[2] + rr + CLEAR_DRAWN + 0.001; zb = vback + 0.4 * (u_at[2] - vback)   # round the front two fifths of the vagina's depth there, open behind
    ring = np.array([[vhalf * np.sin(a), u_at[1], (zf + zb) / 2 + (zf - zb) / 2 * np.cos(a)] for a in np.linspace(-np.pi * 0.75, np.pi * 0.75, 15)])
    ring[:, 0] += u_at[0]
    new['urethrovaginal-sphincter-f'] = ('Urethrovaginal sphincter', 'muscle', tube(spline(ring, per=3), UVS_WIDTH_DRAWN / 2, 8, up=[0, 1, 0], flat=0.0008),
        'Part of the female striated urethral sphincter: a band that runs from the front of the urethra back round the sides of the vagina, near the opening; it closes the urethra and narrows the vagina a little. Pudendal nerve, S2 to S4.'
        + MODELLED + f' Drawn {UVS_AT_DRAWN * 100:.0f} % of the way down the urethra.', {'_path': spline(ring, per=3)})

    # ---------------- kept under the skin and the mucosa of the vulva: where a cross-section of a muscle comes nearer to
    # the surface than SKIN_CLEAR_DRAWN, that cross-section is moved inwards whole (by the most it needs, smoothed along
    # the muscle), so the muscle keeps its shape
    for zid, (name, tissue, (v, f), desc, extra) in list(new.items()):
        v = np.asarray(v, float).copy(); path = extra.get('_path')
        for _ in range(8):
            d, i = ts.query(v); h = ((v - sp[i]) * sn[i]).sum(1) + SKIN_CLEAR_DRAWN      # > 0: too near the surface or through it
            if h.max() <= 1e-5: break
            if path is None: v[h > 0] -= sn[i[h > 0]] * h[h > 0, None]; continue
            ring = cKDTree(path).query(v)[1]; n = len(path)
            need = np.zeros(n); dirn = np.zeros((n, 3))
            np.maximum.at(need, ring, np.maximum(h, 0)); np.add.at(dirn, ring, -sn[i] * np.maximum(h, 0)[:, None])
            dirn /= np.maximum(np.linalg.norm(dirn, axis=1, keepdims=True), 1e-12)
            k = np.ones(5) / 5; need = np.maximum(need, np.convolve(np.pad(need, 2, mode='edge'), k, mode='valid'))
            for c in range(3): dirn[:, c] = np.convolve(np.pad(dirn[:, c], 2, mode='edge'), k, mode='valid')
            dirn /= np.maximum(np.linalg.norm(dirn, axis=1, keepdims=True), 1e-12)
            v += (dirn * need[:, None] * 1.1)[ring]
        d, i = ts.query(v); h = ((v - sp[i]) * sn[i]).sum(1)
        if (h > -SKIN_CLEAR_DRAWN + 1e-4).any() or name in ('Bulbospongiosus muscle', 'Urethrovaginal sphincter'): report(f'{zid}: at least {-h.max() * 1000:.1f} mm under the skin or mucosa')
        new[zid] = (name, tissue, (v, f), desc, extra)

    # ---------------- write
    PERI = ['Perineal muscles.g', 'Muscles of pelvis.g', 'Pelvic part of muscular system.g']
    w = Writer(); organs = {}
    src = lambda p: [p[0], -p[2], p[1]]
    bbox = lambda v: (lambda lo, hi: {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]})(src(v.min(0)), src(v.max(0)))
    for zid, (name, tissue, (v, f), desc, extra) in new.items():
        v, f = np.asarray(v, float), np.asarray(f)
        v, f = tidy(v, f) if name in ('Perineal body',) else (v, f)
        w.node(zid, [(w.material('tissue_' + tissue), v, vertex_normals(v, f), None, f)])
        organs[zid] = {'id': zid, 'name': name, 'source_name': f'{name} (female)', 'side': extra.get('side'), 'role': 'organ', 'system': 'muscular', 'parents': PERI, 'tissue': tissue, 'tissues': [tissue],
                       'source_material': 'female', 'optional': False, 'tris_source': int(len(f)), 'tris': int(len(f)), 'description': desc, 'file': 'perineal_f.glb', 'sex': 'f', 'frame': 'f', 'bbox': bbox(v)}
    w.save(os.path.join(work, 'perineal_f.glb'))
    json.dump({'organs': organs}, open(os.path.join(work, 'perineal_f_organs.json'), 'w'))
    report(f'female perineum: {len(organs)} structures, {sum(o["tris"] for o in organs.values())} triangles, {os.path.getsize(os.path.join(work, "perineal_f.glb")) / 1e3:.0f} kB')

    # pictures (from below, and from the side)
    org = [(P[z][0], P[z][1], c) for z, c in (('vagina-f', (0.9, 0.6, 0.6)), ('female-urethra', (1, 1, 0.5)), ('anal-canal-f', (0.6, 0.45, 0.4)), ('bulb-of-vestibule-l', (0.5, 0.5, 0.95)), ('bulb-of-vestibule-r', (0.5, 0.5, 0.95)),
                                              ('crus-of-clitoris-l', (0.5, 0.5, 0.95)), ('crus-of-clitoris-r', (0.5, 0.5, 0.95)), ('body-of-clitoris', (0.5, 0.5, 0.95)), ('hip-bone-l-f', (0.85, 0.85, 0.75)), ('hip-bone-r-f', (0.85, 0.85, 0.75)))]
    mus = [(np.asarray(v, float), np.asarray(f), (0.9, 0.8, 0.7) if t == 'tendon' else (0.75, 0.2, 0.2)) for _, t, (v, f), _, _ in new.values()]
    fl = np.array([1, -1, 1.0])
    preview(os.path.join(work, 'f_perineum_below.png'), [(v * fl, f[:, ::-1], c) for v, f, c in org + mus], views=('top',), box=(np.array([-0.07, -0.80, -0.08]), np.array([0.07, -0.70, 0.06])), height=600)
    preview(os.path.join(work, 'f_perineum_side.png'), org + mus, views=('side',), box=(np.array([-0.07, 0.715, -0.08]), np.array([0.07, 0.80, 0.06])), height=500)

    if install:
        import shutil
        assets = os.path.join(HERE, '..', '..', 'web', 'public', 'assets'); path = os.path.join(assets, 'manifest.json')
        man = json.load(open(path))
        for zid in [z for z, o in man['organs'].items() if o.get('file') == 'perineal_f.glb' and z not in organs]: del man['organs'][zid]
        man['organs'].update(organs)
        for name, sysm in man['systems'].items():
            mine = [o for o in man['organs'].values() if o['system'] == name]
            sysm['meshes'], sysm['tris'] = len(mine), sum(o['tris'] for o in mine)
        man['files'] = sorted({o['file'] for o in man['organs'].values() if o.get('file')})
        shutil.copy(os.path.join(work, 'perineal_f.glb'), os.path.join(assets, 'perineal_f.glb'))
        open(path, 'w').write(json.dumps(man, indent=1))
        report('installed: now run  node scripts/optimize.mjs perineal_f')


if __name__ == '__main__':
    main(sys.argv[1], '--install' in sys.argv[2:])
