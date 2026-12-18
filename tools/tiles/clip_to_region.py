#!/usr/bin/env python3
"""Ends a region's vector tiles at the region's own box.

Planetiler's --bounds (and tippecanoe's tile selection) decide which tiles are built, not
where their features end: an edge tile still carries whole roads, paths and landcover out to
the tile's own edge, far past the region at low zooms. While each region was a sealed map a
grey mask hid that. On the country backdrop there is no mask, so the overflow is cut here.

    clip_to_region.py <tiles.mbtiles> <west> <south> <east> <north>

rewrites every tile of the MBTiles file in place and deletes the tiles left empty. The build
scripts convert a .pmtiles to .mbtiles for this (tile-join) and back (pmtiles convert).
Raster archives need none of it: GDAL cuts those exactly.
"""
import gzip
import math
import sqlite3
import sys

import mapbox_vector_tile
from shapely.geometry import box, shape
from shapely.geometry.base import BaseGeometry
from shapely.validation import make_valid

Box = tuple[float, float, float, float]  # west, south, east, north, in degrees

# Tile units with y running down, as the tile itself stores them: no flipping either way.
_READ = {"y_coord_down": True}
_POINTS = ("Point", "MultiPoint")
_LINES = ("LineString", "MultiLineString")
_AREAS = ("Polygon", "MultiPolygon")


def box_in_tile(z: int, x: int, y: int, region: Box, extent: int) -> tuple[float, float, float, float]:
    """The region's box in one tile's own units: (west, north, east, south), y down."""
    west, south, east, north = region
    n = 2**z

    def col(lon: float) -> float:
        return ((lon + 180.0) / 360.0 * n - x) * extent

    def row(lat: float) -> float:
        rad = math.radians(lat)
        return ((1.0 - math.asinh(math.tan(rad)) / math.pi) / 2.0 * n - y) * extent

    return col(west), row(north), col(east), row(south)


def _same_kind(cut: BaseGeometry, kind: str) -> BaseGeometry | None:
    """What is left of a geometry after the cut, of its own kind only.

    A line that only touches the box leaves a point, and an area a line: neither is the
    feature any more, so it is dropped.
    """
    if cut.is_empty:
        return None
    wanted = _POINTS if kind in _POINTS else _LINES if kind in _LINES else _AREAS
    if cut.geom_type in wanted:
        return cut
    if cut.geom_type == "GeometryCollection":
        parts = [g for g in cut.geoms if g.geom_type in wanted and not g.is_empty]
        if parts:
            from shapely.ops import unary_union

            return unary_union(parts)
    return None


def _valid(geometry: BaseGeometry) -> BaseGeometry:
    """A geometry that can be cut: a tile's rounding leaves some polygons crossing themselves.

    Mended whole. Buffering by nothing, the usual trick, keeps one lobe of a polygon that
    crosses itself and silently drops the rest.
    """
    return geometry if geometry.is_valid else make_valid(geometry)


def clip_tile(data: bytes, z: int, x: int, y: int, region: Box) -> bytes | None:
    """One tile with everything outside the region's box cut away; None when nothing is left.

    Layer names, extents, attributes and feature ids are kept. A gzipped tile comes back
    gzipped. An id of 0 is written as no id: the reader gives 0 for both, and no id is the
    one that is always true of map data, which never numbers a feature 0.
    """
    zipped = data[:2] == b"\x1f\x8b"
    layers = mapbox_vector_tile.decode(gzip.decompress(data) if zipped else data, default_options=_READ)
    out = []
    for name, layer in layers.items():
        extent = layer.get("extent", 4096)
        west, north, east, south = box_in_tile(z, x, y, region, extent)
        inside = box(west, north, east, south)
        kept = []
        for f in layer["features"]:
            cut = _same_kind(_valid(shape(f["geometry"])).intersection(inside), f["geometry"]["type"])
            if cut is None:
                continue
            feature = {"geometry": cut, "properties": f["properties"]}
            if f.get("id"):
                feature["id"] = f["id"]
            kept.append(feature)
        if kept:
            out.append({"name": name, "features": kept, "extent": extent})
    if not out:
        return None
    encoded = mapbox_vector_tile.encode(
        [{"name": layer["name"], "features": layer["features"]} for layer in out],
        per_layer_options={layer["name"]: {"extents": layer["extent"], "y_coord_down": True} for layer in out},
    )
    return gzip.compress(encoded) if zipped else encoded


def clip_mbtiles(path: str, region: Box) -> tuple[int, int]:
    """Clips every tile of an MBTiles file in place. Returns (tiles kept, tiles removed).

    The file's `tiles` may be a plain table or, as tile-join writes it, a view over `map`
    and `images` that shares identical tiles. Either way it leaves as a plain table: two
    tiles that were identical before the cut need not be after it.
    """
    db = sqlite3.connect(path)
    rows = db.execute("SELECT zoom_level, tile_column, tile_row, tile_data FROM tiles").fetchall()
    kind = db.execute("SELECT type FROM sqlite_master WHERE name='tiles'").fetchone()[0]
    db.execute(f"DROP {'VIEW' if kind == 'view' else 'TABLE'} tiles")
    if kind == "view":
        db.execute("DROP TABLE IF EXISTS map")
        db.execute("DROP TABLE IF EXISTS images")
    db.execute("CREATE TABLE tiles (zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_data BLOB)")
    kept = removed = 0
    for z, column, tms_row, data in rows:
        # MBTiles counts rows from the south (TMS); the maths above counts from the north.
        cut = clip_tile(bytes(data), z, column, 2**z - 1 - tms_row, region)
        if cut is None:
            removed += 1
            continue
        db.execute("INSERT INTO tiles VALUES (?,?,?,?)", (z, column, tms_row, cut))
        kept += 1
    db.execute("CREATE UNIQUE INDEX tile_index ON tiles (zoom_level, tile_column, tile_row)")
    db.commit()
    db.execute("VACUUM")
    db.close()
    return kept, removed


def main(argv: list[str]) -> int:
    if len(argv) != 6:
        print(__doc__, file=sys.stderr)
        return 2
    path = argv[1]
    west, south, east, north = (float(v) for v in argv[2:6])
    kept, removed = clip_mbtiles(path, (west, south, east, north))
    print(f"{path}: {kept} tiles cut to {west},{south},{east},{north}; {removed} left empty and removed")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
