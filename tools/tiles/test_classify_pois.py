"""Tests for classify_pois: which OSM points become which landmark kind, and the town rule."""
import json

import pytest

from classify_pois import TownIndex, classify, old_kind, run


@pytest.mark.parametrize(
    "tags,expected",
    [
        ({"tourism": "alpine_hut"}, ("hut", None)),
        ({"tourism": "wilderness_hut"}, ("hut", None)),
        ({"amenity": "shelter", "shelter_type": "weather_shelter"}, ("hut", "weather_shelter")),
        ({"amenity": "shelter", "shelter_type": "basic_hut"}, ("hut", "basic_hut")),
        ({"amenity": "shelter", "shelter_type": "rock_shelter"}, ("hut", "rock_shelter")),
        ({"amenity": "shelter"}, ("shelter", None)),
        ({"amenity": "shelter", "shelter_type": "picnic_shelter"}, ("shelter", "picnic_shelter")),
        ({"amenity": "shelter", "shelter_type": "gazebo"}, ("shelter", "gazebo")),
        ({"amenity": "shelter", "shelter_type": "public_transport"}, None),
        ({"natural": "spring"}, ("water", None)),
        ({"amenity": "drinking_water"}, ("water", None)),
        ({"man_made": "water_tap"}, ("water", None)),
        ({"natural": "cave_entrance"}, ("cave", None)),
        ({"mountain_pass": "yes"}, ("pass", None)),
        ({"natural": "saddle"}, ("pass", None)),
        ({"waterway": "waterfall"}, ("waterfall", None)),
        ({"natural": "waterfall"}, ("waterfall", None)),
        ({"tourism": "viewpoint"}, ("viewpoint", None)),
        ({"tourism": "camp_site"}, ("camp", None)),
        ({"highway": "trailhead"}, ("trailhead", None)),
        ({"amenity": "parking"}, ("trailhead", None)),
        ({"amenity": "toilets"}, ("toilets", None)),
        ({"man_made": "survey_point"}, ("beacon", None)),
        ({"historic": "ruins"}, ("history", "ruins")),
        ({"historic": "cannon"}, ("history", "cannon")),
        ({"historic": "fort"}, ("history", "fort")),
        ({"historic": "memorial"}, ("history", "memorial")),
        ({"historic": "monument"}, ("history", "monument")),
        ({"historic": "wreck"}, ("history", "wreck")),
        ({"historic": "archaeological_site"}, ("history", "archaeological_site")),
        ({"historic": "castle"}, ("history", "castle")),
        ({"historic": "tomb"}, ("history", "tomb")),
        ({"historic": "boundary_stone"}, None),
        ({"tourism": "picnic_site"}, ("picnic", None)),
        ({"leisure": "firepit"}, ("picnic", None)),
        ({"amenity": "bbq"}, ("picnic", None)),
        ({"amenity": "cafe"}, ("food", None)),
        ({"amenity": "restaurant"}, ("food", None)),
        ({"tourism": "information", "information": "board"}, ("info", "board")),
        ({"tourism": "information", "information": "map"}, ("info", "map")),
        ({"tourism": "information", "information": "office"}, None),
        ({"tourism": "information"}, None),
        ({"barrier": "gate"}, ("gate", None)),
        ({"barrier": "stile"}, ("gate", None)),
        ({"barrier": "gate", "access": "private"}, None),
        ({"amenity": "bench"}, None),
        ({"amenity": "waste_basket"}, None),
        ({"leisure": "picnic_table"}, None),
    ],
)
def test_classify_table(tags, expected):
    assert classify(tags) == expected


def test_old_kind_is_what_the_previous_profile_called_it():
    assert old_kind({"amenity": "shelter", "shelter_type": "public_transport"}) == "hut"
    assert old_kind({"amenity": "drinking_water"}) == "water"
    assert old_kind({"amenity": "bench"}) is None


SQUARE = [(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0), (0.0, 0.0)]
HOLE = [(0.4, 0.4), (0.6, 0.4), (0.6, 0.6), (0.4, 0.6), (0.4, 0.4)]


def test_town_index():
    town = TownIndex([[SQUARE, HOLE]])
    assert town.contains(0.2, 0.2)
    assert not town.contains(0.5, 0.5)
    assert not town.contains(1.5, 0.5)
    assert not town.contains(-0.1, -0.1)


def point(lon, lat, **tags):
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]}, "properties": tags}


def poly(ring, **tags):
    return {"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [ring]}, "properties": tags}


def write(tmp_path, features):
    p = tmp_path / "in.geojson"
    p.write_text(json.dumps({"type": "FeatureCollection", "features": features}), encoding="utf-8")
    return str(p), str(tmp_path / "out.geojson"), str(tmp_path / "drops.txt")


def kept(out):
    return json.loads(open(out, encoding="utf-8").read())["features"]


def test_run_drops_town_kinds_in_town_only(tmp_path):
    feats = [
        poly([list(c) for c in SQUARE], landuse="residential"),
        point(0.2, 0.2, man_made="water_tap"),
        point(0.3, 0.3, amenity="parking"),
        point(0.25, 0.25, tourism="viewpoint"),
        point(0.7, 0.7, barrier="gate"),
        point(2.0, 2.0, man_made="water_tap"),
        point(2.1, 2.1, amenity="parking"),
    ]
    counts = run(*write(tmp_path, feats))
    assert counts == {"water": 1, "trailhead": 1, "viewpoint": 1}


def test_area_feature_uses_its_centre(tmp_path):
    ring = [[2.0, 2.0], [2.2, 2.0], [2.2, 2.2], [2.0, 2.2], [2.0, 2.0]]
    _, out, _ = args = write(tmp_path, [poly(ring, amenity="parking", name="Kloof Corner")])
    run(*args)
    (f,) = kept(out)
    assert f["geometry"]["type"] == "Point"
    lon, lat = f["geometry"]["coordinates"]
    assert lon == pytest.approx(2.1) and lat == pytest.approx(2.1)
    assert f["properties"]["kind"] == "trailhead"
    assert f["properties"]["name"] == "Kloof Corner"


def test_output_properties_and_minzoom(tmp_path):
    _, out, _ = args = write(
        tmp_path,
        [point(5, 5, man_made="survey_point", ele="1085"), point(6, 6, historic="cannon"), point(7, 7, tourism="alpine_hut")],
    )
    run(*args)
    by = {f["properties"]["kind"]: f for f in kept(out)}
    assert by["beacon"]["properties"]["ele"] == "1085"
    assert by["beacon"]["tippecanoe"] == {"minzoom": 13}
    assert by["history"]["properties"]["subtype"] == "cannon"
    assert by["history"]["tippecanoe"] == {"minzoom": 13}
    assert by["hut"]["tippecanoe"] == {"minzoom": 10}
    assert "subtype" not in by["hut"]["properties"]


def test_drops_report(tmp_path):
    _, _, report = args = write(
        tmp_path,
        [
            point(5, 5, amenity="shelter", name="Old Hut", **{"@id": "n1"}),
            point(6, 6, amenity="shelter", shelter_type="public_transport", **{"@id": "w2"}),
            point(7, 7, tourism="alpine_hut", name="Real Hut", **{"@id": "n3"}),
        ],
    )
    run(*args)
    text = open(report, encoding="utf-8").read()
    assert "n1 hut -> shelter Old Hut" in text
    assert "w2 hut -> dropped" in text
    assert "Real Hut" not in text


def test_drops_report_lists_town_drops(tmp_path):
    _, _, report = args = write(
        tmp_path,
        [poly([list(c) for c in SQUARE], landuse="retail"), point(0.5, 0.5, amenity="drinking_water", name="Mall fountain", **{"@id": "n9"})],
    )
    run(*args)
    assert "n9 water -> dropped (in town) Mall fountain" in open(report, encoding="utf-8").read()
