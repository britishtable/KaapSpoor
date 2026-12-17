#!/usr/bin/env bash
# Cut a region's vector archive at the region's own box, in place.
#
#   clip-archive.sh <archive.pmtiles> <region-id>
#
# The tile builders decide which tiles exist, not where their features end, so an edge tile
# carries roads and landcover far past the region. On the country backdrop nothing hides
# that, so build-trails.sh runs this before the archive goes into the repo. Contours and the
# rasters need none of it: they come from heights GDAL already cut exactly to the box.
#
# Needs tile-join, the pmtiles CLI, and the Python environment at $WORK/venv:
#   curl -sSfL -o /tmp/virtualenv.pyz https://bootstrap.pypa.io/virtualenv.pyz
#   python3 /tmp/virtualenv.pyz $WORK/venv
#   $WORK/venv/bin/pip install mapbox-vector-tile shapely pytest
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
ARCHIVE=${1:?usage: clip-archive.sh <archive.pmtiles> <region-id>}
REGION=${2:?usage: clip-archive.sh <archive.pmtiles> <region-id>}
WORK=${WORK:-$HOME/kaapspoor-tiles}
PY="$WORK/venv/bin/python"
[ -x "$PY" ] || { echo "missing $PY; see the header of $0" >&2; exit 1; }

REGION_JSON=$(jq -e --arg id "$REGION" '.regions[] | select(.id == $id)' "$HERE/regions.json") \
  || { echo "unknown region: $REGION" >&2; exit 1; }
W=$(jq -r '.bbox.west'  <<<"$REGION_JSON"); S=$(jq -r '.bbox.south' <<<"$REGION_JSON")
E=$(jq -r '.bbox.east'  <<<"$REGION_JSON"); N=$(jq -r '.bbox.north' <<<"$REGION_JSON")

TMP=$(mktemp -d "$WORK/work/clip-XXXXXX")
trap 'rm -rf "$TMP"' EXIT
tile-join -q --force --no-tile-size-limit -o "$TMP/t.mbtiles" "$ARCHIVE"
"$PY" "$HERE/clip_to_region.py" "$TMP/t.mbtiles" "$W" "$S" "$E" "$N"
pmtiles convert "$TMP/t.mbtiles" "$TMP/t.pmtiles" >/dev/null 2>&1
cp "$TMP/t.pmtiles" "$ARCHIVE"
