#!/usr/bin/env bash
# Fetches one 1x1 degree height cell for the country relief (build-backdrop.sh).
#
#   fetch-cell.sh <bucket-url> <cell-name> <directory>
#
# A cell that is all sea does not exist, and the bucket says so with a 404: that is not a
# failure, and nothing is written. Anything else that is not the file (a dropped connection,
# a refusal, half a download) stops the build. Taken for sea, it would leave a flat grey
# square of country in the relief with nothing said.
set -euo pipefail
BUCKET=$1
CELL=$2
DIR=$3
OUT="$DIR/$CELL.tif"
[ -s "$OUT" ] && exit 0

# To a .part first, so a download cut short is never mistaken for a cell already fetched.
CODE=$(curl -sL --retry 3 -o "$OUT.part" -w '%{http_code}' "$BUCKET/$CELL/$CELL.tif") || CODE="failed (${CODE:-no answer})"
case "$CODE" in
  200) mv "$OUT.part" "$OUT" ;;
  404) rm -f "$OUT.part" ;;
  *)
    rm -f "$OUT.part"
    echo "height cell $CELL: not fetched, HTTP $CODE" >&2
    exit 1
    ;;
esac
