# One route list

## Intent
"Routes (or trails) should be an item, and not separating Mountain Meanders" (user, 2026-12-14). A route is one kind of thing in the app, whatever its source. The user pictures today's Mountain Meanders list with the new routes in it. Thinner data is fine, since those trails are generally the safer ones.

This replaces the earlier "network lines only, search later" choice. Search falls out of it.

## Goals
- **Every region's network route is a route entry** in the same index as Mountain Meanders: Cape Town's 36 OSM trails, the Hex's 20 hand-built routes and its 4 OSM trails. It appears in the panel, search, route preview and route page.
- **One route from two sources is one entry,** with the guide's content plus the OSM line, links and notes:
  - matched by exact name: Corridor Ravine, Diagonal Route, Mowbray Ridge, Newlands Ravine;
  - confirmed by the user: Platteklip Gorge ↔ "Platteklip Gorge – Table Mountain Hiking Guide", Kasteelspoort ↔ "Kasteelspoort path (KP)", Devil's Peak Route ↔ "Devils Peak via the Saddle", Apostles Path ↔ "Twelve Apostles Path".
- **Pages for thin routes** show what there is:
  - a source label;
  - distance, climb and profile from the line;
  - OSM difficulty;
  - sourced notes with their links;
  - for the Hex, its basis and sources.

  The approximate Hex routes say plainly that they are approximate.

## Decided
- **Build:** the routes are made at build time (transform), not merged in the browser. Each entry carries `source`: `mountain-meanders`, `openstreetmap` or `kaapspoor` (the Hex's hand-built lines).
- **Area:** a route's area is the smallest area polygon holding its line's midpoint. A route outside every area is a lone route.
- **Panel:** the top level lists lone routes under "Other routes" after the areas. In a region with no areas, the heading is "Routes" and they are the whole list.
- **Lines:** a route's lines go into route-lines.geojson as main segments, so selecting it draws its line like any guide route. A merged guide route that has its own drawn line keeps that line.
- **Grades:** a route with no guide grade shows its OSM difficulty in the row, and appears only under "All" in the grade filter.
- **Network line card:** it links to its route's page ("Open route") instead of only to Mountain Meanders matches.
- **Cape Point:** the Cape Town map box reaches south to 34.37°S, so Cape Point is no longer cut off. The tiles and network are rebuilt. Replacing the release files waits for the user's yes.

## Not now
Modes; multi-day hikes; more notes.
