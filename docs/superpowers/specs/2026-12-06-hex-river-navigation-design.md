# Hex River navigation in the Android app — design

2026-12-06. Deadline: installed on the user's phone before they leave, the afternoon of 2026-12-07.

## Intent

The user is navigating the **whole Hex River range** from tomorrow and wants the KaapSpoor Android app
to be the navigation tool: a map of the range with real detail, a 3D render of the mountains, toggles
for peaks and landmarks, and lines for travelling between places (huts, peaks, passes), including
scrambles OSM doesn't map. This is **personal navigation, not hikes for users** and not Mountain
Meanders content. The user handles their own backup navigation.

## Goals

1. Hex River region on the phone, offline: trails, roads, contours, hillshade, live GPS position.
2. More detail with toggles: peaks, huts and shelters, passes and saddles, viewpoints, water, caves.
3. A 3D view: tilted terrain from the Copernicus DEM, switched on with a button.
4. A route network between places: lines that say whether they're mapped or approximate.

## Non-goals

Mountain Meanders routes, accounts and the server, iOS, publishing to the website, polish of the region
picker beyond a working switch.

## Anti-goals

- An inferred line that looks like a mapped path. On this terrain, that is the one way this can be dangerous.
- A build that works in the emulator and fails on the phone. The phone install is part of "done".

## Constraints

- Today's OSM for the range (19.25–20.15°E, 33.15–33.75°S): 253 footpaths, 6 graded scramble ways,
  4 hiking relations, 187 peaks, ~12 huts, 5 passes, 13 viewpoints, 0 springs. Huts and peaks exist;
  the paths between them mostly don't.
- The OSM extract (2026-07-25) and Copernicus DEM tiles for 33–34°S, 19–20°E are already in WSL.
- The app ships one region today (`SHIPPED_REGION`, `regions.json`); the camera is clamped to it.
- The Android app lives on `r1-android` (emulator-checked, never on a real phone).

## Approaches considered

1. **Hex River in the KaapSpoor Android app — chosen by the user.** Everything is in one tool and moves
   the app forward. The risk is that the app has never run on a real phone, which the user accepts.
2. Load GPX into an existing app such as OsmAnd. Reliable, but it doesn't move the app forward.
3. Both. Declined: the user sorts out their own backup.

## Design (Claude's calls, open to correction)

- **Branch** `hex-river` from `r1-android`. The area map on `main` isn't needed on the phone; merging it
  in now would cost time with no benefit for the trip.
- **Region:** a `hex-river` entry in `regions.json` (bbox above, plus margin), built with the existing
  `tools/tiles/*.sh`. The app ships **both** regions and gets a simple Cape Town / Hex River switch on the
  map, which swaps tile sources and `maxBounds`. Hex River routes don't exist, so its panel is empty.
- **Detail:** the planetiler profile gains a `pois` layer (huts, shelters, passes, saddles, viewpoints,
  springs and water points, caves). Peaks in the hex region show from lower zooms. A **Layers** sheet
  holds toggles for peaks, huts, passes, viewpoints, water, contours, hillshade and route network, and the
  phone remembers them.
- **3D:** a `terrain-<region>.pmtiles` raster-DEM (terrarium encoding) built from the DEM with GDAL,
  set as MapLibre terrain behind a **3D** button that also tilts the camera. Exaggeration is around 1.3.
- **Route network:** `data/hex-river-network.geojson`. Each line carries `name`, `from`, `to` and
  `basis`, which is one of:
  - `osm` — follows mapped ways or a relation (solid),
  - `track` — from a recorded GPX the user supplies (solid),
  - `approximate` — read from written descriptions and the terrain (dashed, a different colour,
    labelled "approx").

  Claude researches the classic hut-to-hut and summit routes (Mountain Club write-ups, trip reports),
  routes over OSM where it exists, and marks the rest `approximate`. A line whose description is too
  vague to place is left out ("right or absent"). Tapping a line shows its name, basis and distance.
- **Install:** release APK, sideloaded over USB (`adb install`) or copied to the phone.

## Build order

Each step is usable on its own if time runs out.

1. Region tiles, the region switch and the APK on the phone (with GPS).
2. POI layer and the Layers toggles.
3. 3D terrain.
4. Route network.

## Left to the builder

Exact bbox margin, zoom thresholds, the colours of the POI icons, and the terrain tile zoom range
(z8–z13 is enough at 30 m). Tile sizes are expected in the tens of MB, which is fine for a sideloaded APK.
