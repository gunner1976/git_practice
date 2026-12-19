"""Put the built eyes into the app's assets and bring the manifest up to date.

    python3 install.py <work dir>
    cd ../../web && node scripts/remove-organs.mjs nervous $(cat <work dir>/eye_remove.txt) && node scripts/optimize.mjs eye
    (and, the first time the muscles move: node scripts/remove-organs.mjs muscular $(cat <work dir>/eye_remove_muscular.txt))

The atlas's coarse eyeball (sclera, cornea, retina, lens, iris, vitreous body, zonular fibres) gives way to the scanned
one. Three atlas meshes that only marked out regions of the old globe (the anterior chamber and the anterior and
posterior segments) are dropped: the scanned aqueous humour and vitreous body fill those spaces. The optic nerves
move to the eyes' file with their front ends brought up to the scanned optic discs, and so do the six muscles that move
each eye, laid on the scanned sclera.
"""
import json, os, shutil, sys

S = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', '..', 'web', 'public', 'assets')
built = json.load(open(os.path.join(S, 'eye_organs.json')))
path = os.path.join(ASSETS, 'manifest.json')
man = json.load(open(path))
out, out_m = [], []                                                   # what leaves the atlas's files (nervous, muscular)
for zid in [f'{k}-{s}' for k in ('anterior-chamber-of-eyeball', 'anterior-segment-of-eyeball', 'posterior-segment-of-eyeball') for s in 'lr']:
    if zid in man['organs']:
        if not man['organs'][zid].get('file'): out.append(zid)
        del man['organs'][zid]
for zid in [z for z, o in man['organs'].items() if o.get('source_material') == 'eye-scan' and z not in built['organs']]: del man['organs'][zid]   # of an earlier build
for zid, o in built['organs'].items():
    old = man['organs'].get(zid)
    if old and not old.get('file'): out.append(zid)
    man['organs'][zid] = o
for zid, change in built['moved'].items():
    if not man['organs'][zid].get('file'): (out_m if man['organs'][zid]['system'] == 'muscular' else out).append(zid)
    man['organs'][zid].update(change)
mine = [o for o in man['organs'].values() if o['system'] == 'nervous']
man['systems']['nervous']['meshes'], man['systems']['nervous']['tris'] = len(mine), sum(o['tris'] for o in mine)
man['files'] = sorted({o['file'] for o in man['organs'].values() if o.get('file')})
shutil.copy(os.path.join(S, 'eye.glb'), os.path.join(ASSETS, 'eye.glb'))
open(path, 'w').write(json.dumps(man, indent=1))
open(os.path.join(S, 'eye_remove.txt'), 'w').write(' '.join(out))
open(os.path.join(S, 'eye_remove_muscular.txt'), 'w').write(' '.join(out_m))
print(f'eyes: {len(built["organs"])} structures in, {len(built["moved"])} optic nerves and muscles moved; to take out of nervous.opt.glb: {len(out)}, of muscular.opt.glb: {len(out_m)}')
