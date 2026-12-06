#!/usr/bin/env bash
# Build satellite-<region>.pmtiles: true-colour Copernicus Sentinel-2 L2A imagery (the 10 m
# "visual" product), JPEG tiles z9-14. Scenes come from the public Earth Search STAC catalogue
# on AWS; the least cloudy summer scenes covering the region are mosaicked.
# Licence: Copernicus Sentinel data is free and open; credit "Contains modified Copernicus
# Sentinel data <year>". Prerequisites: gdal (with /vsicurl), python3, the pmtiles CLI.
set -euo pipefail
cd "$(dirname "$0")"
REPO_TILES_DIR="$(pwd)"
REGION=${1:?usage: build-satellite.sh <region-id>}
BBOX=$(jq -r --arg id "$REGION" '.regions[] | select(.id == $id) | "\(.bbox.west),\(.bbox.south),\(.bbox.east),\(.bbox.north)"' regions.json)
[ -n "$BBOX" ] || { echo "unknown region: $REGION" >&2; exit 1; }
WORK=${WORK:-$HOME/kaapspoor-tiles}/work/satellite-$REGION
mkdir -p "$WORK"
if [ -n "${MOSAIC:-}" ]; then
  # A mosaic made elsewhere (satellite-mosaic.py, which reads only the needed ranges).
  cp "$MOSAIC" "$WORK/mosaic.tif"
else
echo "==> choosing scenes for $BBOX"
python3 -I "$REPO_TILES_DIR/sentinel-scenes.py" "$BBOX" > "$WORK/scenes.txt"
cat "$WORK/scenes.txt"
echo "==> mosaicking"
IFS=, read -r W S E N <<<"$BBOX"
# Least cloudy last, so it wins where scenes overlap.
mapfile -t URLS < <(tac "$WORK/scenes.txt" | cut -f2 | sed 's#^#/vsicurl/#')
gdalwarp -q -overwrite -t_srs EPSG:3857 -te_srs EPSG:4326 -te "$W" "$S" "$E" "$N" \
  -tr 9.554628535647032 9.554628535647032 -r bilinear -dstalpha \
  -co TILED=YES -co COMPRESS=DEFLATE --config GDAL_HTTP_MULTIRANGE YES \
  "${URLS[@]}" "$WORK/mosaic.tif"
fi
echo "==> tiling"
gdal_translate -q -of MBTiles -co TILE_FORMAT=JPEG -co QUALITY=72 -co ZOOM_LEVEL_STRATEGY=UPPER \
  "$WORK/mosaic.tif" "$WORK/satellite.mbtiles"
gdaladdo -q -r average "$WORK/satellite.mbtiles" 2 4 8 16 32
pmtiles convert "$WORK/satellite.mbtiles" "$WORK/satellite-$REGION.pmtiles"
pmtiles show "$WORK/satellite-$REGION.pmtiles" | grep -E "zoom|bounds"
ls -lh "$WORK/satellite-$REGION.pmtiles"
