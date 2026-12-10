#!/bin/sh
# Downloads for micro-crypts.glb.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/)
# Source: Human Organ Atlas (HiP-CT, ESRF), https://human-organ-atlas.esrf.fr, CC BY 4.0.
# Data set: "Zoom (VOI-07) at 1.444um of the colon of donor LADAF-2021-17, scanned at ESRF on beamline BM05."
#           (1.444um_VOI-07, sample LADAF-2021-17_colon), https://doi.org/10.15151/ESRF-DC-2222689464
# Public bucket, anonymous HTTPS, no login: N5, uint16, blosc/zstd, 128-voxel blocks, 3820 x 3820 x 4450 voxels of 1.444 um,
# with coarser levels s1 (2.888 um) to s4 (23.1 um). Only level s1 is read.
set -e
W="${1:-.}"; HERE="$(cd "$(dirname "$0")" && pwd)"
B=https://storage.googleapis.com/ucl-hip-ct-35a68e99feaae8932b1d44da0358940b
DS=LADAF-2021-17/colon/1.444um_VOI-07_bm05
OUT="$W/dl/n5/$DS"
get() { mkdir -p "$(dirname "$2")"; [ -s "$2" ] || curl -sS --fail --retry 3 -o "$2" "$1"; }

# the licence and the record of the data set: the DOI's own record (DataCite: rights, title, creators), and the atlas's
# site, whose JavaScript bundle holds the help page (licence, how to cite) and the records (donor, beamline, preparation)
get https://api.datacite.org/dois/10.15151/ESRF-DC-2222689464 "$W/dl/site/datacite_2222689464.json"
get https://human-organ-atlas.esrf.fr/ "$W/dl/site/index.html"
JS=$(grep -o '/assets/index-[A-Za-z0-9_-]*\.js' "$W/dl/site/index.html" | head -1)       # the bundle's name changes with each release of the site (index-Djppyrvt.js when this was read)
get "https://human-organ-atlas.esrf.fr$JS" "$W/dl/site/index.js"
get https://api.crossref.org/works/10.1126/sciadv.adz2240 "$W/dl/site/crossref_hoa.json"   # the atlas paper the site asks to be cited
python3 -I "$HERE/site_meta.py" "$W/dl/site/index.js" "$W/dl/site/datasets.json" colon > "$W/dl/site/colon_datasets.txt"

# the papers whose figures the scene quotes (open access); reference texts only, the build does not read them
ref() { mkdir -p "$(dirname "$2")"; [ -s "$2" ] || curl -sS --fail -L -A "Mozilla/5.0" -o "$2" "$1" || echo "could not fetch $1 (a reference text only)"; }
ref https://pmc.ncbi.nlm.nih.gov/articles/PMC6571163/ "$W/dl/papers/dutton2018.html"      # Dutton et al. 2018, Trends Biotechnol: Table 1, colon crypt depth 433 um, diameter 74 um; colon 150 cm long, 4-5 cm wide
ref https://www.ebi.ac.uk/europepmc/webservices/rest/PMC3149991/fullTextXML "$W/dl/papers/PMC3149991.xml"   # Nguyen et al. 2010, J Vis Exp: "The entire colon is 150 cm long ... and has about 10 million crypts"

# the description of the pyramid
get $B/$DS/attributes.json "$OUT/attributes.json"
for s in 0 1 2 3 4; do get $B/$DS/s$s/attributes.json "$OUT/s$s/attributes.json"; done

# the cube that is used: level s1 (2.888 um), voxels x 375..1366, y 436..1024, z 667..1692
# = blocks x 2..10, y 3..7, z 5..13 (405 blocks, 1.24 GB). build.py fetches any block that is missing itself.
for i in 2 3 4 5 6 7 8 9 10; do for j in 3 4 5 6 7; do for k in 5 6 7 8 9 10 11 12 13; do get $B/$DS/s1/$i/$j/$k "$OUT/s1/$i/$j/$k"; done; done; done
