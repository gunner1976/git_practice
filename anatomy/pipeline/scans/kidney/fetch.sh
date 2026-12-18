#!/bin/sh
# Downloads for micro-cortexkidney.glb.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/)
# Source: Human Organ Atlas (HiP-CT, ESRF), https://human-organ-atlas.esrf.fr, CC BY 4.0 (stated on the atlas's site).
# Data set: "Zoom at 1.29um in the left kidney from the body donor LADAF-2020-27" (1.29um_central-column, sample
#           LADAF-2020-27_kidney-left), https://doi.org/10.15151/ESRF-DC-572174012
# Public bucket, anonymous HTTPS, no login: N5, uint16, blosc/zstd, 128-voxel blocks, 3847 x 3847 x 11010 voxels of 1.29 um,
# with coarser levels s1 (2.58 um) to s4 (20.6 um). Levels s1 and s2 are read.
set -e
W="${1:-.}"; HERE="$(cd "$(dirname "$0")" && pwd)"
B=https://storage.googleapis.com/ucl-hip-ct-35a68e99feaae8932b1d44da0358940b
DS=LADAF-2020-27/kidney-left/1.29um_central-column_bm05
OUT="$W/dl/n5/$DS"
get() { mkdir -p "$(dirname "$2")"; [ -s "$2" ] || curl -sS --fail --retry 3 -o "$2" "$1"; }

# the record of the data set: the DOI's own record (DataCite: title, creators, year; ITS RIGHTS FIELD IS EMPTY), and the
# atlas's site, whose JavaScript bundle holds the help page (licence, how to cite) and the records (donor, beamline, preparation)
get https://api.datacite.org/dois/10.15151/ESRF-DC-572174012 "$W/dl/site/datacite.json"
get https://human-organ-atlas.esrf.fr/ "$W/dl/site/index.html"
JS=$(grep -o '/assets/index-[A-Za-z0-9_-]*\.js' "$W/dl/site/index.html" | head -1)       # the bundle's name changes with each release of the site (index-Djppyrvt.js when this was read)
get "https://human-organ-atlas.esrf.fr$JS" "$W/dl/site/index.js"
python3 -I "$HERE/site_meta.py" "$W/dl/site/index.js" "$W/dl/site/datasets.json" kidney > "$W/dl/site/kidney_datasets.txt"

# the texts whose figures the scene quotes (reference only; the build does not read them)
ref() { mkdir -p "$(dirname "$2")"; [ -s "$2" ] || curl -sS --fail --retry 2 -A "Mozilla/5.0" -o "$2" "$1" || echo "could not fetch $1"; }
E=https://www.ebi.ac.uk/europepmc/webservices/rest
ref "$E/PMC8648561/fullTextXML" "$W/dl/papers/walsh2021.xml"                         # Walsh et al. 2021, Nature Methods: the method, its preparation and its resolution
ref "https://pmc.ncbi.nlm.nih.gov/articles/PMC5664219/" "$W/dl/papers/denic2017nejm.html"   # Denic et al. 2017, N Engl J Med 376:2349: 860,000 nephrons a kidney, glomerular volume, range at autopsy (the page may answer with a robot check)
ref "$E/search?query=PMCID:PMC5198286&format=json&resultType=core" "$W/dl/papers/PMC5198286.core.json"   # Denic et al. 2017, J Am Soc Nephrol 28:313: abstract only (nephrons by age)
ref "$E/search?query=PMCID:PMC5619977&format=json&resultType=core" "$W/dl/papers/PMC5619977.core.json"   # Hommos, Glassock, Rule 2017, J Am Soc Nephrol 28:2838: abstract only
ref https://openstax.org/books/anatomy-and-physiology-2e/pages/25-3-gross-anatomy-of-the-kidney "$W/dl/papers/openstax_25_3.html"
ref https://openstax.org/books/anatomy-and-physiology-2e/pages/25-4-microscopic-anatomy-of-the-kidney "$W/dl/papers/openstax_25_4.html"

# the description of the pyramid
get $B/$DS/attributes.json "$OUT/attributes.json"
for s in 0 1 2 3 4; do get $B/$DS/s$s/attributes.json "$OUT/s$s/attributes.json"; done

# level s2 (5.16 um), voxels x, y 224..736, z 1984..2496 = blocks x, y 1..5, z 15..19 (125 blocks)
for i in 1 2 3 4 5; do for j in 1 2 3 4 5; do for k in 15 16 17 18 19; do get $B/$DS/s2/$i/$j/$k "$OUT/s2/$i/$j/$k"; done; done; done
# level s1 (2.58 um), voxels x, y 576..1344, z 4096..4864 = blocks x, y 4..10, z 32..37 (294 blocks, about 0.85 GB)
for i in 4 5 6 7 8 9 10; do for j in 4 5 6 7 8 9 10; do for k in 32 33 34 35 36 37; do get $B/$DS/s1/$i/$j/$k "$OUT/s1/$i/$j/$k"; done; done; done
