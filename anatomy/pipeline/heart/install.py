"""Put the built heart into the app's assets and bring the manifest up to date.

    python3 install.py <work dir>
    cd ../../web && node scripts/remove-organs.mjs cardiovascular $(cat <work dir>/heart_remove.txt) && node scripts/optimize.mjs heart

The atlas's own heart (chambers, valve leaflets, papillary muscles) gives way to the scanned one; the vessels that lie
on the heart move to the heart's file with their new positions. Both are then taken out of the atlas's vessel file by
remove-organs.mjs. The atlas meshes the fit needs stay in pipeline/data/atlas_heart.json.
"""
import json, os, shutil, sys

S = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', '..', 'web', 'public', 'assets')
built = json.load(open(os.path.join(S, 'heart_organs.json')))
path = os.path.join(ASSETS, 'manifest.json')
man = json.load(open(path))
sysm = man['systems']['cardiovascular']
out = []                                                              # what leaves the atlas's file
for zid in built['gone'] + list(built['organs']):
    o = man['organs'].get(zid)
    if o and not o.get('file'):                                       # still the atlas's: its mesh is in the atlas's file
        out.append(zid); sysm['meshes'] -= 1; sysm['tris'] -= o['tris']
        if zid in built['gone']: sysm.setdefault('excluded', []).append({'name': o['name'], 'reason': 'replaced by the scanned heart (pipeline/heart)'})
    if zid in built['gone']: man['organs'].pop(zid, None)
for zid, o in built['organs'].items():
    if zid in man['organs'] and man['organs'][zid].get('file'): sysm['meshes'] -= 1; sysm['tris'] -= man['organs'][zid]['tris']
    man['organs'][zid] = o; sysm['meshes'] += 1; sysm['tris'] += o['tris']
for zid, change in built['moved'].items():
    if not man['organs'][zid].get('file'): out.append(zid)
    man['organs'][zid].update(change)
# (the atlas pipeline calls the brain's ventricles heart muscle, by their name: they are spaces in the brain)
for o in man['organs'].values():
    if o['system'] == 'nervous' and o['tissue'] == 'heart': o['tissue'] = 'brain'; o.pop('tissues', None)
man['files'] = sorted({o['file'] for o in man['organs'].values() if o.get('file')})   # model files besides the systems' own
shutil.copy(os.path.join(S, 'heart.glb'), os.path.join(ASSETS, 'heart.glb'))
open(path, 'w').write(json.dumps(man, indent=1))
open(os.path.join(S, 'heart_remove.txt'), 'w').write(' '.join(out))
print(f'heart: {len(built["organs"])} structures in, {len(built["gone"])} atlas parts out, {len(built["moved"])} vessels moved; to take out of cardiovascular.opt.glb: {len(out)}')
