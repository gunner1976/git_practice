"""What the female body has that the atlas (a male body) does not, in our female body's own space.

Scanned: the pelvic bones, bladder, rectum, uterus, cervix, vagina, ovaries, uterine tubes, their ligaments, the uterine
arteries and veins, and the breast, from the Visible Human Female (HuBMAP Human Reference Atlas, CC BY 4.0): vhf.py.
Modelled here, on that scanned pelvis, because no open scan-derived model of them was found: the external genitalia
(clitoris, bulbs of the vestibule, labia minora, vestibular glands), the urethra, the ovarian vessels, and the
autonomic and somatic nerves to the organs. Their courses follow the textbook relations to the real bones and organs.
"""
import numpy as np, trimesh

VH = ' From the Visible Human Female (HuBMAP Human Reference Atlas).'
OWN = ' Modelled in-house on the scanned pelvis: its course is approximate.'
INT = ['Female internal genitalia.g', 'Female genital system.g', 'Genital systems.g']
EXT = ['Female external genitalia.g', 'Female genital system.g', 'Genital systems.g']
LIG = ['Ligaments of uterus and ovaries.g'] + INT
BREAST = ['Breast.g', 'Female genital system.g', 'Genital systems.g']
NERVES = ['Pelvic autonomic nerves.g', 'Peripheral nervous system.g']
LM = {}                                         # landmarks of the modelled parts, for the skin of the vulva (perineum.py)

#  name: (system, tissue, parents, VH parts per side or None, triangle budget, description)
SCANNED = {
    'Hip bone': ('skeletal', 'bone', ['Bones of pelvic girdle.g', 'Bones of lower limb.g'], {'l': ['VH_F_ilium_compact_bone_L', 'VH_F_ischium_compact_bone_L', 'VH_F_pubis_compact_bone_L'], 'r': ['VH_F_ilium_compact_bone_R', 'VH_F_ischium_compact_bone_R', 'VH_F_pubis_compact_bone_R']}, 14000,
                 'The hip bone (ilium, ischium and pubis fused). In the female the pelvis is wider and shallower than in the male: a rounder, larger inlet, a subpubic angle of more than 80 degrees, and ilia that flare less steeply.'),
    'Sacrum': ('skeletal', 'bone', ['Vertebral column.g'], {None: ['VH_F_sacrum']}, 12000, 'Five fused vertebrae at the base of the spine, wedged between the hip bones. In the female it is shorter, wider and less curved than in the male.'),
    'Coccyx': ('skeletal', 'bone', ['Vertebral column.g'], {None: ['VH_F_coccyx']}, 3000, 'The tailbone: a few small fused vertebrae below the sacrum.'),
    'Urinary bladder': ('urinary', 'organ', ['Urinary system.g'], {None: ['VH_F_fundus_of_urinary_bladder_dome', 'VH_F_fundus_of_urinary_bladder_base', 'VH_F_trigone_of_urinary_bladder', 'VH_F_urinary_bladder_neck_smooth_muscle']}, 8000,
                        'Stores urine; its wall is the detrusor muscle. In the female pelvis it lies in front of the vagina and below the uterus, which rests on it.'),
    'Rectum': ('digestive', 'mucosa', ['Large intestine.g', 'Digestive canal.g', 'Digestive system.g'], {None: ['VH_F_rectum']}, 6000, 'The last part of the large intestine, in front of the sacrum. In the female the vagina and uterus lie in front of it; the recto-uterine pouch between them is the lowest point of the abdominal cavity.'),
    'Uterus': ('reproductive', 'organ', ['Uterus.g'] + INT, {None: ['VH_F_body_of_uterus', 'VH_F_fundus_of_uterus', 'VH_F_cornua', 'VH_F_lower_uterine_segment']}, 9000,
               'The womb: a hollow, pear-shaped organ of smooth muscle (the myometrium) between the bladder and the rectum. A fertilized egg implants in its lining and the fetus develops here; in labour, oxytocin makes its muscle contract.'),
    'Cervix of uterus': ('reproductive', 'organ', ['Uterus.g'] + INT, {None: ['VH_F_cervix', 'VH_F_cervicovaginal_junction']}, 5000, 'The narrow lower neck of the uterus, opening into the vagina. Its mucus changes through the cycle, and it widens (dilates) in labour.'),
    'Vagina': ('reproductive', 'mucosa', INT, {None: ['VH_F_vagina']}, 6000, 'The muscular canal from the cervix to the outside: it receives sperm and is the birth canal. Its acidity is the reason semen is alkaline.'),
    'Ovary': ('reproductive', 'gland', INT, {'l': ['VH_F_left_ovary'], 'r': ['VH_F_right_ovary']}, 2000,
              'The female gonad. It holds the follicles in which eggs mature, and releases one at ovulation after the surge of LH; it makes oestrogen (the follicle, under FSH) and progesterone (the corpus luteum). Eggs are arrested in prophase I from before birth and in metaphase II from ovulation until fertilization.'),
    'Uterine tube': ('reproductive', 'organ', INT, {'l': ['VH_F_isthmus_of_fallopian_tube_L', 'VH_F_ampulla_of_uterine_tube_L', 'VH_F_uterine_tube_infundibulum_L'], 'r': ['VH_F_isthmus_of_fallopian_tube_R', 'VH_F_ampulla_of_uterine_tube_R', 'VH_F_uterine_tube_infundibulum_R']}, 5000,
                     'The fallopian tube (oviduct): carries the egg from the ovary to the uterus, moved by cilia and smooth muscle. Fertilization normally happens in its wide outer part, the ampulla.'),
    'Fimbriae of uterine tube': ('reproductive', 'mucosa', INT, {'l': ['VH_F_fibria_of_uterine_tube_L'], 'r': ['VH_F_fibria_of_uterine_tube_R']}, 3000,
                                 'The fringe of finger-like processes at the open end of the uterine tube. They sweep over the ovary at ovulation and draw the released egg into the tube: the tube is not joined to the ovary.'),
    'Broad ligament of uterus': ('reproductive', 'fascia', LIG, {None: ['VH_F_broad_ligament']}, 9000, 'A double sheet of peritoneum from the sides of the uterus to the walls of the pelvis. The uterine tubes run in its upper edge and the vessels and nerves of the uterus between its layers.'),
    'Round ligament of uterus': ('reproductive', 'ligament', LIG, {'l': ['VH_F_left_round_ligament_of_uterus'], 'r': ['VH_F_right_round_ligament_of_uterus']}, 2500, 'A cord from the uterus, just below the tube, through the inguinal canal to the labium majus. It holds the uterus tipped forward; it is the remnant of the gubernaculum.'),
    'Cardinal ligament': ('reproductive', 'ligament', LIG, {'l': ['VH_F_left_cardinal_ligament_of_uterus'], 'r': ['VH_F_right_cardinal_ligament_of_uterus']}, 2500, 'The transverse cervical ligament: thick connective tissue from the cervix to the side wall of the pelvis, the main support of the uterus. The uterine artery crosses over the ureter within it.'),
    'Uterosacral ligament': ('reproductive', 'ligament', LIG, {'l': ['VH_F_left_uterosacral_ligament'], 'r': ['VH_F_right_uterosacral_ligament']}, 2500, 'A band from the cervix back to the sacrum, on each side of the rectum: it holds the cervix back and up.'),
    'Ligament of ovary': ('reproductive', 'ligament', LIG, {'l': ['VH_F_ovarian_ligament_L'], 'r': ['VH_F_ovarian_ligament_R']}, 1500, 'A cord of fibrous tissue that ties the ovary to the side of the uterus, just below the uterine tube.'),
    'Suspensory ligament of ovary': ('reproductive', 'ligament', LIG, {'l': ['VH_F_suspensory_ligament_of_ovary_L'], 'r': ['VH_F_suspensory_ligament_of_ovary_R']}, 2500, 'A fold of peritoneum from the ovary up to the wall of the pelvis. It carries the ovarian artery, vein and nerves to the ovary.'),
    'Mesovarium': ('reproductive', 'fascia', LIG, {'l': ['VH_F_mesovarium_L'], 'r': ['VH_F_mesovarium_R']}, 1500, 'The short fold of the broad ligament that holds the ovary and brings its vessels to the hilum.'),
    'Uterine artery': ('cardiovascular', 'artery', ['Branches of internal iliac artery.g', 'Systemic arteries.g', 'Arterial system.g'], {'l': ['VH_F_left_uterine_artery'], 'r': ['VH_F_right_uterine_artery']}, 3000,
                       'A branch of the internal iliac artery. It runs in the base of the broad ligament, crosses over the ureter beside the cervix ("water under the bridge"), and climbs the side of the uterus to join the ovarian artery.'),
    'Uterine vein': ('cardiovascular', 'vein', ['Tributaries of internal iliac vein.g', 'Systemic veins.g', 'Venous system.g'], {'l': ['VH_F_left_uterine_vein'], 'r': ['VH_F_right_uterine_vein']}, 3000, 'Drains the plexus of veins beside the uterus into the internal iliac vein.'),
}
BREAST_PARTS = {
    'Mammary gland': ('gland', 'mammary_lobes', 80000, 'The milk-producing gland of the breast: fifteen to twenty lobes of glandular tissue, each drained by its own duct to the nipple, set in fat. Prolactin drives milk production and oxytocin its ejection; both rise with suckling.'),
    'Lactiferous ducts': ('mucosa', 'main_lactiferous_ducts+main_lactiferous_sinuses', 24000, 'The ducts that carry milk from the lobes to the nipple; each widens into a sinus just under the areola.'),
    'Suspensory ligaments of breast': ('ligament', 'suspensory_ligaments', 8000, "Cooper's ligaments: strands of connective tissue from the skin through the breast to the fascia over the chest muscle. They give the breast its shape."),
}
OWN_TEXT = {
    'Endometrium': ('The lining of the uterus. Oestrogen makes it thicken in the first half of the menstrual cycle and progesterone from the corpus luteum maintains it; if no embryo implants, progesterone falls and the lining is shed as menstruation. Drawn here as the inside of the scanned uterus: the scan does not separate it.', None),
    'Female urethra': ('The tube from the bladder to the outside. In the female it is short (about 4 cm) and carries urine only, opening in front of the vagina; its shortness is why urinary infections are commoner in women.', OWN),
    'Glans of clitoris': ('The visible tip of the clitoris, under its hood where the labia minora meet in front. It is densely supplied by the dorsal nerves of the clitoris; it develops from the same tissue as the glans of the penis.', OWN),
    'Body of clitoris': ('Two fused columns of erectile tissue (corpora cavernosa), about 2 to 3 cm long, hanging from the pubic symphysis by a suspensory ligament and bent back on itself to end in the glans.', OWN),
    'Crus of clitoris': ('The root of each corpus cavernosum, fixed along the inferior border of the ischiopubic ramus, under the ischiocavernosus. Most of the clitoris is internal: the two crura and the bulbs are several times the size of the glans. Drawn along this body\'s scanned ramus, 52 mm long, the pooled mean length of 21 studies (Longhurst et al. 2023); their pooled mean width, 8.7 mm, is used as its width at the root, tapering to 4 mm.', OWN),
    'Bulb of vestibule': ('A mass of erectile tissue on each side of the opening of the vagina, under the labia; it fills with blood in arousal. It corresponds to the bulb of the penis and corpus spongiosum. Its thin front end joins the body of the clitoris where it bends down to the glans; its back end touches the greater vestibular gland. Drawn 52 mm long and 10.3 mm wide, the pooled means of a review of 21 studies (Longhurst et al. 2023).', OWN),
    'Labium minus': ('One of the two thin, hairless folds of skin that border the vestibule, into which the urethra and vagina open. In front they split to form the hood and the frenulum of the clitoris. Their size varies widely between women (from base to free edge 7 to 50 mm; Lloyd et al. 2005); drawn here 15 mm, the free edges hanging in towards each other.', ' Modelled, not scanned: drawn in-house on the scanned pelvis.'),
    'Greater vestibular gland': ("Bartholin's gland: a pea-sized gland behind each bulb that secretes mucus into the vestibule; it corresponds to the bulbo-urethral gland of the male.", OWN),
    'Ovarian artery': ('Arises from the aorta below the renal artery, crosses the ureter, and reaches the ovary through the suspensory ligament; it joins the uterine artery along the tube. The ovary descended from here, taking its blood supply with it.', OWN),
    'Ovarian vein': ('Leaves the ovary through the suspensory ligament. The right one drains into the inferior vena cava, the left one into the left renal vein.', OWN),
    'Pelvic splanchnic nerves': ('Parasympathetic fibres from the sacral cord (S2 to S4) to the pelvic organs through the inferior hypogastric plexus: they contract the bladder wall, and bring about engorgement of the erectile tissue.', OWN),
    'Hypogastric nerve': ('Carries sympathetic fibres from the superior hypogastric plexus, in front of the sacral promontory, down to the inferior hypogastric plexus on each side.', OWN),
    'Inferior hypogastric plexus': ('The pelvic plexus: a flat network of autonomic nerves on each side of the rectum, cervix and bladder, where sympathetic (hypogastric) and parasympathetic (pelvic splanchnic) fibres meet.', OWN),
    'Uterovaginal plexus': ('The part of the pelvic plexus that runs in the base of the broad ligament to the cervix, uterus and upper vagina. Pain from the body of the uterus travels with sympathetic fibres to T10 to L1; from the cervix, with the pelvic splanchnic nerves to S2 to S4.', OWN),
    'Dorsal nerve of clitoris': ('The end branch of the pudendal nerve (S2 to S4): it runs forward along the ischiopubic ramus and supplies sensation to the clitoris.', OWN),
}


def tube(path, radius, sides=10, up=None, flat=None):
    """a tube along a path with a radius per point (flat: a second radius, across `up`), ends closed"""
    path = np.asarray(path, float); n = len(path); radius = np.broadcast_to(np.asarray(radius, float), (n,)); flat = radius if flat is None else np.broadcast_to(np.asarray(flat, float), (n,))
    v, f = [], []
    ref = np.array([0.0, 0.0, 1.0]) if up is None else np.asarray(up, float)
    for i in range(n):
        tan = path[min(i + 1, n - 1)] - path[max(i - 1, 0)]; tan /= max(np.linalg.norm(tan), 1e-12)
        a = ref - tan * (ref @ tan)
        if np.linalg.norm(a) < 1e-3: a = np.cross(tan, [1.0, 0, 0])
        a /= np.linalg.norm(a); b = np.cross(tan, a)
        for k in range(sides):
            ang = 2 * np.pi * k / sides
            v.append(path[i] + a * np.cos(ang) * radius[i] + b * np.sin(ang) * flat[i])
    for i in range(n - 1):
        for k in range(sides):
            p, q = i * sides + k, i * sides + (k + 1) % sides
            f += [[p, q, q + sides], [p, q + sides, p + sides]]
    s, e = len(v), len(v) + 1; v += [path[0], path[-1]]
    for k in range(sides):
        f += [[s, (k + 1) % sides, k], [e, (n - 1) * sides + k, (n - 1) * sides + (k + 1) % sides]]
    return np.array(v), np.array(f)


# The crus of the clitoris: 52.41 mm long and 8.71 mm wide (pooled means of 21 studies; Longhurst et al. 2023, Clin Anat,
# doi 10.1002/ca.24113, CC BY; abstract opened on Europe PMC). It follows the inferior border of the ischiopubic
# ramus, deep to the ischiocavernosus (Longhurst 2023, full text as quoted by the specialist panel; Moore, Clinically
# Oriented Anatomy, ch. 3). Its radius tapers from about half that width at the root to CRUS_TIP_R_DRAWN at its end.
CRUS_LEN = 0.0524
CRUS_ROOT_R = 0.00871 / 2
CRUS_TIP_R_DRAWN = 0.002
CRUS_GAP_DRAWN = 0.001            # its surface drawn this far off the bone (it is bound to the periosteum; the gap keeps the two apart on screen)
CRUS_SLANT_DRAWN = 0.6            # which side of the ramus it lies on: below, and this much towards the midline (the inferomedial border)
DN_ABOVE_DRAWN = 0.003            # the dorsal nerve of the clitoris drawn this far above the crus, on the medial face of the ramus
DN_OFF_BONE_DRAWN = 0.0015


def crus_course(hip, root, tuber, sign, sym, glans, report=print):
    """The crus of one side along the scanned ischiopubic ramus, and the dorsal nerve of the clitoris above it.
    hip: the hip bone's vertices; root: where the two crura meet the body of the clitoris; tuber: the ischial
    tuberosity; sym, glans: the lower border of the symphysis and the glans (both as finally placed).
    -> (crus control points, the crus's radius at its 33 path points, the dorsal nerve's control points)"""
    from scipy.spatial import cKDTree
    tb = cKDTree(hip)
    along = tuber - root; u = along / np.linalg.norm(along)
    d = np.array([-sign * CRUS_SLANT_DRAWN, -1.0, 0.0]); d /= np.linalg.norm(d)         # off the bone: down and towards the midline
    radius = lambda f: CRUS_ROOT_R + (CRUS_TIP_R_DRAWN - CRUS_ROOT_R) * np.clip(f, 0, 1)
    def border(t):                                                                         # the ramus's inferomedial border, in a slice across the chord
        c = root + along * t; rel = hip - c; ax = rel @ u
        sl = hip[(np.abs(ax) < 0.003) & (np.linalg.norm(rel - np.outer(ax, u), axis=1) < 0.03)]
        return sl[np.argmax(sl @ d)] if len(sl) else None
    ts = np.linspace(0.12, 1.0, 45); pts = [b for b in (border(t) for t in ts) if b is not None]
    pts = np.array(pts)
    pts = np.array([np.mean(pts[max(0, i - 2):i + 3], axis=0) for i in range(len(pts))])   # (a scanned surface is rough: smoothed over a few slices)
    # the crus's middle line: off the border by its radius and the gap, from the root, cut where it is CRUS_LEN long
    line = [root]; s = 0.0
    for p in pts:
        q = p + d * (radius(s / CRUS_LEN) + CRUS_GAP_DRAWN)
        s += np.linalg.norm(q - line[-1]); line.append(q)
    line = np.array(line); cum = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    cut = CRUS_LEN
    for _ in range(4):                                                                     # (the smooth curve through 5 points runs a little shorter than the polyline)
        ctrl = np.array([[np.interp(x, cum, line[:, k]) for k in range(3)] for x in np.linspace(0, min(cut, cum[-1]), 5)])
        path = spline(ctrl); got = np.linalg.norm(np.diff(path, axis=0), axis=1).sum()
        cut *= CRUS_LEN / got
    r = radius(np.linspace(0, 1, len(path)))
    gap = tb.query(path)[0] - r
    report('  crus %s: %.1f mm long along the ramus (published 52.4); its surface %.1f to %.1f mm off the bone over its back four fifths' % ('lr'[sign < 0], got * 1000, gap[len(gap) // 5:].min() * 1000, gap[len(gap) // 5:].max() * 1000))
    # the dorsal nerve: from the pudendal canal above the tuberosity, forwards along the medial face of the ramus above the crus
    def above(p, rr):
        y = p[1] + rr + DN_ABOVE_DRAWN
        q = hip[(np.abs(hip[:, 1] - y) < 0.002) & (np.linalg.norm((hip - p)[:, [0, 2]], axis=1) < 0.02)]
        x = (q[np.argmin(q[:, 0] * sign), 0] if len(q) else p[0]) - sign * DN_OFF_BONE_DRAWN
        return np.array([x, y, p[2]])
    dn = [tuber + np.array([-sign * 0.006, 0.022, -0.012]), above(path[-4], r[-4]), above(path[len(path) // 2], r[len(path) // 2]), sym + np.array([sign * 0.003, -0.004, 0.010]), glans + np.array([sign * 0.002, 0.004, 0])]
    return ctrl, r, np.array(dn)


# The bulb of the vestibule: 52.00 mm long and 10.33 mm wide (pooled means of 21 studies; Longhurst et al. 2023, Clin Anat,
# doi 10.1002/ca.24113, CC BY; abstract opened on Europe PMC, as for the crus). It lies along the side of the vestibule,
# deep to the labium minus: its thin front end joins the underside of the body of the clitoris where the body bends
# down to the glans (the pars intermedia; Moore, Clinically Oriented Anatomy, ch. 3; O'Connell et al. 2005, J Urol
# 174:1189, not opened), it runs back beside the urethra, is widest beside the vaginal opening, and its back end touches
# the greater vestibular gland. Its front end is set at that bend (as drawn for the body below), BULB_FRONT_SIDE_DRAWN to
# the side, and its back end is moved back until its middle line is BULB_LEN long, measured as the crus's is; the gland
# goes back with it. (On this body the glans lies 43 mm in front of the back of the vaginal opening, Longhurst's clitoris
# to vagina is 43.1 mm, so a bulb laid straight along the vestibule from just behind the glans, as before, was 37 mm.)
# Its width is its larger dimension across (out of the body), the other (side to side) BULB_FLAT_SHARE_DRAWN of it.
BULB_LEN = 0.0520
BULB_WIDTH = 0.01033
BULB_FRONT_SIDE_DRAWN = 0.005                 # its front end this far to the side of the midline (on the side of the body of the clitoris)
BULB_FLAT_SHARE_DRAWN = 0.68                  # side to side, as a share of the width (as drawn before: 8.4 of 12.4 mm)
BULB_GLAND_OVERLAP_DRAWN = 0.002              # the gland's middle this far behind the bulb's back end (they touch)


def bulb_course(bend, ure, v0, fwd, down, sign):
    """The bulb of the vestibule of one side and its greater vestibular gland, before the group is seated under the skin.
    bend: where the body of the clitoris bends down to the glans.
    -> (the bulb's control points, its radius (out of the body) and its flat radius (side to side) at its 25 path points,
    the gland's centre, how far behind the middle of the vaginal opening the bulb's back end lies)"""
    side = np.array([sign, 0.0, 0.0])
    shape = np.concatenate([np.linspace(0.002, 0.0055, 12), np.linspace(0.0055, 0.0062, 8), np.linspace(0.006, 0.003, 5)]) / 0.0062   # (the profile drawn before, widest beside the vaginal opening)
    def ctrl(back):
        return np.array([bend + side * BULB_FRONT_SIDE_DRAWN, ure + side * 0.010 - down * 0.007,
                         v0 + side * 0.014 - down * 0.006, v0 - fwd * back + side * 0.013 - down * 0.004])
    length = lambda b: np.linalg.norm(np.diff(spline(ctrl(b)), axis=0), axis=1).sum()
    lo, hi = -0.01, 0.04
    for _ in range(40):                                                                    # (bisection: it lengthens as the back end moves back)
        b = (lo + hi) / 2
        lo, hi = (b, hi) if length(b) < BULB_LEN else (lo, b)
    r = shape * BULB_WIDTH / 2
    return ctrl(b), r, r * BULB_FLAT_SHARE_DRAWN, v0 - fwd * (b + BULB_GLAND_OVERLAP_DRAWN) + side * 0.014 - down * 0.006, b


# the labia minora: from base to free edge 15 mm (drawn, inside the published range of 7 to 50 mm; Lloyd et al. 2005,
# BJOG 112:643), hanging 25 degrees in from straight out of the body, so that their free edges meet near the midline;
# 3.8 mm thick at most
LABIUM_MINUS_DRAWN = (0.015, np.radians(25), 0.0019)


def spline(points, per=8):
    P = np.asarray(points, float); P = np.concatenate([P[:1], P, P[-1:]]); out = []
    for i in range(1, len(P) - 2):
        for k in range(per):
            t = k / per
            out.append(0.5 * (2 * P[i] + (-P[i - 1] + P[i + 1]) * t + (2 * P[i - 1] - 5 * P[i] + 4 * P[i + 1] - P[i + 2]) * t * t + (-P[i - 1] + 3 * P[i] - 3 * P[i + 1] + P[i + 2]) * t ** 3))
    out.append(P[-2]); return np.array(out)


def blob(c, r, n=14):
    m = trimesh.creation.icosphere(subdivisions=2, radius=1.0)
    return m.vertices * np.asarray(r) + np.asarray(c), m.faces.copy()


def join(parts):
    vs, fs, at = [], [], 0
    for v, f in parts: vs.append(v); fs.append(f + at); at += len(v)
    return np.concatenate(vs), np.concatenate(fs)


def modelled(vh, aorta, skin, report=print):
    """The in-house parts, on the registered scan. vh: VHF (registered); aorta: (point where the gonadal arteries
    leave it, point on the vena cava, point on the left renal vein) in our space; skin: trimesh of the female skin."""
    out = []
    hip = {s: vh.get(['VH_F_ilium_compact_bone_' + S_, 'VH_F_ischium_compact_bone_' + S_, 'VH_F_pubis_compact_bone_' + S_])[0] for s, S_ in (('l', 'L'), ('r', 'R'))}
    both = np.concatenate([hip['l'], hip['r']])
    mid = both[np.abs(both[:, 0]) < np.abs(both[:, 0]).min() + 0.012]
    sym = mid[mid[:, 1] < np.percentile(mid[:, 1], 15)].mean(0); sym[0] = 0                       # lower border of the pubic symphysis
    tuber = {s: hip[s][hip[s][:, 1] < np.percentile(hip[s][:, 1], 1.5)].mean(0) for s in 'lr'}     # ischial tuberosities
    vag, _ = vh.get(['VH_F_vagina']); v0 = vag[vag[:, 1] < np.percentile(vag[:, 1], 4)].mean(0); v0[0] = 0   # the opening of the vagina
    neck = vh.get(['VH_F_urinary_bladder_neck_smooth_muscle'])[0]; neck = neck[neck[:, 1] < np.percentile(neck[:, 1], 20)].mean(0)
    glans = sym + np.array([0, -0.021, 0.011])
    fwd = glans - v0; fwd /= np.linalg.norm(fwd)                                                   # along the vestibule, back to front
    down = np.cross(fwd, [1.0, 0, 0]); down = down if down[1] < 0 else -down                       # out of the body
    ure = v0 + fwd * 0.013 + down * 0.001                                                          # the opening of the urethra
    report('  perineum: symphysis to vaginal opening %.0f mm, ischial tuberosities %.0f mm apart, glans %.0f mm in front of the urethral opening' % (np.linalg.norm(sym - v0) * 1000, np.linalg.norm(tuber['l'] - tuber['r']) * 1000, np.linalg.norm(glans - ure) * 1000))
    ext = []
    ext.append(('female-urethra', 'Female urethra', None, 'urinary', 'mucosa', ['Urinary system.g'], tube(spline([neck, (neck + ure) / 2 + np.array([0, 0, 0.002]), ure]), 0.003)))
    root = sym + np.array([0, -0.011, -0.004])                                                     # where the two crura meet under the symphysis
    ext.append(('glans-of-clitoris', 'Glans of clitoris', None, 'reproductive', 'organ', ['Clitoris.g'] + EXT, blob(glans, [0.0034, 0.0036, 0.0042])))
    bend = sym + np.array([0, -0.012, 0.013])                                                    # where the body bends down to the glans
    ext.append(('body-of-clitoris', 'Body of clitoris', None, 'reproductive', 'organ', ['Clitoris.g'] + EXT, tube(spline([root, sym + np.array([0, -0.006, 0.008]), bend, glans + np.array([0, 0.003, -0.001])]), [0.0042] * 17 + [0.0036] * 8)))
    for s, sign in (('l', 1), ('r', -1)):
        side = np.array([sign, 0.0, 0.0])
        bulb, br, bf, gland_c, _ = bulb_course(bend, ure, v0, fwd, down, sign)
        ext.append((f'bulb-of-vestibule-{s}', 'Bulb of vestibule', s, 'reproductive', 'organ', EXT, tube(spline(bulb), br, 12, up=down, flat=bf)))
        ext.append((f'greater-vestibular-gland-{s}', 'Greater vestibular gland', s, 'reproductive', 'gland', EXT, blob(gland_c, [0.004, 0.003, 0.0045])))
        # the labium minus: a thin fold from its base on the floor of the vestibule (Hart's line), its free edge hanging
        # out of the body and in towards the midline, as far as LABIUM_MINUS_DRAWN
        base = spline([glans + side * 0.003 + down * 0.001, ure + side * 0.0085 + down * 0.0025, v0 + side * 0.009 + down * 0.0025, v0 - fwd * 0.010 + side * 0.006 + down * 0.002])
        hang = down * np.cos(LABIUM_MINUS_DRAWN[1]) - side * np.sin(LABIUM_MINUS_DRAWN[1])
        r_ = np.concatenate([np.linspace(0.25, 1, 10), np.ones(9), np.linspace(1, 0.25, 6)]) * LABIUM_MINUS_DRAWN[0] / 2
        ext.append((f'labium-minus-{s}', 'Labium minus', s, 'reproductive', 'mucosa', EXT, tube(base + hang * (r_ - 0.001)[:, None], r_, 14, up=hang, flat=LABIUM_MINUS_DRAWN[2])))
    # what shows at the surface must not stand outside the skin we have: the whole group is seated as one
    allv = np.concatenate([e[6][0] for e in ext if e[3] == 'reproductive' and not e[0].startswith('labium-minus')])   # (the labia minora hang out of the cleft)
    _, dist, _ = trimesh.proximity.closest_point(skin, allv)
    outside = ~skin.contains(allv)
    lift = float(np.clip((dist * outside).max() + 0.0015, 0, 0.02)) if outside.any() else 0.0
    report('  external genitalia: %.0f%% of the modelled surface stood outside the skin by up to %.1f mm; the group is set %.1f mm deeper' % (outside.mean() * 100, (dist * outside).max() * 1000, lift * 1000))
    for e in ext: out.append(e[:6] + ((e[6][0] - down * lift if e[3] == 'reproductive' else e[6][0], e[6][1]),))
    # the crura (and the dorsal nerves above them) run from the root, as set, along the scanned ischiopubic rami: they are
    # deep, on the bone, so they are not part of the group seated under the skin
    for s, sign in (('l', 1), ('r', -1)):
        ctrl, r, dn = crus_course(hip[s], root - down * lift, tuber[s], sign, sym - down * lift, glans - down * lift, report)
        crus = tube(spline(ctrl), r)
        inside = skin.contains(crus[0])
        report('  crus %s: %d of %d points outside the skin' % (s, (~inside).sum(), len(inside)))
        out.append((f'crus-of-clitoris-{s}', 'Crus of clitoris', s, 'reproductive', 'organ', ['Clitoris.g'] + EXT, crus))
        out.append((f'dorsal-nerve-of-clitoris-{s}', 'Dorsal nerve of clitoris', s, 'nervous', 'nerve', ['Pudendal nerve', 'Sacral plexus.g', 'Peripheral nervous system.g'], tube(spline(dn), 0.0009, 6)))
    LM.update(sym=sym, v0=v0 - down * lift, glans=glans - down * lift, ure=ure, fwd=fwd, down=down, lab_back=v0 - fwd * 0.010 - down * lift)
    # ---- the ovarian vessels, down the suspensory ligament the scan has
    origin, cava, renal = aorta
    sac = vh.get(['VH_F_sacrum'])[0]
    for s, sign, S_ in (('l', 1, 'L'), ('r', -1, 'R')):
        lig = vh.get([f'VH_F_suspensory_ligament_of_ovary_{S_}'])[0]; ovary = vh.get(['VH_F_left_ovary' if s == 'l' else 'VH_F_right_ovary'])[0].mean(0)
        c = lig.mean(0); _, _, vt = np.linalg.svd(lig - c, full_matrices=False); t = (lig - c) @ vt[0]
        cuts = np.percentile(t, [5, 25, 50, 75, 95]); line = np.array([lig[np.abs(t - q) < np.ptp(t) * 0.08].mean(0) for q in cuts])
        if np.linalg.norm(line[0] - ovary) > np.linalg.norm(line[-1] - ovary): line = line[::-1]            # from the ovary upwards
        brim = line[-1] + np.array([0, 0.03, 0.004])
        for kind, top, dx, r, tissue in (('artery', origin + np.array([sign * 0.007, 0, 0.004]), 0.0, 0.0011, 'artery'), ('vein', cava + np.array([0, -0.01, 0.006]) if s == 'r' else renal, 0.003, 0.0016, 'vein')):
            path = spline([ovary + (line[0] - ovary) * 0.5 + [dx, 0, 0], *(line + [dx, 0, 0]), brim + [dx, 0, 0], (brim + top) / 2 + np.array([sign * 0.012 + dx, 0, 0.006]), top])
            out.append((f'ovarian-{kind}-{s}', f'Ovarian {kind}', s, 'cardiovascular', tissue, ['Systemic arteries.g', 'Arterial system.g'] if kind == 'artery' else ['Systemic veins.g', 'Venous system.g'], tube(path, r, 8)))
        # ---- autonomic nerves: from the sacrum and the promontory to the plexus beside the cervix, and on to the organs
        card = vh.get([f'VH_F_{"left" if s == "l" else "right"}_cardinal_ligament_of_uterus'])[0]
        px = card.mean(0) + np.array([sign * 0.004, 0.006, -0.012])
        ys = np.percentile(sac[:, 1], [62, 45, 28])                                                 # about the second, third and fourth sacral openings
        roots = []
        for y in ys:
            band = sac[(np.abs(sac[:, 1] - y) < 0.006) & (np.abs(sac[:, 0] - sign * 0.021) < 0.007)]
            roots.append(band[np.argmax(band[:, 2])] + np.array([0, 0, 0.0015]))
        out.append((f'pelvic-splanchnic-nerves-{s}', 'Pelvic splanchnic nerves', s, 'nervous', 'nerve', NERVES, join([tube(spline([r_, (r_ + px) / 2 + np.array([sign * 0.004, -0.004, 0]), px]), 0.0008, 6) for r_ in roots])))
        prom = sac[sac[:, 1] > np.percentile(sac[:, 1], 92)]; prom = prom[np.argmax(prom[:, 2])] + np.array([0, 0.004, 0.004])
        out.append((f'hypogastric-nerve-{s}', 'Hypogastric nerve', s, 'nervous', 'nerve', NERVES, tube(spline([prom + [sign * 0.004, 0, 0], prom + np.array([sign * 0.018, -0.03, -0.012]), (prom + px) / 2 + np.array([sign * 0.02, -0.01, -0.012]), px]), 0.0011, 6)))
        rng = np.random.default_rng(3 if s == 'l' else 4)
        knots = px + rng.normal(0, 1, (9, 3)) * [0.002, 0.009, 0.011]
        net = [tube(np.array([knots[i], knots[j]]), 0.0006, 5) for i in range(9) for j in range(i + 1, 9) if np.linalg.norm(knots[i] - knots[j]) < 0.016] + [blob(k, 0.0011) for k in knots]
        out.append((f'inferior-hypogastric-plexus-{s}', 'Inferior hypogastric plexus', s, 'nervous', 'nerve', NERVES, join(net)))
        ut = vh.get(['VH_F_body_of_uterus', 'VH_F_cervix'])[0]; vg = vag
        def flank(mesh, q):                                                                         # the side of an organ, at a height
            y = np.percentile(mesh[:, 1], q); band = mesh[np.abs(mesh[:, 1] - y) < 0.005]
            return band[np.argmax(band[:, 0] * sign)] + np.array([sign * 0.0012, 0, 0])
        ends = [flank(ut, 20), flank(ut, 50), flank(ut, 80), flank(vg, 85), flank(vg, 55)]
        out.append((f'uterovaginal-plexus-{s}', 'Uterovaginal plexus', s, 'nervous', 'nerve', NERVES, join([tube(spline([px, (px + e_) / 2 + np.array([sign * 0.003, 0, 0.003]), e_]), 0.0007, 5) for e_ in ends])))
    return out
