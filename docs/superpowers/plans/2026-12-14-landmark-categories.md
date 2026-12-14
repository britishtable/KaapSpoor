# Landmark Categories Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Landmarks are sorted into hiking categories with icons when the tiles are built. Bus shelters and other street furniture are dropped. Town-ambiguous kinds are dropped in built-up land. Non-essential categories start off in Layers.

**Architecture:**
- The `pois` tile layer moves out of Planetiler's YAML into a tested step:
  1. osmium extracts the candidates.
  2. `classify_pois.py` sorts and filters them.
  3. tippecanoe builds the layer.
  4. `tile-join` adds it into `trails-<region>.pmtiles`.
- The app adds kinds, icons, groups, default-off visibility with a one-time migration, and kind-matched descriptions.

**Tech Stack:** Python 3 + numpy (WSL), osmium, tippecanoe/tile-join, Planetiler; SvelteKit + Svelte 5, MapLibre GL 6, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-landmark-categories-design.md`

## Global Constraints

- Branch `hex-river`, worktree `.claude/worktrees/hex-river`. App-only: never push, never deploy to Pages.
- Commits carry no `Co-Authored-By: Claude` trailer.
- Tile builds run in WSL: `wsl -d Ubuntu -- bash -lc '...'`, with no nested `$variables` crossing the boundary. Work dir is `~/kaapspoor-tiles`.
- Kinds and defaults are exactly the spec's table:
  - **On:** `hut water cave pass waterfall viewpoint camp trailhead toilets beacon` and peaks.
  - **Off:** `history picnic food info shelter gate`.
- The not-in-town rule applies to `trailhead`, `toilets`, `water` and `gate`. "Built-up" is inside `landuse=residential|commercial|retail|industrial`.
- **Minimum zooms:**
  - Existing kinds unchanged: hut 10, water 12, pass 11, viewpoint 12, cave 12, camp 14, waterfall 12, gate 14.
  - New kinds: trailhead 13, beacon 13, toilets 14, history 13, picnic 14, food 14, shelter 14, info 15.
- **Publishing** to GitHub releases (`tiles-<region>-v2`) is outward-facing: ask the user before running it. The website stays on v1.
- Icons are white glyphs on a disc of the kind's colour (`landmark-icons.ts`). Never use font glyphs.

## Review Focus

1. **A real mountain hut, spring or cave dropped by the new rules.** Example: a hut mapped as `amenity=shelter` with no `shelter_type`, which becomes `shelter` (off by default).
   - The drops report lists every old-rule `hut`/`water` that is no longer on-by-default.
   - Task 2 reads it and writes the list into the commit body.
   - Task 1 tests the report.
2. **A trailhead car park on a suburb's edge, inside a residential polygon** (Constantia Nek, Kloof Corner). It would be dropped.
   - Task 2 checks the Kloof Corner and Constantia Nek parking against the output and records the result.
   - If either is missing, the rule is ruled on (ledger) before publishing.
3. **An area feature (a way) whose point-on-surface lands outside the polygon's own town test.**
   - Areas use osmium's area centre.
   - Task 1 tests a way-derived point.
4. **Stored layer settings from before this change.**
   - Gates must turn off once, and the user's other choices must stay.
   - A second load must not reset them again.
   - Task 4 tests both loads.
5. **A tap on an unnamed toilet beside a described hut must not show the hut's text.** Task 5 tests this.

---

### Task 1: The classifier

**Files:**
- Create: `tools/tiles/classify_pois.py`
- Test: `tools/tiles/test_classify_pois.py`

**Interfaces:**
- Produces:
```python
TOWN_RULE_KINDS = {'trailhead', 'toilets', 'water', 'gate'}
def classify(tags: dict) -> tuple[str, str | None] | None   # (kind, subtype) per the spec table; None = dropped
def old_kind(tags: dict) -> str | None                     # what the previous profile called it: 'hut' | 'water' | ... (for the drops report)
class TownIndex:                                            # built-up polygons, grid-indexed (0.01 deg cells), numpy ray casting
    def __init__(self, polygons: list[list[list[tuple[float, float]]]]): ...   # polygon = [outer ring, *holes]
    def contains(self, lon: float, lat: float) -> bool: ...
def run(features_geojson: str, out_geojson: str, report_path: str) -> dict[str, int]   # counts per kind
```
- The input is `osmium export` GeoJSON. Points are nodes, and areas come in as polygons, so take their centroid. Built-up polygons are features with `landuse` in the four values.
- The output is GeoJSON points with properties `kind`, `name?`, `ele?` and `subtype?`.
- The report is plain text with one line per old-rule `hut`/`water` that is no longer kind `hut`/`water`, in the form `<osm id> <old kind> -> <new kind or dropped> <name>`.

- [ ] **Step 1: Write the failing tests.**
  - `test_classify_table` is parametrised over every spec row. For example:
    - `{'tourism':'alpine_hut'}` gives `('hut', None)`
    - `{'amenity':'shelter','shelter_type':'weather_shelter'}` gives `('hut','weather_shelter')`
    - `{'amenity':'shelter'}` gives `('shelter', None)`
    - `{'amenity':'shelter','shelter_type':'picnic_shelter'}` gives `('shelter','picnic_shelter')`
    - `{'amenity':'shelter','shelter_type':'public_transport'}` gives `None`
    - `{'historic':'cannon'}` gives `('history','cannon')`
    - `{'tourism':'information','information':'board'}` gives `('info','board')`
    - `{'tourism':'information','information':'office'}` gives `None`
    - `{'man_made':'survey_point'}` gives `('beacon', None)`
    - `{'amenity':'parking'}` gives `('trailhead', None)`
    - `{'highway':'trailhead'}` gives `('trailhead', None)`
    - `{'barrier':'gate','access':'private'}` gives `None`
    - `{'waterway':'waterfall'}` gives `('waterfall', None)`
    - `{'amenity':'bench'}` gives `None`
  - `test_town_index`: a square polygon with a hole. A point inside gives True, a point in the hole gives False, and a point outside gives False.
  - `test_run_drops_town_kinds_in_town_only`, with a tiny GeoJSON:
    - The residential square holds a tap, a parking area and a viewpoint.
    - Outside it are a tap and a parking area.
    - Expected counts: `water 1, trailhead 1, viewpoint 1`.
  - `test_area_feature_uses_its_centre`: a parking polygon outside town is kept as a point at its centroid.
  - `test_drops_report`: an untyped `amenity=shelter` named "Old Hut" and a public-transport shelter. The report has `-> shelter Old Hut` and `-> dropped`.
- [ ] **Step 2: Run the tests and check they fail.** Run `cd tools/tiles && python -m pytest test_classify_pois.py -q`. Expected: FAIL, module missing.
- [ ] **Step 3: Implement `classify_pois.py`.**
  - Use a CLI: `python3 classify_pois.py <features.geojson> <out.geojson> <report.txt>`, which prints the counts.
  - Use no shapely; numpy only.
- [ ] **Step 4: Run the tests and check they pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "tools: classify landmarks into hiking categories, dropping street furniture and town kinds in town"`

### Task 2: The build step, and both regions rebuilt

**Files:**
- Create: `tools/tiles/build-pois.sh`
- Modify:
  - `tools/tiles/build-trails.sh`: call `build-pois.sh` after Planetiler and before the copy
  - `tools/tiles/profile/trails-profile.yml`: delete the `pois` layer, and the gate and waterfall features under `waterways`
  - `tools/tiles/verify-layers.sh`: `pois` is still expected, now from tile-join
  - `tools/tiles/README.md`
- Data: `app/static/tiles/trails-{cape-town,hex-river}.pmtiles` (git-ignored, rebuilt)

**Interfaces:**
- Consumes: `classify_pois.py run` (Task 1).
- Produces: a `pois` layer in each trails archive with attributes `kind`, `name`, `ele` and `subtype`. These are the values `style.ts` filters on.

- [ ] **Step 1: Write `build-pois.sh <region>`.**
  - Read the bbox from `regions.json`, as `build-trails.sh` does.
  - `osmium extract --bbox` the region.
  - `osmium tags-filter` on:
    - `nwr/tourism=alpine_hut,wilderness_hut,viewpoint,camp_site,picnic_site,information`
    - `nwr/amenity=shelter,drinking_water,toilets,parking,cafe,restaurant,bbq`
    - `nwr/natural=spring,cave_entrance,saddle,waterfall`
    - `nwr/man_made=water_tap,survey_point`
    - `nwr/mountain_pass=yes`
    - `nwr/highway=trailhead`
    - `nwr/historic`
    - `nwr/leisure=firepit`
    - `nwr/waterway=waterfall`
    - `nwr/barrier=gate,stile`
    - `wr/landuse=residential,commercial,retail,industrial`
  - Run `osmium export -f geojson`.
  - Run `classify_pois.py` (report to `$WORK/work/pois-<region>-drops.txt`).
  - Run `tippecanoe -o pois.pmtiles -l pois -Z10 -z14 -r1 --no-feature-limit --no-tile-size-limit`. Never use `--drop-densest-as-needed`: it would silently drop huts. Each feature carries `tippecanoe: {minzoom}` from the Global Constraints zooms, which `classify_pois.py` writes.
  - Run `tile-join --force -o trails.pmtiles trails-planetiler.pmtiles pois.pmtiles`.
- [ ] **Step 2: Edit `build-trails.sh` to write Planetiler's output to `trails-planetiler-<region>.pmtiles`, then call `build-pois.sh`, which writes the final `trails-<region>.pmtiles`. Edit the profile and the README** ("Landmarks" paragraph, and `v2` tags in the Rebuilding paragraph).
- [ ] **Step 3: Refresh the extract and rebuild Cape Town.**
  - Delete the July `region.osm.pbf` so a current one downloads.
  - Run `wsl -d Ubuntu -- bash -lc 'cd /mnt/c/Users/keega/Documents/KaapSpoor/.claude/worktrees/hex-river/tools/tiles && ./build-trails.sh cape-town'`.
  - Expected: `verify-layers` passes. The counts print, with hut around 6–10 and `trailhead` at least 1.
  - Then do the Review Focus 2 check: query the output GeoJSON for parking within 150 m of Kloof Corner (18.4106, −33.9478) and Constantia Nek (18.4086, −34.0115), and record both results.
- [ ] **Step 4: Rebuild the Hex.** Run `./build-trails.sh hex-river`. Expected: `verify-layers` passes and the Hex huts are still present: Pells, Perry, Thomas, Hoare and Milner should appear in the kept GeoJSON by name.
- [ ] **Step 5: Read both drops reports.** Paste every dropped or demoted named feature into the commit body. If a real mountain hut or spring is among them, add a classifier rule and a test (Task 1's file) before going on.
- [ ] **Step 6: Commit.** `git commit -m "tools: landmarks built by the classifier and joined into the trails archive; gates and waterfalls reach the map"`

### Task 3: Icons and style for the new kinds

**Files:**
- Modify: `app/src/lib/map/style.ts` (`POI_KINDS`), `app/src/lib/map/landmark-icons.ts` (`ICON_KINDS`)
- Test: `app/src/lib/map/style.test.ts`, `app/src/lib/map/landmark-icons.test.ts`

**Interfaces:**
- Produces: `POI_KINDS` rows `[kind, colour, minzoom]` for all 16 kinds. Kinds `trailhead toilets beacon history picnic food info shelter` are added, with zooms per Global Constraints. `ICON_KINDS[kind]` exists for every `POI_KINDS` kind and for `peak`, with the same colour.

- [ ] **Step 1: Write the failing tests.**
  - In `style.test.ts`, extend the `it.each` list in "draws %s points as its icon" to all 16 kinds, and add a test that pins each new kind's minzoom.
  - The `landmark-icons.test.ts` test "has an icon for every point kind" already iterates `POI_KINDS`, so it fails once the kinds exist without icons. Run it after adding the kinds.
- [ ] **Step 2: Run and check they fail.** Run `cd app && npx vitest run src/lib/map/style.test.ts src/lib/map/landmark-icons.test.ts`.
- [ ] **Step 3: Implement.**
  - Colours must be distinct from existing kinds and readable as a white-glyph badge:
    - trailhead `#3d5a80`
    - toilets `#5c677d`
    - beacon `#8d6e63`
    - history `#7b2d26`
    - picnic `#4f772d`
    - food `#b5651d`
    - info `#2f6690`
    - shelter `#9c6644`
  - Glyphs are 24×24 SVG paths in the existing style: a "P" with a post, a WC figure pair, a triangle with a centre dot, a column, a picnic table, a cup, an "i", and a roof with two posts.
- [ ] **Step 4: Run the tests and check they pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): icons and map layers for trailheads, toilets, beacons, history, picnic, food, info boards and shelters"`

### Task 4: Layers groups, sections and default-off with a one-time migration

**Files:**
- Modify: `app/src/lib/map/layer-groups.ts`, `app/src/lib/components/LayersSheet.svelte` (the `SECTIONS` list)
- Test: `app/src/lib/map/layer-groups.test.ts`, `app/src/lib/components/LayersSheet.test.ts`

**Interfaces:**
- Produces:
```ts
export type GroupId = /* existing */ | 'trailheads' | 'toilets' | 'beacons' | 'history' | 'picnic' | 'food' | 'info' | 'shelters';
export type Section = 'Landmarks' | 'More landmarks' | 'Lines' | 'Ground';
export const DEFAULT_VISIBILITY: Visibility;   // all true except history, picnic, food, info, shelters, gates
export const VISIBILITY_VERSION = 2;
export function readStoredVisibility(stored: string | null): Visibility;   // stored format: { v: 2, ...choices }
```
- A stored record with no `v`, or `v < 2`, takes its stored values except for the six default-off groups, which take `DEFAULT_VISIBILITY`.
- The subscriber writes `{ v: 2, ...vis }`, so the next read keeps every value.
- `ALL_ON` stays exported for tests that need everything visible. Production code uses `DEFAULT_VISIBILITY`.
- Swatches are `icon:<kind>`. The off-by-default groups and gates go in `'More landmarks'`. `SECTIONS` is `['Landmarks', 'More landmarks', 'Lines', 'Ground']`.

- [ ] **Step 1: Write the failing tests.**
  - `DEFAULT_VISIBILITY` has the six groups false and the rest true.
  - `readStoredVisibility(null)` equals `DEFAULT_VISIBILITY`.
  - `readStoredVisibility('{"gates":true,"huts":false}')` (old, no `v`) gives `gates: false`, `huts: false`, `history: false`.
  - `readStoredVisibility('{"v":2,"gates":true}')` gives `gates: true` (Review Focus 4).
  - Every new group lists `pois-<kind>-dot` and `pois-<kind>`, and has an `icon:<kind>` swatch.
  - In LayersSheet, the "More landmarks" heading exists and "History" sits under it, unchecked by default.
- [ ] **Step 2: Run and check they fail.** Run `npx vitest run src/lib/map/layer-groups.test.ts src/lib/components/LayersSheet.test.ts`.
- [ ] **Step 3: Implement.** Help texts:
  - Trailheads: "Parking and trail starts outside town."
  - Toilets: "Public toilets outside town."
  - Trig beacons: "Survey beacons, often on summits and ridges: good to check your position by."
  - History: "Ruins, forts, cannons, memorials and wrecks."
  - Picnic spots: "Picnic sites, fire pits and braai places."
  - Food and drink: "Cafés and restaurants."
  - Information boards: "Boards and maps at trailheads and junctions."
  - Other shelters: "Picnic shelters, gazebos and shelters of unknown kind; not huts."
- [ ] **Step 4: Run the tests and check they pass.** Run the same tests, then `npx vitest run src/lib/components`. Expected: PASS, except the known pre-existing `MapToolbar` forecast-date test.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): Layers splits landmarks into essentials and more; the extras start off, once also for saved settings"`

### Task 5: Cards: labels for the new kinds, and descriptions only on their own kind

**Files:**
- Modify: `app/src/lib/map/landmarks.ts`, `app/src/lib/components/MapView.svelte` (`showLandmark`, about line 574)
- Test: `app/src/lib/map/landmarks.test.ts`

**Interfaces:**
- Produces:
```ts
export function landmarkFor(list: Landmark[], f: { name?: string | null; lon: number; lat: number; kind?: string | null }): Landmark | null;  // only entries whose kind matches f.kind (pass ~ saddle); f.kind null/undefined keeps today's behaviour
export function landmarkPopup(l: Landmark | null, f: { name?: string | null; ele?: string | number | null; kind?: string | null; subtype?: string | null }): LandmarkPopup;
```
- New `KIND` labels:
  - Trailhead
  - Toilets
  - Trig beacon
  - Historic site
  - Picnic spot
  - Café or restaurant
  - Information board
  - Shelter
  - Waterfall
  - Gate
- `subtype` labels for history: ruins→Ruin, fort→Fort, cannon→Cannon, memorial→Memorial, monument→Monument, wreck→Wreck, archaeological_site→Archaeological site, castle→Castle, tomb→Tomb.
- The `subtype` label replaces the kind label in `sub` when present.

- [ ] **Step 1: Write the failing tests.**
  - An unnamed toilet 50 m from a described hut gives `landmarkFor` null (Review Focus 5).
  - A saddle feature beside a `pass` entry matches.
  - A peak still matches a peak.
  - `landmarkPopup(null, {kind:'history', subtype:'cannon'})` gives title `Cannon` and sub `Cannon`.
  - `landmarkPopup(null, {kind:'trailhead'})` gives title `Trailhead`.
- [ ] **Step 2: Run and check they fail.** Run `npx vitest run src/lib/map/landmarks.test.ts`.
- [ ] **Step 3: Implement.** MapView passes `kind` to `landmarkFor`, and `kind` and `subtype: props.subtype` to `landmarkPopup`.
- [ ] **Step 4: Run the tests and check they pass.** Run `npx vitest run src/lib/map/landmarks.test.ts`, then `npx svelte-check --threshold error`. Expected: PASS, 0 errors.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): cards name the new kinds; a description shows only on a landmark of its own kind"`

### Task 6: Browser check, the phone, and publishing

**Files:**
- Modify: `app/e2e/trail-guidance.spec.ts`, or create `app/e2e/landmarks.spec.ts`

- [ ] **Step 1: Write the failing e2e.** It runs against the rebuilt Cape Town tiles.
  - At z16 over the bus shelter (way 697230736, 18.46728, −34.03513), `queryRenderedFeatures` on `pois-hut-dot` returns 0. The old tiles show 1 there: confirm by running against the old archive if it is still at hand, else note it.
  - With `localStorage['kaapspoor.layers'] = {v:2, history:true}`, Cape Town at z14 over the Castle area (18.4278, −33.9258) renders at least 1 `pois-history-dot`.
  - With default settings, no `pois-history-dot` renders there.
  - At Kloof Corner (from Task 2 step 3, if kept), at least 1 `pois-trailhead-dot` renders.
- [ ] **Step 2: Run it.** Run `npx playwright test e2e/landmarks.spec.ts`. Expected: PASS with the new tiles. To prove the test can fail, set History's default to true temporarily and watch the default-settings assertion fail.
- [ ] **Step 3: Full checks.** Run `npx vitest run`, `npx svelte-check --threshold error` and `npx playwright test`. Expected: all pass except the known pre-existing failures (the MapToolbar forecast date; the recorder and area flakes pass on rerun).
- [ ] **Step 4: Install on the phone.** Run `npm run android` with the phone on USB. Expected: `Success`. Then ask the user to check Cape Town clutter, that the "houses" are gone, and the More landmarks toggles.
- [ ] **Step 5: Ask the user before publishing.**
  - Ask: "Publish the rebuilt map tiles as GitHub release tiles-cape-town-v2 and tiles-hex-river-v2?"
  - Only on a yes, run `gh release create tiles-<region>-v2` with the archives and `fonts.tar.gz`.
  - The website workflow's `TILES_TAG` is not changed.
- [ ] **Step 6: Commit** the e2e: `git commit -m "test(app): Cape Town landmarks: no bus-shelter huts, extras off until turned on"`.
