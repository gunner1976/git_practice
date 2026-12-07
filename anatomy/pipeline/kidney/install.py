"""Put the built kidneys into the app's assets and bring the manifest up to date.

    python3 install.py <work dir>
    cd ../../web && node scripts/remove-organs.mjs urinary $(cat <work dir>/kidney_remove.txt) && node scripts/optimize.mjs kidney

The in-house kidneys (an estimate, made when the atlas's kidney mesh had to be left out for its licence) and the
atlas's renal pelvis give way to the scanned ones; the ureters move to the kidneys' file with their bent tops.
"""
import json, os, shutil, sys

S = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', '..', 'web', 'public', 'assets')
built = json.load(open(os.path.join(S, 'kidney_organs.json')))
path = os.path.join(ASSETS, 'manifest.json')
man = json.load(open(path))
sysm = man['systems']['urinary']
out = []                                                              # what leaves the atlas's file
for zid in [z for z, o in man['organs'].items() if o.get('source_material') == 'kidney' and z not in built['organs']]: del man['organs'][zid]   # of an earlier build
for zid, o in built['organs'].items():
    old = man['organs'].get(zid)
    if old:
        sysm['meshes'] -= 1; sysm['tris'] -= old['tris']
        if not old.get('file') and not old.get('inhouse'): out.append(zid)
    man['organs'][zid] = o; sysm['meshes'] += 1; sysm['tris'] += o['tris']
for zid, change in built['moved'].items():
    if not man['organs'][zid].get('file'): out.append(zid)
    man['organs'][zid].update(change)
mine = [o for o in man['organs'].values() if o['system'] == 'urinary']
sysm['meshes'], sysm['tris'] = len(mine), sum(o['tris'] for o in mine)      # (counted afresh: an earlier edit had left them one out)
man['files'] = sorted({o['file'] for o in man['organs'].values() if o.get('file')})
man['inhouse']['organs'] = sum(1 for o in man['organs'].values() if o.get('inhouse'))
shutil.copy(os.path.join(S, 'kidney.glb'), os.path.join(ASSETS, 'kidney.glb'))
open(path, 'w').write(json.dumps(man, indent=1))
open(os.path.join(S, 'kidney_remove.txt'), 'w').write(' '.join(out))
print(f'kidneys: {len(built["organs"])} structures in, {len(built["moved"])} ureters moved; to take out of urinary.opt.glb: {len(out)}; in-house organs left: {man["inhouse"]["organs"]}')
