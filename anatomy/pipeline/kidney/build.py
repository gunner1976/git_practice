"""The kidneys of the Visible Human Male (HuBMAP Human Reference Atlas, 3D reference organs, CC BY 4.0), put where
this body's kidneys are: capsule, cortex, renal columns, pyramids and papillae, with the minor and major calyces and
the renal pelvis that drain them.

    python3 build.py <work dir>     work dir holds the reference organs (3d-vh-m-kidney-l/r.glb, 3d-vh-m-ureter-l/r.glb)
                                    writes <work>/kidney.glb, kidney_organs.json and pictures

Each kidney is placed rigidly, at nine tenths of its scanned size. The Visible Human's kidneys are 12.4 cm long, at
the top of the normal range; at full size they press several millimetres into this body's spleen, adrenal glands,
colon and duodenum, and at nine tenths (11.1 cm, an average kidney) markedly less. (A first version let the size
float, and shrank them by a quarter to match the in-house kidneys they replace, which were only an estimate.) The
placing: first by its long axis and the
direction of its hilum, then by bringing its surface onto the surface of the kidney it replaces, with the middle of
its collecting system held to the middle of the atlas's. Nothing is reshaped.
The atlas's ureter is bent, over its top few centimetres, to leave the scanned renal pelvis.
"""
import collections, json, os, sys
import numpy as np, trimesh
from scipy.spatial import cKDTree
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'skin')); sys.path.insert(0, os.path.join(HERE, '..', 'heart'))
from common import read_glb, merge, sample_surface, preview
from wrap import vertex_normals
from glbwrite import Writer
from fit import similarity

SCAN = ' From a scan: the kidney of the Visible Human Male (HuBMAP Human Reference Atlas, CC BY 4.0), placed in this body.'
SCALE = 0.9
unit = lambda v: v / max(np.linalg.norm(v), 1e-12)
src = lambda p: [p[0], -p[2], p[1]]


def parts_of(work, side):
    out = collections.OrderedDict()
    for file in (f'3d-vh-m-kidney-{side}.glb', f'3d-vh-m-ureter-{side}.glb'):
        _, prims = read_glb(os.path.join(work, file))
        for p in prims: out.setdefault(p['name'], []).append((p['v'], p['f']))
    return {n: merge(l) for n, l in out.items()}


def frame(body, hilum):
    """a kidney's own axes: its length (pointing up), and across it towards the hilum"""
    c = body.mean(0); _, _, vt = np.linalg.svd(body - c, full_matrices=False)
    long = vt[0] * np.sign(vt[0][1]); h = hilum - c; h = unit(h - long * (h @ long))
    return c, np.stack([long, h, np.cross(long, h)]), np.ptp((body - c) @ long)


def place(vh, side, target, pelvis, report=print):
    P = 'VH_M_' ; S = side.upper()
    cap = vh[f'VH_M_kidney_capsule_{S}']; drain = merge([m for n, m in vh.items() if 'calyx' in n or 'renal_pelvis' in n])
    cs, Fs, Ls = frame(sample_surface(*cap, 20000)[0], drain[0].mean(0))
    tp = sample_surface(*target, 20000)[0]
    ct, Ft, Lt = frame(tp, pelvis[0].mean(0))
    s = SCALE; R = Ft.T @ Fs; t = ct - s * cs @ R.T
    p0 = sample_surface(*cap, 6000, seed=2)[0]; tree = cKDTree(tp)
    for it in range(30):                                                # surface onto surface, the collecting system held to the atlas's
        p = s * p0 @ R.T + t
        d, i = tree.query(p); keep = d < np.percentile(d, 90)
        a = np.vstack([p0[keep], np.tile(drain[0].mean(0), (1, 1))]); b = np.vstack([tp[i[keep]], np.tile(pelvis[0].mean(0), (1, 1))])
        w = np.r_[np.ones(keep.sum()), keep.sum() * 0.25]
        _, R, _ = similarity(a, b, w); t = (b * w[:, None]).sum(0) / w.sum() - s * ((a * w[:, None]).sum(0) / w.sum()) @ R.T   # turned and shifted; the size is not fitted
    d = tree.query(s * p0 @ R.T + t)[0]
    report(f'{side}: {Ls * 1000:.0f} mm long as scanned, {Ls * s * 1000:.0f} mm as placed (the kidney it replaces: {Lt * 1000:.0f} mm); surface to the kidney it replaces {d.mean() * 1000:.1f} mm mean ({np.percentile(d, 95) * 1000:.1f} at the 95th percentile); collecting system {np.linalg.norm(s * drain[0].mean(0) @ R.T + t - pelvis[0].mean(0)) * 1000:.1f} mm from the atlas\'s')
    return {n: (s * v @ R.T + t, f) for n, (v, f) in vh.items()}, s


def bend_ureter(ureter, outlet, report=print, side=''):
    """the top of the atlas's ureter, brought to where the scanned renal pelvis lets out"""
    v, f = ureter
    top = v[v[:, 1] > v[:, 1].max() - 0.004].mean(0)
    w = np.clip((v[:, 1] - (v[:, 1].max() - 0.06)) / 0.06, 0, 1); w = w * w * (3 - 2 * w)
    report(f'{side}: ureter top moved {np.linalg.norm(outlet - top) * 1000:.1f} mm to the scanned renal pelvis')
    return v + (outlet - top) * w[:, None], f


def main(work):
    data = json.load(open(os.path.join(HERE, '..', 'data', 'atlas_kidney.json')))
    atlas = {k: (np.array(o['v'], float).reshape(-1, 3), np.array(o['t']).reshape(-1, 3)) for k, o in data.items()}
    old = json.load(open(os.path.join(HERE, '..', '..', 'web', 'public', 'assets', 'manifest.json')))['organs']
    K, U = ['Kidney', 'Urinary system.g'], ['Urinary system.g']
    E, moved, pics = [], {}, []
    for side in 'lr':
        S = side.upper()
        fitted, s = place(parts_of(work, side), side, atlas[f'kidney-{side}'], atlas[f'renal-pelvis-{side}'])
        g = lambda key: merge([m for n, m in fitted.items() if key in n])
        pelvis = g('renal_pelvis')
        # where the pelvis lets out: its lowest, most medial end
        pv = pelvis[0]; score = -pv[:, 1] - 0.5 * np.abs(pv[:, 0]); outlet = pv[score > np.percentile(score, 97)].mean(0)
        ur = bend_ureter(atlas[f'ureter-{side}'], outlet, side=side)
        moved[f'ureter-{side}'] = ur
        gap = cKDTree(fitted[f'VH_M_outer_cortex_of_kidney_{S}'][0]).query(sample_surface(*fitted[f'VH_M_kidney_capsule_{S}'], 4000)[0])[0]
        print(f'{side}: capsule to cortex {gap.mean() * 1000:.2f} mm mean; {sum(1 for n in fitted if "pyramid" in n)} pyramids, {sum(1 for n in fitted if "calyx" in n)} calyces')
        E += [
            (f'kidney-{side}', 'Kidney', U, 'kidney', None, fitted[f'VH_M_kidney_capsule_{S}'],
             ((old.get(f'kidney-{side}', {}).get('description') or '').split(' From a scan:')[0].split(' In-house model')[0].strip() + ' What is seen from outside is its fibrous capsule; take it away, or cut the kidney, to see the cortex, the pyramids of the medulla and the calyces.' + SCAN).strip()),
            (f'renal-cortex-{side}', 'Renal cortex', K, 'kidney', [0.56, 0.27, 0.2], fitted[f'VH_M_outer_cortex_of_kidney_{S}'],
             'The outer zone of the kidney, about a centimetre thick. It holds every renal corpuscle (the glomerulus and its capsule, where the blood is filtered) and the proximal and distal convoluted tubules, which is why it looks granular. It receives about nine tenths of the blood that flows through the kidney.' + SCAN),
            (f'renal-columns-{side}', 'Renal columns', K, 'kidney', [0.6, 0.31, 0.23], fitted[f'VH_M_renal_column_{S}'],
             'Cortex that runs inward between the pyramids. The interlobar arteries and veins travel in the columns on their way between the hilum and the cortex.' + SCAN),
            (f'renal-papillae-{side}', 'Renal papillae', K, 'medulla', [0.78, 0.52, 0.44], g('renal_papilla'),
             'The tip of each pyramid, where the collecting ducts open and the finished urine drips into a minor calyx. Nothing is added to or taken from the urine after this point.' + SCAN),
            (f'renal-sinus-{side}', 'Renal sinus', K, 'fascia', [0.86, 0.72, 0.36], fitted[f'VH_M_hilum_of_kidney_{S}'],
             'The hollow in the medial side of the kidney, entered at the hilum. It holds the renal pelvis and calyces, the branches of the renal artery and vein, nerves and lymph vessels, packed in fat.' + SCAN),
            (f'minor-calyces-{side}', 'Minor calyces', K, 'mucosa', None, g('minor_calyx'),
             'Cups that each fit over one or two papillae and catch the urine as it leaves the collecting ducts. Their walls have smooth muscle and squeeze the urine onward.' + SCAN),
            (f'major-calyces-{side}', 'Major calyces', K, 'mucosa', None, g('major_calyx'),
             'Two or three wider tubes, each formed where several minor calyces join. They empty into the renal pelvis.' + SCAN),
            (f'renal-pelvis-{side}', 'Renal pelvis', K, 'mucosa', None, pelvis,
             ((old.get(f'renal-pelvis-{side}', {}).get('description') or 'The funnel that gathers the urine from the major calyces and narrows into the ureter.').split(' From a scan:')[0].strip() + SCAN)),
        ]
        # the pyramids one by one: each is striped along its own axis, from its base to the papilla at its tip
        tips = [m[0].mean(0) for n, m in fitted.items() if 'renal_papilla' in n]
        for k, (n, m) in enumerate(sorted(((n, m) for n, m in fitted.items() if 'renal_pyramid' in n), key=lambda e: -e[1][0][:, 1].mean())):
            c = m[0].mean(0); tip = min(tips, key=lambda t: np.linalg.norm(t - c)); far = m[0][np.argmax(np.linalg.norm(m[0] - c, axis=1) * ((m[0] - c) @ unit(tip - c) > 0))]
            E.append((f'renal-pyramid-{side}-{k + 1}', 'Renal pyramid', K, 'medulla', None, m,
                      'One of the cones of the medulla of the kidney (there are eight to eighteen), its base on the cortex and its tip, the papilla, in a calyx. It is striped because it is made of straight tubes: the loops of Henle, the collecting ducts and the vasa recta. The fluid between those tubes is salty, more so towards the tip (up to about 1200 mOsm/L): that gradient, built by the loops of Henle, is what lets the collecting ducts draw water out and concentrate the urine.' + SCAN,
                      [round(float(x), 3) for x in unit(tip - c)]))
        pics += [(*fitted[f'VH_M_kidney_capsule_{S}'], (0.7, 0.35, 0.3)), (*ur, (0.9, 0.85, 0.5)), (*atlas[f'kidney-{side}'], (0.3, 0.5, 0.9))]
        pics += [(*atlas[k], (0.9, 0.2, 0.2)) for k in atlas if k.startswith(('left-renal', 'right-renal', 'intrarenal'))]
    w = Writer(); organs = {}
    for zid, name, parents, tissue, colour, (v, f), desc, *axis in E:
        v, f = np.asarray(v, float), np.asarray(f); side = zid.split('-')[2] if zid.startswith('renal-pyramid-') else zid[-1]
        w.node(zid, [(w.material('tissue_' + tissue), v, vertex_normals(v, f), None, f)])
        lo, hi = src(v.min(0)), src(v.max(0))
        organs[zid] = {'id': zid, 'name': name, 'source_name': name, 'side': side, 'role': 'organ', 'system': 'urinary', 'parents': parents, 'tissue': tissue, 'tissues': [tissue],
                       'source_material': 'kidney', 'optional': False, 'tris_source': int(len(f)), 'tris': int(len(f)), 'description': desc, 'file': 'kidney.glb', **({'color': colour} if colour else {}), **({'axis': axis[0]} if axis else {}),
                       'bbox': {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]}}
    changed = {}
    for zid, (v, f) in moved.items():
        w.node(zid, [(w.material('tissue_' + old[zid]['tissue']), v, vertex_normals(v, f), None, f)])
        lo, hi = src(v.min(0)), src(v.max(0))
        changed[zid] = {'file': 'kidney.glb', 'bbox': {'min': [round(min(lo[k], hi[k]), 4) for k in range(3)], 'max': [round(max(lo[k], hi[k]), 4) for k in range(3)]}}
    w.save(os.path.join(work, 'kidney.glb'))
    json.dump({'organs': organs, 'moved': changed}, open(os.path.join(work, 'kidney_organs.json'), 'w'))
    print(f'kidneys: {len(organs)} structures, {sum(o["tris"] for o in organs.values()):,} triangles; {len(changed)} ureters bent to them; {os.path.getsize(os.path.join(work, "kidney.glb")) / 1e6:.1f} MB')
    allv = np.vstack([m[0] for m in pics]); lo, hi = allv.min(0) - 0.01, allv.max(0) + 0.01
    preview(os.path.join(work, 'placed.png'), pics, views=('front', 'back', 'top'), box=(lo, hi), height=700)
    inner = [(*e[5], c) for e in E for key, c in (('cortex', (0.6, 0.35, 0.25)), ('pyramid', (0.5, 0.15, 0.15)), ('calyces', (0.95, 0.9, 0.6)), ('pelvis', (0.95, 0.85, 0.4)), ('papillae', (0.9, 0.6, 0.5))) if key in e[0]]
    zc = np.mean([e[5][0].mean(0)[2] for e in E if e[0].startswith('kidney-')])
    preview(os.path.join(work, 'cut.png'), inner + [(*m, (0.9, 0.85, 0.5)) for m in moved.values()], views=('front',), box=(lo, (hi[0], hi[1], zc)), height=800)


if __name__ == '__main__':
    main(sys.argv[1])
