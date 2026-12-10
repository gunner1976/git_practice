#!/bin/sh
# Exact downloads for micro-liverreal.glb, and the build. Usage:  sh fetch.sh <work dir>   (downloads go to <work dir>/dl, results to <work dir>)
# Source: OpenOrganelle jrc_mus-liver, public bucket s3://janelia-cosem-datasets (HTTPS, no credentials), licence CC BY 4.0.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); WORK=${1:?usage: sh fetch.sh <work dir outside the repository>}; DL="$WORK/dl"; mkdir -p "$DL/licence"
# 1. the licence and citation records (figshare = the DOI landing pages' own API; DataCite = the DOI registry):
#    16913047 the images, 20133356 the ariadne.ai segmentations; 24128700 and 24135486 the two larger liver sets looked at and not used
for id in 16913047 20133356 24128700 24135486; do
  curl -sS -o "$DL/licence/figshare_$id.json" "https://api.figshare.com/v2/articles/$id"
  curl -sS -o "$DL/licence/datacite_$id.json" "https://api.datacite.org/dois/10.25378/janelia.$id"
done
curl -sS -o "$DL/licence/oo_manifest_jrc_mus-liver.json" https://raw.githubusercontent.com/janelia-cosem/fibsem-metadata/stable/api/jrc_mus-liver/manifest.json
curl -sS -o "$DL/licence/aws_registry_janelia-cosem.yaml" https://raw.githubusercontent.com/awslabs/open-data-registry/main/datasets/janelia-cosem.yaml
# 2. the label chunks. Every object fetched is
#      https://janelia-cosem-datasets.s3.amazonaws.com/jrc_mus-liver/jrc_mus-liver.n5/labels/<class>/s<level>/<ix>/<iy>/<iz>
#    (plus each level's attributes.json and one S3 listing per class and level to learn which chunks exist). The three
#    stages fetch what they read and nothing else, and keep it in $DL/n5 (about 310 MB in all):
#      whole volume:  pm_seg/s5 and er_seg/s5 (128 nm), ecs_seg/s4 and nucleus_seg/s2 (64 nm), mito_seg/s3 (128 nm)
#      ER window and 24 sample cubes: er_seg/s2 (16 nm); in the window also mito_seg/s0 and nucleus_seg/s0 (16 nm)
# 3. the build (each stage is capped at 3 GB of memory by lowmem.py; measured peaks 1.8, 0.6 and 1.9 GB):
python3 -I "$HERE/field.py" "$DL" "$WORK"        # cells, nuclei and sinusoids of the whole volume at 256 nm -> field.json
python3 -I "$HERE/mitocount.py" "$DL" "$WORK"    # mitochondria of each whole cell -> mito.json
python3 -I "$HERE/build.py" "$DL" "$WORK"        # the block -> micro-liverreal.glb, measurements.json
python3 -I "$HERE/preview.py" "$WORK/micro-liverreal.glb" "$WORK/preview.png" "$WORK/preview_detail.png"
