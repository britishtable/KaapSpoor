"""After a trip: turn a recorded GPX into solid network lines.

Usage:
  python tools/network/import-recorded.py <track.gpx> [--network data/network-hex-river.geojson]
        [--spec tools/network/hex-river-routes.json] [--cover 0.7] [--apply]

Splits the track by local day (SAST), and reports, for each day, the approximate network legs it
covers: a leg counts when at least 70 % of its length lies within 60 m of the track. With --apply,
each covered leg becomes a recorded leg (basis 'track') that follows the track between the points
nearest the leg's ends, and the GPX is copied into data/trips/. Then rebuild with build_network.py.
"""
import json
import math
import pathlib
import re
import shutil
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from build_network import gpx_points, local_day  # noqa: E402

NEAR_M = 60
COVER = 0.70
MX = 111320 * math.cos(math.radians(33.45))
MY = 110540


def metres(a, b):
    return math.hypot((a[0] - b[0]) * MX, (a[1] - b[1]) * MY)


def read_gpx(path):
    return gpx_points(open(path, encoding='utf-8').read())


def split_days(pts):
    days = {}
    for lon, lat, when in pts:
        key = local_day(when) if when else 'undated'
        days.setdefault(key, []).append([lon, lat])
    return days


def leg_index(leg_id, route_id, n_legs):
    """Which of a route's legs a network feature is: '<route>-<n>' is leg n, a bare route id leg 1."""
    if leg_id == route_id or n_legs == 1:
        return 0
    tail = leg_id[len(route_id) + 1:] if leg_id.startswith(route_id + '-') else ''
    return int(tail) - 1 if tail.isdigit() else 0


def best_matches(matches):
    """One match per leg: when two days cover the same leg, the day that covers more of it."""
    best = {}
    for m in matches:
        if m[0] not in best or m[3] > best[m[0]][3]:
            best[m[0]] = m
    return list(best.values())


def near_track(p, track, step=5):
    # Coarse first pass over every step-th point, then exact near the best.
    best = min(range(0, len(track), step), key=lambda i: metres(p, track[i]))
    lo, hi = max(0, best - step), min(len(track), best + step + 1)
    i = min(range(lo, hi), key=lambda k: metres(p, track[k]))
    return i, metres(p, track[i])


def coverage(leg, track):
    total = covered = 0.0
    for a, b in zip(leg, leg[1:]):
        L = metres(a, b)
        total += L
        if near_track(a, track)[1] <= NEAR_M and near_track(b, track)[1] <= NEAR_M:
            covered += L
    return covered / total if total else 0.0


def main():
    args = sys.argv[1:]
    gpx = args[0]
    net_path = args[args.index('--network') + 1] if '--network' in args else 'data/network-hex-river.geojson'
    spec_path = args[args.index('--spec') + 1] if '--spec' in args else 'tools/network/hex-river-routes.json'
    apply = '--apply' in args
    global COVER
    if '--cover' in args:
        COVER = float(args[args.index('--cover') + 1])
    net = json.load(open(net_path, encoding='utf-8'))
    legs = [f for f in net['features'] if f['properties']['basis'] == 'approximate']
    pts = read_gpx(gpx)
    print(f'{gpx}: {len(pts)} points')
    matches = []
    for day, track in sorted(split_days(pts).items()):
        print(f'  {day}: {len(track)} points')
        scored = []
        for f in legs:
            c = coverage(f['geometry']['coordinates'], track)
            scored.append((c, f['properties']['id']))
            if c >= COVER:
                coords = f['geometry']['coordinates']
                ia, _ = near_track(coords[0], track)
                ib, _ = near_track(coords[-1], track)
                fid = f['properties']['id']
                route = f['properties'].get('route') or re.sub(r'-\d+$', '', fid)
                matches.append((fid, route, day, c, track[ia], track[ib]))
                print(f'    covers {f["properties"]["id"]} ({c:.0%})')
        best = sorted(scored, reverse=True)[:3]
        if best and best[0][0] < COVER:
            print('    nothing covered; closest: ' + ', '.join(f'{i} ({c:.0%})' for c, i in best if c > 0))
    matches = best_matches(matches)
    if not apply or not matches:
        print('report only' if not apply else 'nothing to apply')
        return
    dest = f'data/trips/{gpx.replace(chr(92), "/").rsplit("/", 1)[-1]}'
    if dest != gpx.replace(chr(92), '/'):
        shutil.copyfile(gpx, dest)
    spec = json.load(open(spec_path, encoding='utf-8'))
    for leg_id, route_id, day, _, a, b in matches:
        r = next(r for r in spec['routes'] if r['id'] == route_id)
        idx = leg_index(leg_id, route_id, len(r['legs']))
        r['legs'][idx] = {k: v for k, v in r['legs'][idx].items() if k in ('from', 'to')}
        r['legs'][idx].update(gpx=dest, between=[a, b])
        if day != 'undated':
            r['legs'][idx]['day'] = day
        r['source'] = r.get('source', '') + f' Recorded track {dest.rsplit("/", 1)[-1]} replaces the approximate line.'
        print(f'  {leg_id}: now follows {dest}')
    json.dump(spec, open(spec_path, 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
    print('spec updated; rebuild with build_network.py')


if __name__ == '__main__':
    main()
