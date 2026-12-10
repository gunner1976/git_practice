"""List a remote zip's central directory, or pull single members out of it, with HTTP Range requests, so that only the
mesh (not the gigabyte of section images and the Windows viewer) is downloaded.

usage: python3 -I remote_zip.py list <url>
       python3 -I remote_zip.py get <url> <member-suffix> <out-path>
"""
import io, os, ssl, sys, urllib.request, zipfile, shutil


class HttpFile(io.RawIOBase):
    def __init__(self, url):
        self.url = url
        self.ctx = ssl.create_default_context()
        self.pos = 0
        self.fetched = 0
        req = urllib.request.Request(url, headers={'Range': 'bytes=0-0', 'User-Agent': 'python-urllib'})
        with urllib.request.urlopen(req, context=self.ctx) as r:
            cr = r.headers.get('Content-Range')
            if r.status != 206 or not cr:
                raise IOError('server does not honour Range')
            self.size = int(cr.split('/')[1])

    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos

    def seek(self, off, whence=0):
        self.pos = off if whence == 0 else (self.pos + off if whence == 1 else self.size + off)
        return self.pos

    def read(self, n=-1):
        if n < 0:
            n = self.size - self.pos
        n = min(n, self.size - self.pos)
        if n <= 0:
            return b''
        req = urllib.request.Request(self.url, headers={'Range': 'bytes=%d-%d' % (self.pos, self.pos + n - 1),
                                                        'User-Agent': 'python-urllib'})
        with urllib.request.urlopen(req, context=self.ctx) as r:
            data = r.read()
        self.pos += len(data)
        self.fetched += len(data)
        return data

    def readinto(self, b):
        d = self.read(len(b))
        b[:len(d)] = d
        return len(d)


def main():
    mode, url = sys.argv[1], sys.argv[2]
    hf = HttpFile(url)
    z = zipfile.ZipFile(io.BufferedReader(hf, buffer_size=1 << 20))
    if mode == 'list':
        ext = {}
        for i in z.infolist():
            e = os.path.splitext(i.filename)[1].lower()
            a = ext.setdefault(e, [0, 0, 0]); a[0] += 1; a[1] += i.file_size; a[2] += i.compress_size
            if e not in ('.png', '.jpg', '.jpeg', '.tif', '.dll', '.pix', '.vrt', '.ttf', '') or 'img' not in i.filename and e in ('.png', '.jpg'):
                if 'RenderEngine' not in i.filename:
                    print('  %-70s %12d %12d' % (i.filename, i.file_size, i.compress_size))
        print('  by extension:', {k: tuple(v) for k, v in ext.items()})
        imgs = [i.filename for i in z.infolist() if '/img/' in i.filename and not i.filename.endswith('/')]
        print('  img files:', len(imgs), imgs[:2], imgs[-1:] )
    else:
        suffix, out = sys.argv[3], sys.argv[4]
        hits = [i for i in z.infolist() if i.filename.endswith(suffix)]
        if len(hits) != 1:
            raise SystemExit('expected one member ending with %s, got %r' % (suffix, [h.filename for h in hits]))
        os.makedirs(os.path.dirname(out), exist_ok=True)
        with z.open(hits[0]) as src, open(out, 'wb') as dst:
            shutil.copyfileobj(src, dst, 1 << 22)
        print('wrote', out, os.path.getsize(out), 'bytes; fetched', hf.fetched, 'bytes over HTTP')


main()
