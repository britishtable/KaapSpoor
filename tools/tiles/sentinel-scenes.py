"""Print the least cloudy recent Sentinel-2 L2A scenes covering a bbox: date<TAB>visual URL.

Usage: python3 -I sentinel-scenes.py W,S,E,N
Earth Search (Element 84) STAC on AWS; summer months, cloud cover under 5 %, one scene per MGRS tile.
"""
import json, sys, urllib.request
bbox = [float(v) for v in sys.argv[1].split(',')]
body = {
    "collections": ["sentinel-2-l2a"], "bbox": bbox, "limit": 200,
    "datetime": "2024-11-01T00:00:00Z/2026-03-31T23:59:59Z",
    "query": {"eo:cloud_cover": {"lt": 5}},
    "sortby": [{"field": "properties.eo:cloud_cover", "direction": "asc"}],
}
req = urllib.request.Request("https://earth-search.aws.element84.com/v1/search",
                             data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
feats = json.load(urllib.request.urlopen(req, timeout=60))["features"]
best = {}
for f in feats:
    p = f["properties"]
    month = int(p["datetime"][5:7])
    if month not in (11, 12, 1, 2, 3):
        continue
    tile = p.get("grid:code") or p.get("s2:mgrs_tile") or f["id"].split("_")[1]
    if tile not in best:
        best[tile] = f
for tile, f in sorted(best.items(), key=lambda kv: kv[1]["properties"]["eo:cloud_cover"]):
    print(f'{f["properties"]["datetime"][:10]} {tile} cc={f["properties"]["eo:cloud_cover"]:.2f}\t{f["assets"]["visual"]["href"]}')
