#!/bin/sh
# Downloads for micro-lungblock.glb.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/)
# Source: Human Organ Atlas (HiP-CT, ESRF), https://human-organ-atlas.esrf.fr, CC BY 4.0.
# Data set: "Zoom at 2.45um in the lower basal lobe of the left lung from the body donor LADAF-2020-27"
#           (2.45um_VOI-06_lower-lobe-basal, beamline BM05), https://doi.org/10.15151/ESRF-DC-572194514
# Public bucket, anonymous HTTPS, no login: N5, uint16, blosc/zstd, 128-voxel blocks, 3809 x 3809 x 2048 voxels of 2.45 um.
set -e
W="${1:-.}"; HERE="$(cd "$(dirname "$0")" && pwd)"
B=https://storage.googleapis.com/ucl-hip-ct-35a68e99feaae8932b1d44da0358940b
DS=LADAF-2020-27/lung-left/2.45um_VOI-06-lower-lobe-basal_bm05
OUT="$W/dl/n5/$DS"
get() { mkdir -p "$(dirname "$2")"; [ -s "$2" ] || curl -sS --fail --retry 3 -o "$2" "$1"; }

# the licence and citation text and the records of the data sets (donor, preparation, beamline), as the site ships them
get https://human-organ-atlas.esrf.fr/ "$W/dl/site/index.html"
JS=$(grep -o '/assets/index-[A-Za-z0-9_-]*\.js' "$W/dl/site/index.html" | head -1)       # the bundle's name changes with each release of the site (index-Djppyrvt.js when this was read)
get "https://human-organ-atlas.esrf.fr$JS" "$W/dl/site/index.js"
get https://api.datacite.org/dois/10.15151/ESRF-DC-572194514 "$W/dl/site/datacite.json"
python3 -I "$HERE/site_meta.py" "$W/dl/site/index.js" "$W/dl/site/datasets.json" > "$W/dl/site/lung_datasets.txt"

# the description of the pyramid
get $B/$DS/attributes.json "$OUT/attributes.json"
for s in 0 1 2 3 4; do get $B/$DS/s$s/attributes.json "$OUT/s$s/attributes.json"; done

# the cube that is used: full resolution (s0), voxels x 2944..3456, y 1024..1536, z 768..1280
# = blocks x 23..26, y 8..11, z 6..9 (64 blocks, about 220 MB)
for i in 23 24 25 26; do for j in 8 9 10 11; do for k in 6 7 8 9; do get $B/$DS/s0/$i/$j/$k "$OUT/s0/$i/$j/$k"; done; done; done
