#!/usr/bin/env bash
# Build the country backdrop: backdrop-za.pmtiles (vector, zoom 0-9) and
# backdrop-relief-za.pmtiles (soft relief, WebP, sharp to zoom 8). One sparse map of all
# South Africa, with Lesotho and Eswatini, that sits behind every region's own map and is
# carried inside the Android app. report-size.mjs holds each file to a ceiling.
#
# Prerequisites: java 21+, curl, osmium, gdal, python3, and the pmtiles CLI (see
# build-hillshade.sh). planetiler.jar is downloaded automatically.
#
# As with the region scripts, heavy I/O stays under $WORK on WSL's own filesystem; only the
# two finished archives are written back into the repo.
set -euo pipefail
cd "$(dirname "$0")"
REPO_TILES_DIR="$(pwd)"
OUT_DIR="$REPO_TILES_DIR/../../app/static/tiles"

WORK=${WORK:-$HOME/kaapspoor-tiles}
mkdir -p "$WORK/downloads/dem90" "$WORK/work" "$OUT_DIR"

# The country with a margin, so the camera (held to this box) never sees where the data ends.
# Must equal BACKDROP_BOUNDS in app/src/lib/map/backdrop.ts.
W=14; S=-37; E=35.5; N=-20.5

command -v pmtiles >/dev/null || { echo "pmtiles CLI not found; see build-hillshade.sh" >&2; exit 1; }
command -v osmium >/dev/null || { echo "osmium not found (apt install osmium-tool)" >&2; exit 1; }

PLANETILER_JAR="$WORK/planetiler.jar"
if [ ! -f "$PLANETILER_JAR" ]; then
  curl -L --fail -o "$PLANETILER_JAR" \
    https://github.com/onthegomap/planetiler/releases/latest/download/planetiler.jar
fi

# --- vector ---------------------------------------------------------------------------------
# Lesotho and Eswatini are added to South Africa
# because the Drakensberg and the Lowveld run across those borders: left out, they are holes.
fetch() { [ -s "$WORK/downloads/$1" ] || curl -L --fail -o "$WORK/downloads/$1" "$2"; }
# All three are fetched together, under their own names, not shared with the region scripts'
# region.osm.pbf: the countries share nodes along their borders, and osmium merges a shared
# node only when both files hold the same version of it. Files from different days leave
# two, and Planetiler stops ("Nodes must be sorted ascending by ID"). To refresh, delete all
# three.
fetch backdrop-za.osm.pbf https://download.geofabrik.de/africa/south-africa-latest.osm.pbf
fetch backdrop-ls.osm.pbf https://download.geofabrik.de/africa/lesotho-latest.osm.pbf
fetch backdrop-sz.osm.pbf https://download.geofabrik.de/africa/swaziland-latest.osm.pbf
fetch simplified-water-polygons-split-3857.zip \
  https://osmdata.openstreetmap.de/download/simplified-water-polygons-split-3857.zip

echo "==> merging the three countries"
osmium merge --overwrite -o "$WORK/downloads/backdrop.osm.pbf" \
  "$WORK/downloads/backdrop-za.osm.pbf" "$WORK/downloads/backdrop-ls.osm.pbf" "$WORK/downloads/backdrop-sz.osm.pbf"

# The profile's sources are relative paths, read from $WORK. The schema path must be the
# first, bare argument (see build-trails.sh).
echo "==> vector tiles"
(cd "$WORK" && java -Xmx4g -jar "$PLANETILER_JAR" \
  "$REPO_TILES_DIR/profile/backdrop-profile.yml" \
  --bounds="$W,$S,$E,$N" --minzoom=0 --maxzoom=9 \
  --download=false --tmpdir="$WORK/work/tmp-backdrop" \
  --output="$WORK/work/backdrop-za.pmtiles" --force)

# --- relief ---------------------------------------------------------------------------------
# The 90 m Copernicus heights: at zoom 8 a pixel is about 500 m on the ground here, so the
# 30 m cells the regions use would be 7 GB of download for nothing. Cells are 1x1 degree,
# named by their south-west corner; a cell that is all sea does not exist (fetch-cell.sh
# tells that from a download that failed, which stops the build here).
BUCKET=https://copernicus-dem-90m.s3.eu-central-1.amazonaws.com
echo "==> height cells"
for lat in $(seq 21 37); do
  for lon in $(seq 14 35); do
    printf 'Copernicus_DSM_COG_30_S%02d_00_E%03d_00_DEM\n' "$lat" "$lon"
  done
done | xargs -P 12 -I{} bash "$REPO_TILES_DIR/fetch-cell.sh" "$BUCKET" {} "$WORK/downloads/dem90"
echo "    $(ls "$WORK/downloads/dem90" | wc -l) cells"

RELIEF_MAXZOOM=8
# Metres per pixel of a 256 px tile at that zoom, at the equator.
RES=$(python3 -c "print(156543.03392804097 / 2**$RELIEF_MAXZOOM)")
cd "$WORK/work"
rm -f backdrop-dem.vrt backdrop-dem.tif backdrop-relief.tif backdrop-relief-za.mbtiles backdrop-relief-za.pmtiles
gdalbuildvrt -q backdrop-dem.vrt "$WORK"/downloads/dem90/*.tif
echo "==> warping"
gdalwarp -q -t_srs EPSG:3857 -te_srs EPSG:4326 -te "$W" "$S" "$E" "$N" \
  -tr "$RES" "$RES" -r bilinear -dstnodata -32768 -multi -wo NUM_THREADS=ALL_CPUS \
  -co COMPRESS=DEFLATE -co TILED=YES backdrop-dem.vrt backdrop-dem.tif
# At country scale the ground rises far less per pixel than inside a region, so the relief
# is exaggerated more than a region's 1.5 or the Karoo and Highveld read as blank paper.
echo "==> shading"
gdaldem hillshade -q -z 4 -compute_edges -alg Horn backdrop-dem.tif backdrop-relief.tif
echo "==> tiling"
gdal_translate -q -of MBTiles -co TILE_FORMAT=WEBP -co QUALITY=75 -co ZOOM_LEVEL_STRATEGY=UPPER \
  backdrop-relief.tif backdrop-relief-za.mbtiles
gdaladdo -q -r average backdrop-relief-za.mbtiles 2 4 8 16 32
pmtiles convert backdrop-relief-za.mbtiles backdrop-relief-za.pmtiles

cp "$WORK/work/backdrop-za.pmtiles" "$WORK/work/backdrop-relief-za.pmtiles" "$OUT_DIR/"
ls -lh "$OUT_DIR/backdrop-za.pmtiles" "$OUT_DIR/backdrop-relief-za.pmtiles"

"$REPO_TILES_DIR/verify-layers.sh" backdrop
