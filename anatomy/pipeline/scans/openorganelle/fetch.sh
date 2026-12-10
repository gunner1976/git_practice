#!/bin/sh
# Exact downloads for micro-cell.glb. Run from the work directory:  sh code/fetch.sh
# Source: OpenOrganelle jrc_hela-2, public bucket s3://janelia-cosem-datasets (HTTPS, no credentials), licence CC BY 4.0.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); DL="$HERE/../dl"; mkdir -p "$DL/licence"
# 1. the licence and citation records (figshare = the DOI landing pages' own API; DataCite = the DOI registry)
for id in 13114211 13108343; do
  curl -sS -o "$DL/licence/figshare_$id.json" "https://api.figshare.com/v2/articles/$id"
  curl -sS -o "$DL/licence/datacite_$id.json" "https://api.datacite.org/dois/10.25378/janelia.$id"
done
curl -sS -o "$DL/licence/oo_manifest_jrc_hela-2.json" https://raw.githubusercontent.com/janelia-cosem/fibsem-metadata/stable/api/jrc_hela-2/manifest.json
curl -sS -o "$DL/licence/aws_registry_janelia-cosem.yaml" https://raw.githubusercontent.com/awslabs/open-data-registry/main/datasets/janelia-cosem.yaml
# 2. the label chunks: every object fetched is https://janelia-cosem-datasets.s3.amazonaws.com/jrc_hela-2/jrc_hela-2.n5/labels/<class>/s<level>/<ix>/<iy>/<iz>
#    (plus each level's attributes.json and one S3 listing per class and level to learn which chunks exist)
python3 "$HERE/fetch.py" "$DL"
# 3. build:  python3 -I "$HERE/build.py" "$DL" "$HERE/.."
