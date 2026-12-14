"""Heights on network lines and the unjoined-ends report: python -m pytest tools/network/test_network_heights.py"""
import pathlib
import sys

import numpy as np

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import build_network as bn  # noqa: E402

M_LON = 1 / 92_800  # degrees per metre of longitude near -33 deg
M_LAT = 1 / 110_900


def ramp_dem(tmp_path):
    p = tmp_path / 'dem.npy'
    np.save(p, np.add.outer(np.arange(10.0), np.arange(10.0)) * 50 + 300)
    return bn.Dem(str(p), 19.0, -33.1, 19.1, -33.0)


def line(fid, coords):
    return {'type': 'Feature', 'properties': {'id': fid}, 'geometry': {'type': 'LineString', 'coordinates': coords}}


def test_heights_added_to_every_coordinate(tmp_path):
    d = ramp_dem(tmp_path)
    fc = {'type': 'FeatureCollection', 'features': [
        line('a', [[19.01, -33.05], [19.01 + 300 * M_LON, -33.05]]),
        line('b', [[19.05, -33.02], [19.06, -33.03], [19.07, -33.02]]),
    ]}
    out = bn.add_heights(fc, d)
    for f in out['features']:
        assert all(len(c) == 3 for c in f['geometry']['coordinates'])
        assert all(300 <= c[2] <= 1300 for c in f['geometry']['coordinates'])
    assert len(out['features'][0]['geometry']['coordinates']) >= 10


def test_unjoined_ends_listed():
    a_end = [19.01, -33.05]
    fc = {'type': 'FeatureCollection', 'features': [
        line('A', [[19.00, -33.05], a_end]),
        line('B', [[a_end[0], a_end[1] + 10 * M_LAT], [19.02, -33.04]]),
        line('C', [[19.00, -33.05 - 400 * M_LAT], [19.00, -33.07]]),
    ]}
    found = {(fid, which) for fid, which, _ in bn.unjoined_ends(fc, 25)}
    assert ('C', 'start') in found
    assert ('A', 'end') not in found
    assert ('B', 'start') not in found
    # A trailhead end with nothing near is listed too: the report is read, not enforced.
    assert ('B', 'end') in found
