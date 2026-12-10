#!/bin/sh
# Downloads for micro-glomerulus.glb.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/)
# Source: OpenOrganelle jrc_mus-kidney-glomerulus-2 (HHMI Janelia, CellMap), https://doi.org/10.25378/janelia.24164004, CC BY 4.0.
# Public bucket s3://janelia-cosem-datasets (anonymous HTTPS, no login); zarr v2, uint8, zstd, chunks of 64 x 128 x 128 voxels (z, y, x).
set -e
W="${1:-.}"; HERE="$(cd "$(dirname "$0")" && pwd)"; L="$W/dl/licence"; mkdir -p "$L"
get() { [ -s "$2" ] || curl -sS --fail --retry 3 -o "$2" "$1"; }
# 1. the records that state the licence, the specimen and the method (figshare is the DOI's landing page; DataCite the DOI registry)
get https://api.figshare.com/v2/articles/24164004 "$L/figshare_24164004.json"
get https://api.datacite.org/dois/10.25378/janelia.24164004 "$L/datacite_24164004.json"
get https://raw.githubusercontent.com/awslabs/open-data-registry/main/datasets/janelia-cosem.yaml "$L/aws_registry_janelia-cosem.yaml"
# 2. the volume. Every object is https://janelia-cosem-datasets.s3.amazonaws.com/jrc_mus-kidney-glomerulus-2/jrc_mus-kidney-glomerulus-2.zarr/recon-1/<array>/<iz>/<iy>/<ix>:
#      em/fibsem-uint8/s3  (32 nm) all 13 x 7 x 5 chunks                              the whole imaged block
#      em/fibsem-uint8/s2  (16 nm) chunks z 0..5, y 8..11, x 3..6                     the window of full detail, with its margin
#      em/fibsem-uint8/s1  (8 nm)  chunks z 2..8, y 17..21, x 9..12                   the box measured at 8 nm
#      labels/groundtruth/crop421/nuc/s0 (16 nm) all 10 x 9 x 9 chunks of 64 voxels   the nuclei drawn by annotators
#    plus each array's .zarray. fetch.py reads them through the same reader as build.py, so the two cannot disagree.
python3 -I -B "$HERE/fetch.py" "$W/dl"
# 3. build:  python3 -I -B "$HERE/build.py" "$W/dl" "$W"
