"""Put the built male parts into the app's assets and bring the manifest up to date.

    python3 install.py <work dir>
    cd ../../web && node scripts/remove-organs.mjs reproductive $(cat <work>/male_remove_reproductive.txt)
                 && node scripts/remove-organs.mjs cardiovascular $(cat <work>/male_remove_cardiovascular.txt)
                 && node scripts/set-positions.mjs integumentary <work>/skin.json && node scripts/set-positions.mjs urinary <work>/urinary.json
                 && node scripts/optimize.mjs male

The atlas's testes, epididymides, ductus deferentes and testicular vessels move to male.glb with their new shapes; the
scrotal skin keeps its place in the skin's file and only its points move (set-positions.mjs). Run set-positions.mjs on
the skin file as it came from the skin pipeline, once: it is written from the atlas's shape kept in
pipeline/data/atlas_male.json.
"""
import json, os, shutil, sys

S = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', '..', 'web', 'public', 'assets')
built = json.load(open(os.path.join(S, 'male_organs.json')))
path = os.path.join(ASSETS, 'manifest.json')
man = json.load(open(path))
out = {}
for zid in [z for z, o in man['organs'].items() if o.get('file') == 'male.glb' and z not in built['organs'] and z not in built['moved']]: del man['organs'][zid]   # of an earlier build
for zid, o in built['organs'].items(): man['organs'][zid] = o
for zid, change in built['moved'].items():
    o = man['organs'][zid]
    if not o.get('file'): out.setdefault(o['system'], []).append(zid)
    o.update(change)
if os.path.exists(os.path.join(S, 'male_positions.json')):                    # atlas meshes moved in place (set-positions.mjs): their boxes
    for zid, change in json.load(open(os.path.join(S, 'male_positions.json'))).items(): man['organs'][zid].update(change)
for name, sysm in man['systems'].items():
    mine = [o for o in man['organs'].values() if o['system'] == name]
    sysm['meshes'], sysm['tris'] = len(mine), sum(o['tris'] for o in mine)
man['files'] = sorted({o['file'] for o in man['organs'].values() if o.get('file')})
shutil.copy(os.path.join(S, 'male.glb'), os.path.join(ASSETS, 'male.glb'))
open(path, 'w').write(json.dumps(man, indent=1))
for system in ('reproductive', 'cardiovascular'): open(os.path.join(S, f'male_remove_{system}.txt'), 'w').write(' '.join(out.get(system, [])))
print(f'male: {len(built["organs"])} structures in, {len(built["moved"])} atlas meshes changed; to take out: ' + ', '.join(f'{k} {len(v)}' for k, v in out.items()))
