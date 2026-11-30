# Area map: design

**Goal:** the opening map shows Cape Town divided into Mountain Meanders' hiking areas as soft colour
washes. Pointing at an area (tapping it, on a phone) shows a short overview and its popular trails.
Choosing an area zooms in and shows its trails.

## Why

The opening map doesn't hint at what the app does: it is 133 route pins over a basemap. Areas give a
first step anyone can take in at a glance ("something on the Apostles side?"), show that there are
dozens of routes inside each one, and lead into them. It should also look good. That is half the point.

## Goals

- The opening map reads as a picture of Cape Town's hiking areas, each in its own colour and named.
- Pointing at an area shows what it is like and its popular trails, before committing to it.
- Choosing an area takes you into it: the map fits the area, and its trails and route list are there.
- It works as well with a thumb on a phone as with a mouse.

## Non-goals

- Areas outside the Cape Town map (Cape Country). They stay out, as now.
- Editing area shapes inside the app. Corrections are made to the data file.
- Live popularity from other sites, and visitor counts or other usage data of our own.
- Changing the route page, the route preview, or anything about hikes, reviews or reports.

## Anti-goals: failure even if it works

- Overlapping washes, or shapes that obviously spill into the sea or across the wrong mountain.
- A target too small to hit with a thumb.
- A route that can no longer be found quickly by name.
- Text or data copied from AllTrails or other sites.

## Decided with the builder's partner

These were decided with mockups in the brainstorm, so the builder should not reopen them.

- **Look: colour washes** (mockup A). Every area gets a soft translucent fill in its own colour, a fine
  outline and its name. The area under the pointer fills more strongly and gets a firmer outline.
- **Two levels, like Mountain Meanders.** The opening map shows **Table Mountain** as one area beside the
  four Peninsula areas: Hout Bay & Sandy Bay, Chapman's Peak, Silvermine, and Simon's Town & Fish Hoek.
  Choosing Table Mountain zooms in and splits it into its six sides: Atlantic (West), Front (North),
  Lion's Head, Devil's Peak, Newlands (East) and Orange Kloof. Each side then behaves like any other area.
  At the zoom that fits the peninsula, the six sides share a corner about 150 px across, which is too small
  to point at.
- **Hover on a computer, tap on a phone.** On a computer, hovering shows the area's card and clicking
  goes in. On a phone, a tap selects the area and shows its card, and an **Explore** button on the card
  goes in.
- **Area card:** name, route count, range of grades, a short overview and the popular trails.
- **Inside an area, every trail looks the same** (mockup A): every drawn line softly in the area's colour.
  The trail under the pointer, on the map or in the list, lifts (stronger, wider) and shows its name.
  Routes without a line show as small open dots. "Popular" does not change how a trail is drawn. It
  belongs to the overview: the card and the panel.
- **Shapes are inferred** and then corrected by the partner where they disagree.
- **"Popular"** comes from tourist guides and how often a trail comes up on AllTrails and similar sites.

## Behaviour

### The opening map

- The map fits the region as today. The washes and their names are the only overlay: no route pins and
  no route lines at this level.
- Pointing at an area raises it and shows its card. On a computer the card floats near the pointer, and
  on a phone it fills the sheet.
- The panel (on a phone, the sheet) shows the search box and then the list of areas, one row each, with
  its colour swatch and route count, in the same order as on the map, north to south. A row and its shape
  are the same control: pointing at one raises the other, and choosing either does the same thing.
- **Search still finds any route.** Typing in the search box switches the panel to matching routes, as
  today. Choosing one opens its preview and shows its pin, whatever level the map is at.

### Choosing an area

- The map flies to fit the area's shape, its wash fades to a faint tint with a dashed outline, and its
  trails appear (see Inside an area).
- The panel becomes the area: a back link ("← All areas", or "← All areas · Table Mountain" inside a
  side), the name with its colour, the route count and how many have lines, the overview, the popular
  trails, then all its routes. Each row works like the route rows today.
- Choosing Table Mountain flies to fit it and shows its six sides as washes with names. The panel shows
  Table Mountain's overview, popular trails and the six sides as rows. Choosing a side goes into it.
- The back link returns one level and restores that level's view.

### Inside an area

- Every route in the area with a drawn line shows its line in the area's colour, gently (about 45%
  opacity, 4 px). Routes without a line show as small open dots at their position.
- Pointing at a trail on the map or at its row in the list lifts that trail: full colour, wider, with
  its name on the map. The two always agree.
- Clicking or tapping a trail or row opens the existing route preview. Leaving the preview returns to
  the area, not to the opening map.
- Routes in other areas are not drawn. Other areas' washes are not drawn either: inside an area the map
  is about that area.

### Zooming by hand, filters and done routes *(builder's calls, noted for review)*

- **Zooming in by hand** at the opening level, without choosing an area: past the zoom where the washes
  stop helping (about z12), the washes fade out and every route's pins and lines show as they do today. A
  pinch or scroll still lets someone browse freely, and choosing an area remains the guided way in.
  The threshold depends on the level: z12 at the opening level, and z13.5 at the Table Mountain level,
  whose fit lands near z12.5 on a wide screen. An area fit is capped 0.5 below its level's threshold
  (11.5 and 13), so a level's own washes are always at full strength when it opens. One definition,
  `washMaxZoom(level)` in `area-style.ts`, drives the layers' zoom range, their fade and "browsing".
- **The panel's filters** (To do / Done, Mapped / Unmapped) keep working inside an area, on both its list
  and its map. Outside an area, any filter other than "All" counts as browsing, so the filtered routes'
  pins show as they did before the area map.
- **Done routes** keep their done styling, as pins and lines do today.
- **Tapping empty map** on a phone clears the selected area's card.

### The browser and Android back button

The current area is part of the page address (for example `?area=table-mountain--atlantic-west`), so
the back button walks out one level at a time. A shared or reloaded address opens at that area. *(Builder's
call, made in the brainstorm: noted here so the reviewer sees it.)*

## Data

### `data/areas.geojson`: the shapes

One polygon feature per area: the six Table Mountain sides, the four Peninsula areas, and Table Mountain
as a whole. Properties: `areaId` (the route-id prefix, e.g. `table-mountain--atlantic-west`; Table
Mountain's own id is `table-mountain`), and `parent` (`table-mountain` for the six sides, absent
otherwise).

- **Generated once by a hand-run tool, then committed.** The tool infers each area from its routes'
  positions and drawn lines (excluding `area-approx` positions). It trims neighbours so washes do not
  overlap, and keeps shapes off open sea as far as it reasonably can. Table Mountain's shape is the union
  of its six sides.
- **After that, the file is the source.** The partner corrects it by editing the file (geojson.io or any
  GeoJSON editor, or by asking). Re-running the tool must never overwrite it silently. It refuses when
  the file exists, unless told to.
- Two outliers are known from the mockups. Slangkop at Kommetjie belongs to Simon's Town & Fish Hoek but
  sits on the opposite coast, and stretches that area across the peninsula. Llandudno stretches Atlantic
  (West) far south. The tool may leave such a route outside its area's shape; a route still belongs to its
  area by its id, never by where its position falls.
- Routes whose area is only `Table-Mountain` (the Back Table entry) belong to Table Mountain and appear
  in its route list, with no side.

### `data/areas.json`: overview and popular trails

One entry per area id: a `name`, an `overview` (2 to 3 sentences, written from Mountain Meanders' own area
page, which varies a lot and sometimes opens with map credits or history), and a `popular` list of 3
**route ids from our 184 routes**, most popular first. Each pick carries its `sources`: the guides or
search results that support it, as titles or URLs, and its rank or count where one exists. A trail that
isn't one of our routes, such as the Pipe Track or Elephant's Eye, cannot be a pick.

- Researched once by hand, from tourist guides and AllTrails and similar sites, and committed. Nothing is
  fetched at run time: the app must work offline on a trail, and live lookups would break those sites'
  terms.
- No text, ratings or photos copied from those sites. They only inform which of our routes are popular.
- The partner reviews and edits the file. Overviews are ours to write.

### The build

`transform.ts` checks both files against the routes. Every area in the region has a shape and an entry.
Every popular pick is a real route id in that area, and every shape has the `areaId` of a real area.
Anything wrong fails the build, the way a broken route id does today. It ships both files as static
data, as `route-lines.geojson` is shipped.

## Constraints

- Static site and Android app alike: no server, and works offline.
- MapLibre, the existing `MapView`, panel and `BottomSheet`. The washes are map layers (fill, line and
  symbol) with feature-state for the raised area, the same pattern as pins and route lines today.
  `promoteId` is needed on the new source for the same reason it is on `routes`.
- Touch targets at least 48 px. WCAG AA contrast for names on washes. Every area and route can be reached
  with the keyboard through the panel list.
- One quantity, one definition: route counts, grade ranges and "has a line" come from the route index the
  rest of the app uses, never recounted.
- Colours: ten area colours plus Table Mountain's, all readable as washes over the basemap in the
  palette of the mockups. They must not clash with the pin, line and position colours used inside an area.
- The website e2e suites keep passing, updated where the opening map changes on purpose.

## Where it's built and when it ships

The partner wants this **live soon, on its own**, ahead of release 1. Build it on a branch from GitHub's
`main` (what's live today), not on local `main`, which holds the unpushed release-1 work, and publish it
when it's done. Local `main` merges it afterwards. Release 1 changes `MapView` (live position, reports on
the map), so expect to resolve that merge by hand; keep the area code in its own modules and layers so
that merge stays small.

## Approaches

**Area shapes**
1. **Generated once, then committed:** picked. Corrections stick, and the first version costs the partner
   nothing.
2. Recomputed at every build from route positions: always current, but every correction would be lost on
   the next build.
3. Drawn by hand in `/draw`: the most accurate, but slow, and the partner preferred to correct, not draw.

**Overviews and popular trails**
1. **Researched once and committed, with sources:** picked. Reviewable, offline, and clear of other sites'
   terms.
2. Live lookups from AllTrails and other sites: ruled out, because it breaks their terms and doesn't work
   offline.

## Left to the builder

- The shape tool's algorithm and language, and how it keeps shapes off the sea.
- The exact colours, opacities, label sizes and animation timings, within the mockups' look.
- Where the card sits on a computer, so it doesn't cover the area it describes.
- How the area state is held: a store beside `selection`, or the address alone.
- Component boundaries in the panel.

## Mockups

In `.superpowers/brainstorm/95-1795867037/content/`: `area-overlay-styles-v2.html` (A chosen),
`crowding-v2.html` (option 1 chosen), `inside-area-v2.html` (A chosen) and `phone.html`. The shapes in them
are a rough first pass and overlap, so they show the look, not the final shapes.
