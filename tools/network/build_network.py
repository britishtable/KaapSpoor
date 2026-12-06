"""Build data/network-<region>.geojson from a route spec, OSM and the DEM.

Usage:
  python tools/network/build_network.py <spec.json> <osm.geojson> <dem.npy> W S E N <out.geojson>

<osm.geojson> is `osmium export --add-unique-id=type_id` of the region; <dem.npy> is the
region DEM warped to the bbox W S E N (see the export step in the README).

Each spec route is a list of legs, and each leg becomes ONE feature with one basis:
  {"osm": [[lon, lat], ...]}     shortest walk over OSM ways through the points, in order.
                                 A point more than SNAP_M from any way node fails the build:
                                 a leg that has to jump to reach the map is not an osm leg.
  {"approx": [[lon, lat], ...]}  least-time line over the DEM through the points (Tobler's
                                 hiking function, cliffs penalised). It is a guess at the line
                                 the description implies, and is labelled so on the map.
"""
import heapq
import json
import math
import sys

import networkx as nx
import numpy as np

SNAP_M = 120
WALKABLE = {'path', 'footway', 'steps', 'bridleway', 'track', 'unclassified', 'service', 'residential', 'tertiary'}
LAT0 = math.radians(-33.4)
MX = 111320 * math.cos(LAT0)  # metres per degree of longitude here
MY = 110540


def metres(a, b):
    return math.hypot((a[0] - b[0]) * MX, (a[1] - b[1]) * MY)


def load_graph(path):
    g = nx.Graph()
    fc = json.load(open(path, encoding='utf-8'))
    for f in fc['features']:
        p, geom = f['properties'], f['geometry']
        if geom['type'] != 'LineString' or p.get('highway') not in WALKABLE:
            continue
        # Closed to everyone means closed; private reserve tracks stay, as booked access exists.
        if p.get('access') == 'no' and p.get('foot') not in ('yes', 'permissive', 'designated'):
            continue
        c = [tuple(round(v, 7) for v in xy[:2]) for xy in geom['coordinates']]
        for a, b in zip(c, c[1:]):
            g.add_edge(a, b, w=metres(a, b), way=f['id'])
    return g


def snap(g, nodes, pt):
    d = np.hypot((nodes[:, 0] - pt[0]) * MX, (nodes[:, 1] - pt[1]) * MY)
    i = int(np.argmin(d))
    return tuple(nodes[i]), float(d[i])


def osm_leg(g, nodes, pts):
    line, ways, snaps = [], [], []
    for a, b in zip(pts, pts[1:]):
        na, da = snap(g, nodes, a)
        nb, db = snap(g, nodes, b)
        snaps += [round(da), round(db)]
        if max(da, db) > SNAP_M:
            raise SystemExit(f'osm leg point {a if da > db else b} is {max(da, db):.0f} m from any way')
        seg = nx.shortest_path(g, na, nb, weight='w')
        for u, v in zip(seg, seg[1:]):
            w = g[u][v]['way']
            if not ways or ways[-1] != w:
                ways.append(w)
        line += seg if not line else seg[1:]
    return [list(p) for p in line], ways, snaps


def river_leg(osm_path, way_id, between):
    """The mapped river between the points nearest `between`, joined to them by a straight bit."""
    fc = json.load(open(osm_path, encoding='utf-8'))
    c = next(f['geometry']['coordinates'] for f in fc['features'] if f['id'] == way_id)
    a, b = between
    ia = min(range(len(c)), key=lambda i: metres(c[i], a))
    ib = min(range(len(c)), key=lambda i: metres(c[i], b))
    seg = c[ia:ib + 1] if ia <= ib else c[ib:ia + 1][::-1]
    return [list(a)] + [list(p[:2]) for p in seg] + [list(b)]


class Dem:
    def __init__(self, path, W, S, E, N):
        self.a = np.load(path).astype(float)
        self.W, self.S, self.E, self.N = W, S, E, N
        self.h, self.w = self.a.shape
        self.dx = (E - W) / self.w
        self.dy = (N - S) / self.h

    def rc(self, lon, lat):
        return int((self.N - lat) / self.dy), int((lon - self.W) / self.dx)

    def xy(self, r, c):
        return [self.W + (c + 0.5) * self.dx, self.N - (r + 0.5) * self.dy]

    def least_time(self, a, b, margin=0.012, min_ele=None):
        """Dijkstra on an 8-connected window around a and b. Tobler time, cliffs x10.

        min_ele keeps the line above a height (x50 cost below it): for a traverse the
        description says stays high, where the cheapest line would drop into a valley."""
        r0, c0 = self.rc(min(a[0], b[0]) - margin, max(a[1], b[1]) + margin)
        r1, c1 = self.rc(max(a[0], b[0]) + margin, min(a[1], b[1]) - margin)
        r0, c0 = max(r0, 0), max(c0, 0)
        r1, c1 = min(r1, self.h - 1), min(c1, self.w - 1)
        sub = self.a[r0:r1 + 1, c0:c1 + 1]
        H, Wd = sub.shape
        sr, sc = self.rc(*a)
        tr, tc = self.rc(*b)
        sr, sc, tr, tc = sr - r0, sc - c0, tr - r0, tc - c0
        px, py = self.dx * MX, self.dy * MY
        dist = np.full(sub.shape, np.inf)
        prev = {}
        dist[sr, sc] = 0
        q = [(0.0, sr, sc)]
        steps = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]
        while q:
            t, r, c = heapq.heappop(q)
            if (r, c) == (tr, tc):
                break
            if t > dist[r, c]:
                continue
            for dr, dc in steps:
                nr, nc = r + dr, c + dc
                if not (0 <= nr < H and 0 <= nc < Wd):
                    continue
                run = math.hypot(dr * py, dc * px)
                s = (sub[nr, nc] - sub[r, c]) / run
                speed = 6 * math.exp(-3.5 * abs(s + 0.05))  # km/h, Tobler
                cost = run / (speed * 1000 / 3600)
                if abs(s) > 1.0:  # steeper than 45 degrees: cliff or near it
                    cost *= 10
                if min_ele is not None and sub[nr, nc] < min_ele:
                    cost *= 50
                nt = t + cost
                if nt < dist[nr, nc]:
                    dist[nr, nc] = nt
                    prev[(nr, nc)] = (r, c)
                    heapq.heappush(q, (nt, nr, nc))
        path, cur = [], (tr, tc)
        while cur != (sr, sc):
            path.append(cur)
            cur = prev[cur]
        path.append((sr, sc))
        path.reverse()
        return [self.xy(r + r0, c + c0) for r, c in path]


def simplify(pts, tol_m=12):
    """Douglas-Peucker in metres."""
    if len(pts) < 3:
        return pts
    a, b = pts[0], pts[-1]
    ab = ((b[0] - a[0]) * MX, (b[1] - a[1]) * MY)
    L = math.hypot(*ab) or 1e-9
    best, idx = 0, 0
    for i, p in enumerate(pts[1:-1], 1):
        ap = ((p[0] - a[0]) * MX, (p[1] - a[1]) * MY)
        d = abs(ab[0] * ap[1] - ab[1] * ap[0]) / L
        if d > best:
            best, idx = d, i
    if best <= tol_m:
        return [a, b]
    return simplify(pts[:idx + 1], tol_m)[:-1] + simplify(pts[idx:], tol_m)


def chaikin(pts, rounds=3):
    """Rounds off the grid's 45-degree steps; endpoints stay put."""
    for _ in range(rounds):
        out = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            out.append([0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]])
            out.append([0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]])
        out.append(pts[-1])
        pts = out
    return pts


def main():
    spec, osm, dem, W, S, E, N, out = sys.argv[1:9]
    routes = json.load(open(spec, encoding='utf-8'))['routes']
    g = load_graph(osm)
    nodes = np.array(list(g.nodes))
    d = Dem(dem, float(W), float(S), float(E), float(N))
    feats = []
    for r in routes:
        for i, leg in enumerate(r['legs']):
            props = {k: r[k] for k in ('name', 'from', 'to', 'source') if k in r}
            props['id'] = r['id'] if len(r['legs']) == 1 else f"{r['id']}-{i + 1}"
            for k in ('from', 'to', 'note'):
                if k in leg:
                    props[k] = leg[k]
            if 'note' in r and 'note' not in props:
                props['note'] = r['note']
            if 'river' in leg:
                line = river_leg(osm, leg['river'], leg['between'])
                props['basis'] = 'approximate'
                props['source'] = props.get('source', '') + f" OSM river {leg['river']}"
                print(f"{props['id']}: approximate along river {leg['river']}, {len(line)} points")
            elif 'osm' in leg:
                line, ways, snaps = osm_leg(g, nodes, leg['osm'])
                props['basis'] = 'osm'
                props['source'] = props.get('source', '') + f" OSM ways {', '.join(ways)}"
                print(f"{props['id']}: osm, {len(ways)} ways, snaps {snaps} m")
            else:
                pts = leg['approx']
                line = []
                for a, b in zip(pts, pts[1:]):
                    seg = d.least_time(a, b, min_ele=leg.get('min_ele'))
                    seg[0], seg[-1] = list(a), list(b)
                    line += seg if not line else seg[1:]
                line = simplify(chaikin(simplify(line, 20)), 4)
                props['basis'] = 'approximate'
                print(f"{props['id']}: approximate, {len(line)} points")
            line = [[round(x, 6), round(y, 6)] for x, y in line]
            feats.append({'type': 'Feature', 'properties': props,
                          'geometry': {'type': 'LineString', 'coordinates': line}})
    json.dump({'type': 'FeatureCollection', 'features': feats}, open(out, 'w', encoding='utf-8'), indent=1)
    print(f'{len(feats)} features -> {out}')


if __name__ == '__main__':
    main()
