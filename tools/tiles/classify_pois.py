"""Sorts OSM points into the map's landmark kinds, for the trails archive's `pois` layer.

Input is `osmium export` GeoJSON: the candidate points and areas, plus built-up land
(`landuse=residential|commercial|retail|industrial`). Output is one point per kept
landmark with properties kind, name, ele and subtype, and a tippecanoe minzoom.

A bus shelter is not a hut: shelters count as huts only when their type says so, and
public-transport shelters are dropped. Trailheads (parking), toilets, water and gates
also fill the suburbs, so those are kept only outside built-up land.

    python3 classify_pois.py <features.geojson> <out.geojson> <drops.txt>
"""
import json
import sys
from collections import Counter

import numpy as np

# The kinds the town rule applies to.
TOWN_RULE_KINDS = {"trailhead", "toilets", "water", "gate"}
TOWN_LANDUSE = {"residential", "commercial", "retail", "industrial"}

# The zoom each kind first draws at (style.ts POI_KINDS uses the same values).
MINZOOM = {
    "hut": 10, "water": 12, "pass": 11, "viewpoint": 12, "cave": 12, "camp": 14, "waterfall": 12,
    "gate": 14, "trailhead": 13, "beacon": 13, "toilets": 14, "history": 13, "picnic": 14,
    "food": 14, "info": 15, "shelter": 14,
}

HUT_SHELTERS = {"weather_shelter", "basic_hut", "rock_shelter"}
HISTORIC = {"ruins", "fort", "cannon", "memorial", "monument", "wreck", "archaeological_site", "castle", "tomb"}
INFO = {"board", "map"}


def classify(tags):
    """(kind, subtype) for a feature's tags, or None when it is not a landmark."""
    t = tags.get
    if t("tourism") in ("alpine_hut", "wilderness_hut"):
        return ("hut", None)
    if t("amenity") == "shelter":
        st = t("shelter_type")
        if st == "public_transport":
            return None
        return ("hut", st) if st in HUT_SHELTERS else ("shelter", st)
    if t("natural") == "spring" or t("amenity") == "drinking_water" or t("man_made") == "water_tap":
        return ("water", None)
    if t("natural") == "cave_entrance":
        return ("cave", None)
    if t("mountain_pass") == "yes" or t("natural") == "saddle":
        return ("pass", None)
    if t("waterway") == "waterfall" or t("natural") == "waterfall":
        return ("waterfall", None)
    if t("tourism") == "viewpoint":
        return ("viewpoint", None)
    if t("tourism") == "camp_site":
        return ("camp", None)
    if t("highway") == "trailhead" or t("amenity") == "parking":
        return ("trailhead", None)
    if t("amenity") == "toilets":
        return ("toilets", None)
    if t("man_made") == "survey_point":
        return ("beacon", None)
    if t("historic") in HISTORIC:
        return ("history", t("historic"))
    if t("tourism") == "picnic_site" or t("leisure") == "firepit" or t("amenity") == "bbq":
        return ("picnic", None)
    if t("amenity") in ("cafe", "restaurant"):
        return ("food", None)
    if t("tourism") == "information" and t("information") in INFO:
        return ("info", t("information"))
    if t("barrier") in ("gate", "stile", "kissing_gate") and t("access") != "private":
        return ("gate", None)
    return None


def old_kind(tags):
    """What the previous Planetiler profile called a feature: only hut and water are reported."""
    t = tags.get
    if t("tourism") in ("alpine_hut", "wilderness_hut") or t("amenity") == "shelter":
        return "hut"
    if t("natural") == "spring" or t("amenity") == "drinking_water" or t("man_made") == "water_tap":
        return "water"
    return None


class TownIndex:
    """Built-up polygons, bucketed by a 0.01° grid so each point tests only its cell's polygons."""

    CELL = 0.01

    def __init__(self, polygons):
        self.polys = [[np.asarray(r, dtype=float) for r in p] for p in polygons]
        self.grid = {}
        for i, p in enumerate(self.polys):
            outer = p[0]
            x0, y0 = np.floor(outer.min(axis=0) / self.CELL).astype(int)
            x1, y1 = np.floor(outer.max(axis=0) / self.CELL).astype(int)
            for gx in range(x0, x1 + 1):
                for gy in range(y0, y1 + 1):
                    self.grid.setdefault((gx, gy), []).append(i)

    @staticmethod
    def _in_ring(ring, x, y):
        xs, ys = ring[:, 0], ring[:, 1]
        xj, yj = np.roll(xs, 1), np.roll(ys, 1)
        crosses = (ys > y) != (yj > y)
        with np.errstate(divide="ignore", invalid="ignore"):
            xi = (xj - xs) * (y - ys) / (yj - ys) + xs
        return bool(np.count_nonzero(crosses & (x < xi)) % 2)

    def contains(self, lon, lat):
        key = (int(np.floor(lon / self.CELL)), int(np.floor(lat / self.CELL)))
        for i in self.grid.get(key, ()):
            p = self.polys[i]
            if self._in_ring(p[0], lon, lat) and not any(self._in_ring(h, lon, lat) for h in p[1:]):
                return True
        return False


def _rings(geom):
    if geom["type"] == "Polygon":
        return [geom["coordinates"]]
    if geom["type"] == "MultiPolygon":
        return geom["coordinates"]
    return []


def _centre(geom):
    """A point for the feature: the point itself, or the area-weighted centroid of its largest polygon."""
    if geom["type"] == "Point":
        return tuple(geom["coordinates"][:2])
    polys = _rings(geom)
    if not polys:
        c = np.asarray(geom["coordinates"], dtype=float).reshape(-1, 2)
        return tuple(c.mean(axis=0))
    best = None
    for p in polys:
        r = np.asarray(p[0], dtype=float)
        x, y = r[:, 0], r[:, 1]
        cross = x[:-1] * y[1:] - x[1:] * y[:-1]
        a = cross.sum() / 2
        if a == 0:
            c = (x.mean(), y.mean())
        else:
            c = (((x[:-1] + x[1:]) * cross).sum() / (6 * a), ((y[:-1] + y[1:]) * cross).sum() / (6 * a))
        if best is None or abs(a) > best[0]:
            best = (abs(a), c)
    return best[1]


def run(features_geojson, out_geojson, report_path):
    feats = json.load(open(features_geojson, encoding="utf-8"))["features"]
    town = TownIndex(
        [p for f in feats if (f.get("properties") or {}).get("landuse") in TOWN_LANDUSE for p in _rings(f["geometry"])]
    )
    out, counts, drops = [], Counter(), []
    for f in feats:
        tags = f.get("properties") or {}
        got = classify(tags)
        lon, lat = _centre(f["geometry"])
        reason = None
        if got and got[0] in TOWN_RULE_KINDS and town.contains(lon, lat):
            reason, got = "dropped (in town)", None
        old = old_kind(tags)
        if old and (got is None or got[0] != old):
            drops.append(f"{tags.get('@id', '?')} {old} -> {reason or (got[0] if got else 'dropped')} {tags.get('name', '')}".rstrip())
        if not got:
            continue
        kind, subtype = got
        props = {"kind": kind}
        for k in ("name", "ele"):
            if tags.get(k):
                props[k] = tags[k]
        if subtype:
            props["subtype"] = subtype
        out.append({
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [lon, lat]},
            "properties": props,
            "tippecanoe": {"minzoom": MINZOOM[kind]},
        })
        counts[kind] += 1
    json.dump({"type": "FeatureCollection", "features": out}, open(out_geojson, "w", encoding="utf-8"))
    open(report_path, "w", encoding="utf-8").write("\n".join(drops) + ("\n" if drops else ""))
    return dict(counts)


if __name__ == "__main__":
    counts = run(*sys.argv[1:4])
    for k, v in sorted(counts.items(), key=lambda kv: -kv[1]):
        print(f"{v:6d} {k}")
