#!/bin/sh
# Downloads for micro-tubules.glb.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/)
# Source: Human Organ Atlas (HiP-CT, ESRF), https://human-organ-atlas.esrf.fr, CC BY 4.0.
# Data set: "Zoom (VOI-01) at 2.02um of the testis of donor LADAF-2021-17, scanned at ESRF on beamline BM18."
#           (2.02um_VOI-01, sample LADAF-2021-17_testis-1), https://doi.org/10.15151/ESRF-DC-2222688418
# Public bucket, anonymous HTTPS, no login: N5, uint16, blosc/zstd, 128-voxel blocks, 4324 x 4324 x 18872 voxels of 2.02 um,
# with coarser levels s1 (4.04 um) to s4 (32.3 um). Only level s1 is read.
set -e
W="${1:-.}"; HERE="$(cd "$(dirname "$0")" && pwd)"
B=https://storage.googleapis.com/ucl-hip-ct-35a68e99feaae8932b1d44da0358940b
DS=LADAF-2021-17/testis-1/2.02um_VOI-01_bm18
OUT="$W/dl/n5/$DS"
get() { mkdir -p "$(dirname "$2")"; [ -s "$2" ] || curl -sS --fail --retry 3 -o "$2" "$1"; }

# the licence and the record of the data set: the DOI's own record (DataCite: rights, title, creators), and the atlas's
# site, whose JavaScript bundle holds the help page (licence, how to cite) and the records (donor, beamline, preparation)
get https://api.datacite.org/dois/10.15151/ESRF-DC-2222688418 "$W/dl/site/datacite.json"
get https://human-organ-atlas.esrf.fr/ "$W/dl/site/index.html"
JS=$(grep -o '/assets/index-[A-Za-z0-9_-]*\.js' "$W/dl/site/index.html" | head -1)       # the bundle's name changes with each release of the site (index-Djppyrvt.js when this was read)
get "https://human-organ-atlas.esrf.fr$JS" "$W/dl/site/index.js"
get https://api.crossref.org/works/10.1126/sciadv.adz2240 "$W/dl/site/crossref_hoa.json"   # the atlas paper the site asks to be cited
python3 -I "$HERE/site_meta.py" "$W/dl/site/index.js" "$W/dl/site/datasets.json" testis > "$W/dl/site/testis_datasets.txt"

# the papers whose figures the scene quotes (open access, full text through Europe PMC), and the OpenStax page
E=https://www.ebi.ac.uk/europepmc/webservices/rest
ref() { get "$1" "$2" || echo "could not fetch $1 (a reference text only; the build does not read it)"; }
ref $E/PMC8648561/fullTextXML "$W/dl/papers/walsh2021.xml"        # Walsh et al. 2021, Nature Methods: the method, its preparation and its resolution
ref $E/PMC293421/fullTextXML  "$W/dl/papers/holstein2003.xml"     # Holstein, Schulze, Davidoff 2003: tubule 180 um, epithelium 80 um, wall 8 um, about 370 lobules
ref $E/PMC3412839/fullTextXML "$W/dl/papers/lim2012.xml"          # Lim et al. 2012, PLoS One: about 500 tubules of 70-80 cm, 120-300 um; 250 lobules of 1-4 tubules
ref $E/PMC7339753/fullTextXML "$W/dl/papers/nistal2008.xml"       # Nistal and Paniagua, Non-neoplastic diseases of the testis: 250 lobules, 30-80 cm, about 540 m, 80 % of the volume
ref $E/PMC3780703/fullTextXML "$W/dl/papers/condorelli2013.xml"   # Condorelli et al. 2013: testis volume 18.6 +/- 4.8 cm3
curl -sS --fail --retry 3 -A "Mozilla/5.0" -o "$W/dl/papers/openstax_27_1.html" https://openstax.org/books/anatomy-and-physiology-2e/pages/27-1-anatomy-and-physiology-of-the-testicular-reproductive-system || true

# the description of the pyramid
get $B/$DS/attributes.json "$OUT/attributes.json"
for s in 0 1 2 3 4; do get $B/$DS/s$s/attributes.json "$OUT/s$s/attributes.json"; done

# the cube that is used: level s1 (4.04 um), voxels x 760..1208, y 760..1208, z 3776..4224
# = blocks x 5..9, y 5..9, z 29..32 (100 blocks, 334 MB)
for i in 5 6 7 8 9; do for j in 5 6 7 8 9; do for k in 29 30 31 32; do get $B/$DS/s1/$i/$j/$k "$OUT/s1/$i/$j/$k"; done; done; done
