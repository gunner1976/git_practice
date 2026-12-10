#!/bin/sh
# Downloads for micro-cortex.glb. Everything comes from the public H01 bucket gs://h01-release (no login),
# licence CC BY 4.0 (https://h01-release.storage.googleapis.com/data.html).
# Usage: sh fetch.sh <downloads dir>      (about 0.5 GB with the exploration caches; the build needs about 150 MB)
set -e
DL="$1"; HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$DL"
B=https://storage.googleapis.com/h01-release/data

# Python packages beyond numpy / scipy / scikit-image / trimesh / fast_simplification:
#   cloud-volume (BSD-3-Clause) reads the sharded Neuroglancer "precomputed" layers; it pulls in DracoPy (MIT/Apache-2.0)
#   for the Draco-compressed meshes. cffi (MIT) was needed for its google-auth import. matplotlib (PSF-style) for previews.
python3 -m pip install cloud-volume cffi matplotlib

# 1. small files fetched whole (served gzip-encoded, hence --compressed)
curl -sS --compressed -o "$DL/somas.csv"                $B/20210601/c3/tables/somas.csv                    # 49,379 cell bodies: type, layer, position, segment ids
curl -sS --compressed -o "$DL/c3_segprops.json"         $B/20210601/c3/segment_properties/info             # per-segment tags and voxel counts, automatic segmentation
curl -sS --compressed -o "$DL/proofread_segprops.json"  $B/20210601/proofread_104/segment_properties/info  # the 104 proofread neurons: tags
curl -sS --compressed -o "$DL/vessels_segprops.json"    $B/20210601/blood_vessels_segmented/segment_properties/info
curl -sS --compressed -o "$DL/layers_segprops.json"     $B/20240125/layers/segment_properties/info

# 2. pieces of the big layers, by segment id or by box, through cloud-volume (paths in h01.py):
#      20210601/proofread_104   skeletons + coarsest meshes of the 9 neurons used; skeletons of all 69 pyramidal cells
#      20210601/c3              coarsest meshes of 3 astrocytes, 3 oligodendrocytes, 2 microglia/OPC; label volume at
#                               512 nm around the astrocytes; whole label volume at 4 um (only "is there tissue here")
#      20210601/blood_vessels_segmented   label volume at 1 um in the tiles that the column crosses
#      20240125/layers          label volume at 4 um
#      20210601/cell_bodies     label volume at 1 um in the tiles that the column crosses (volume of every cell body)
python3 "$HERE/fetch.py" "$DL"

# 3. cell-body sizes: 120 random cells of each type plus the cells used, cut out of 20210601/cell_bodies at 256 nm
#    (about 15 minutes) -> $DL/soma_sizes.csv
python3 "$HERE/measure_somas.py" "$DL" 120 21166 13203 14015 7640 12370 4482 26620 14224 38 35546 15845 1611 6155 11061 9211 11656 17113

# then:  python3 -I "$HERE/build.py" "$DL" <out>  ;  python3 -I "$HERE/measure.py" "$DL" <out>  ;  python3 -I "$HERE/preview.py" <out>/micro-cortex.glb <out>/preview.png
# (explore_*.py are the galleries from which the cells were picked by eye; they are not part of the build.)
