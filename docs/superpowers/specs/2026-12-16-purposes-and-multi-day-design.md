# Purposes: the map tunes itself to what you came for, and multi-day hikes

Date: 2026-12-16. Status: approved by the user 2026-12-16.

## Intent

"An open map with everything is great, but when a user has a specific idea in mind things change.
'What multi-day hikes are there in this area?' or 'what cool landmarks are there here worth
exploring?' or 'I'd like to find a scramble at this level to challenge me' or whatever else the user
might want. I'm trying to make a powerful app for these purposes." (User, 2026-12-16.)

So "multi-day hikes", the last item on the 2026-12-14 list, is not a feature on its own. It is one of
several *purposes* a person arrives with. The app should let them say which, and then show the map
and the list tuned to it.

## Goals

- The open map with everything stays the default, exactly as it is today.
- A person can pick a purpose from a short list. The map and the list both change to serve it, and it
  is always plain that a purpose is on and how to leave it.
- Three purposes ship: **Multi-day hikes**, **Scrambles**, **Explore** (landmarks worth a detour).
- Adding a fourth later means adding one definition and its data, not a new screen.
- Multi-day hikes exist as a kind of route: one hike made of days, each with a line, distance, climb,
  height profile and a place to sleep.
- The Hex traverse (Fairy Glen to Waaihoek, four days) is the first one, drawn from the line the user
  walked, and public. (User, 2026-12-16: "hex traverse is a public multi-day that I have now done".)
- Everything works with no connection, on the website and the phone alike, from files the app ships.

## Non-goals

- Typing a question in your own words and having an AI answer it. Considered and set aside by the
  user in favour of a picked purpose: it needs a connection and a running cost, and cannot be trusted
  on the trail.
- Planning your own multi-day trip in the app. The private "My trip" layer stays as it is: a file on
  the user's own phone, never published. (User: "trip stays private was more about my specific
  activities not being something app wide for all users".)
- "Follow this day" guidance for a public multi-day hike. The private trip has it; giving it to public
  hikes is a likely follow-up once days exist as data.
- Booking huts or permits. A hike says who to ask and links there.
- Ranking landmarks by popularity or by anyone's taste.
- Purposes beyond the three.

## What would make this a failure

- The app opening in, or silently staying in, a purpose, so that someone sees a thinned-out map and
  takes it for everything there is.
- A purpose that hides anything safety-related: your position, the emergency sheet, Navigate here,
  closures in a note.
- A dashed (approximate) line that could be taken for a mapped or walked path. The solid/dashed
  meaning survives every purpose and every day colour.
- Invented prose. The rule for landmark write-ups and trail notes holds here: text comes only from
  cited pages read in full, or from the user's own words and track. A multi-day hike with nothing
  published about a day says nothing about that day beyond what the line measures.
- A purpose that shows an empty map without saying so.
- The website and the phone differing in anything but recording.

## Constraints

- SvelteKit, Svelte 5 runes, MapLibre, static files built by `app/scripts/transform.ts`. No server,
  no new dependency.
- One route list (2026-12-14): a multi-day hike is a route entry like any other, not a separate kind
  of page or list.
- Quiet map (2026-12-15): what the reader chose drives the panel; what they look at drives the map.
  A purpose is something chosen.
- Search (2026-12-15): nothing is on screen for a feature until the reader asks, beyond one small
  control. The map toolbar is full on a 390 px phone.
- The Hex network must never be rebuilt from scratch: its approximate lines are drawn over the DEM
  grid, and a rebuild moves them. Changes to it are targeted.
- Personal data (the user's trip files and raw GPX) stays git-ignored. Only the line, the day split
  and the waypoint notes the user has said are public go into `data/`.

## Approaches

1. **Lenses over the one map. Chosen by the user (2026-12-16).** A purpose is a small definition:
   which routes and places match, what the map plays up and what it quiets, what a list row shows,
   and one control of its own where it needs one. It builds on the search matching, the filters, the
   layer groups and the pin/line rules that exist.
2. More filters in the existing panel. Cheapest, but only the list changes; the map stays
   "everything", which is the thing the user said should change.
3. A separate screen per purpose. Each could be richest for its job, but it makes three small apps,
   against "one app, one route list".

## How it behaves

### Picking a purpose

The panel's one-line control today reads "Filter". It gains a neighbour, the purpose, reading
"Everything" by default:

```
Cape Town                     Everything v   Filter
----------------------------------------------------
Table Mountain                               86 routes
...
```

Tapping it opens a short list, each with one line and a count for the open region:

```
What are you here for?
  Everything          the whole map
  Multi-day hikes     hut-to-hut and overnight routes        1
  Scrambles           graded routes, by how hard you want    97
  Explore             places with a story: huts, ruins,      67
                      caves, wrecks, waterfalls
```

A purpose with nothing in the open region still lists, greyed, and says where there is some:
"Multi-day hikes - none in Cape Town yet; 1 in the Hex River". Picking that line switches region.

While a purpose is on:

- the control shows its name instead of "Everything";
- a chip sits on the map under the toolbar, "Multi-day hikes x", so the tuned map is never mistaken
  for the whole one, including on a phone with the panel folded. Tapping the x returns to Everything;
- the purpose is in the page address (`?for=multi-day`), so Back leaves it and a link shares it;
- it is not remembered across visits: opening the app is always the open map.

**The panel under a purpose is a flat list for the open region**, not the area list: the purpose's
rows in the order the table below gives. This is new; today's Filter leaves the area list in place.
Areas still narrow it: tapping an area's wash, or having `?area=` in the address with `?for=`, shows
that area's rows only, under the area's name with a way back to the whole region. A purpose whose
things do not sit in areas (multi-day hikes, most landmarks) simply lists whatever falls inside the
area's shape. The mockups show both states. (Builder's call after the design check.)

One purpose at a time. The existing Filter (done / to do, on the map / not) still applies on top.
Search is unchanged and ignores the purpose: it finds everything, and picking a result that the
purpose would hide turns the purpose off.

**The exact look of the control, the list and the chip is the user's to settle from mockups** (they
decide visual questions that way). The first task of the build is mockups of the picker and of each
tuned map, on a phone and a desktop, for approval. The sketches above fix behaviour, not appearance.

**Chosen from the mockups (user, 2026-12-16): the pill, and the chip at the left.** The purpose
control is a pill beside Filter that fills when a purpose is on; the chip sits under the toolbar at
the left, in line with the region button. Shown in the same mockups and not objected to: the list
heading ("Scrambles in Cape Town - 110") in bold sentence case, not the small uppercase of the other
list headings; and the picker opening inline in the panel, like Filter's choices. The mockups are in
`.superpowers/brainstorm/purposes/` (git-ignored).

### What each purpose does

| | List | Map plays up | Map quiets | Own control |
|---|---|---|---|---|
| **Multi-day hikes** | the region's multi-day hikes; a row reads "4 days - 24.5 km - 3 huts" | every multi-day hike's line, drawn from the opening zoom (there are few); huts, camps, water, passes, peaks | other route lines and pins; history, picnic, food and the other landmark kinds | none |
| **Scrambles** | routes with a guide grade, easiest first; the row leads with grade and stars | a pin or line for every match, as filtering does today | routes with no grade; landmarks stay as the reader has them | a grade range, 1 to 5 |
| **Explore** | places that have a write-up, grouped by kind with history first, nearest the map's centre first within a kind | those places, with their icons drawn larger and named earlier | route lines and pins, and landmarks with nothing written about them | the kinds, as chips to turn off |

Notes on each:

- **Scrambles.** Only the guide's own grades count (152 of the 184 guide routes have one).
  OpenStreetMap's SAC rating is a different scale about paths, so an OSM-only route is not a scramble
  here. *Builder's proposal for the user:* a one-tap preset, "A step up", which sets the range to one
  grade above the hardest route the reader has logged as done. It answers "at this level to challenge
  me" without them knowing the scale. With nothing logged it does not show.
- **Explore.** "Worth exploring" means *something is written about it*: an entry in
  `data/landmarks-<region>.json`. That is the only signal the app has that is not somebody's taste,
  and it grows as write-ups are added. Tapping a row goes to the place and opens its card, as picking
  a search result does.
- **Multi-day hikes.** See the next section.

### A multi-day hike

In the list and in search it is a route. Its page and its card differ from a day route's in one way:
the facts are per day.

```
Hex traverse: Fairy Glen to Waaihoek
4 days - 24.5 km - walked December 2026 - Hex River

Day 1   Fairy Glen to Thomas Hut            x km   +x m   [profile]
        Sleep: Thomas Hut (MCSA Worcester; book ahead)
Day 2   Thomas Hut to Perry Refuge          x km   +x m   [profile]
        Sleep: Perry Refuge (emergency shelter, perennial water)
Day 3   Perry Refuge to Hoare Hut           x km   +x m   [profile]
        Sleep: Hoare Hut (UCT MSC; locked, key with a permit)
Day 4   Hoare Hut to Waaihoek car park      x km   +x m   [profile]

On the ground
  Brodie Gully - ...
  ! "Don't go here by mistake!"
  ! "Stay at correct altitude here or you won't get the right traverse line"

This hike has been done in other numbers of days. This split is a reasonable one for a party that
is not expert.
```

- On the map, picking the hike draws each day in its own colour with a numbered marker where each
  night is spent. Tapping a day in the list frames that day. A day drawn from an approximate line is
  dashed in its colour.
- A sleeping place that has a landmark write-up shows the write-up's first sentence and links to its
  card; the hut texts above are examples of that, not new prose.
- The whole-hike numbers are the sum of the days. Each day's distance, climb and profile are measured
  from its line, with heights taken from the DEM the network build already uses.
- "On the ground" lists the hike's waypoints in walking order. A waypoint is a name, a position and
  optionally a short note; a note the walker wrote as a warning is marked as one. They also draw on
  the map while the hike is picked.

## The data

### Purposes

One file of definitions in the app (`app/src/lib/data/purposes.ts`), each with: id, label, one-line
description, a test for a route entry, the landmark kinds it plays up, the layer groups it quiets, and
its control if any. The page reads the chosen one from the address and passes the result to the
panel and the map through the same paths filtering uses today. Purposes are code, not a data file:
each needs a little behaviour.

### Multi-day hikes

`data/multi-day-<region>.json`, hand-kept like the trail notes, one entry per hike:

- `id`, `name`, the region, `basis` (`walked`, `osm` or `approximate`), and `walked` (a month, for a
  walked line);
- `route`: optionally the id of an existing route entry this hike *is* (Arangieskop is already the
  OSM route `osm-14139322`). Then the two are one entry, as merged guide routes are;
- `line`: where the geometry comes from. Either a GPX in `data/multi-day/` (a cleaned line with no
  times, which is what the user supplied), or the id of a network route;
- `days`: in order, each with `from`, `to` and `sleep` (a name, kind and position, or none on the
  last day). A day's line is the hike's line cut at the points nearest its `from` and `to`;
- `waypoints`: name, position, optional note, optional `warning: true`;
- `text` and `sources`, under the sourcing rule, optional; and `permits`, a list of who to ask with a
  link, taken from those sources;
- `variants`, an optional sentence in the user's or a source's words.

A build step (`tools/multi-day/build.py`, in the style of `tools/network/`) cuts the line into days,
samples heights, and writes `data/multi-day-<region>.geojson` (one feature per day). `transform.ts`
turns each hike into a route entry with `days` and puts the day lines where the map reads route
lines. Both generated files are committed, as the network files are.

### The Hex traverse

- The user's GPX (728 points, no times or heights, 20 waypoints) is copied to
  `data/multi-day/hex-traverse.gpx` and committed: the user has said this hike is public. The copy in
  the repo root stays git-ignored.
- Days (user, 2026-12-16): 1 Thomas Hut car park (Fairy Glen) to Thomas Hut; 2 Thomas Hut to Perry
  Refuge; 3 Perry Refuge to Hoare Hut; 4 Hoare Hut to the Waaihoek car park.
- **Night three is at Hoare Hut** (user, 2026-12-16), but the walked line does not reach it: its
  nearest point is 693 m away, and it passes within 4 m of Pells Hut. The user's account is that the
  tracker was probably switched off at Hoare Hut. So day 3 is the walked line as far as its point
  nearest Pells Hut plus a spur from there to Hoare Hut, and day 4 starts with the same spur back.
  The spur is a mapped path, not a guess (user, 2026-12-16: "Pells to Hoare is directly on the
  Waaihoek path"; checked: the network's OSM-mapped route `waaihoek-peak`, Pells Hut to Waaihoek
  Peak, passes within 6 m of Pells Hut and 3 m of Hoare Hut, 692 m apart in a straight line). So the
  spur is that route's stretch between the two huts, drawn solid as a mapped path, and no new network
  leg is needed. The hike's total is the sum of its days, so it is a little more than the file's
  24.5 km.
- Variants sentence, from the user: it has been done in other numbers of days; this split is very
  reasonable for non-experts.
- No descriptive prose is written for it. It carries its measured numbers, its days, the existing
  sourced write-ups of its huts, and the user's waypoints and warnings. The user can add words later.
- **The walked line also corrects the map, but only its guesses.** Five network features lie under
  the traverse. Two are mapped OSM paths and already agree with the walked line
  (`fairy-glen-thomas`, 77% within 50 m; `pells-perry-1`, 91%): they stay as they are, since the OSM
  ways are finer than the 728-point walked line, and `fairy-glen-thomas` also runs 2 km below the car
  park where the walk began. Three are approximate and were well off (`pells-perry-2` 26%,
  `perry-pulpit` 61%, `pulpit-thomas` 32%): those three become walked legs (basis `track`, drawn
  solid) following this line between their own end points, changed in place without rebuilding the
  rest of the Hex network. (Builder's call after the design check.)

### Which other hikes

A multi-day hike is added only when both hold: its days and overnight places are published by its
managing body or another cited page, and its line is on the map already (an OSM route) or was walked.
Arangieskop (two days, Dassieshoek) meets both today and ships with the traverse. The Limietberg
Trail, the Boland Trail and the Cederberg hut-to-hut routes are the obvious next ones; each is data
work under this rule, not more building, and is not part of this design's build.

## Order of building

Three plans, each shippable on its own:

1. **The purpose control and Scrambles.** The data already exists, so this proves the lens end to end:
   mockups, the picker, the chip, the address, the grade range.
2. **Multi-day hikes.** The data format, the build step, the Hex traverse and Arangieskop, the
   per-day page and map, the network correction, and the purpose.
3. **Explore.**

(Builder's call. The user's list had multi-day first in mind, but it is the purpose that needs the
most new data, and the picker has to exist before any of them can be reached.)

## Calls made for the user

Each is the builder's, to be corrected:

- The purpose sits beside "Filter" in the panel, with a chip on the map while one is on. (Appearance
  to be settled from mockups.)
- A purpose is not remembered between visits.
- Search ignores the purpose.
- OSM-only routes are not scrambles.
- "A step up" preset for Scrambles.
- "Worth exploring" means "has a write-up".
- The Hex traverse says "walked December 2026", not the dates.
- The user's waypoint notes are published as written, the two warnings marked as warnings.
- The cleaned GPX is committed under `data/multi-day/`.
- The three approximate legs under the traverse are replaced by the walked line; the two mapped ones stay.
- Under a purpose the panel is a flat list for the region, narrowed by an area when one is entered.
- Arangieskop ships as the second multi-day hike.
- The build order above.

## Left to the builder

- The grade range control's form (two handles, or five toggles).
- Day colours: five that hold up on the terrain map in light and dark and for colour-blind readers.
- How "nearest the map's centre" is refreshed as the map moves, without the list shifting under a
  finger (the quiet-map rule).
- File layout inside `tools/multi-day/`, and test wording.
- Whether the day lines live in `route-lines.geojson` or beside it.
