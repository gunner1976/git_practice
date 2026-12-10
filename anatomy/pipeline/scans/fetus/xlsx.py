"""xlsx.py <file.xlsx>: print sheets of a workbook using only zipfile + xml (no openpyxl)."""
import sys, zipfile, re, xml.etree.ElementTree as ET
ns = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
def sheets(path):
    z = zipfile.ZipFile(path); ss = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', ns): ss.append(''.join(t.text or '' for t in si.iter('{%s}t' % ns['m'])))
    wb = ET.fromstring(z.read('xl/workbook.xml')); names = [s.get('name') for s in wb.find('m:sheets', ns)]
    out = {}
    for i, n in enumerate(names):
        root = ET.fromstring(z.read('xl/worksheets/sheet%d.xml' % (i + 1))); rows = []
        for r in root.iter('{%s}row' % ns['m']):
            row = {}
            for c in r.findall('m:c', ns):
                col = re.match(r'[A-Z]+', c.get('r')).group(0); v = c.find('m:v', ns)
                if v is None: continue
                row[col] = ss[int(v.text)] if c.get('t') == 's' else v.text
            rows.append(row)
        out[n] = rows
    return out
if __name__ == '__main__':
    for n, rows in sheets(sys.argv[1]).items():
        print('--', n, len(rows))
        for r in rows[:3] + rows[-1:]: print('    ', {k: (v[:9] if isinstance(v, str) else v) for k, v in list(r.items())[:14]})
