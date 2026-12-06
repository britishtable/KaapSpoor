"""Edge cases of the post-trip import: python -m pytest tools/network/test_import_recorded.py"""
import importlib.util
import json
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
sys.path.insert(0, str(HERE))
spec = importlib.util.spec_from_file_location('import_recorded', HERE / 'import-recorded.py')
ir = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ir)
import build_network as bn  # noqa: E402


def gpx(tmp_path, body):
    p = tmp_path / 't.gpx'
    p.write_text(f'<gpx><trk><trkseg>{body}</trkseg></trk></gpx>', encoding='utf-8')
    return str(p)


def test_reads_points_whatever_the_attribute_order(tmp_path):
    path = gpx(tmp_path, '<trkpt lon="19.4" lat="-33.5"><time>2026-12-10T06:00:00Z</time></trkpt>'
                         '<trkpt lat="-33.6" lon="19.5"/>')
    pts = ir.read_gpx(path)
    assert [(p[0], p[1]) for p in pts] == [(19.4, -33.5), (19.5, -33.6)]
    assert bn.gpx_track(path) == [[19.4, -33.5], [19.5, -33.6]]


def test_a_leg_slice_stays_within_its_own_day(tmp_path):
    # Day 1 passes the hut going out; day 2 comes back past it. The slice for day 2 must not
    # reach back into day 1.
    body = ''.join(f'<trkpt lat="-33.5" lon="{19.4 + i * 0.001:.3f}"><time>2026-12-10T{8 + i:02d}:00:00Z</time></trkpt>' for i in range(5))
    body += ''.join(f'<trkpt lat="-33.5" lon="{19.404 - i * 0.001:.3f}"><time>2026-12-11T{8 + i:02d}:00:00Z</time></trkpt>' for i in range(5))
    path = gpx(tmp_path, body)
    pts = bn.gpx_track(path, day='2026-12-11')
    assert pts[0] == [19.404, -33.5] and len(pts) == 5


def test_leg_index_of_a_one_leg_route_and_of_numbered_legs():
    assert ir.leg_index('hoare-perry', 'hoare-perry', 1) == 0
    assert ir.leg_index('hoare-perry-2', 'hoare-perry', 3) == 1
    assert ir.leg_index('pells-perry-west', 'pells-perry-west', 1) == 0


def test_two_days_covering_one_leg_keep_the_better():
    m = ir.best_matches([('a-1', 'a', 'day1', 0.75, [0, 0], [1, 1]), ('a-1', 'a', 'day2', 0.9, [2, 2], [3, 3])])
    assert m == [('a-1', 'a', 'day2', 0.9, [2, 2], [3, 3])]
