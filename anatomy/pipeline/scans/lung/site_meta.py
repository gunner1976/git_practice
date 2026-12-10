"""Pull the dataset records that the Human Organ Atlas site ships in its own JavaScript bundle (dl/site/index.js)
and print those of the lung. Usage: site_meta.py <index.js> [out.json]"""
import sys, re, json
s = open(sys.argv[1], encoding='utf-8').read()
recs = []
dec = json.JSONDecoder()
for m in re.finditer(r'\{"DOI_abstract"|\{"[A-Za-z_]+":"[^"]*","DOI_', s):
    pass
# records are JSON objects; find each object start by scanning back from "SamplePatient_number"
seen = set()
for m in re.finditer(r'"SamplePatient_number"', s):
    i = m.start()
    # walk back to the opening brace of this object
    depth = 0; j = i
    while j > 0:
        j -= 1
        c = s[j]
        if c == '}': depth += 1
        elif c == '{':
            if depth == 0: break
            depth -= 1
    if j in seen: continue
    seen.add(j)
    try:
        o, _ = dec.raw_decode(s[j:])
        recs.append(o)
    except Exception as e:
        # maybe inside a JS string literal with escapes
        pass
print(len(recs), 'records', file=sys.stderr)
if len(sys.argv) > 2: json.dump(recs, open(sys.argv[2], 'w'), indent=1)
for o in recs:
    if 'lung' in (o.get('SamplePatient_organ_name') or '').lower():
        print(o.get('SamplePatient_number'), '|', o.get('SamplePatient_organ_description'), '|', o.get('TOMOAcquisition_sample_pixel_size'), '|', o.get('name'), '|', o.get('instrumentName'), '|', o.get('doi'), '|', (o.get('SamplePatient_info') or '')[:150])
