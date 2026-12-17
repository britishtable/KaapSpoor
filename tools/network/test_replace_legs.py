"""Walked legs replacing guessed ones in place: python -m pytest tools/network/test_replace_legs.py"""
import copy
import json
import pathlib
import sys

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import build_network as bn  # noqa: E402

ROOT = pathlib.Path(__file__).parents[2]


def dem(tmp_path):
    p = tmp_path / 'dem.npy'
    np.save(p, np.add.outer(np.arange(20.0), np.arange(20.0)) * 10 + 300)
    return bn.Dem(str(p), 19.0, -33.1, 19.1, -33.0)


def gpx(tmp_path, pts):
    p = tmp_path / 'walk.gpx'
    body = ''.join(f'<trkpt lat="{la}" lon="{lo}"/>' for lo, la in pts)
    p.write_text(f'<gpx><trk><name>w</name><trkseg>{body}</trkseg></trk></gpx>', encoding='utf-8')
    return str(p).replace('\\', '/')


def feat(fid, route, basis, coords, **props):
    return {'type': 'Feature', 'properties': {'id': fid, 'route': route, 'name': route, 'source': 'S.', 'basis': basis,
                                              'routeBasis': 'mixed', **props},
            'geometry': {'type': 'LineString', 'coordinates': coords}}


def test_only_the_named_leg_changes_and_it_meets_its_own_ends(tmp_path):
    walk = [[19.01 + i * 0.002, -33.05 + (0.0003 if i % 2 else 0)] for i in range(30)]
    a, b = [19.0205, -33.0497], [19.0595, -33.0502]
    path = gpx(tmp_path, walk)
    fc = {'type': 'FeatureCollection', 'features': [
        feat('r-1', 'r', 'osm', [[19.0, -33.05, 400.0], a + [410.0]]),
        feat('r-2', 'r', 'approximate', [a + [410.0], [19.04, -33.06, 420.0], b + [430.0]], note='Guess. Line placed.'),
        feat('other', 'other', 'approximate', [b + [430.0], [19.08, -33.04, 500.0]]),
    ]}
    before = copy.deepcopy(fc)
    routes = [{'id': 'r', 'name': 'r', 'source': 'S.', 'legs': [
        {'osm': [[19.0, -33.05], a]},
        {'note': 'Guess.', 'gpx': path, 'between': [a, b]}]}]
    out = bn.replace_legs(fc, routes, ['r-2'], dem(tmp_path))
    f0, f1, f2 = out['features']
    assert f0 == before['features'][0] and f2 == before['features'][2]
    c = f1['geometry']['coordinates']
    assert c[0][:2] == a and c[-1][:2] == b
    assert all(len(p) == 3 for p in c)
    assert f1['properties']['basis'] == 'track' and f1['properties']['note'] == 'Guess.'
    assert f1['properties']['source'].endswith('Recorded GPX: walk.gpx')
    assert {f0['properties']['routeBasis'], f1['properties']['routeBasis']} == {'mixed'}


def test_a_leg_the_spec_still_guesses_is_refused(tmp_path):
    fc = {'type': 'FeatureCollection', 'features': [feat('g', 'g', 'approximate', [[19.0, -33.0, 1.0], [19.01, -33.0, 1.0]])]}
    routes = [{'id': 'g', 'name': 'g', 'legs': [{'approx': [[19.0, -33.0], [19.01, -33.0]]}]}]
    try:
        bn.replace_legs(fc, routes, ['g'], dem(tmp_path))
    except SystemExit as e:
        assert 'not a gpx leg' in str(e)
    else:
        raise AssertionError('expected a refusal')


def test_the_hex_legs_under_the_traverse_follow_the_walk():
    net = json.load(open(ROOT / 'data/network-hex-river.geojson', encoding='utf-8'))
    by = {f['properties']['id']: f for f in net['features']}
    walk = bn.gpx_track(str(ROOT / 'data/multi-day/hex-traverse.gpx'))
    for fid in ('pells-perry-2', 'perry-pulpit', 'pulpit-thomas'):
        f = by[fid]
        assert f['properties']['basis'] == 'track'
        assert bn.overlaps_existing([c[:2] for c in f['geometry']['coordinates']], [walk], within_m=50) > 0.95
    # The two mapped legs under the walk stay mapped.
    assert by['fairy-glen-thomas']['properties']['basis'] == 'osm'
    assert by['pells-perry-1']['properties']['basis'] == 'osm'
