"""Build the skin: MakeHuman's body (CC0) fitted over the atlas, cut into the atlas's named regions.

    python3 build.py <work dir> [--refit]

The work dir holds the inputs that are not in the repository (see README: MakeHuman's data folder and the texture
and hair files from its asset mirror) and the intermediate results. Writes <work>/integumentary.glb (male) and
<work>/integumentary.f.glb (female), and <work>/skin_organs.json for the manifest.
"""
import json, os, re, sys, glob
import numpy as np, trimesh
from common import read_glb, MakeHuman, preview, merge
from pose import Atlas, pose
from wrap import wrap, signed_gap, vertex_normals
from glbwrite import Writer

S = sys.argv[1]
REFIT = '--refit' in sys.argv
HERE = os.path.dirname(os.path.abspath(__file__))
MH_DATA = os.path.join(S, 'makehuman-data') if os.path.isdir(os.path.join(S, 'makehuman-data')) else '/home/user/makehumancommunity/makehuman/makehuman/data'
MANIFEST = os.path.join(S, 'manifest.before.json')
THICK = 0.0028                                   # the atlas's skin: inner wall this far under the outer one
HAIRY = ('Hairs of head', 'Hairs of eyebrow', 'Pubic hairs', 'Eyelashes', 'Eyebrow')

doc, parts = read_glb(os.path.join(S, 'atlas_skin.glb'))
manifest = json.load(open(MANIFEST))
name_of = lambda zid: manifest['organs'][zid]['name']
outer = [p for p in parts if p['material'] == 'tissue_skin' and name_of(p['zid']) not in HAIRY]
crown = max(p['v'][:, 1].max() for p in outer)
zv, zf = merge([(p['v'], p['f']) for p in outer])
face_part = np.concatenate([np.full(len(p['f']), i) for i, p in enumerate(outer)])
part_zid = [p['zid'] for p in outer]
target = trimesh.Trimesh(zv, zf, process=False)
GENITAL = np.array([name_of(z) == 'Urogenital region' for z in part_zid])
banned = np.nonzero(GENITAL[face_part])[0]

mh = MakeHuman(MH_DATA)
atlas = Atlas(os.path.join(S, 'zrig.json'), MANIFEST)
polys = [mh.faces[i] for i in mh.body]
def triangulate(v, poly):
    """a quad is cut along its shorter diagonal"""
    if len(poly) == 3: return [(0, 1, 2)]
    a, b, c, d = (v[p[0]] for p in poly)
    return [(0, 1, 2), (0, 2, 3)] if np.linalg.norm(a - c) <= np.linalg.norm(b - d) else [(0, 1, 3), (1, 2, 3)]
tris = np.array([[q[0][0], q[1][0], q[2][0]] for q in polys] + [[q[0][0], q[2][0], q[3][0]] for q in polys if len(q) == 4])
edges = np.unique(np.sort(np.array([[q[k][0], q[(k + 1) % len(q)][0]] for q in polys for k in range(len(q))]), axis=1), axis=0)
body = np.unique(tris)

# ---- which vertices keep MakeHuman's own form
head_bones = [i for i, b in enumerate(mh.bone_names) if not re.match(r'(root|spine|pelvis|breast|clavicle|shoulder|upperarm|lowerarm|wrist|metacarpal|finger|upperleg|lowerleg|foot|toe|neck01|neck02)', b)]
on_head = mh.W[:, head_bones].sum(1)
def touched(pattern):
    hit = np.zeros(len(mh.rest), bool)
    for f in glob.glob(os.path.join(MH_DATA, 'targets', pattern)):
        for line in open(f):
            if line[0] != '#' and line.strip(): hit[int(line.split()[0])] = True
    return hit
ears = touched('ears/*.target')
cache = os.path.join(S, 'inside.npy')
if os.path.exists(cache) and not REFIT: inside = np.load(cache)
else:
    # inside the head (the mouth, the nostrils, the sockets of the eyes): a ray from the vertex along its normal
    # runs into the head's own surface within a few centimetres, or the vertex cannot be seen from outside at all
    rest_mesh = trimesh.Trimesh(mh.rest, tris, process=False); rn = vertex_normals(mh.rest, tris)
    hv = np.nonzero(on_head > 0.5)[0]; hv = hv[np.isin(hv, body)]
    hits, ray, _ = rest_mesh.ray.intersects_location(mh.rest[hv] + rn[hv] * 2e-4, rn[hv], multiple_hits=False)
    near = np.zeros(len(hv), bool); near[ray] = np.linalg.norm(hits - mh.rest[hv][ray], axis=1) < 0.035
    inside = np.zeros(len(mh.rest), bool); inside[hv[near]] = True
    rng = np.random.default_rng(1); dirs = rng.normal(size=(48, 3)); dirs /= np.linalg.norm(dirs, axis=1, keepdims=True)
    seen = np.zeros(len(hv), bool)
    for d in dirs:
        todo = np.nonzero(~seen & (rn[hv] @ d > 0.1))[0]
        if len(todo): seen[todo[~rest_mesh.ray.intersects_any(mh.rest[hv[todo]] + rn[hv[todo]] * 5e-4, np.tile(d, (len(todo), 1)))]] = True
    inside[hv[~seen]] = True
    np.save(cache, inside)
# The eyes, nose and mouth keep MakeHuman's own form too: lids that were drawn onto the atlas's face while the
# eyeballs behind them were not would no longer close over them.
features = ears | inside | touched('mouth/*.target') | touched('eyes/*.target')
# (the nose is fitted like the rest: the atlas's nasal cartilages have to stay inside it)
# The head moves almost as one piece: it takes the atlas's size and place and keeps MakeHuman's own face. (Fitted
# closely to the atlas's face, which is a coarser model, it sagged at the jaw and lost its symmetry.)
stiff = np.where(touched('nose/*.target') & ~features, 3.0, 1 + 600 * on_head + 1e4 * features)   # (the nose is fitted: the atlas's nasal cartilages have to stay inside it)

# ---- fit the male; the female is the fitted male plus what makes MakeHuman's female differ from its male
cache = os.path.join(S, 'fitted_male.npy')
male_rest = mh.shape('male')
posed_m, rot_m, _, _ = pose(mh, male_rest, atlas, crown)
if os.path.exists(cache) and not REFIT: fitted_m = np.load(cache)
else:
    fitted_m = wrap(posed_m, tris, edges, body, target, banned, stiff); np.save(cache, fitted_m)
# The eyes, nose, mouth and ears, and the helper geometry that the eyeballs, lashes and hair are tied to, are carried
# by the skin around them as one smooth field in space. (Left to the fit they follow their neighbours along the mesh,
# and what hangs from the lids, such as the socket behind them, is swung out through the lids.)
from scipy.spatial import cKDTree
is_body = np.zeros(len(mh.rest), bool); is_body[body] = True
anchors = np.nonzero(is_body & ~features)[0]
carried = np.nonzero(~is_body | features)[0]
dd, ii = cKDTree(posed_m[anchors]).query(posed_m[carried], k=96)
ww = np.exp(-(dd / 0.02) ** 2) + 1e-12; ww /= ww.sum(1, keepdims=True)   # over a couple of centimetres: an eyeball and its lids move as one
fitted_m[carried] = posed_m[carried] + ((fitted_m[anchors] - posed_m[anchors])[ii] * ww[:, :, None]).sum(1)
gap, face = signed_gap(fitted_m, tris, body, target)
free = np.isin(face, banned)
print('male: gap to the atlas skin, mm (outside +): 5%% %.1f, median %.1f, 95%% %.1f' % tuple(np.percentile(gap[~free] * 1000, [5, 50, 95])))

# ---- the female: MakeHuman's female flesh on the atlas's frame carried to female proportions (see female.py)
from female import FemaleFrame, STATURE, warp_field, sample
src = lambda p: [p[0], -p[2], p[1]]                     # the app's frame -> the manifest's
frame = FemaleFrame(atlas)
# her pelvis is a real one: the Visible Human Female's (vhf.py), set where the frame's pelvis is, and the legs hung from its sockets
from vhf import VHF
vh = VHF(S)
atlas_bones = {k: (np.array(b['v']).reshape(-1, 3), np.array(b['t']).reshape(-1, 3)) for k, b in json.load(open(os.path.join(S, 'hra', 'atlas_pelvis.json'))).items()}
hips = vh.register(atlas_bones, {s_: frame.j[f'hip-{s_}'] for s_ in 'lr'}, lambda p: frame.move(p, None), crown * STATURE)
frame.set_leg_roots(hips)
print('  hip joints: %.0f mm apart (the frame had guessed %.0f), %.0f mm above the floor; legs %.3f of the male\'s length' % ((hips['l'][0] - hips['r'][0]) * 1000, 2 * atlas.j['hip-l'][0] * 0.98 * 1000, hips['l'][1] * 1000, frame.scale[('leg', 'l')]))
bone_src, bone_dst = vh.fit_bones(atlas_bones, STATURE)
detail = (fitted_m - posed_m) * STATURE                 # what the atlas's skin adds to MakeHuman's male, kept on the female
male_on_frame = pose(mh, male_rest, frame, crown * STATURE)[0] + detail
fitted_f = pose(mh, mh.shape('female'), frame, crown * STATURE)[0] + detail
# The head keeps the form it has on the male, at the female's size: the skull, the teeth and the eyes under it are
# the atlas's, and a face of another shape would not sit on them.
keep = np.clip(on_head * 1.5, 0, 1)[:, None]
fitted_f = male_on_frame * keep + fitted_f * (1 - keep)
n_f = vertex_normals(male_on_frame, tris)
soft = fitted_f - male_on_frame
inward = np.minimum(np.einsum('ij,ij->i', soft, n_f), 0)
under = male_on_frame + inward[:, None] * n_f           # where the tissues under each point of the male skin go
print('female: %.0f%% of the skin is drawn in from the male frame (median %.1f mm, most %.1f mm); fuller by up to %.0f mm' % (
    (inward[body] < -0.0005).mean() * 100, -np.median(inward[body][inward[body] < -0.0005]) * 1000, -inward[body].min() * 1000, np.einsum('ij,ij->i', soft, n_f)[body].max() * 1000))
field = warp_field(np.concatenate([fitted_m[body], bone_src]), np.concatenate([under[body], bone_dst]))   # the skin, and the pelvic bones
err = np.linalg.norm(fitted_m[body] + sample(field, fitted_m[body]) - under[body], axis=1)
print('  the warp carries the male skin to its place under the female skin within %.1f mm (median), %.1f mm (99%%)' % (np.median(err) * 1000, np.percentile(err, 99) * 1000))
# The field is smooth, so it does not follow the skin into every hollow: where what it carries (the male skin, and
# so everything under it) would come out through the female skin, the female skin is moved out to cover it.
W = fitted_m + sample(field, fitted_m)
nF = vertex_normals(fitted_f, tris)
push = np.maximum(np.einsum('ij,ij->i', W - fitted_f, nF) + 0.0015, 0) * is_body * (1 - keep[:, 0])
for _ in range(4):                                       # ... and the patch moved out is blended into what is around it
    total = np.zeros(len(push)); count = np.zeros(len(push))
    np.add.at(total, edges[:, 0], push[edges[:, 1]]); np.add.at(total, edges[:, 1], push[edges[:, 0]]); np.add.at(count, edges[:, 0], 1); np.add.at(count, edges[:, 1], 1)
    push = np.maximum(push, 0.85 * total / np.maximum(count, 1))
corr = push[:, None] * nF
dd, ii = cKDTree(fitted_f[body]).query(fitted_f[~is_body], k=8)
ww = 1 / (dd ** 2 + 1e-8); ww /= ww.sum(1, keepdims=True)
corr[~is_body] = (corr[body][ii] * ww[:, :, None]).sum(1)   # the eyes, lashes and hair go with the skin they sit on
fitted_f = fitted_f + corr
print('  to keep what is under it covered, %.0f%% of the female skin is moved out by more than 1 mm (median %.1f mm, most %.1f mm)' % ((push[body] > 0.001).mean() * 100, np.median(push[body][push[body] > 0.001]) * 1000, push[body].max() * 1000))
# The mammary glands, for pipeline/build_inhouse.py: the mound of each breast (where the female skin stands a centimetre
# or more off the male frame, on the front of the chest), taken 5 mm under the skin.
on_breast = mh.W[:, mh.bone_names.index('breast.L')] + mh.W[:, mh.bone_names.index('breast.R')]
mound = (on_breast > 0.25) & is_body & (np.einsum('ij,ij->i', fitted_f - male_on_frame, n_f) > 0.006)
glands = {}
for side, sign in (('l', 1), ('r', -1)):
    pick = mound & (fitted_f[:, 0] * sign > 0.01)
    pts, axis = fitted_f[pick], nF[pick].mean(0); axis /= np.linalg.norm(axis)
    along = (pts - pts.mean(0)) @ axis
    base = pts.mean(0) + axis * (np.percentile(along, 10) - 0.004)           # the back of the gland, on the chest wall
    flat = (pts - base) - np.outer((pts - base) @ axis, axis)
    _, _, vt = np.linalg.svd(flat - flat.mean(0), full_matrices=False)
    base = base + flat.mean(0)
    glands[side] = {'base': base.round(5).tolist(), 'axis': axis.round(5).tolist(), 'u': vt[0].round(5).tolist(), 'v': vt[1].round(5).tolist(),
                    'ru': round(float(np.percentile(np.abs(flat @ vt[0]), 90)), 5), 'rv': round(float(np.percentile(np.abs(flat @ vt[1]), 90)), 5), 'h': round(float(along.max() - np.percentile(along, 10)), 5)}
    print('  mammary gland %s: %.0f x %.0f mm across, %.0f mm deep' % (side, glands[side]['ru'] * 2000, glands[side]['rv'] * 2000, glands[side]['h'] * 1000))
json.dump(glands, open(os.path.join(HERE, '..', 'data', 'mammary.json'), 'w'), separators=(',', ':'))
# ---- the female body's own parts (female_parts.py): the scan, registered, and what is modelled on it
import female_parts as FP
from vhf import simplify
skin_f = trimesh.Trimesh(fitted_f, tris, process=False)
entries = []                                              # (id, name, side, system, tissue, parents, (v, f), description)
for name, (system, tissue, parents, sides, budget, text) in FP.SCANNED.items():
    for side, names in sides.items():
        zid = name.lower().replace(' ', '-') + (f'-{side}' if side else '') + '-f'
        entries.append((zid, name, side, system, tissue, parents, vh.get(names, budget), text + FP.VH))
# the lining of the uterus: the scan does not separate it, so it is the scanned uterus drawn in towards its middle
uv, uf = vh.get(['VH_F_body_of_uterus', 'VH_F_fundus_of_uterus', 'VH_F_lower_uterine_segment'], 5000)
entries.append(('endometrium-f', 'Endometrium', None, 'reproductive', 'mucosa', ['Uterus.g'] + FP.INT, (uv.mean(0) + (uv - uv.mean(0)) * 0.55, uf), FP.OWN_TEXT['Endometrium'][0]))
man_before = json.load(open(MANIFEST))['organs']
def carried(zid, at):                                     # a point of an atlas organ's box (0..1 along each axis, app frame), where the female body has it
    b = man_before[zid]['bbox']; lo_, hi_ = np.array([b['min'][0], b['min'][2], -b['max'][1]]), np.array([b['max'][0], b['max'][2], -b['min'][1]])
    p = lo_ + (hi_ - lo_) * np.array(at); return p + sample(field, p[None])[0]
aorta = (carried('abdominal-aorta', (0.5, 0.72, 0.9)), carried('inferior-vena-cava-abdominal-part', (0.5, 0.6, 0.8)), carried('left-renal-vein', (0.6, 0.5, 0.5)))
for zid, name, side, system, tissue, parents, mesh in FP.modelled(vh, aorta, skin_f):
    text, note = FP.OWN_TEXT[name]; entries.append((zid, name, side, system, tissue, parents, mesh, text + (note or '')))
# the breast: the scanned gland, set under our own breast (its nipple at the summit of ours, its axis along ours, its size to fit)
for side, S_ in (('l', 'L'), ('r', 'R')):
    g = glands[side]; base, axis = np.array(g['base']), np.array(g['axis'])
    lobes = vh.raw([f'VH_F_mammary_lobes_{S_}'])[0]; nipple = vh.raw([f'VH_F_nipple_{S_}'])[0].mean(0)
    ax = nipple - lobes.mean(0); depth = np.linalg.norm(ax) * 2; ax /= np.linalg.norm(ax)
    flat = (lobes - nipple) - np.outer((lobes - nipple) @ ax, ax); width = np.percentile(np.linalg.norm(flat, axis=1), 90)
    k = 0.92 * min(g['ru'] / width, g['rv'] / width, g['h'] / depth * 1.6)
    v_ = np.cross(ax, axis); c_ = float(ax @ axis); K = np.array([[0, -v_[2], v_[1]], [v_[2], 0, -v_[0]], [-v_[1], v_[0], 0]]); Rb = np.eye(3) + K + K @ K / (1 + c_)
    summit = base + axis * (g['h'] - 0.006)
    for name, (tissue, part, budget, text) in FP.BREAST_PARTS.items():
        v0_, f0_ = simplify(*vh.raw([f'VH_F_{q}_{S_}' for q in part.split('+')]), budget)
        entries.append((name.lower().replace(' ', '-') + f'-{side}-f', name, side, 'reproductive', tissue, FP.BREAST, (((v0_ - nipple) * k) @ Rb.T + summit, f0_), text + FP.VH))
    print('  breast %s: the scanned gland at %.2f of its size' % (side, k))
# nothing of hers may stand outside her skin: where the real pelvis is wider than the body it is in, the skin goes out to cover it
bones_f = trimesh.Trimesh(*merge([e[6] for e in entries if e[1] in ('Hip bone', 'Sacrum', 'Coccyx')]), process=False)
near = np.nonzero(is_body & (fitted_f[:, 1] > bones_f.vertices[:, 1].min() - 0.03) & (fitted_f[:, 1] < bones_f.vertices[:, 1].max() + 0.03))[0]
cp, dist_, tri_ = trimesh.proximity.closest_point(bones_f, fitted_f[near])
nS = vertex_normals(fitted_f, tris)
clear = np.einsum('ij,ij->i', fitted_f[near] - cp, nS[near])                       # how far the skin stands off the bone, along the skin's own normal
need = np.where(dist_ < 0.03, np.maximum(0.007 - clear, 0), 0)
push2 = np.zeros(len(fitted_f)); push2[near] = need
for _ in range(4):
    total = np.zeros(len(push2)); count = np.zeros(len(push2))
    np.add.at(total, edges[:, 0], push2[edges[:, 1]]); np.add.at(total, edges[:, 1], push2[edges[:, 0]]); np.add.at(count, edges[:, 0], 1); np.add.at(count, edges[:, 1], 1)
    push2 = np.maximum(push2, 0.85 * total / np.maximum(count, 1))
fitted_f = fitted_f + push2[:, None] * nS
print('  skin over the real pelvis: %d vertices moved out, by up to %.0f mm' % ((push2 > 0.001).sum(), push2.max() * 1000))
# skin as thick as the atlas's, except where the form itself is thinner than that (eyelids, lips, nostrils, ears):
# there the inner wall would come out through the other side
hops = np.where(features | touched('nose/*.target'), 0, 99)
for k in range(1, 18):                               # rings of neighbours out from those features
    near = np.zeros(len(hops), bool); near[edges[hops[edges[:, 1]] == k - 1, 0]] = True; near[edges[hops[edges[:, 0]] == k - 1, 1]] = True
    hops[near & (hops == 99)] = k
# No inner wall on or next to them (an inner wall beside a fold comes out through the fold); it reaches its full
# depth a few rings farther out.
thick = np.where(hops <= 8, 0.0003, THICK * np.clip((hops - 8) / 8, 0.15, 1))

# ---- the perineum (perineum.py): the anus on both bodies, the vulva on the female, on a finer grid of the skin
import perineum as PR
_, _, f_ = trimesh.proximity.closest_point(target, np.array([fitted_m[[c[0] for c in p]].mean(0) for p in polys]))   # regions are those of the male fit: the same patch on both
region0 = [part_zid[i] for i in face_part[f_]]
urethra = next(e[6] for e in entries if e[0] == 'female-urethra')
topo_f, anal_f, per_f = PR.female(polys, fitted_f, mh.vt, region0, thick, vh, FP.LM, urethra)
entries.append(('anal-canal-f', 'Anal canal', None, 'digestive', 'mucosa', ['Large intestine.g', 'Digestive canal.g', 'Digestive system.g'], anal_f, PR.CANAL_F))
sph = [man_before[z]['bbox'] for z in ('external-anal-sphincter-l', 'external-anal-sphincter-r')]
lo_ = np.min([[b_['min'][0], b_['min'][2], -b_['max'][1]] for b_ in sph], 0); hi_ = np.max([[b_['max'][0], b_['max'][2], -b_['min'][1]] for b_ in sph], 0)
topo_m, anal_m = PR.male(polys, fitted_m, mh.vt, region0, thick, (lo_, hi_))
w_p = Writer(); v_, f_ = anal_m
w_p.node('anal-canal', [(w_p.material('tissue_mucosa'), v_, vertex_normals(v_, f_), None, f_)]); w_p.save(os.path.join(S, 'perineum.glb'))
a_, c_ = src(v_.min(0)), src(v_.max(0))
perineum_organs = {'anal-canal': {'id': 'anal-canal', 'name': 'Anal canal', 'source_name': 'Anal canal (in-house)', 'side': None, 'role': 'organ', 'system': 'digestive', 'parents': ['Large intestine.g', 'Digestive canal.g', 'Digestive system.g'],
                                  'tissue': 'mucosa', 'source_material': 'inhouse', 'optional': False, 'tris_source': int(len(f_)), 'tris': int(len(f_)), 'description': PR.CANAL_M, 'sex': 'm', 'file': 'perineum.glb',
                                  'bbox': {'min': [round(min(a_[k], c_[k]), 4) for k in range(3)], 'max': [round(max(a_[k], c_[k]), 4) for k in range(3)]}}}
json.dump(perineum_organs, open(os.path.join(S, 'perineum_organs.json'), 'w'))
w_f = Writer(); female_organs = {}
for zid, name, side, system, tissue, parents, (v_, f_), text in entries:
    v_, f_ = np.asarray(v_, float), np.asarray(f_)
    w_f.node(zid, [(w_f.material('tissue_' + tissue), v_, vertex_normals(v_, f_), None, f_)])
    a_, c_ = src(v_.min(0)), src(v_.max(0))
    female_organs[zid] = {'id': zid, 'name': name, 'source_name': f'{name} (female)', 'side': side, 'role': 'organ', 'system': system, 'parents': parents, 'tissue': tissue, 'tissues': [tissue],
                          'source_material': 'female', 'optional': False, 'tris_source': int(len(f_)), 'tris': int(len(f_)), 'description': text, 'sex': 'f', 'frame': 'f',
                          'bbox': {'min': [round(min(a_[k], c_[k]), 4) for k in range(3)], 'max': [round(max(a_[k], c_[k]), 4) for k in range(3)]}}
for zid in ('labium-minus-l', 'labium-minus-r'): female_organs[zid]['color'] = PR.VESTIBULE_COLOUR_DRAWN   # (the same lining as the vestibule)
w_f.save(os.path.join(S, 'female.glb'))
json.dump(female_organs, open(os.path.join(S, 'female_organs.json'), 'w'))
print('female parts: %d structures (%d scanned, %d modelled), %s triangles, %.1f MB' % (len(entries), sum(1 for e in entries if e[7].endswith(FP.VH)), sum(1 for e in entries if not e[7].endswith(FP.VH)), f'{sum(len(e[6][1]) for e in entries):,}', os.path.getsize(os.path.join(S, 'female.glb')) / 1e6))
lo, step, grid = field
q = np.round(grid / 5e-5).astype(np.int16)              # twentieths of a millimetre
open(os.path.join(S, 'female.warp.bin'), 'wb').write(q.transpose(2, 1, 0, 3).tobytes())   # x fastest, then y, then z
json.dump({'origin': lo.tolist(), 'step': step, 'dims': list(grid.shape[:3]), 'unit': 5e-5}, open(os.path.join(S, 'female.warp.json'), 'w'))


from proxy import load_obj, fit as fit_proxy
ASSETS = os.path.join(S, 'assets')
EXTRAS = [   # (organ ids by side, MakeHuman asset, texture, material, sexes)
    ({None: 'hairs-of-head'}, 'hair/short02/short02', 'hair/short02/short02_diffuse.png', 'tissue_hair', ('male',)),
    ({None: 'hairs-of-head'}, 'hair/long01/long01', 'hair/long01/long01_diffuse.png', 'tissue_hair', ('female',)),
    ({'r': 'hairs-of-eyebrow-r', 'l': 'hairs-of-eyebrow-l'}, 'eyebrows/eyebrow001/eyebrow001', 'eyebrows/eyebrow001/eyebrow001.png', 'tissue_hair.1', ('male', 'female')),
    ({'r': 'eyelashes-r', 'l': 'eyelashes-l'}, 'eyelashes/eyelashes01/eyelashes01', 'eyelashes/eyelashes01/eyelashes01.png', 'tissue_hair.2', ('male', 'female')),
    ({'r': 'eye-surface-r', 'l': 'eye-surface-l'}, os.path.join(MH_DATA, 'eyes/high-poly/high-poly'), os.path.join(MH_DATA, 'eyes/materials/brown_eye.png'), 'tissue_eye', ('male', 'female')),
]


def extras(w, v, sex):
    out = {}
    for ids, asset, texture, material, sexes in EXTRAS:
        if sex not in sexes: continue
        base = asset if os.path.isabs(asset) else os.path.join(ASSETS, asset)
        ov, ovt, faces = load_obj(base + '.obj')
        pv = fit_proxy(base + '.mhclo', v)
        t = np.array([[f[a], f[b], f[c]] for f in faces for a, b, c in ([(0, 1, 2), (0, 2, 3)] if len(f) == 4 else [(0, 1, 2)])])   # [tri, corner, (v, vt)]
        key, verts, uvs = {}, [], []
        def corner(c):
            k = (int(c[0]), int(c[1]))
            if k not in key: key[k] = len(verts); verts.append(pv[c[0]]); uvs.append([ovt[c[1]][0], 1 - ovt[c[1]][1]])
            return key[k]
        f = np.array([[corner(c) for c in tri] for tri in t]); verts, uvs = np.array(verts), np.array(uvs)
        n = vertex_normals(verts, f)
        eye = material == 'tissue_eye'            # (the eye's outer shell is the cornea: clear in the texture, so cut away)
        mat = w.material(material, w.image(texture if os.path.isabs(texture) else os.path.join(ASSETS, texture), material), alpha='MASK', double=not eye)
        for side, zid in ids.items():
            keep = f if side is None else f[(verts[f].mean(1)[:, 0] > 0) == (side == 'l')]
            used = np.unique(keep); remap = -np.ones(len(verts), int); remap[used] = np.arange(len(used))
            w.node(zid, [(mat, verts[used], n[used], uvs[used], remap[keep])])
            out[zid] = {'min': verts[used].min(0).tolist(), 'max': verts[used].max(0).tolist(), 'tris': int(len(keep))}
    return out


by_eye = touched('eyes/*.target')                       # (the lining of the eye sockets stays one-sided: seen from both sides it shows through the eyeball it cups)


def assemble(topo, sex, path):
    """cut the fitted surface into the atlas's regions, give each patch its inner wall and rim, write the file"""
    v, polys, vt, thick, region = topo.V, topo.polys, topo.VT, topo.thick, topo.region
    n = vertex_normals(v, topo.tris())
    w = Writer()
    tex = w.image(os.path.join(S, f'skin_{sex}.jpg'), f'skin_{sex}')
    m_out, m_in = w.material('tissue_skin', tex), w.material('tissue_skin_in')
    edge_owner = {}
    for pi, p in enumerate(polys):
        for k in range(len(p)): edge_owner.setdefault(tuple(sorted((p[k][0], p[(k + 1) % len(p)][0]))), []).append(pi)
    organs = {}
    m_muc = w.material('tissue_mucosa')
    for zid in sorted(set(region) | set(topo.extra)):
        mine = [pi for pi, r in enumerate(region) if r == zid]
        key, ov, on, ouv, of, oth = {}, [], [], [], [], []
        def corner(c):
            k = (c[0], c[1])
            if k not in key: key[k] = len(ov); ov.append(v[c[0]]); on.append(n[c[0]]); ouv.append([vt[c[1]][0], 1 - vt[c[1]][1]]); oth.append(thick[c[0]])
            return key[k]
        rim_v, rim_n, rim_f = [], [], []
        for pi in mine:
            p = polys[pi]; ids = [corner(c) for c in p]
            for a, b, c in triangulate(v, p): of.append([ids[a], ids[b], ids[c]])
            for k in range(len(p)):
                a, b = p[k][0], p[(k + 1) % len(p)][0]
                others = [q for q in edge_owner[tuple(sorted((a, b)))] if q != pi]
                if others and region[others[0]] == zid: continue
                pa, pb = v[a], v[b]; qa, qb = pa - n[a] * thick[a], pb - n[b] * thick[b]
                fn = np.cross(qa - pa, pb - pa); fn /= max(np.linalg.norm(fn), 1e-12)
                i0 = len(rim_v); rim_v += [pa, qa, pb, qb]; rim_n += [fn] * 4; rim_f += [[i0, i0 + 1, i0 + 2], [i0 + 2, i0 + 1, i0 + 3]]
        ov, on, ouv, of = np.array(ov).reshape(-1, 3), np.array(on).reshape(-1, 3), np.array(ouv).reshape(-1, 2), np.array(of, int).reshape(-1, 3)
        # (no inner wall behind the eyelids, lips, nostrils and ears: folded as they are, it would show through the fold)
        walled = of[(np.array(oth)[of] > 0.001).all(1)] if len(of) else of
        iv, inn, inf = ov - on * np.array(oth)[:, None], -on, walled[:, ::-1]
        if rim_v:
            inf = np.concatenate([inf, np.array(rim_f) + len(iv)]); iv = np.concatenate([iv, np.array(rim_v)]); inn = np.concatenate([inn, np.array(rim_n)])
        prims = [(m_out, ov, on, ouv, of), (m_in, iv, inn, None, inf)]
        if sex == 'male' and zid in manifest['organs'] and name_of(zid) == 'Urogenital region':
            # the atlas's own skin over the external genitalia, which MakeHuman's body does not model: it takes its
            # colour from one point of the photograph, low on the abdomen
            tone = ouv[np.argmax(ov[:, 1])] if len(ouv) else np.array([0.3, 0.5])
            for q in parts:
                if q['zid'] != zid: continue
                qn = q['n'] / np.maximum(np.linalg.norm(q['n'], axis=1, keepdims=True), 1e-12)
                prims.append((m_out, q['v'], qn, np.tile(tone, (len(q['v']), 1)), q['f']) if q['material'] == 'tissue_skin' else (m_in, q['v'], qn, None, q['f']))
        if topo.extra.get(zid):                           # the mucosa of an opening, or of the vestibule (perineum.py): one primitive
            f_ = np.concatenate([np.asarray(x).reshape(-1, 3) for x in topo.extra[zid]])
            used = np.unique(f_); remap = -np.ones(len(v), int); remap[used] = np.arange(len(used))
            mv = v[used]; prims.append((m_muc, mv, vertex_normals(mv, remap[f_]), None, remap[f_]))
        prims = [p_ for p_ in prims if len(p_[4])]
        w.node(zid, prims)
        allv = np.concatenate([p[1] for p in prims])
        organs[zid] = {'min': allv.min(0).tolist(), 'max': allv.max(0).tolist(), 'tris': int(sum(len(p[4]) for p in prims))}
    extra = extras(w, v, sex); organs.update(extra)
    w.save(path)
    print(f'{sex}: {len(organs)} regions, {sum(o["tris"] for o in organs.values()):,} triangles, {os.path.getsize(path) / 1e6:.1f} MB -> {path}')
    return organs


from PIL import Image
for sex in ('male', 'female'):
    src = os.path.join(S, 'assets', 'skins', f'young_lightskinned_{sex}_diffuse.png')
    Image.open(src).convert('RGB').save(os.path.join(S, f'skin_{sex}.jpg'), quality=90)
organs_m = assemble(topo_m, 'male', os.path.join(S, 'integumentary.glb'))
organs_f = assemble(topo_f, 'female', os.path.join(S, 'integumentary.f.glb'))
lost = sorted({name_of(p['zid']) for p in outer} - {name_of(z) for z in organs_m if z in manifest['organs']})
print('atlas regions too small to get a patch of their own:', len(lost), lost)
# entries for the manifest: the hair keeps the atlas's own entries, the eyes are new
before = json.load(open(MANIFEST))['organs']
src = lambda p: [p[0], -p[2], p[1]]
extra = {}
for zid in organs_m:
    if zid in before and before[zid]['name'] in HAIRY: extra[zid] = dict(before[zid], tissue='hair', tissues=['hair'])
    elif zid.startswith('eye-surface'):
        side = zid[-1]
        extra[zid] = {'id': zid, 'name': 'Eye', 'source_name': 'MakeHuman eyes', 'side': side, 'role': 'organ', 'system': 'integumentary', 'parents': ['Regions of head.g'], 'tissue': 'eye', 'source_material': 'eye', 'optional': False, 'tris_source': organs_m[zid]['tris'],
                      'description': 'The eye as it shows between the eyelids. Its parts (cornea, iris, lens, retina) are in the Nerves layer.'}
for zid, (name, side, tissue, parents, sex, text) in PR.PARTS.items():         # the parts of the perineum (perineum.py)
    extra[zid] = {'id': zid, 'name': name, 'source_name': f'{name} (in-house)', 'side': side, 'role': 'organ', 'system': 'integumentary', 'parents': parents, 'tissue': tissue, 'source_material': 'inhouse', 'optional': False,
                  'tris_source': (organs_m.get(zid) or organs_f[zid])['tris'], 'description': text + PR.OWN_SKIN + (PR.MRI_NOTE if sex == 'f' else ''), **({'sex': sex} if sex else {}), **({'color': PR.VESTIBULE_COLOUR_DRAWN} if tissue == 'mucosa' else {})}
for zid, o in extra.items():
    b = organs_m.get(zid) or organs_f[zid]; a, c = src(b['min']), src(b['max'])
    o['bbox'] = {'min': [round(min(a[k], c[k]), 4) for k in range(3)], 'max': [round(max(a[k], c[k]), 4) for k in range(3)]}; o['tris'] = b['tris']
json.dump({'male': organs_m, 'female': organs_f, 'lost': lost, 'extra': extra}, open(os.path.join(S, 'skin_organs.json'), 'w'))
np.save(os.path.join(S, 'fitted_female.npy'), fitted_f)
if '--preview' in sys.argv:
    preview(os.path.join(S, 'fit_female.png'), [(fitted_f, tris, (0.9, 0.62, 0.5))], views=('front', 'side', 'back'), height=1100)
