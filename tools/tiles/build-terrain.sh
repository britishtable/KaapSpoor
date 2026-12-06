#!/usr/bin/env bash
# Build terrain-<region>.pmtiles: Mapbox Terrain-RGB PNG tiles, z8-12, for
# MapLibre's 3D terrain. Reuses the dem-<region>.tif build-contours.sh clipped.
# Overviews use NEAREST: averaging encoded bytes would corrupt the heights.
# Prerequisites: gdal with Python bindings, numpy, the pmtiles CLI.
set -euo pipefail
cd "$(dirname "$0")"
REPO_TILES_DIR="$(pwd)"
REGION=${1:?usage: build-terrain.sh <region-id>   (see regions.json)}
jq -e --arg id "$REGION" '.regions[] | select(.id == $id)' regions.json >/dev/null \
  || { echo "unknown region: $REGION" >&2; exit 1; }

WORK=${WORK:-$HOME/kaapspoor-tiles}
DEM="$WORK/work/dem-$REGION.tif"
[ -f "$DEM" ] || { echo "missing $DEM — run ./build-contours.sh $REGION first" >&2; exit 1; }
command -v pmtiles >/dev/null || { echo "pmtiles CLI not found" >&2; exit 1; }
T="$WORK/work/terrain-$REGION"
rm -f "$T".*

# Just coarser than z12 (38.2 m): UPPER then picks z12 every time. Exactly 38.2 sat on the
# boundary, and rounding picked z12 for one region and z13 for another.
echo "==> warping"
gdalwarp -q -t_srs EPSG:3857 -tr 40 40 -r bilinear \
  -ot Float32 "$DEM" "$T.3857.tif"
echo "==> encoding"
python3 -I "$REPO_TILES_DIR/terrain-rgb.py" "$T.3857.tif" "$T.rgb.tif"
echo "==> tiling"
gdal_translate -q -of MBTiles -r nearest -co TILE_FORMAT=PNG -co ZOOM_LEVEL_STRATEGY=UPPER \
  "$T.rgb.tif" "$T.mbtiles"
gdaladdo -q -r nearest "$T.mbtiles" 2 4 8 16
pmtiles convert "$T.mbtiles" "$T.pmtiles"
cp "$T.pmtiles" "$REPO_TILES_DIR/../../app/static/tiles/terrain-$REGION.pmtiles"
echo "terrain-$REGION.pmtiles built."
pmtiles show "$T.pmtiles" | grep -E "zoom|bounds"
ls -lh "$REPO_TILES_DIR/../../app/static/tiles/terrain-$REGION.pmtiles"
