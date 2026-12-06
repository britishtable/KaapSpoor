"""Mosaic Sentinel-2 true-colour scenes over a bbox into one EPSG:3857 GeoTIFF, reading only
the blocks the bbox needs (HTTP ranges via GDAL's /vsicurl/).

Usage: python satellite-mosaic.py W,S,E,N scenes.txt out.tif
scenes.txt: one TCI.tif URL per line, least cloudy first (it wins where scenes overlap).
Needs rasterio (which bundles GDAL). build-satellite.sh tiles the result.
"""
import sys
import numpy as np
import rasterio
from rasterio.warp import reproject, Resampling, transform_bounds
from rasterio.transform import from_origin

W, S, E, N = (float(v) for v in sys.argv[1].split(','))
urls = [u.strip() for u in open(sys.argv[2]) if u.strip()]
out = sys.argv[3]
RES = 9.554628535647032  # z14 metres per pixel in EPSG:3857
x0, y0, x1, y1 = transform_bounds('EPSG:4326', 'EPSG:3857', W, S, E, N)
width, height = int((x1 - x0) / RES), int((y1 - y0) / RES)
transform = from_origin(x0, y1, RES, RES)
dst = np.zeros((3, height, width), np.uint8)
filled = np.zeros((height, width), bool)
with rasterio.Env(GDAL_HTTP_MULTIRANGE='YES', GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
                  CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY='4'):
    for url in urls:
        with rasterio.open('/vsicurl/' + url) as src:
            band = np.zeros((3, height, width), np.uint8)
            for b in range(3):
                reproject(rasterio.band(src, b + 1), band[b], dst_transform=transform, dst_crs='EPSG:3857',
                          resampling=Resampling.bilinear, src_nodata=0, dst_nodata=0)
            have = band.max(axis=0) > 0
            take = have & ~filled
            dst[:, take] = band[:, take]
            filled |= have
            print(f'{url.split("/")[-2]}: {have.mean() * 100:.0f}% of the area, {filled.mean() * 100:.0f}% filled', flush=True)
profile = dict(driver='GTiff', width=width, height=height, count=3, dtype='uint8', crs='EPSG:3857',
               transform=transform, tiled=True, compress='JPEG', jpeg_quality=90, photometric='YCBCR')
with rasterio.open(out, 'w', **profile) as f:
    f.write(dst)
print(f'{out}: {width}x{height}')
