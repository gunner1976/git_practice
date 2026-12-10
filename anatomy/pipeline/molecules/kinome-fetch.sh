#!/bin/sh
# Fetches what kinome.py reads, into <work dir>/dl (downloads are untrusted data: nothing in dl is ever run).
#   sh kinome-fetch.sh <work dir>
# 1. the list: UniProt "Human and mouse protein kinases: classification and index" (pkinfam.txt; CC BY 4.0)
# 2. for every human accession in it: the UniProt record (only the fields used) and the AlphaFold DB model (CC BY 4.0)
# 3. the measured structure set beside protein kinase A: PDB 1ATP (CC0), and its entry record
# A polite client: three connections at most, a pause after every request, everything cached, a generic User-Agent,
# and it stops at the first refusal (HTTP 403 or 429). A model that is not there (404) is noted and passed over.
set -eu
W="$1"; D="$W/dl"; V=6
UA="Mozilla/5.0 (compatible; structure-fetch/1.0)"
mkdir -p "$D/up" "$D/af" "$D/pdb"
get() { # url, file
  [ -s "$2" ] && return 0
  [ -e "$D/STOP" ] && return 1
  code=$(curl -sS -m 120 --retry 2 --retry-delay 5 -A "$UA" -o "$2.part" -w '%{http_code}' "$1" || echo 000)
  sleep 0.4
  case "$code" in
    200) mv "$2.part" "$2" ;;
    404) rm -f "$2.part"; echo "$1" >> "$D/missing.txt" ;;
    403|429) rm -f "$2.part"; echo "$code $1" > "$D/STOP"; echo "refused ($code): $1" >&2; return 1 ;;
    *) rm -f "$2.part"; echo "$code $1" >> "$D/failed.txt" ;;
  esac
}
get "https://ftp.uniprot.org/pub/databases/uniprot/current_release/knowledgebase/complete/docs/pkinfam.txt" "$D/pkinfam.txt"
get "https://files.rcsb.org/download/1ATP.cif" "$D/pdb/1ATP.cif"
get "https://data.rcsb.org/rest/v1/core/entry/1ATP" "$D/pdb/1ATP.entry.json"
F="accession,id,gene_names,protein_name,length,sequence,ft_domain,ft_region,ft_act_site,ft_binding,ft_mod_res,cc_caution,cc_similarity,cc_catalytic_activity,protein_families"
export D UA V F
one() {
  a="$1"
  [ -e "$D/STOP" ] && exit 255
  for job in "https://rest.uniprot.org/uniprotkb/$a.json?fields=$F $D/up/$a.json" "https://alphafold.ebi.ac.uk/files/AF-$a-F1-model_v$V.cif $D/af/AF-$a-F1-model_v$V.cif"; do
    set -- $job
    [ -s "$2" ] && continue
    grep -qsF "$1" "$D/missing.txt" && continue
    code=$(curl -sS -m 120 --retry 2 --retry-delay 5 -A "$UA" -o "$2.part" -w '%{http_code}' "$1" || echo 000)
    sleep 0.4
    case "$code" in
      200) mv "$2.part" "$2" ;;
      404) rm -f "$2.part"; echo "$1" >> "$D/missing.txt" ;;
      403|429) rm -f "$2.part"; echo "$code $1" > "$D/STOP"; echo "refused ($code): $1" >&2; exit 255 ;;
      *) rm -f "$2.part"; echo "$code $1" >> "$D/failed.txt" ;;
    esac
  done
}
: > "$D/failed.txt"
# the human accessions: the bracket after a *_HUMAN entry name
grep -o '[A-Z0-9]*_HUMAN *([A-Z0-9]* *)' "$D/pkinfam.txt" | sed 's/.*(\([A-Z0-9]*\) *)/\1/' | sort -u > "$D/accessions.txt"
echo "$(wc -l < "$D/accessions.txt") human accessions"
xargs -P 3 -I{} sh -c "
$(sed -n '/^one() {/,/^}/p' "$0")
one {}"
echo "models: $(ls "$D/af" | grep -c cif), records: $(ls "$D/up" | grep -c json), missing: $(wc -l < "$D/missing.txt" 2>/dev/null || echo 0), failed: $(wc -l < "$D/failed.txt")"
