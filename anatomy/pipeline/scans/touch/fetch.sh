#!/bin/sh
# Exact downloads for micro-touch.glb. Run from anywhere:  sh fetch.sh [download directory]
# Source: three OpenOrganelle data sets of Handler et al. 2023 (Neuron 111:3211), public bucket
# s3://janelia-cosem-datasets = https://janelia-cosem-datasets.s3.amazonaws.com/ (HTTPS, no credentials), CC BY 4.0.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); DL="${1:-$HERE/../dl}"; mkdir -p "$DL/licence" "$DL/paper"
# 1. the licence and citation records. figshare = the DOI landing pages' own API; DataCite = the DOI registry.
#    23969109 / 23969115 / 23969061: the segmentations (Meissner corpuscle 2, Pacinian corpuscle, guard hair follicle);
#    23969106 / 23969112 / 23969052: the electron microscope images they were made from.
for id in 23969109 23969115 23969061 23969106 23969112 23969052; do
  curl -sS -o "$DL/licence/figshare_$id.json" "https://api.figshare.com/v2/articles/$id"
done
for id in 23969109 23969115 23969061; do
  curl -sS -o "$DL/licence/datacite_$id.json" "https://api.datacite.org/dois/10.25378/janelia.$id"
done
curl -sS -o "$DL/licence/aws_registry_janelia-cosem.yaml" https://raw.githubusercontent.com/awslabs/open-data-registry/main/datasets/janelia-cosem.yaml
# 2. the paper (author manuscript in PubMed Central, PMC10773061), read for the methods and the meaning of the labels
curl -sS -o "$DL/paper/efetch.xml" "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=10773061"
# 3. the meshes. Every object fetched is
#      https://janelia-cosem-datasets.s3.amazonaws.com/<data set>/neuroglancer/mesh/<label>/info
#      .../<label>/segment_properties/info
#      .../<label>/<segment id>.index                     (the manifest of one traced cell)
#      .../<label>/<segment id>   with a Range header      (only the bytes of the coarse level of detail that is used)
#    for the data sets and labels of organs.LAYERS; about 50 MB of mesh data and 75 MB of manifests in all.
python3 "$HERE/fetch.py" "$DL"
# 4. then:  python3 -I "$HERE/build.py" "$DL" <out dir>      -> micro-touch.glb, build_table.json
#           python3 -I "$HERE/measure.py" "$DL" <out dir>/measurements.json
#           python3 "$HERE/preview.py" <out dir>/micro-touch.glb <out dir>
