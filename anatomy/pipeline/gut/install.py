"""Put the built gut parts into the app's assets and bring the manifest up to date.

    python3 install.py <work dir>
    cd ../../web && node scripts/remove-organs.mjs digestive $(cat <work dir>/gut_remove.txt) && node scripts/optimize.mjs gut

The atlas meshes that are cut in two (ascending colon, jejunum, bile duct, descending colon) or renamed (its "sigmoid
colon", which is the rectum) move to gut.glb with their new shapes; remove-organs.mjs takes them out of the atlas's file.
"""
import json, os, shutil, sys

S = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', '..', 'web', 'public', 'assets')
built = json.load(open(os.path.join(S, 'gut_organs.json')))
path = os.path.join(ASSETS, 'manifest.json')
man = json.load(open(path))
out = []
for zid in [z for z, o in man['organs'].items() if o.get('file') == 'gut.glb' and z not in built['organs'] and z not in built['moved']]: del man['organs'][zid]   # of an earlier build
for zid, o in built['organs'].items(): man['organs'][zid] = o
for zid, change in built['moved'].items():
    if not man['organs'][zid].get('file'): out.append(zid)
    man['organs'][zid].update(change)
mine = [o for o in man['organs'].values() if o['system'] == 'digestive']
man['systems']['digestive']['meshes'], man['systems']['digestive']['tris'] = len(mine), sum(o['tris'] for o in mine)
man['files'] = sorted({o['file'] for o in man['organs'].values() if o.get('file')})
shutil.copy(os.path.join(S, 'gut.glb'), os.path.join(ASSETS, 'gut.glb'))
open(path, 'w').write(json.dumps(man, indent=1))
open(os.path.join(S, 'gut_remove.txt'), 'w').write(' '.join(out))
print(f'gut: {len(built["organs"])} structures in, {len(built["moved"])} atlas meshes changed; to take out of digestive.opt.glb: {len(out)}')
