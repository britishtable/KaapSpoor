# Purposes plan 2a: multi-day hikes, the data half

Design: `docs/superpowers/specs/2026-12-16-purposes-and-multi-day-design.md` ("A multi-day hike", "The data").
The interface (plan 2b) is built afterwards from what this produces; nothing under `app/src/` changes here.

## Files

| File | What |
|---|---|
| `data/multi-day/hex-traverse.gpx` | The walked line: the user's GPX with its 728 track points and 20 waypoints, metadata reduced to a neutral name and `creator="KaapSpoor"`. No times or heights (it never had any). |
| `data/multi-day-hex-river.json` | Hand-kept: the Hex traverse and Arangieskop. |
| `tools/multi-day/build.py` | Cuts each hike's line into days, samples heights from the region DEM, writes the day lines. |
| `tools/multi-day/test_build.py` | pytest, in the style of `tools/network/test_*.py`. |
| `data/multi-day-hex-river.geojson` | Generated, committed: one LineString feature per day. |
| `tools/network/build_network.py` | `--replace-legs`: rebuild only the named legs from the spec, every other feature left as it is. A gpx leg with `between` now meets its own two end points exactly. |
| `tools/network/hex-river-routes.json` | The three approximate legs `pells-perry-2`, `perry-pulpit`, `pulpit-thomas` become gpx legs on the walked line. |
| `data/network-hex-river.geojson` | Those three features replaced in place (basis `track`); the other 31 byte-for-byte as they were. |
| `app/scripts/multi-day.ts` (+ `.test.ts`) | Turns hikes and day lines into route entries with `multiDay`; ships `multi-day-<region>.geojson`. |
| `app/scripts/transform.ts` | Calls it; writes `app/static/data/multi-day-<region>.geojson` for every region (empty when none). |
| `docs/superpowers/plans/2026-12-17-multi-day-data-contract.md` | What the interface reads, with real examples. |

## `data/multi-day-<region>.json`

```
{ "region": "hex-river", "checked": "2026-12-17", "comment": "...",
  "hikes": [ {
    "id": "hex-traverse",
    "name": "Hex traverse: Fairy Glen to Waaihoek",
    "basis": "walked" | "osm" | "approximate",
    "walked": "2026-12",                       // walked lines only
    "route": "osm-14139322",                   // optional: the existing route entry this hike is
    "line": [ part, ... ],                     // in walking order, concatenated
    "days": [ { "from": place, "to": place, "sleep": place & { "kind": "hut" } | null } ],
    "waypoints": [ { "name", "lon", "lat", "note"?, "warning"? } ],
    "text"?: string, "sources"?: [ { "title", "url" } ],
    "permits"?: [ { "who", "url", "email"?, "phone"? } ],
    "variants"?: { "text", "source": { "title", "url" } | null }     // null: the walker's own words
  } ] }
```

- `place` is `{ "name", "lon", "lat" }`.
- A `part` is `{ "gpx": "data/multi-day/<file>.gpx" }` or `{ "network": "<network feature id>" }`, either with optional
  `from` / `to` positions: the part is cut at its points nearest them (a network part is reversed when `from` lies
  after `to`). The design names one source per hike; a list is needed because the Hex traverse's night three is a
  spur on a network route, out and back, between two stretches of the GPX.
- Days are cut in order: each day starts where the last ended, and ends at the line's point nearest its `to` at or
  after that start. So the out-and-back spur, which passes Pells Hut twice, cuts unambiguously.

## `data/multi-day-<region>.geojson` (generated)

One feature per day, in hike then day order. Geometry: the day's line every ~30 m, each point `[lon, lat, height]`,
heights from the region DEM smoothed over five samples (`build_network.densify_3d`, as the network and the trip use).
Properties: `hike`, `day` (1-based), `from`, `to`, `sleep`, `distanceM`, `ascentM`, `descentM`
(`build_network.profile`), `basis` (`mapped` or `approximate`, the route-lines meaning: any approximate part makes
the day dashed), `parts` (`[{ "basis": "walked" | "osm" | "approximate" | "track", "network"?: id, "distanceM" }]`).

## Heights

The Copernicus 30 m DEM the tile and network builds use (`dem-hex-river.tif`, exported to `.npy` over the region's
bbox from `tools/tiles/regions.json`). Checked: sampling it reproduces the heights already stored on the network
lines exactly. The GPX has none of its own.

## Tests

- Python: part cutting (gpx to/from, network slice and reversal); sequential day cuts on an out-and-back spur; stats
  on a ramp DEM; the committed JSON's Hex waypoints are the GPX's own, as written; the committed GPX carries no
  metadata beyond its name; the committed geojson has four Hex days whose ends meet; `--replace-legs` changes only
  the named features and pins a leg to its own ends.
- TypeScript: a standalone hike becomes an index and content entry with `multiDay`, totals the sum of its days,
  its line in route-lines; a hike with `route` merges into that entry; waypoints in walking order with their day;
  the transform writes an empty multi-day file for a region with none.
- Whole suite, `npm run check`, `npm run build:data`.
