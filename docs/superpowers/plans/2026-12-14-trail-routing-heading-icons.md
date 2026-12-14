# Trail routing, facing direction and landmark icons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Navigate here follows the Hex network (solid and dashed) to a landmark and shows the distance still to walk next to the straight line. The position dot shows which way the phone faces, and landmarks get icons for their type.

**Architecture:**
- A pure module, `trail-route.ts`, builds a fresh `SnapGraph` from the region network on each recompute. It snaps the hiker and the target onto it and returns route pieces tagged with their basis.
- MapView draws the pieces and passes a readout to `GuideStrip`.
- A `facing` store, fed by `deviceorientationabsolute` with a GPS travel-direction fallback, feeds a cone on the dot and the strip's arrow.
- Landmark icons are images drawn on a canvas and supplied on `styleimagemissing`.

**Tech Stack:** SvelteKit + Svelte 5, MapLibre GL, Vitest, Playwright, Capacitor (Android), Python 3 + numpy for the build tool.

**Spec:** `docs/superpowers/specs/2026-12-14-trail-routing-heading-icons-design.md`

## Global Constraints

- The work is on branch `hex-river`, in the worktree `.claude/worktrees/hex-river`. It's app-only: never deploy it to Pages and never push.
- Commits carry no `Co-Authored-By: Claude` trailer (user rule).
- The guidance never invents a path. Every drawn metre is a network line with its basis kept (`osm`/`track` solid, `approximate` dashed) or a straight stretch, drawn dotted and labelled "straight line".
- The straight-line distance and true bearing always show in the strip during point guidance.
- Thresholds:
  - on the line within **75 m**
  - line ends joined within **25 m**
  - recompute when the fix moves **25 m**
  - a target more than **30 m** from the network gets a straight stretch
  - the arrow aims **150 m** ahead
  - the facing cone is **60°** wide
  - compass smoothing uses a time constant of **300 ms**
  - travel direction needs fixes **15 m** apart
- Declination: Hex River **−25**, so true = magnetic + declination.
- The orientation listener runs only while live GPS is on, the page is visible and battery saver is off.
- Map text uses the only font, Open Sans Regular, which has no arrows: use images, never glyphs, for symbols.

## Review Focus

1. **The hiker is far from every line** (driving in, or kilometres off route). Expect straight guidance saying "Too far from the mapped lines: straight line only" whenever either end is more than **2 km** from the network (my call, recorded in Task 2). A 5 km "rejoin" leg should never appear. Tested in Task 2.
2. **The fix lies exactly on a junction or a line end.** Snapping must not produce a zero-length or NaN route, and the walk distance must be at least 0. Tested in Task 2.
3. **The phone has no compass, or the event reports `absolute: false`.** Expect no cone until there's a travel direction, and the arrow falls back to the map bearing. It must never be stuck pointing at a stale angle. Tested in Task 5.
4. **Headings near 0°/360°.** Smoothing 350° then 10° must give about 0°, not 180°. Tested in Task 5.
5. **Guidance restored after an app restart, before the network has loaded.** Expect straight guidance first, then the route once the network arrives, with no error. Tested in Task 4.

---

### Task 1: Heights on network lines, and a report of unjoined ends

**Files:**
- Modify: `tools/network/build_network.py` (the final rounding loop near line 428, and `main`)
- Test: `tools/network/test_network_heights.py`
- Data: `data/network-hex-river.geojson` (rewritten)

**Interfaces:**
- Produces: every network coordinate is `[lon, lat, z]`, densified to about 30 m. The app (Task 2) reads z.

- [ ] **Step 1: Write the failing tests.** In `test_network_heights.py`:
  - `test_heights_added_to_every_coordinate`: a 2-feature collection with a fake `Dem` (a 10×10 ramp array, bounds 19.0–19.1 / −33.1–−33.0). After `bn.add_heights(fc, dem)`, every coordinate has length 3, and a 300 m line gets at least 10 points.
  - `test_unjoined_ends_listed`:
    - Line A runs (19.00,−33.05)→(19.01,−33.05). Line B starts 10 m from A's end, so it's joinable. Line C starts 400 m from everything.
    - `bn.unjoined_ends(fc, 25)` returns C's start, and not A's end or B's start.
    - A line end with no neighbour is still listed. That's expected at a trailhead: the report is for reading, not failing.
- [ ] **Step 2: Run them and check they fail.** Run: `cd tools/network && python -m pytest test_network_heights.py -q`. Expected: FAIL, `add_heights` not defined.
- [ ] **Step 3: Implement both functions in `build_network.py`.**
  - `add_heights(fc: dict, d: Dem) -> dict` replaces each feature's coordinates with `densify_3d(d, coords)`.
  - `unjoined_ends(fc: dict, within_m: float) -> list[tuple[str, str, list]]` returns (feature id, `'start'|'end'`, coordinate) for each end that's more than 1 m and at most `within_m` from no other feature's vertex or segment. Use the planar `metres`, and the point-to-segment distance against each other feature's segments.
  - In `main`, replace the 2D rounding loop with `add_heights`, then print each unjoined end as `unjoined: <id> <start|end> <lon>,<lat>`.
  - Add a mode `--heights-only <network.geojson> <dem.npy> W S E N`. It loads the existing file, applies `add_heights`, prints the unjoined ends and writes the file back, without OSM. This keeps the current lines exactly as they are.
- [ ] **Step 4: Run the tests and check they pass.** Same command. Expected: PASS.
- [ ] **Step 5: Rewrite the Hex network.** Run:
  `python tools/network/build_network.py --heights-only data/network-hex-river.geojson .superpowers/sdd/2026-12-06-hex-river-navigation/core.npy 19.25 -33.62 19.75 -33.28`
  Expected: every coordinate has 3 values, elevations between 300 and 2250, and a list of unjoined ends. Paste that list into the commit message body. Also copy the file to `app/static/data/` if the app reads it from there (check with `git ls-files | grep network-hex-river`).
- [ ] **Step 6: Commit.** `git commit -m "tools: network lines carry DEM heights; list line ends that join nothing"`

### Task 2: Route over the network to a target

**Files:**
- Modify: `app/src/lib/map/snap.ts`
  - `buildGraph` takes an optional tag for each line.
  - `Edge` gets `tag?: string`.
  - Splitting in `snapToGraph` copies the tag.
  - New `routeEdges`.
- Create: `app/src/lib/map/trail-route.ts`
- Test: `app/src/lib/map/trail-route.test.ts`, plus additions to `snap.test.ts`

**Interfaces:**
- Consumes: `buildGraph`, `snapToGraph`, `haversineM`, `nodeKey` from `snap.ts`.
- Produces:
```ts
// snap.ts
export function buildGraph(lines: Point[][], tags?: string[]): SnapGraph; // Edge.tag = tags?.[i]
export function routeEdges(graph: SnapGraph, from: NodeKey, to: NodeKey): { coords: Point[]; tags: (string | undefined)[] } | null; // tags[i] tags coords[i]→coords[i+1]; routeBetween becomes routeEdges(...)?.coords

// trail-route.ts
export type P3 = [number, number, number?];
export type Basis = 'osm' | 'track' | 'approximate' | 'straight';
export interface TrailNet { lines: P3[][]; bases: Basis[]; heights: Map<string, number> } // heights keyed by nodeKey
export interface RoutePiece { basis: Basis; coords: P3[] }
export type TrailRoute =
  | { kind: 'route'; pieces: RoutePiece[]; walkM: number; climbM: number; offLineM: number; rejoin: { lon: number; lat: number } | null }
  | { kind: 'straight'; reason: 'no-path' | 'far' };
export const ON_LINE_M = 75, JOIN_M = 25, TARGET_GAP_M = 30, FAR_M = 2000;
export function joinEnds(lines: P3[][], bases: Basis[], withinM?: number): { lines: P3[][]; bases: Basis[] };
export function trailNet(fc: { features: { properties: { basis?: string } | null; geometry: { type: string; coordinates: unknown } }[] }): TrailNet;
export function routeToTarget(net: TrailNet, from: { lon: number; lat: number }, to: { lon: number; lat: number }): TrailRoute;
```

- [ ] **Step 1: Write the failing tests.** Use synthetic nets, with metres converted to degrees at −33.5° (lon 1 m ≈ 1/92 800°, lat 1 m ≈ 1/110 900°).
  - `snap.test.ts` › `keeps each line's tag on its edges, also when a snap splits one`:
    - Two tagged lines, `'osm'` and `'approximate'`.
    - `routeEdges` across both returns tags in path order.
    - After `snapToGraph` splits the `'approximate'` edge, both halves are `'approximate'`.
  - `joins a line end that stops 10 m short of another line's middle`: `joinEnds` adds a 2-point bridge. The bridge's basis is the basis of the line whose end it extends, never `straight`. A route across the gap then exists.
  - `does not join ends 40 m apart`: no route, so `{kind:'straight', reason:'no-path'}`.
  - `on the line: route starts at the hiker's nearest point, pieces keep their basis`:
    - The net is an `osm` line, then an `approximate` line continuing from its end.
    - The hiker is 50 m off the osm line, the target on the approximate one.
    - Expect pieces `['osm','approximate']`, `offLineM≈50`, `rejoin === null`.
    - `walkM` is within 1% of the along-line distance.
  - `off the line: a straight piece to the rejoin point comes first`: hiker 300 m off. Expect `pieces[0].basis === 'straight'`, `rejoin` at the snapped point, and `offLineM≈300`.
  - `target off the network: a straight last piece`: target 200 m off. Expect the last piece `straight`, ending exactly at the target.
  - `target 20 m off: no straight last piece`.
  - `far: either end more than 2 km from every line`: `{kind:'straight', reason:'far'}`.
  - `climb counts only the uphill along the route, from line heights`: lines with z 100→300→200 give `climbM === 200` in one direction and `100` in the other.
  - `hiker exactly on a line end / junction gives a finite route`: `walkM` is finite and ≥ 0, and no coordinate is NaN.
- [ ] **Step 2: Run and check they fail.** Run: `cd app && npx vitest run src/lib/map/trail-route.test.ts src/lib/map/snap.test.ts`. Expected: FAIL, the module is missing.
- [ ] **Step 3: Implement.**
  - `snap.ts`:
    - Thread `tags` through `buildGraph`, the split in `snapToGraph` and `routeEdges` (Dijkstra as now; rebuild from `cameBy` edges).
    - Keep `routeBetween`'s signature for `/draw`.
  - `trail-route.ts`:
    - `trailNet` reads LineStrings, keeps the basis (`osm`, `track` or `approximate`; anything else is `approximate`) and fills `heights` from z, then calls `joinEnds`.
    - `joinEnds` works on the arrays. It splits the target segment by inserting the foot point, and adds a bridge `[end, foot]` with the end-line's basis.
    - `routeToTarget`:
      - Build a fresh graph each call; `snapToGraph` mutates it.
      - Snap the hiker and the target with `withinM = FAR_M`; null means `far`.
      - Then `routeEdges` between them, and null means `no-path`.
      - Group consecutive tags into pieces.
      - Prepend a straight piece when the hiker is more than `ON_LINE_M` off (that sets `rejoin`), and append one when the target is more than `TARGET_GAP_M` off.
      - Give z to the coordinates with no height by interpolating along the route between known heights.
      - `walkM` is the sum of the pieces. `climbM` is `totalAscentM` (profile.ts) over all coords with z, rounded to 10.
- [ ] **Step 4: Run the tests and check they pass.** Same command plus `npx vitest run src/routes/draw`. Expected: all PASS, and `/draw` is unchanged.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): route over the region network to a point, keeping each line's basis"`

### Task 3: What the strip says, and where the arrow aims

**Files:**
- Modify: `app/src/lib/map/trail-route.ts`
- Test: `app/src/lib/map/trail-route.test.ts`

**Interfaces:**
- Consumes: `TrailRoute` (Task 2); `naismithS`, `formatDuration` (`trip-progress.ts`); `pointReadout` (`guidance.ts`); `nearestOnLine`, `pointAtDistance` (`profile.ts`).
- Produces:
```ts
export const AIM_AHEAD_M = 150;
export function aimPoint(coords: P3[], fix: { lon: number; lat: number }, aheadM?: number): { lon: number; lat: number };
export interface PointGuide { headline: string; detail: string; aim: { lon: number; lat: number } }
export function pointGuide(route: TrailRoute | null, fix: { lon: number; lat: number }, target: { lon: number; lat: number }, pace: number): PointGuide;
```

- [ ] **Step 1: Write the failing tests.**
  - `aimPoint` on a straight 1 km line, with the fix 30 m off at 200 m along, returns the point at 350 m. Near the end it returns the end.
  - `pointGuide` on the line, route walkM 6400 and climbM 820, pace 1, gives:
    - headline `6.4 km to walk · +820 m · ~3 h 10`
    - detail `straight ${read.distance}, ${read.bearing}`, where `read` is `pointReadout(fix, target)`
  - Off the line by 340 m: the headline is `Off the line: 340 m to rejoin, <bearing to rejoin>`. The detail is `then 6.1 km · +820 m · straight …`, and `aim` equals `rejoin`.
  - `straight`/`no-path`: the headline is `${read.distance} ${read.bearing}` and the detail is `No mapped way there: straight line only`. For `far` the detail is `Too far from the mapped lines: straight line only`. `aim` is the target.
  - With `route === null` (network not loaded): the same as `no-path`, with an empty detail.
- [ ] **Step 2: Run and check they fail.** `npx vitest run src/lib/map/trail-route.test.ts`
- [ ] **Step 3: Implement.**
  - `aimPoint` uses `nearestOnLine` to find the along-distance, then `pointAtDistance` at `along + aheadM`, clamped to the length.
  - In `pointGuide`, the route `aim` is `rejoin` when off the line, else `aimPoint` over all route coords. The time is `naismithS(walkM, climbM) * pace`.
- [ ] **Step 4: Run the tests and check they pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): the strip's walk, climb and time along the route, and an aim 150 m ahead"`

### Task 4: Wire routed guidance into the map and the strip

**Files:**
- Modify: `app/src/lib/components/MapView.svelte`
  - `loadNetwork` (~line 468)
  - the `guide` source and layer (~line 362)
  - `guideLine` (~line 913)
  - `dayInfo` (~line 680)
  - the `<GuideStrip>` mount (~line 1367)
- Modify: `app/src/lib/components/GuideStrip.svelte`
- Modify: `app/src/lib/map/guidance.ts` (a `GUIDE_COLOUR` constant)
- Test: `app/src/lib/components/GuideStrip.test.ts` (create or extend), `app/e2e/live-position.spec.ts`

**Interfaces:**
- Consumes: `trailNet`, `routeToTarget`, `pointGuide`, `aimPoint` (Tasks 2–3).
- Produces: `GuideStrip` props become `{ fix, mapBearing, facing: number | null, info: { headline: string; detail: string; aim: { lon: number; lat: number } } | null }`. `day` is removed, because `dayInfo` now returns `aim` from `aimPoint(day coords, fix)` instead of `end`. Task 6 sets `facing`; until then MapView passes `null`.

- [ ] **Step 1: Write the failing tests.**
  - `GuideStrip.test.ts`:
    - With `info` given, the strip shows `info.headline` and `info.detail`.
    - The arrow rotation is `bearingDeg(fix, info.aim) − mapBearing` when `facing` is null, and `bearingDeg(fix, info.aim) − facing` when it's 90.
    - With `fix` null it says `Waiting for your position…`.
  - Add to `e2e/live-position.spec.ts`, in a Hex River case:
    - Switch the region to hex-river and set the geolocation 50 m off the `Pells Hut – Perry Refuge` osm line.
    - Start Navigate here on Perry Refuge's card.
    - Expect the strip to contain `km to walk` and `straight`.
    - Expect the `guide` source to hold at least one feature with `basis` of `osm` or `approximate`, read through `page.evaluate` on the map instance the existing spec uses.
  - Then set the geolocation 600 m off every line and expect `Off the line:`.
  - For Review Focus 5:
    - Seed `localStorage['kaapspoor.guidance']` with a point and block `**/network-hex-river.geojson` for the first load.
    - The strip shows the straight readout, with no page error.
- [ ] **Step 2: Run and check they fail.** `npx vitest run src/lib/components/GuideStrip.test.ts`; `npx playwright test e2e/live-position.spec.ts`
- [ ] **Step 3: Implement.**
  - `loadNetwork` also sets `$state.raw` `trailNetwork = trailNet(network.data)` for the region.
  - Add a `$derived` `pointRoute`. It recomputes `routeToTarget` only when:
    - the target changes
    - the net changes
    - the fix is more than 25 m from the fix used last time (keep that fix in a plain variable, as `dayStatusFix` does)
  - `pointInfo = pointGuide(pointRoute, fix, target, paceFactor(...))`.
  - The `guide` source becomes a FeatureCollection of `pieces`, each with `properties.basis`. With no route, it's the straight dot-to-target line with `basis: 'straight'`.
  - Replace the single `guide-line` layer with these four, added in this order, below the position layers:
    - `guide-casing`: white, width 7, opacity 0.9
    - `guide-solid`: `GUIDE_COLOUR = '#c2410c'`, width 4, filter basis in `osm`/`track`
    - `guide-approx`: the same colour, dasharray `[2, 1.5]`, filter `approximate`
    - `guide-straight`: `#22201c`, width 2, dasharray `[1, 2]`, filter `straight`; plus `guide-straight-label`, a symbol with `symbol-placement: 'line'` and text `straight line`, Open Sans Regular 11, halo white
  - GuideStrip renders `info` and rotates the arrow as tested.
- [ ] **Step 4: Run the tests and check they pass.** `npx vitest run` (whole suite), then `npx playwright test e2e/live-position.spec.ts`. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): Navigate here follows the network; the strip shows walk and straight distance"`

### Task 5: The facing-direction store

**Files:**
- Create: `app/src/lib/position/heading.ts`
- Modify: `app/src/lib/map/region.ts` (adds `declination: number` to `Region`: Hex `-25`; Cape Town from NOAA's magnetic-field calculator for 2026-12, rounded to whole degrees)
- Test: `app/src/lib/position/heading.test.ts`, `app/src/lib/map/region.test.ts`

**Interfaces:**
- Produces:
```ts
export type Facing = { deg: number; source: 'compass' | 'travel' } | null;
export const COMPASS_TAU_MS = 300, TRAVEL_MIN_M = 15, TRAVEL_HOLD_MS = 60_000, COMPASS_WAIT_MS = 2000;
export function compassHeading(alpha: number, screenAngle: number): number;        // magnetic, 0-360
export function toTrue(magnetic: number, declination: number): number;             // 0-360
export function smoothAngle(prev: number | null, next: number, dtMs: number, tauMs?: number): number;
export function courseFromFixes(a: Fix, b: Fix, minM?: number): number | null;     // true, via bearingDeg
export const facing: Readable<Facing>;
export function startFacing(opts: { declination: number; fixes: Readable<Fix | null> }): () => void;
```

- [ ] **Step 1: Write the failing tests.**
  - `compassHeading(0, 0) === 0`; `compassHeading(90, 0) === 270`; `compassHeading(90, 90) === 0`.
  - `toTrue(25, -25) === 0`; `toTrue(10, -25) === 345`.
  - `smoothAngle(350, 10, 300)` is within 0–20 or 340–360 and moves toward 10 (Review Focus 4); `smoothAngle(null, 42, 0) === 42`.
  - `courseFromFixes`: two fixes 10 m apart gives null; 20 m due east gives ≈ 90.
  - `startFacing` with a fake `window`:
    - Dispatch `deviceorientationabsolute` `{alpha: 90, absolute: true}`, and the store gives `{source:'compass'}` with deg ≈ `toTrue(270, -25)`.
    - With no event within `COMPASS_WAIT_MS` (fake timers), push two fixes 20 m apart, and the store gives `{source:'travel'}`.
    - After `TRAVEL_HOLD_MS` with no new movement it gives `null` (Review Focus 3).
    - An event with `absolute: false` is ignored.
    - `visibilitychange` to hidden removes the listener.
    - The returned stop function removes everything and sets `null`.
  - `region.test.ts`: every region has a finite `declination`.
- [ ] **Step 2: Run and check they fail.** `npx vitest run src/lib/position/heading.test.ts src/lib/map/region.test.ts`
- [ ] **Step 3: Implement.**
  - Write the module to the tests.
  - Circular smoothing: `k = 1 − exp(−dt/tau)`; step along the signed shortest difference.
  - `screenAngle` comes from `screen.orientation?.angle ?? 0`.
  - On a real phone, check that the cone points the way the phone's top edge points, in portrait (Task 6 step 5). If it's mirrored, fix the sign in `compassHeading` and update its test.
  - Look up Cape Town's declination on the web (NOAA calculator) and record the source in a comment.
- [ ] **Step 4: Run the tests and check they pass.** Same command. Expected: PASS.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): which way the phone faces, from the compass or the direction of travel"`

### Task 6: The facing cone on the dot, and the arrow turning with the phone

**Files:**
- Modify: `app/src/lib/map/position-layer.ts`
  - `positionFeatures(fix, facing)` adds `facing` and `facingSource` properties.
  - `POSITION_LAYERS` becomes `LayerSpecification[]`, starting with `position-facing`.
  - Add `coneImage(widthDeg: number, alpha: number): ImageData`, plus `CONE_IMAGE = 'facing-cone'` and `CONE_TRAVEL_IMAGE = 'facing-cone-travel'`.
- Modify: `app/src/lib/components/MapView.svelte`
  - `startFacing` while `$livePosition.on && !$batterySaver`.
  - Feed `facing` into `positionFeatures` and `GuideStrip`.
  - Add both images next to `ARROW_IMAGE`.
- Test: `app/src/lib/map/position-layer.test.ts`

**Interfaces:**
- Consumes: `facing`, `startFacing`, `Facing` (Task 5); the `GuideStrip` `facing` prop (Task 4).

- [ ] **Step 1: Write the failing tests.**
  - `positionFeatures(fix, {deg: 30, source:'compass'})` has properties `facing: 30` and `facingSource: 'compass'`. With `null`, `facing` is absent.
  - The `position-facing` layer is first, of type `symbol`, filtered by `['has', 'facing']`, and has:
    - `icon-rotate: ['get','facing']`
    - `icon-rotation-alignment: 'map'`
    - `icon-allow-overlap: true`
    - `icon-image` matching `facingSource` to `CONE_IMAGE` or `CONE_TRAVEL_IMAGE`
  - `coneImage(60, 0.35)`:
    - is 96×96
    - the pixel 30 px straight up from the centre is opaque-ish, with alpha > 0
    - the pixel 30 px straight down is transparent
    - the pixel at 40° off up is transparent; at 25° it isn't
  - `coneImage(30, 0.2)` is narrower.
- [ ] **Step 2: Run and check they fail.** `npx vitest run src/lib/map/position-layer.test.ts`
- [ ] **Step 3: Implement.**
  - Draw the cone pixel by pixel in the `HERE` blue, fading with distance, the same way `arrowImage` is drawn (ImageData-shaped object, no canvas).
  - The compass cone is `coneImage(60, 0.35)`. The travel cone is `coneImage(30, 0.2)`, narrower and paler.
  - Register both images where `ARROW_IMAGE` is registered, at both sites, so a style swap re-adds them.
  - Add the MapView effect that starts and stops `startFacing({ declination: shownRegion.declination, fixes })`. `fixes` is a derived store of `$livePosition.fix`.
- [ ] **Step 4: Run the tests and check they pass.** Run `npx vitest run`, then the Playwright check: in Chromium, dispatch a synthetic `deviceorientationabsolute` and screenshot that the cone points up at alpha 0 on a north-up map. Expected: PASS, and the screenshot shows the cone pointing up.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): a cone on the dot for the way the phone faces; the guide arrow turns with it"`

### Task 7: Landmark icons

**Files:**
- Create: `app/src/lib/map/landmark-icons.ts`
- Modify: `app/src/lib/map/style.ts`
  - In `poiLayers`, `pois-<kind>-dot` becomes a symbol layer with the same id, filter and minzoom.
  - `peaks-dot` becomes a symbol layer.
- Modify: `app/src/lib/components/MapView.svelte` (a `styleimagemissing` handler)
- Modify: `app/src/lib/map/layer-groups.ts` (swatch `icon:<kind>`) and the Layers legend that renders swatches
- Test: `app/src/lib/map/landmark-icons.test.ts`, update `style.test.ts:639-726`, `layer-groups.test.ts`

**Interfaces:**
- Produces:
```ts
export const ICON_PREFIX = 'lm-';
export const ICON_KINDS: Record<string, { colour: string; path: string }>; // hut, peak, water, pass, viewpoint, cave, camp, waterfall, gate. colour from POI_KINDS (peak '#5b4636'); path is an SVG path in a 24x24 box
export function iconId(kind: string): string;                              // 'lm-hut'
export function drawIcon(kind: string, pixelRatio: number): ImageData | null; // browser only: a canvas badge, null for unknown kinds
export function onMissingImage(map: { hasImage(id: string): boolean; addImage(id: string, img: ImageData, o: { pixelRatio: number }): void }, id: string): void;
```

- [ ] **Step 1: Write the failing tests.**
  - Every `POI_KINDS` kind, plus `peak`, has an `ICON_KINDS` entry whose colour equals the `POI_KINDS` colour.
  - `iconId('hut') === 'lm-hut'`.
  - `onMissingImage` with id `lm-hut` calls `addImage` once with pixelRatio 2. With `route-arrow` or `lm-nope` it does nothing. Stub `drawIcon` through a module mock, because jsdom has no canvas.
  - `style.test.ts`:
    - `pois-${kind}-dot` is `type: 'symbol'` with `icon-image: 'lm-<kind>'` and `icon-allow-overlap: true`, keeping the same filter and minzoom.
    - `peaks-dot` is a symbol with `icon-image: 'lm-peak'` and minzoom 12. Below z12 a new `peaks-dot-small` circle layer (minzoom 11, maxzoom 12) keeps the plain dot.
    - `icon-size` interpolates 0.6 at minzoom to 1 at z15.
  - `layer-groups.test.ts`: the landmark swatches are `icon:<kind>`. `peaks` also lists `peaks-dot-small`.
- [ ] **Step 2: Run and check they fail.** `npx vitest run src/lib/map/landmark-icons.test.ts src/lib/map/style.test.ts src/lib/map/layer-groups.test.ts`
- [ ] **Step 3: Implement.**
  - `drawIcon` draws a 24-pt circle in the kind's colour with a 1.5 pt white ring, then the white glyph path through `Path2D` on an `OffscreenCanvas` (or `document.createElement('canvas')`) at `pixelRatio`. It returns `getImageData`.
  - Glyphs, simple and readable at 18 px:
    - hut: house outline
    - peak: triangle
    - water: drop
    - pass: two slopes meeting low
    - viewpoint: eye
    - cave: arch
    - camp: tent
    - waterfall: three vertical wavy lines
    - gate: bars
  - MapView: `map.on('styleimagemissing', (e) => onMissingImage(map, e.id))`, registered once after the map is created.
  - Add `peaks-dot-small` to `LANDMARK_LAYERS` so it still answers taps.
  - The legend renders `icon:<kind>` with the same `drawIcon`, put into a small canvas or data URL.
- [ ] **Step 4: Run the tests and check they pass.** Run `npx vitest run`, then `npx playwright test e2e/map.spec.ts`. Take a Playwright screenshot of the Hex at z13 around Perry Refuge and check it by eye: icons show, no "missing image" console warnings, and a tap on an icon opens its card. Expected: PASS, and the screenshot checked.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): landmarks drawn as icons for their type, in their colour"`

### Task 8: Build, install and check on the phone

**Files:** none (verification)

- [ ] **Step 1: Full checks.** Run `cd app && npx vitest run && npx svelte-check && npx playwright test`. Expected: all pass, with 0 svelte-check errors.
- [ ] **Step 2: Build and install.** Run `cd app && npm run build:native`, then `adb install -r android/app/build/outputs/apk/release/app-release.apk`, as in the 2026-12-06 rounds. Expected: `BUILD SUCCESSFUL` and `Success`.
- [ ] **Step 3: Hand the phone checks to the user.** These can only be judged on the device:
  - The cone points the way the top of the phone points, and it settles within about half a second of turning.
  - With battery saver on, there's no cone.
  - Navigate here to a hut shows "km to walk" with "straight …", and the orange route follows the dashed line.
  - Icons are readable at arm's length.
  Record the outcomes in the hex-river-navigation memory.
