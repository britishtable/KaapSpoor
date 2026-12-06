# Hex River Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The KaapSpoor Android app navigates the whole Hex River range offline: a detailed map with
toggles, a 3D terrain view, a live position dot, and a route network between huts, peaks and passes.

**Architecture:** The single `SHIPPED_REGION` becomes a list of regions plus a current-region store. The
style, tile URLs, mask and camera bounds are all derived from the current region, and switching region
rebuilds the style. Two new archives, `pois` (a layer inside `trails`) and `terrain-<region>.pmtiles`
(raster-DEM), come from the existing WSL tile pipeline. The route network is a committed GeoJSON drawn
as its own layer.

**Tech Stack:** SvelteKit 2 / Svelte 5, MapLibre GL, PMTiles, Capacitor 8 (Android), planetiler, GDAL,
vitest. Tile builds run in WSL Ubuntu.

**Spec:** `docs/superpowers/specs/2026-12-06-hex-river-navigation-design.md`

## Global Constraints

- Deadline: installed on the user's phone before the afternoon of 2026-12-07. Tasks 1–4 are step 1 of the
  build order and must land first. Install after each later task so the phone always has the newest
  working build.
- Hex River bbox: `west 19.25, south -33.70, east 20.05, north -33.10`. The same value goes in
  `regions.json` and `region.ts`; a test pins them equal.
- Region ids: `cape-town` (unchanged) and `hex-river`.
- Network `basis` values are exactly `osm | track | approximate`. An `approximate` line is never drawn
  solid.
- Branch `hex-river` (worktree `.claude/worktrees/hex-river`, from `r1-android`). Tiles stay gitignored,
  so copy `app/static/tiles/*-cape-town.pmtiles` and `app/static/fonts` from the main checkout first.
- Every tile script runs inside WSL (`MSYS_NO_PATHCONV=1 wsl -d Ubuntu -- bash <script> hex-river`).
- No commit trailers that credit Claude (user memory).

## Review Focus

1. **Switching region with a route selected.** The selection belongs to Cape Town, so a switch clears it.
   No pins or line from the other region may stay on screen. Test in Task 1.
2. **GPS while the map shows the other region.** A fix outside the current region's bbox still draws,
   and the Locate button offers "You're in Hex River — switch?" instead of panning into the mask. Test in
   Task 3.
3. **Memory on the phone.** Archives are read whole into memory. Only the current region's archives may
   load; a Cape Town session must not fetch Hex River's. Test in Task 1.
4. **Toggles surviving a style rebuild.** Turning 3D on, or switching region, rebuilds the style. Layer
   visibility and the terrain setting must be applied again afterwards. Test in Task 5.
5. **An approximate line drawn like a mapped one.** The paint must depend on `basis`. Test in Task 7.

---

### Task 1: Regions are a list, and the map follows the current one

**Files:**
- Modify: `tools/tiles/regions.json`, `app/src/lib/map/region.ts`, `app/src/lib/map/style.ts`,
  `app/src/lib/map/tiles.ts`, `app/src/lib/map/geojson.ts`, `app/src/lib/components/MapView.svelte`,
  `app/src/routes/+page.svelte`
- Create: `app/src/lib/components/RegionSwitch.svelte`
- Test: `app/src/lib/map/region.test.ts`, `app/src/lib/map/style.test.ts`, `app/src/lib/map/tiles.test.ts`
  (new)

**Interfaces:**
- Produces:
  - `REGIONS: Region[]` and `Region` gains `label: string`.
  - `regionById(id: string): Region`.
  - `currentRegion: Writable<Region>`, persisted to `localStorage['kaapspoor.region']`, defaulting to
    `cape-town`. Reads and writes go in try/catch.
  - `tileArchiveUrl(name, base, region = get(currentRegion))`.
  - `buildStyle(basemap, base, region)`.
  - `createTileProtocol()` registers lazy sources for every region. `WholeFileSource` already loads on
    first read only.
  - `SHIPPED_REGION` stays as an alias of `regionById('cape-town')`, for tests and callers that mean
    Cape Town.

- [ ] **Step 1: Write the failing tests.** Three of them:
  - `region.test.ts`: `REGIONS` ids equal the `regions.json` ids, and every bbox is equal.
  - `style.test.ts`: `buildStyle('selfhosted', '', regionById('hex-river'))` has a trails URL ending
    `trails-hex-river.pmtiles`, and its mask hole equals the Hex River bbox.
  - `tiles.test.ts`: with `NATIVE` mocked true, creating the protocol triggers no `fetch`.
- [ ] **Step 2:** `cd app && npx vitest run src/lib/map`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
  - In `MapView`, subscribe to `currentRegion`. On change, call
    `map.setStyle(buildStyle(..., region))` and `map.setMaxBounds(...)`, fit to the region's bbox, clear
    the selection, and re-add the runtime layers on `style.load`. The existing `load` handler's body
    moves into a function that runs on every `style.load`.
  - `RegionSwitch` is a two-button segmented control placed top-left on the map.
  - The home page passes `entriesInRegion(entries, $currentRegion)`.
  - Add `hex-river` (label "Hex River", areas `[]`) to `regions.json`.
- [ ] **Step 4:** run `npx vitest run` and `npm run check`. Expected: all pass.
- [ ] **Step 5:** commit `feat(app): regions are a list; the map follows the current one`.

### Task 2: Hex River tiles, POIs in the trails archive, and terrain

**Files:**
- Modify: `tools/tiles/profile/trails-profile.yml`, `tools/tiles/README.md`
- Create: `tools/tiles/build-terrain.sh`, `tools/tiles/terrain-rgb.py`

**Interfaces:**
- Produces, in `app/static/tiles/`:
  - `trails-hex-river.pmtiles`, which gains a `pois` layer with attributes `kind`, `name`, `ele`,
  - `contours-hex-river.pmtiles`,
  - `hillshade-hex-river.pmtiles`,
  - `terrain-<region>.pmtiles` for both regions: Mapbox Terrain-RGB encoding, PNG, z8–12, 256 px tiles.
- `pois.kind` values come from the tags below:

  | `kind` | OSM tags |
  |---|---|
  | `hut` | `tourism=alpine_hut` or `wilderness_hut`; `amenity=shelter` |
  | `pass` | `mountain_pass=yes`; `natural=saddle` |
  | `viewpoint` | `tourism=viewpoint` |
  | `water` | `natural=spring`; `amenity=drinking_water`; `man_made=water_tap` |
  | `cave` | `natural=cave_entrance` |
  | `camp` | `tourism=camp_site` |

  The planetiler YAML sets `kind` per feature block with a constant `attributes` entry (`key: kind`,
  `value: hut`).

- [ ] **Step 1:** add the `pois` layer to the profile, at `min_zoom` 10.
- [ ] **Step 2:** run `build-trails.sh`, `build-contours.sh`, then `build-hillshade.sh` for `hex-river`.
  Expected: each finishes, and `verify-layers.sh hex-river trails` lists `pois`.
- [ ] **Step 3: Write `terrain-rgb.py <dem.tif> <out.tif>`.**
  - Run it under `python3 -I`, using GDAL bindings and numpy.
  - Encode as `v = round((h + 10000) * 10)`, with `R = v >> 16`, `G = (v >> 8) & 255`, `B = v & 255`.
  - Treat nodata as 0 m.
- [ ] **Step 4: Write `build-terrain.sh <region>`.**
  - `gdalwarp -t_srs EPSG:3857 -r bilinear` the region DEM.
  - Run `terrain-rgb.py`.
  - `gdal_translate -of MBTiles -co TILE_FORMAT=PNG`.
  - `gdaladdo -r nearest 2 4 8 16`. Nearest, because averaging encoded bytes corrupts heights.
  - `pmtiles convert`, then copy into `app/static/tiles/`.

  Run it for both regions.
- [ ] **Step 5: Verify.** Decode one hex-river tile pixel at Matroosberg (≈19.66°E, 33.38°S). Expected:
  a value near 2,249 m (±40 m). Also check the archive sizes: each Hex River archive must be under
  40 MB.
- [ ] **Step 6:** commit `feat(tiles): Hex River region, POIs layer, terrain-RGB archives`.

### Task 3: A position dot on the home map, in the app too

**Files:**
- Create: `app/src/lib/components/LocateButton.svelte`, `app/src/lib/map/position-layer.ts`
- Modify: `app/src/lib/components/MapView.svelte`
- Test: `app/src/lib/map/position-layer.test.ts`, `app/src/lib/components/LocateButton.test.ts`

**Interfaces:**
- Consumes: `startLive()` and `stopLive(token)` from `$lib/position/live`, the `livePosition` store,
  and `currentRegion` / `REGIONS` from Task 1.
- Produces:
  - `positionFeatures(fix: Fix | null): FeatureCollection`, which is empty for null.
  - `regionContaining(lon, lat): Region | null`.
- Copy the halo/core paint from `LocatorMap`'s `position-halo` / `position-core` layers. Don't make new
  ones.

- [ ] **Step 1: Write the failing tests.**
  - `positionFeatures` returns one point with `accuracy` in its properties.
  - `regionContaining(19.66, -33.38)` returns `hex-river`, and `(0, 0)` returns null.
  - `LocateButton`: when on, with a fix in the other region, it shows "You're in Hex River — switch?".
- [ ] **Step 2:** run the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - The first tap calls `startLive()` and centres the map on the first fix at z14 or higher.
  - Later fixes move the dot, and the camera follows until the user drags the map.
  - A second tap stops the watch.
  - `onDestroy` calls `stopLive`.
  - Remove nothing from the route page.
- [ ] **Step 4:** run `npx vitest run` and `npm run check`. Expected: pass.
- [ ] **Step 5:** commit `feat(app): a locate button and position dot on the home map`.

### Task 4: Build, install, and check on the phone

- [ ] **Step 1:** run `cd app && npm run build && npx playwright test`. Expected: the existing e2e
  passes at both base paths, or each failure is explained as a test of the old single-region behaviour
  and updated.
- [ ] **Step 2:** `npm run android` with the phone on USB. Expected: the install succeeds.
  `aapt2 dump badging` shows a release build.
- [ ] **Step 3: Check on the phone**, with the user, or over the devtools socket if the user is away.
  - The switch shows Hex River.
  - Huts and peaks are labelled at z12.
  - The Locate button asks for permission and shows the dot.
  - With airplane mode on, the map still renders.
- [ ] **Step 4:** record the results in `docs/superpowers/specs/2026-12-06-hex-river-followups.md`, then
  commit.

### Task 5: POI layers and the Layers sheet

**Files:**
- Modify: `app/src/lib/map/style.ts`, `app/src/lib/components/MapView.svelte`
- Create: `app/src/lib/map/layer-groups.ts`, `app/src/lib/components/LayersSheet.svelte`
- Test: `app/src/lib/map/layer-groups.test.ts`, `app/src/lib/map/style.test.ts`

**Interfaces:**
- Produces:
  - `LAYER_GROUPS: Record<GroupId, string[]>`, where
    `GroupId = 'peaks'|'huts'|'passes'|'viewpoints'|'water'|'caves'|'contours'|'hillshade'|'network'`.
  - `layerVisibility: Writable<Record<GroupId, boolean>>`, persisted to `localStorage['kaapspoor.layers']`.
    Everything is on by default.
  - `applyVisibility(map, vis)`.
- Style layers: one symbol layer per kind, `pois-<kind>`, at minzoom 11. Use a text label plus a circle
  in that kind's colour (a circle layer `pois-<kind>-dot` under the label): no sprite or icon work.
  Huts sort first in collisions.

- [ ] **Step 1: Write the failing tests.**
  - Every id in `LAYER_GROUPS` exists in `buildStyle(...)` for both regions.
  - `network` maps to the Task 7 layer ids.
  - `applyVisibility` with `{peaks:false}` sets `visibility: none` on all three peak layers.
- [ ] **Step 2:** run the tests. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - `LayersSheet` is a button on the map that opens a checklist.
  - `MapView` calls `applyVisibility` on every `style.load` and on store change. That covers Review
    Focus item 4.
- [ ] **Step 4:** run the tests and `npm run check`. Expected: pass.
- [ ] **Step 5:** commit, then install on the phone with `npm run android`.

### Task 6: 3D terrain

**Files:**
- Modify: `app/src/lib/map/style.ts`, `app/src/lib/map/tiles.ts`, `app/src/lib/components/MapView.svelte`
- Create: `app/src/lib/components/TerrainToggle.svelte`
- Test: `app/src/lib/map/style.test.ts`

**Interfaces:**
- `TILE_ARCHIVES` gains `'terrain'`.
- The style gains a `terrain` source:
  `{ type: 'raster-dem', url: pmtiles://…terrain-<region>.pmtiles, encoding: 'mapbox', tileSize: 256, maxzoom: 12 }`.
- `terrain3d: Writable<boolean>`, not persisted, so the app always opens flat.

- [ ] **Step 1: Write the failing test.** The style for each region has a `raster-dem` `terrain` source
  whose URL ends `terrain-<id>.pmtiles`.
- [ ] **Step 2:** run the test. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - On: `map.setTerrain({ source: 'terrain', exaggeration: 1.3 })` and `easeTo({ pitch: 60 })`.
  - Off: `setTerrain(null)` and `easeTo({ pitch: 0 })`.
  - Re-apply on `style.load`.
  - `maxPitch` is 75.
- [ ] **Step 4:** run the tests, then check in a browser (Playwright, per user memory) at Matroosberg.
  Expected: the terrain visibly rises, and the hillshade and paths drape on it.
- [ ] **Step 5:** commit, then install on the phone.

### Task 7: Route network

**Files:**
- Create: `data/hex-river-network.geojson`, `data/hex-river-network-sources.md`,
  `app/src/lib/map/network.ts`
- Modify: `app/src/lib/map/style.ts`, `app/src/lib/components/MapView.svelte`, the build step that copies
  data into `static/` (the same place `route-lines.geojson` is copied)
- Test: `app/src/lib/map/network.test.ts`

**Interfaces:**
- Feature properties are `{ id, name, from, to, basis: 'osm'|'track'|'approximate', source, note? }`.
  Geometry is a LineString of `[lon, lat]`.
- Layers: `network-line` (osm/track: solid, `#b3261e`, width 2.5), `network-approx` (dashed `[2,2]`,
  `#6a4c93`), and `network-label` (`name`, with the suffix " (approx)" when approximate). Each layer
  filters on `basis`, so paint is never shared.
- `networkSummary(feature)` returns `"<name> · <distance> · <basis words>"`, using `profile.ts` for
  distance. This shows in a popup on tap.

- [ ] **Step 1: Write the failing tests.**
  - The committed file validates: unique ids, `basis` within the enum, at least 2 coordinates, and every
    coordinate inside the Hex River bbox.
  - The style's `network-line` filter excludes `approximate`, and `network-approx` includes only it.
- [ ] **Step 2:** run the tests. Expected: FAIL.
- [ ] **Step 3: Build the data.**
  - Extract the four `route=hiking` relations as OSM JSON (`osmium cat -f json`; memory: never
    `osmium export`), plus the named footpaths.
  - Research the classic routes between the huts in OSM and the main summits (Matroosberg, Milner Peak,
    Buffelshoek, Shale Peak, Sentinel, Brandwacht and others found in Mountain Club write-ups and trip
    reports), recording each source in `hex-river-network-sources.md`.
  - Route over OSM ways where they exist (`basis: osm`).
  - Place the rest from the prose plus contours and DEM slope, as `approximate`.
  - Leave out a route whose description can't be placed.
  - Import any GPX the user supplies as `track`.
- [ ] **Step 4: Render the network over the tiles and show the user before committing** (memory: show a
  render first, and say which lines came from OSM and which from prose).
- [ ] **Step 5:** run the tests. Expected: pass. Then commit and install on the phone.
