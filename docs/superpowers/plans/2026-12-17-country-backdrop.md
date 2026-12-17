# Country Backdrop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the grey surround of each region's map with a sparse map of all South Africa, let the camera roam the country, and change region by moving the map.

**Architecture:** Two new country-wide archives (vector, relief) sit under every region's style. A paper-coloured "floor" over the current region's box hides the backdrop there from zoom 9, where the region's own layers begin. Region archives are clipped to their box at build time, so nothing trails past the floor. One region's detail is loaded at a time; the map's centre coming to rest in another region makes it current.

**Tech Stack:** SvelteKit + Svelte 5, MapLibre GL JS 6, pmtiles 4, Vitest, Playwright; Planetiler, GDAL, tippecanoe/tile-join, pmtiles CLI and Python 3 in WSL (`~/kaapspoor-tiles`); Capacitor Android.

**Spec:** `docs/superpowers/specs/2026-12-17-country-backdrop-design.md`. Read it first. The spike it cites lives outside the repo and is not to be copied in; its profile and scripts are a starting point only.

## Global Constraints

- Size budget: vector backdrop at most 6 MB, relief at most 10 MB. The size report fails past either.
- Vector backdrop is zoom 0-9. Relief is WebP, sharp to zoom 8.
- The map still opens framed on the last region used. Never assert a hardcoded opening zoom: read `map.getZoom()` after `data-map-ready`.
- Check every zoom-dependent value at the overview, mid and close-in zooms, and at a 360x640 phone viewport as well as desktop.
- Anything loaded only in the Android app sits behind `NATIVE`, in its own function outside any `try` block (`build-output.test.ts` and `native-build.test.ts` catch leaks).
- Do not `git stash` in this repo. Register Capacitor plugins with `npx cap update android`, not `cap sync`.
- Commit messages are one plain sentence saying what now holds, like the existing history. No `Co-Authored-By` trailer.
- Publishing tiles to a GitHub release and pushing `main` (which deploys the site) are the owner's to approve: stop and ask before either.
- Browser checks use Playwright against a local stack, not the Chrome extension.

Shared constants, defined in Task 3 and used after it:

```ts
// app/src/lib/map/backdrop.ts
export const BACKDROP_BOUNDS = { west: 14, south: -37, east: 35.5, north: -20.5 };
export const REGION_FROM_ZOOM = 9;      // a region's own layers and its floor begin here
export const BACKDROP_ARCHIVES = ['backdrop', 'backdrop-relief'] as const; // files: <name>-za.pmtiles
```

## Review Focus

1. **A small phone opens below zoom 9.** A 360x640 screen framing a region could land under `REGION_FROM_ZOOM` and open on bare backdrop. Expected: every region opens showing its own detail. Test in Task 4.
2. **Resting in the overlap of two regions.** Winelands and Hex River overlap; the current region must not flip back and forth as the map is nudged. Test in Task 5.
3. **Moving into a region that is not downloaded, with no signal.** Expected: the backdrop stays, the existing notice names the region, nothing goes blank. Test in Task 6.
4. **A track partly or wholly outside the country box.** Expected: shown if its middle is inside `BACKDROP_BOUNDS`, otherwise the "outside" message; never a camera thrown against the clamp. Test in Task 6.
5. **A phone holding a region downloaded before the clip.** Its old files still overflow their box. Expected: it draws (ragged edge tolerated) and Settings offers the update, because the rebuilt files change the manifest version. Test in Task 2.

---

### Task 1: Build the two backdrop archives

**Files:**
- Create: `tools/tiles/profile/backdrop-profile.yml`, `tools/tiles/build-backdrop.sh`
- Modify: `tools/tiles/report-size.mjs`, `tools/tiles/verify-layers.sh`, `tools/tiles/README.md`
- Output (git-ignored): `app/static/tiles/backdrop-za.pmtiles`, `app/static/tiles/backdrop-relief-za.pmtiles`

**Interfaces:**
- Produces: the two files above. Vector source layers, exactly: `ocean`, `countries` (polygon, `name`), `provinces` (polygon, `name`), `water`, `rivers`, `roads` (`highway`, `ref`), `places` (`place`, `name`, `population`), `parks` (`name`). Relief: single-band greyscale WebP raster, 256 px tiles, max zoom 8.

- [ ] **Step 1: Add the gates first.** In `report-size.mjs`, after the region loop, report `backdrop-za` (gate 6 MB) and `backdrop-relief-za` (gate 10 MB); missing or over either sets `failed`. In `verify-layers.sh`, accept `backdrop` as a kind that checks the eight source layers above exist and that max zoom is 9.

- [ ] **Step 2: Run them to see them fail.** `node tools/tiles/report-size.mjs` → exits 1 with both backdrop files MISSING.

- [ ] **Step 3: Write `backdrop-profile.yml`.** Zooms as the spec lists: motorway and trunk from 4, primary 7, secondary 9; city 3, town 6, village 9; water 5; rivers 8; parks 6. `countries` is `boundary=administrative` + `admin_level=2`; `provinces` is `admin_level=4`. `ocean` comes from the shapefile source `simplified-water-polygons-split-3857.zip` (osmdata.openstreetmap.de). Border lines running out to sea are not clipped in the data: the style draws `ocean` above them (Task 3).

- [ ] **Step 4: Write `build-backdrop.sh`**, in the style of `build-trails.sh` and `build-hillshade.sh` (work under `$WORK`, copy only the results into `app/static/tiles`).
  - OSM input: the Geofabrik extracts for South Africa, Lesotho and Eswatini, merged with `osmium merge` into `$WORK/downloads/backdrop.osm.pbf`.
  - Planetiler: `--bounds=14,-37,35.5,-20.5 --minzoom=0 --maxzoom=9`.
  - Relief: Copernicus GLO-90 cells (`https://copernicus-dem-90m.s3.eu-central-1.amazonaws.com`, names `Copernicus_DSM_COG_30_S%02d_00_E%03d_00_DEM`) for lat 21..37 south, lon 14..35 east; a missing cell is sea and is skipped. `gdalwarp` to EPSG:3857 at the zoom-8 pixel size (`156543.03392804097 / 2**8`), `gdaldem hillshade -z 4 -compute_edges -alg Horn`, `gdal_translate -of MBTiles -co TILE_FORMAT=WEBP -co QUALITY=75 -co ZOOM_LEVEL_STRATEGY=UPPER`, `gdaladdo -r average … 2 4 8 16 32`, `pmtiles convert`.

- [ ] **Step 5: Build and verify.** In WSL: `tools/tiles/build-backdrop.sh`, then `tools/tiles/verify-layers.sh backdrop` and `node tools/tiles/report-size.mjs` → both pass, both sizes printed under their gates.

- [ ] **Step 6: Document** the script, its inputs and the gates in `tools/tiles/README.md`. Commit: "The whole country builds as a sparse backdrop and a soft relief, each held to a size".

### Task 2: End each region's archives at its box

**Files:**
- Create: `tools/tiles/clip_to_region.py`, `tools/tiles/test_clip_to_region.py`
- Modify: `tools/tiles/build-trails.sh`, `tools/tiles/build-contours.sh`, `tools/tiles/README.md`
- Rebuilt (git-ignored): `app/static/tiles/{trails,contours}-<region>.pmtiles` for all four regions; `app/static/data/tile-regions.json` regenerates.

**Interfaces:**
- Produces: `clip_to_region.py <in.mbtiles> <west> <south> <east> <north>` rewrites every tile in place so no geometry lies outside the box; `clip_tile(data: bytes, z: int, x: int, y: int, box: tuple[float, float, float, float]) -> bytes | None` (None when nothing is left). Hillshade and terrain are already cut exactly by GDAL and are not touched.

- [ ] **Step 1: Write the failing tests** in `test_clip_to_region.py` (pytest, same style as `test_classify_pois.py`), building tiles with `mapbox_vector_tile.encode`:
  - `test_point_outside_the_box_is_dropped`
  - `test_line_crossing_the_edge_is_cut_at_it` (decoded coordinates all within the box, to one tile unit)
  - `test_polygon_crossing_the_edge_is_cut_and_still_valid`
  - `test_feature_inside_is_unchanged` (geometry and every attribute equal)
  - `test_tile_wholly_outside_returns_none`
  - `test_layer_names_and_extent_are_kept`

- [ ] **Step 2: Run to see them fail.** In WSL, a venv at `$WORK/venv` with `pip install mapbox-vector-tile shapely pytest`; `pytest tools/tiles/test_clip_to_region.py` → import error.

- [ ] **Step 3: Implement `clip_to_region.py`.** Tiles in an MBTiles file are gzip MVT in the `tiles` table with TMS rows (`y = 2**z - 1 - tile_row`). For each tile, convert the box to that tile's coordinate space, intersect each geometry with it using shapely, re-encode with the layer's own extent, and delete rows that come back None.

- [ ] **Step 4: Run to see them pass.** `pytest tools/tiles/test_clip_to_region.py` → 6 passed.

- [ ] **Step 5: Wire it in.** `build-trails.sh` (after `build-pois.sh`) and `build-contours.sh` run, before the copy into the repo: `tile-join --no-tile-size-limit -o x.mbtiles x.pmtiles`, then `clip_to_region.py x.mbtiles $W $S $E $N`, then `pmtiles convert x.mbtiles x.pmtiles`. Add to `verify-layers.sh`: decode the lowest-zoom tile of each rebuilt archive with `tippecanoe-decode` and fail if any coordinate lies outside the region's box by more than 0.001°.

- [ ] **Step 6: Re-clip the eight existing archives** without re-running Planetiler: apply the same three commands to the current `trails-*` and `contours-*` files in `app/static/tiles`. Then `cd app && npm run tiles:manifest`.

- [ ] **Step 7: Verify.** `verify-layers.sh <region> trails` and `… contours` pass for all four regions; `app/static/data/tile-regions.json` shows a new `version` for every region (this is what offers the update to a phone holding the old files: Review Focus 5); `npm test -- tile-manifest region-packs` passes.

- [ ] **Step 8: Commit:** "A region's map ends at its own box, cut when it is built".

### Task 3: The backdrop under every region's style

**Files:**
- Create: `app/src/lib/map/backdrop.ts`, `app/src/lib/map/backdrop.test.ts`
- Modify: `app/src/lib/map/style.ts` (sources near line 160-240; the `region-edge` and `region-mask` layers near 796-815), `app/src/lib/map/style.test.ts`, `app/src/lib/map/layer-groups.ts` if it names the removed layers

**Interfaces:**
- Produces, from `backdrop.ts`: the three constants above; `backdropArchiveUrl(name: (typeof BACKDROP_ARCHIVES)[number], base: string): string` → `${base}/tiles/${name}-za.pmtiles` (the same on the website and in the app); `backdropSources(base: string): Record<string, SourceSpecification>` with keys `backdrop` and `backdrop-relief`; `backdropLayers(): LayerSpecification[]` (non-symbol; ids exactly `backdrop-parks`, `backdrop-relief`, `backdrop-provinces`, `backdrop-countries`, `backdrop-ocean`, `backdrop-water`, `backdrop-rivers`, `backdrop-roads-primary`, `backdrop-roads-trunk`, in that order); `backdropLabels(region: Region): LayerSpecification[]` (symbol layers `backdrop-cities`, `backdrop-towns`); `regionFloor(region: Region): { source: GeoJSONSourceSpecification; layer: LayerSpecification }` with source and layer id `region-floor`.

- [ ] **Step 1: Write the failing tests** in `backdrop.test.ts`:
  - `backdropLayers` names only source layers that Task 1 produces.
  - `backdrop-ocean` comes after `backdrop-provinces` and `backdrop-countries` in the list (sea covers border lines offshore).
  - `backdrop-relief` opacity reaches 0 by zoom 11 and is above 0 at zoom 5.
  - `regionFloor(cape-town)` is a polygon of exactly the region's bbox, `fill-color` `#f4f1ea`, `fill-opacity` 0 at zoom 8.5 and 1 at zoom 9.
  - `backdropLabels(region)` carries a filter that is false for a point inside the region's box at zoom 9 or more, and true for the same point below zoom 8.5 and for a point outside at any zoom.
  - In `style.test.ts`, for each of `REGIONS`: the built style has no layer or source named `region-mask` or `region-edge`; layer order is background, then every `backdrop-*` non-symbol layer, then `region-floor`, then the region's own layers; every layer whose source is `trails`, `contours` or `hillshade` has `minzoom >= 9`; `backdrop-cities` and `backdrop-towns` are present.

- [ ] **Step 2: Run to see them fail.** `cd app && npx vitest run src/lib/map/backdrop.test.ts src/lib/map/style.test.ts`.

- [ ] **Step 3: Implement `backdrop.ts`.** Colours start from the spike's (sea `#c9dde6`, water `#b5d0dd`, parks `#cfdcc0` at 0.55, trunk `#b9ad9c`, primary `#cfc7bb`, provinces `#9a8f80` dashed, relief opacity 0.28) and stay quieter than any region layer. `countries` is a solid line one step heavier than `provinces`. The label filter uses `['within', <box polygon>]` on the point, combined with `['zoom']`.

- [ ] **Step 4: Change `selfHosted` in `style.ts`:** add the backdrop sources and layers in the order the test fixes; remove the `region-mask` source and the `region-edge` and `region-mask` layers; raise to 9 the `minzoom` of every region layer that has none or a lower one (including `roads-major`, deliberately always-on before: the backdrop now carries main roads below 9). Leave `openTopo` alone.

- [ ] **Step 5: Run to see them pass,** then the whole unit suite: `npx vitest run` → all pass. Update any test that asserted the mask or the old `roads-major` rule to assert the new rule; do not delete coverage.

- [ ] **Step 6: Commit:** "Every region's map is drawn on a sparse map of the country, with no grey surround".

### Task 4: A camera free across the country

**Files:**
- Modify: `app/src/lib/components/MapView.svelte` (`regionMaxBounds` near 187-205, the constructor near 254-261, the switch effect near 1350-1369), `app/src/lib/components/MapView.test.ts`
- Create: `app/e2e/backdrop.spec.ts`

**Interfaces:**
- Consumes: `BACKDROP_BOUNDS`, `REGION_FROM_ZOOM`.
- Produces: the map's `maxBounds` is `BACKDROP_BOUNDS` for every region and is never changed on a region switch.

- [ ] **Step 1: Write the failing browser tests** in `backdrop.spec.ts` (read the map from `container.__maplibreMap` as `map.spec.ts` does):
  - `the map can be moved out of the region and over the country`: after ready, `map.jumpTo({ center: [28.0, -26.2], zoom: 6 })`, then `map.getCenter()` is within 0.01° of that and `map.queryRenderedFeatures({ layers: ['backdrop-roads-trunk'] }).length > 0`.
  - `the map cannot leave the country`: `jumpTo({ center: [50, 10], zoom: 5 })` leaves the centre inside `BACKDROP_BOUNDS`.
  - `each region opens on its own detail, on a phone and on a desktop` (Review Focus 1): for each region id, at 360x640 and at 1280x800, set `localStorage['kaapspoor.region']`, load, and expect `map.getZoom() >= 9` and at least one rendered feature from source `trails`.
  - `nothing of the region is drawn past its box`: at the region's four edge midpoints at zooms 9.5, 12 and 14, `queryRenderedFeatures` over the half of the viewport outside the box returns no feature whose source is `trails` or `contours`.

- [ ] **Step 2: Run to see them fail.** `cd app && npx playwright test e2e/backdrop.spec.ts`.

- [ ] **Step 3: Implement.** Replace `regionMaxBounds(r)` with one constant from `BACKDROP_BOUNDS`; drop the two `setMaxBounds` calls in the switch effect; delete the long comment about the margin and the min-zoom fight, which no longer applies. If a region opens below 9 on the phone viewport, tighten that region's `focus` in `region.ts` (and say why in its comment) rather than lowering `REGION_FROM_ZOOM`.

- [ ] **Step 4: Run to see them pass,** then `npm run test:e2e` → all pass (fix specs that relied on the clamp or the mask to assert the new behaviour).

- [ ] **Step 5: Look.** Screenshot each region at its opening view, each of its four edges at zoom 10 and 13, and the whole country, at both viewports. Read every image. Edges must be clean lines with backdrop beyond; the country view must show no paper beyond the data.

- [ ] **Step 6: Commit:** "The map moves freely across the country and each region still opens on itself".

### Task 5: Changing region by moving, and regions you can tap

**Files:**
- Modify: `app/src/lib/map/region.ts`, `app/src/lib/map/region.test.ts`, `app/src/lib/map/backdrop.ts` (+ test), `app/src/lib/components/MapView.svelte`, `app/e2e/backdrop.spec.ts`

**Interfaces:**
- Produces: `regionForView(centre: { lon: number; lat: number }, zoom: number, current: Region): Region` in `region.ts`; `regionOutlines(): { source: GeoJSONSourceSpecification; layers: LayerSpecification[] }` in `backdrop.ts` (source id `region-outlines`, one polygon per entry of `REGIONS` with properties `id` and `label`; layers `region-outline-fill`, `region-outline-line`, `region-outline-name`).

- [ ] **Step 1: Write the failing unit tests** for `regionForView`:
  - below `REGION_FROM_ZOOM` it returns `current`, wherever the centre is;
  - centre in no region returns `current` (the list never empties);
  - centre inside `current` returns `current`, even where another region also contains it (Review Focus 2: use a point in the Winelands/Hex River overlap, 19.2, -33.6, with each as current);
  - centre inside exactly one other region, at zoom 9 or more, returns that region.
  And for `regionOutlines`: four features with the regions' ids; fill and line opacity are 0 at zoom 11 and above 0 at zoom 7.

- [ ] **Step 2: Run to see them fail.** `npx vitest run src/lib/map/region.test.ts src/lib/map/backdrop.test.ts`.

- [ ] **Step 3: Implement both,** and add the outlines to `selfHosted` above the backdrop's non-symbol layers and below `region-floor`.

- [ ] **Step 4: Write the failing browser tests:**
  - `resting inside another region makes it current, and the camera stays`: from Cape Town, `map.jumpTo({ center: [19.3, -33.5], zoom: 11 })`; expect `localStorage['kaapspoor.region']` to become `hex-river`, the centre unchanged to 0.001°, and features from source `trails` rendered.
  - `the backdrop is never taken down by a change of region`: keep `const before = map.getSource('backdrop')`; after the change above, `map.getSource('backdrop') === before`.
  - `tapping a region's outline on the country view frames it and makes it current`: at zoom 6, click the screen point of Cederberg's centre; expect region `cederberg` and `map.getZoom() >= 9`.
  - `choosing a region from the chip still frames it` (existing behaviour, kept).

- [ ] **Step 5: Implement in `MapView.svelte`.** On `moveend`, when the user is not mid-gesture, `currentRegion.set(regionForView(centre, zoom, $currentRegion))`. Give the switch effect a way to know why it ran: a module-level `let keepCamera = false` set just before that `set`, read and cleared in the effect. When set, the effect calls `map.setStyle(newStyle, { diff: true })` and skips `fitBounds`; otherwise it behaves as today. If the identity test shows MapLibre rebuilt the style anyway, replace the diff with removing the region's own layers and sources and adding the new region's, leaving every `backdrop*` source in place. A click on `region-outline-fill` sets the region without `keepCamera`.

- [ ] **Step 6: Run to see them pass:** `npx vitest run` and `npx playwright test e2e/backdrop.spec.ts`.

- [ ] **Step 7: Commit:** "Moving the map into another region brings up that region, and regions can be tapped on the country view".

### Task 6: Outside the regions

**Files:**
- Modify: `app/src/lib/tracks/layer.ts` (+ test), `app/src/routes/tracks/+page.svelte`, `app/src/routes/tracks/tracks.test.ts`, `app/src/lib/components/MapView.svelte`, `app/src/lib/components/LocateButton.svelte` (+ test), `app/src/lib/components/MapUnavailable.svelte` (+ test), `app/src/lib/map/backdrop.ts` (+ test), `app/e2e/tracks.spec.ts`, `app/e2e/backdrop.spec.ts`

**Interfaces:**
- Consumes: `BACKDROP_BOUNDS`, `REGION_FROM_ZOOM`, `regionContaining` (existing).
- Produces: `inBackdrop(lon: number, lat: number): boolean` and `noDetailHere(centre: { lon: number; lat: number }, zoom: number): boolean` in `backdrop.ts` (true at zoom 10.5 or more with the centre in no region); `trackOnMap(t: Pick<SavedTrack, 'bbox'>): boolean` in `tracks/layer.ts` (the middle of the bbox is inside `BACKDROP_BOUNDS`).

- [ ] **Step 1: Write the failing unit tests:**
  - `noDetailHere`: false inside any region at any zoom; false outside at zoom 10; true outside at zoom 10.5 and 14.
  - `trackOnMap` (Review Focus 4): true for a Drakensberg bbox (29.2,-29.1,29.4,-28.9); false for a bbox in Namibia north of -20.5; true for one whose middle is inside and whose corner is outside the box.
  - `tracks.test.ts`: a Drakensberg track offers "Show on map" and does not show the "outside" message; a track outside the box shows "This track is outside the country Spoorsny maps, so the map can't show it. It is kept here, and can still be followed and exported."
  - `LocateButton`: renders no "switch?" button for any props; the `elsewhere` and `onswitch` props are gone.
  - `MapUnavailable`: reads "The detailed map of {regionName} needs signal, or a download in Settings." (keep whatever else it says today).

- [ ] **Step 2: Run to see them fail.**

- [ ] **Step 3: Implement.**
  - "Show on map" (the effect near `MapView.svelte:825`): a track with a region switches to it as now; a track with none but `trackOnMap` fits its bbox with `maxZoom: 12` and opens its card; otherwise the request is dropped.
  - Remove `elsewhere` and its prompt: following the position works anywhere, and Task 5 changes region when the map rests there.
  - A quiet line over the map, `role="status"`, shown when `noDetailHere(...)`: "No detailed map here yet." Recomputed on `moveend`.
  - `MapUnavailable` no longer covers the whole map: the backdrop stays visible behind it.

- [ ] **Step 4: Write and pass the browser tests:**
  - `a track in the Drakensberg is shown on the country map` (import a small GPX there in `tracks.spec.ts`, Show on map, expect its layer rendered and the centre inside its bbox).
  - `zoomed in outside every region, the map says there is no detailed map` and `says nothing inside a region`.
  - `with no signal and the next region not downloaded, the backdrop stays and the notice names the region` (Review Focus 3): route region archive requests for Hex River to fail, move there, expect `backdrop-roads-trunk` features still rendered and the notice text containing "Hex River". (If the notice is native-only, cover this in `MapView.test.ts` with `NATIVE` mocked, as existing tests do.)

- [ ] **Step 5: Run everything:** `npx vitest run`, `npm run check`, `npm run test:e2e` → all pass.

- [ ] **Step 6: Commit:** "A track or a position anywhere in the country is shown, and the map says where it has no detail".

### Task 7: The backdrop carried inside the Android app

**Files:**
- Modify: `app/scripts/build-native.mjs`, `app/scripts/native-assets.mjs` (+ its test), `app/src/lib/map/tiles.ts` (+ test), `app/src/lib/build-output.test.ts` or `native-build.test.ts` (whichever asserts what `build-native/` contains), `.github/workflows/deploy.yml`

**Interfaces:**
- Consumes: `BACKDROP_ARCHIVES`, `backdropArchiveUrl`.
- Produces: `build-native/tiles/` holds exactly `backdrop-za.pmtiles` and `backdrop-relief-za.pmtiles`.

- [ ] **Step 1: Write the failing tests:**
  - `missingAssets` reports `tiles/backdrop-za.pmtiles` and `tiles/backdrop-relief-za.pmtiles` when absent or under 1 MB.
  - The native-build test: `build-native/tiles` contains the two backdrop files and no file matching `/-(cape-town|hex-river|cape-winelands|cederberg)\.pmtiles$/`.
  - `tiles.test.ts`, with `NATIVE` true: a protocol read of `backdropArchiveUrl('backdrop', '')` issues one plain `fetch` with no `Range` header (the WebView's local server mishandles ranges; see `native/tile-source.ts`), and does not wait for `archivesFound()`.

- [ ] **Step 2: Run to see them fail.**

- [ ] **Step 3: Implement.** `build-native.mjs` removes every file in `build-native/tiles` except the two backdrop archives. In `tiles.ts`, when `NATIVE`, the two backdrop keys are served by a `WholeFileSource` from the start, and reads of them skip the wait for downloaded regions.

- [ ] **Step 4: Site.** In `deploy.yml`, fetch the two backdrop archives beside the region ones (release `tiles-backdrop-v1`) and add a size floor for each, as the other archives have. Do not create the release or push: list the exact `gh release create`/`upload` commands for the owner and ask (Global Constraints).

- [ ] **Step 5: Build and check on the emulator.** `npm run build:native`, install, then with the emulator in aeroplane mode and no region downloaded: the app opens on a map (backdrop, roads and towns), the notice names the region, and nothing crashes. Screenshot it. Note the APK size against the 11 MB before.

- [ ] **Step 6: Record what was built.** Add an "As built" section to the spec (final sizes, the zoom thresholds that survived the look-checks, anything that differed). Update the two memory notes that this supersedes: `map-style-cartography` (the mask and `maxBounds` rule "do not tidy away either" no longer holds) and `my-tracks` (the map is no longer held inside a region).

- [ ] **Step 7: Commit:** "The Android app carries the country backdrop, so there is always a map".
