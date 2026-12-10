#!/bin/sh
# Exact downloads for the three HuBMAP Human Reference Atlas objects (all CC BY 4.0; see report.md).
#   sh fetch.sh <work dir>        files go to <work>/dl/{meta,lymphnode,knee,glomerulus}/
set -eu
W="${1:?work dir}"; B=https://cdn.humanatlas.io/digital-objects
mkdir -p "$W/dl/meta" "$W/dl/lymphnode" "$W/dl/knee" "$W/dl/glomerulus"
get() { [ -s "$2" ] || curl -sS -L --fail --retry 3 -o "$2" "$1"; }
# catalogue records (licence, provenance, citation)
get $B/ref-organ/lymph-node-female/v1.4/metadata.json "$W/dl/meta/ref-organ_lymph-node-female_v1.4.metadata.json"
get $B/ref-organ/knee-female-left/v1.3/metadata.json  "$W/dl/meta/ref-organ_knee-female-left_v1.3.metadata.json"
get $B/3d-ftu/glomerulus/v1.0/metadata.json           "$W/dl/meta/3d-ftu_glomerulus_v1.0.metadata.json"
# 1. lymph node (4.5 MB) and its node-name -> ontology table
get $B/ref-organ/lymph-node-female/v1.4/assets/3d-nih-f-lymph-node.glb "$W/dl/lymphnode/3d-nih-f-lymph-node.glb"
get $B/ref-organ/lymph-node-female/v1.4/assets/crosswalk.csv           "$W/dl/lymphnode/crosswalk.csv"
# 2. knee, female, left (0.35 MB)
get $B/ref-organ/knee-female-left/v1.3/assets/3d-vh-f-knee-l.glb "$W/dl/knee/3d-vh-f-knee-l.glb"
get $B/ref-organ/knee-female-left/v1.3/assets/crosswalk.csv      "$W/dl/knee/crosswalk.csv"
# 3. 3D functional tissue unit "glomerulus" (about 150 MB)
get $B/3d-ftu/glomerulus/v1.0/assets/glomerulus.glb "$W/dl/glomerulus/glomerulus.glb"
( cd "$W/dl" && sha256sum lymphnode/* knee/* glomerulus/* )
