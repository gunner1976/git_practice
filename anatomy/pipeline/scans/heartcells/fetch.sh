#!/bin/sh
# The one download: human.zip (1,055,144,330 bytes) of Zenodo record 16362349, CC BY-SA 4.0.
# usage: fetch.sh <download dir>      then: python3 -I build.py <dir>/human.zip <work dir> micro-myocytes.glb measurements.json
set -e
mkdir -p "$1"
curl -sS -L -o "$1/human.zip" https://zenodo.org/api/records/16362349/files/human.zip/content
echo "64f7adf00cea4164372ee8bcd3a0023c  $1/human.zip" | md5sum -c -
