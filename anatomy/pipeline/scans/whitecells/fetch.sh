#!/bin/sh
# Downloads for micro-whitecells.glb.   usage: sh fetch.sh <work dir>   (files go to <work dir>/dl/, the result to <work dir>/)
# Source: OpenOrganelle (HHMI Janelia, COSEM / CellMap), public bucket s3://janelia-cosem-datasets read over anonymous HTTPS
# (https://janelia-cosem-datasets.s3.amazonaws.com/<data set>/<data set>.n5/...), licence CC BY 4.0.
#   jrc_jurkat-1      human T-cell line Jurkat     https://doi.org/10.25378/janelia.13114259 (images), .13117697 (segmentations)
#   jrc_macrophage-2  human THP-1 macrophage       https://doi.org/10.25378/janelia.13114343 (images), .13117745 (segmentations)
#   jrc_ctl-id8-2     mouse killer T cell on an ID8 cancer cell   https://doi.org/10.6084/m9.figshare.14447541 (images), .19196318 (segmentations)
set -e
W="${1:-.}"; HERE="$(cd "$(dirname "$0")" && pwd)"; DL="$W/dl"; mkdir -p "$DL/licence"
get() { [ -s "$2" ] || curl -sS --fail --retry 3 -o "$2" "$1"; }

# 1. the licence and citation records: figshare's own record of each DOI, the DOI registry's (DataCite), OpenOrganelle's
#    description of each data set, and the AWS Open Data registry entry of the bucket
for id in 13114259 13117697 13114343 13117745; do
  get "https://api.figshare.com/v2/articles/$id" "$DL/licence/figshare_$id.json"
  get "https://api.datacite.org/dois/10.25378/janelia.$id" "$DL/licence/datacite_$id.json"
done
for id in 14447541 19196318; do
  get "https://api.figshare.com/v2/articles/$id" "$DL/licence/figshare_$id.json"
  get "https://api.datacite.org/dois/10.6084/m9.figshare.$id" "$DL/licence/datacite_$id.json"
done
for d in jrc_jurkat-1 jrc_macrophage-2 jrc_ctl-id8-2; do
  get "https://raw.githubusercontent.com/janelia-cosem/fibsem-metadata/stable/api/$d/manifest.json" "$DL/licence/oo_manifest_$d.json"
done
get https://raw.githubusercontent.com/awslabs/open-data-registry/main/datasets/janelia-cosem.yaml "$DL/licence/aws_registry_janelia-cosem.yaml"

# 2. the label chunks, and the build. build.py fetches each N5 chunk it needs on first use into $DL/n5/<data set>/... and keeps
#    it, so a second run needs no network. What it reads (about 330 MB in 3,400 files; SOURCES.json has the list by class):
#    jrc_jurkat-1, jrc_macrophage-2 (labels/<class>):
#      whole block at 64 nm (s4): nucleus_seg, pm_pred, ecs_pred                       -> which voxels are the chosen cell
#      the cell's box at 64 nm (s4): mito_seg, er_seg, nucleolus_seg, chrom_seg
#      the cell's box at 32 nm (s3): golgi_seg, endo_seg, lyso_seg, ld_seg
#      the cell's box at 16 nm (s2): er_seg, mito_seg, golgi_seg, endo_seg, lyso_seg, ld_seg, ne_seg   -> volumes, and the ER
#    jrc_ctl-id8-2 (labels/ariadne/<class>):
#      whole block at 64 nm (s3): cell_seg, mito_seg; the box round the killer T cell at 64 nm: nucleus_seg, mito_seg,
#      lyso_seg, er_seg, cent_seg; at 32 nm (s2): golgi_seg; at 16 nm (s1): er_seg, mito_seg, golgi_seg, lyso_seg
python3 -I "$HERE/build.py" "$DL" "$W"
python3 -I "$HERE/preview.py" "$W/micro-whitecells.glb" "$W/preview.png" "$W/preview_detail.png"
