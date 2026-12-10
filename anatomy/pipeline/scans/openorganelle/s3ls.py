"""List a prefix of the public janelia-cosem-datasets bucket (S3 REST, anonymous). Usage: s3ls.py <prefix> [--recursive]"""
import sys, re, urllib.request, urllib.parse
B = 'https://janelia-cosem-datasets.s3.amazonaws.com'
def ls(prefix, recursive=False):
    tok = None; prefixes = []; keys = []
    while True:
        q = {'list-type': '2', 'prefix': prefix}
        if not recursive: q['delimiter'] = '/'
        if tok: q['continuation-token'] = tok
        t = urllib.request.urlopen(B + '/?' + urllib.parse.urlencode(q), timeout=60).read().decode()
        prefixes += re.findall(r'<CommonPrefixes><Prefix>([^<]*)</Prefix>', t)
        keys += [(k, int(s)) for k, s in re.findall(r'<Key>([^<]*)</Key><LastModified>[^<]*</LastModified><ETag>[^<]*</ETag><Size>(\d+)', t)]
        m = re.search(r'<NextContinuationToken>([^<]*)<', t)
        if not m: break
        tok = m.group(1)
    return prefixes, keys
if __name__ == '__main__':
    p, k = ls(sys.argv[1], '--recursive' in sys.argv)
    for x in p: print('DIR', x)
    for x, s in k: print(s, x)
