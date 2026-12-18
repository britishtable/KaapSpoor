"""Tests for clip_to_region.py: a region's vector tiles end at the region's own box."""
import mapbox_vector_tile
import pytest
from shapely.geometry import LineString, MultiLineString, MultiPoint, Point, Polygon, shape

from clip_to_region import _valid, box_in_tile, clip_tile

# Zoom 0 is one tile for the whole world: the box below is its north-east quarter exactly,
# which in tile units (y down, extent 4096) is x 2048..4096, y 0..2048.
Z, X, Y = 0, 0, 0
BOX = (0.0, 0.0, 180.0, 85.0511287798066)
OPTS = {"y_coord_down": True, "extents": 4096}


def tile(features, name="roads"):
    return mapbox_vector_tile.encode([{"name": name, "features": features}], default_options=OPTS)


def read(data):
    return mapbox_vector_tile.decode(data, default_options={"y_coord_down": True})


def feature(geometry, **properties):
    return {"geometry": geometry, "properties": properties}


def inside(geometry):
    west, north, east, south = 2048 - 1, 0 - 1, 4096 + 1, 2048 + 1
    minx, miny, maxx, maxy = shape(geometry).bounds
    return minx >= west and maxx <= east and miny >= north and maxy <= south


def test_the_box_is_found_in_the_tiles_own_units():
    west, north, east, south = box_in_tile(Z, X, Y, BOX, 4096)
    assert (round(west), round(north), round(east), round(south)) == (2048, 0, 4096, 2048)


def test_point_outside_the_box_is_dropped():
    out = read(clip_tile(tile([feature(Point(100, 100), name="out"), feature(Point(3000, 1000), name="in")]), Z, X, Y, BOX))
    assert [f["properties"]["name"] for f in out["roads"]["features"]] == ["in"]


def test_line_crossing_the_edge_is_cut_at_it():
    out = read(clip_tile(tile([feature(LineString([(1000, 1000), (3000, 1000)]), highway="trunk")]), Z, X, Y, BOX))
    (only,) = out["roads"]["features"]
    assert inside(only["geometry"])
    assert shape(only["geometry"]).length == 3000 - 2048
    assert only["properties"] == {"highway": "trunk"}


def test_polygon_crossing_the_edge_is_cut_and_still_valid():
    square = Polygon([(1000, 500), (3000, 500), (3000, 1500), (1000, 1500)])
    out = read(clip_tile(tile([feature(square, natural="wood")], "landcover"), Z, X, Y, BOX))
    (only,) = out["landcover"]["features"]
    cut = shape(only["geometry"])
    assert cut.is_valid and inside(only["geometry"])
    assert cut.area == (3000 - 2048) * 1000


def test_feature_inside_is_unchanged():
    line = LineString([(2500, 100), (3500, 1900)])
    before = read(tile([feature(line, highway="path", name="Kloof", sac_scale="T2")]))
    after = read(clip_tile(tile([feature(line, highway="path", name="Kloof", sac_scale="T2")]), Z, X, Y, BOX))
    assert after["roads"]["features"][0]["geometry"] == before["roads"]["features"][0]["geometry"]
    assert after["roads"]["features"][0]["properties"] == {"highway": "path", "name": "Kloof", "sac_scale": "T2"}


def test_tile_wholly_outside_returns_none():
    assert clip_tile(tile([feature(Point(100, 3000)), feature(LineString([(0, 2500), (1000, 4000)]))]), Z, X, Y, BOX) is None


def test_layer_names_and_extent_are_kept():
    two = mapbox_vector_tile.encode(
        [
            {"name": "roads", "features": [feature(Point(3000, 1000))]},
            {"name": "peaks", "features": [feature(Point(3100, 1100), ele="1086")]},
        ],
        default_options=OPTS,
    )
    out = read(clip_tile(two, Z, X, Y, BOX))
    assert sorted(out) == ["peaks", "roads"]
    assert out["roads"]["extent"] == 4096 and out["peaks"]["extent"] == 4096


def test_a_gzipped_tile_comes_back_gzipped():
    import gzip

    packed = gzip.compress(tile([feature(Point(3000, 1000), name="in")]))
    out = clip_tile(packed, Z, X, Y, BOX)
    assert out[:2] == b"\x1f\x8b"
    assert read(gzip.decompress(out))["roads"]["features"][0]["properties"] == {"name": "in"}


def _mbtiles(path, as_view):
    """A two-tile file: (0,0,0) holds a point inside the box, (1,0,0) lies wholly outside it."""
    import sqlite3

    db = sqlite3.connect(path)
    inside_tile = tile([feature(Point(3000, 1000), name="in"), feature(Point(100, 100), name="out")])
    # Zoom 1, column 0, TMS row 0 is the south-west quarter of the world: none of the box.
    outside_tile = tile([feature(Point(2000, 2000), name="far")])
    rows = [(0, 0, 0, inside_tile), (1, 0, 0, outside_tile)]
    if as_view:
        # The layout tile-join writes: tiles is a view over two tables.
        db.execute("CREATE TABLE map (zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_id TEXT)")
        db.execute("CREATE TABLE images (tile_data BLOB, tile_id TEXT)")
        db.execute(
            "CREATE VIEW tiles AS SELECT map.zoom_level AS zoom_level, map.tile_column AS tile_column, "
            "map.tile_row AS tile_row, images.tile_data AS tile_data FROM map JOIN images ON images.tile_id = map.tile_id"
        )
        for i, (z, x, y, data) in enumerate(rows):
            db.execute("INSERT INTO map VALUES (?,?,?,?)", (z, x, y, str(i)))
            db.execute("INSERT INTO images VALUES (?,?)", (data, str(i)))
    else:
        db.execute("CREATE TABLE tiles (zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_data BLOB)")
        db.executemany("INSERT INTO tiles VALUES (?,?,?,?)", rows)
    db.execute("CREATE TABLE metadata (name TEXT, value TEXT)")
    db.execute("INSERT INTO metadata VALUES ('name', 'kept')")
    db.commit()
    db.close()


@pytest.mark.parametrize("as_view", [False, True])
def test_a_whole_file_is_cut_in_place_whichever_way_its_tiles_are_stored(tmp_path, as_view):
    import sqlite3

    from clip_to_region import clip_mbtiles

    path = str(tmp_path / "t.mbtiles")
    _mbtiles(path, as_view)
    assert clip_mbtiles(path, BOX) == (1, 1)
    db = sqlite3.connect(path)
    rows = db.execute("SELECT zoom_level, tile_column, tile_row, tile_data FROM tiles").fetchall()
    assert [(z, x, y) for z, x, y, _ in rows] == [(0, 0, 0)]
    assert [f["properties"]["name"] for f in read(bytes(rows[0][3]))["roads"]["features"]] == ["in"]
    assert db.execute("SELECT value FROM metadata WHERE name='name'").fetchone() == ("kept",)


def test_a_broken_polygon_is_mended_whole_not_cut_down():
    # A bow-tie: two triangles of 10 000 square units each, meeting at a point. Mending it by
    # buffering keeps one of them and silently drops the other.
    bow = Polygon([(2100, 100), (2300, 300), (2300, 100), (2100, 300)])
    assert not bow.is_valid
    mended = _valid(bow)
    assert mended.is_valid
    assert mended.area == pytest.approx(20000)


def test_a_hole_is_kept_when_its_polygon_is_cut():
    # A lake with an island: the cut takes the lake's west end and leaves the island in it.
    lake = Polygon(
        [(1000, 500), (3000, 500), (3000, 1500), (1000, 1500)],
        [[(2500, 800), (2800, 800), (2800, 1200), (2500, 1200)]],
    )
    out = read(clip_tile(tile([feature(lake, name="lake")]), Z, X, Y, BOX))
    [f] = out["roads"]["features"]
    cut = shape(f["geometry"])
    assert cut.is_valid and inside(f["geometry"])
    assert len(cut.interiors) == 1
    assert cut.area == pytest.approx((3000 - 2048) * 1000 - 300 * 400)


def test_only_the_parts_inside_are_kept_of_a_feature_in_several_parts():
    paths = MultiLineString([[(100, 100), (500, 500)], [(2500, 100), (3000, 600)]])
    huts = MultiPoint([(100, 100), (3000, 1000), (3500, 1500)])
    out = read(clip_tile(tile([feature(paths, name="paths"), feature(huts, name="huts")]), Z, X, Y, BOX))
    by_name = {f["properties"]["name"]: shape(f["geometry"]) for f in out["roads"]["features"]}
    assert by_name["paths"].length == pytest.approx(LineString([(2500, 100), (3000, 600)]).length)
    assert sorted(p.coords[0] for p in getattr(by_name["huts"], "geoms", [by_name["huts"]])) == [(3000.0, 1000.0), (3500.0, 1500.0)]
    assert all(inside(f["geometry"]) for f in out["roads"]["features"])


def test_a_features_id_is_kept():
    # An id of 0 cannot be told from no id once a tile is read (the reader gives 0 for both),
    # so 0 is written as no id. Map data never numbers a feature 0, and the app reads none.
    with_id = dict(feature(Point(3000, 1000), name="seven"), id=7)
    out = read(clip_tile(tile([with_id, feature(Point(3100, 1000), name="none")]), Z, X, Y, BOX))
    assert {f["properties"]["name"]: f["id"] for f in out["roads"]["features"]} == {"seven": 7, "none": 0}
