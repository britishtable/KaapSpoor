# Quiet map: one way of showing routes

Date: 2026-12-15. Status: design, awaiting approval.

## Why

The app is growing features, and the map has to stay a place you can just look at. Today routes are
shown two ways:

- **Network routes** (32 OpenStreetMap routes and 17 hand-built ones) are drawn in bright red, or
  dashed purple, at every zoom from the moment the map opens. Only the "Route network" toggle in
  Layers turns them off.
- **Guide routes** (184 from Mountain Meanders, 61 with a drawn line) are invisible until you enter
  an area or pick one.

So 49 routes are always in your face and 184 are hidden, depending only on where the data came from.
The user's words: the new routes have "a bright red constant presence" while the guide's "require you
to choose the specific area".

A second inconsistency: tapping an area and zooming into it by hand give two different maps. Tapping
shows the area's lines; zooming shows a pin on every route in view and no lines.

## Decided with the user

1. **Quiet map.** The opening map draws no route lines: terrain, paths, landmarks and the area washes
   only.
2. **A "faint routes" toggle in Layers**, off by default, for people who want every route drawn all
   the time.
3. **The map follows what you are looking at; the panel follows what you chose.** Zoomed past the
   washes, the routes in view appear, the same whether you tapped an area or pinched your way in.
   The panel does not switch area as you pan. It offers the area you are looking at in one line,
   which you tap for the full list.

## Goals

- A route looks and behaves the same whatever its source.
- The same patch of ground at the same zoom shows the same routes however you got there.
- Nothing about a route's source decides whether it is visible.

## Not in this work

- Search (its own design, next). The search box keeps today's behaviour.
- Merging routes that are listed twice across sources (separate small task, see the end).
- Any change to how trail routing ("Navigate here") uses the network. It reads the network data, not
  the drawn layers, and keeps working with the lines hidden.
- The trip layer ("My trip"), pins' look, the washes, landmark layers.

## What would make this a failure

- A dashed, approximate line drawn so it could be taken for a mapped path. The solid/dashed
  distinction and its meaning survive every state, including faint.
- The panel list changing under the reader's finger while they pan.
- Back filling up with areas the reader only looked at.
- The Hex opening as a blank map (see "A region without areas").

## How it behaves

### What draws when

"Past the washes" means zoom at or above the current level's wash threshold, the value `washMaxZoom`
already gives (12 at the top level, 13.5 among Table Mountain's six sides). It is the same threshold
the washes fade by, so lines never draw under a full wash.

| State | Route lines drawn | Pins |
|---|---|---|
| Opening map, or zoomed out among the washes | none | none |
| Past the washes, no area entered | every route with a line, in the quiet style | routes with no line |
| Inside an area (tapped) | that area's routes, in the quiet style; other areas' routes too once past the washes | that area's routes with no line |
| A route picked | as above, with the picked route highlighted as today | as today |
| Searching or filtering | unchanged from today: a pin on every match | every match |
| "Faint routes" on | every route with a line, at every zoom, fainter than the quiet style until one of the rows above would draw it | as the row above |

"In view" needs no code: the layer simply has a minimum zoom, and the map draws what is on screen.

### One style

All route lines come from one source and one set of layers. Today a network route is drawn twice:
once from the network file (red) and, inside an area, again from the route-lines file. The
route-lines file already holds every route's line, network routes included (`trails.ts` adds them),
so it becomes the only thing drawn. The `network-line`, `network-approx` and `network-label` layers
stop drawing routes.

- **Colour:** a line takes its area's colour, as the area's lines do today, so a zoomed-in view
  across two areas reads as two areas. A route outside every area takes the neutral fallback colour.
- **Basis:** a line placed from descriptions and terrain, not a mapped path, stays dashed. This
  needs the route-lines features to carry `basis` (the network features have it; guide-drawn lines
  count as solid).
- **Done:** a done route keeps its done styling.
- **Tap and hover:** tapping a line selects its route, exactly as tapping an area's line does today.
  Hover lifts it and shows its name, as today.
- **Names:** the network's on-line labels at zoom 15 go; the lifted-line name replaces them.

### The panel's area line

At the top level or among the sides, when the map is past the washes and its centre lies inside an
area, the panel shows one row above the list:

```
Lion's Head · 9 routes  ›
```

Tapping it does what tapping the area on the map does today: frames it, lists its routes, adds one
Back step. Zooming out, or moving the centre out of every area, removes the row. The centre's area
is the smallest area polygon holding it (the rule `trails.ts` already uses to file a route). Among
Table Mountain's sides it names the side.

Nothing else in the panel changes with the camera.

### Layers

- A new toggle, **"All routes, faintly"**, in the Lines section, off by default.
- The existing **"Route network"** toggle goes, since the network is no longer a separate thing on
  the map. Its help text about solid and dashed lines moves to the new toggle.
- Stored settings move to version 4. A stored "Route network" value is dropped; nobody is switched
  to faint routes by the migration.

### A region without areas

The Hex River has no areas and so no washes, and its opening view sits around zoom 11, below the
threshold of 12. Left alone it would open as bare terrain with nothing to tap.

**My call, not yet the user's:** a region with no areas treats its opening view as "past the
washes", so the Hex opens with its routes drawn in the quiet style and loses them only when zoomed
well out. The alternative, exactly as discussed, is that Hex routes appear only once you zoom in
past 12.

## Approaches considered

1. **Quiet map with a faint toggle (chosen).** No lines until the zoom or an area asks for them.
   Keeps the map clear and makes every source behave alike. Costs: someone who wants the whole
   network at a glance has to find the toggle.
2. **All routes always drawn, faint.** Consistent and discoverable, but 110 lines on the peninsula,
   most of them on Table Mountain, is a tangle at the opening zoom and fights the washes.
3. **Zooming in enters the area.** One behaviour instead of two, but the panel would flip whenever a
   drag crossed a boundary, the six sides meet on the summit, and Back would fill with areas only
   passed over. Rejected in favour of the area line.

## Left to the builder

- The quiet style's exact width and opacity, and how much fainter "faint" is. Both must stay
  readable over contours (the pale casing under route lines exists for this) and over satellite
  imagery.
- Whether the line colour comes from a property written into the route-lines file or from a match
  expression built from the route index.
- How the trip layer's "network steps back" rule (`networkEmphasis`) carries over to the one style.
- What becomes of the network card (climb, profile, "Also part of") that opens when a network line
  is tapped: with one route list, tapping should select the route, and the route preview already
  shows the same facts. Remove the card only if nothing is lost.
- Tests: the unit tests around `pinEntries`, `trailRouteIds`, `isBrowsing`, layer groups and the
  settings migration change with this; the e2e area tests assert on pins and lines and will need the
  new rule. CI at 2 workers is the gate, not local 8-worker runs.

## Listed twice (separate task, before or alongside)

Routes merge across sources only on an exact title or a pair the user confirmed. A name comparison
shows candidates still listed separately:

| OpenStreetMap | Guide |
|---|---|
| Wood Ravine | Wood Ravine (aka Woody Ravine) |
| India Venster | India Venster 'B' |
| Nursery Ravine | Nursery Ravine and Skeleton Gorge |
| Rhodes Memorial - Mowbray Ridge - Knife's Edge - Minor Peak | Mowbray Ridge |
| Kasteelpoort - Diagonal Route Trail | Diagonal Route |
| Grootkop Route | Grootkop + Yellowwood Traverse |

The task: measure how much of each pair's lines coincide on the ground, across all pairs and not
only these names, and bring the user a list to confirm for `data/route-same-as.json`. Near-identical
lines merge; partial overlaps stay separate and link to each other.
