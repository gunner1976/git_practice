"""Print what a saved NIH 3D entry page says: title, creator, licence badge, submission metadata (description,
attribution instructions, source fields) and the list of output files with their ids."""
import re, sys, json
for path in sys.argv[1:]:
    s = open(path, encoding='utf8', errors='replace').read()
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)</script>', s, flags=re.S)
    t = ''.join(json.loads('"' + c + '"') for c in chunks)
    print('=====', path)
    m = re.search(r'Licensing:<!-- --> </p><a target="_blank" href="([^"]+)"><img src="([^"]+)" alt="([^"]+)"', s)
    print('visible licence line: Licensing: [image alt="%s"] linking to %s' % (m.group(3), m.group(1)) if m else 'NO LICENCE LINE')
    m = re.search(r'Created by<!-- --> </h6><a[^>]*href="([^"]+)"><h6[^>]*>([^<]+)<', s); print('created by:', m.group(2), m.group(1))
    i = t.find('"metadata":{"pdbId"'); meta, _ = json.JSONDecoder().raw_decode(t[i + len('"metadata":'):])
    for k, v in meta.items():
        if v in (None, '', [], {}, False): print('  %s: (empty)' % k) if k in ('externalDerivativeSource', 'sourceRemix', 'accessionCode', 'buildInstructions') else None; continue
        print('  %s: %s' % (k, json.dumps(v, ensure_ascii=False)))
    for key in ['citationPubmedId', 'contributors', 'doi', 'version']:
        m = re.search('"%s":("(?:[^"\\\\]|\\\\.)*"|\\[[^\\]]*\\]|null|[^,}]*)' % key, t); print('  %s: %s' % (key, m.group(1) if m else None))
    seen = set()
    for m in re.finditer(r'\{[^{}]*"fileId":(\d+)[^{}]*\}', t):
        try: d = json.loads(m.group(0))
        except Exception: continue
        if d['fileId'] in seen: continue
        seen.add(d['fileId']); print('  file', {k: d[k] for k in d if k in ('fileId', 'fileName', 'name', 'fileSize', 'size', 'fileType', 'type', 'label')})
    if not seen:
        print('  file ids seen:', sorted(set(re.findall(r'output-files/(\d+)', t + s))))
        for m in list(re.finditer(r'\.glb', t))[:6]: print('   glb ctx:', t[max(0, m.start() - 300):m.end() + 100].replace('\n', ' '))
