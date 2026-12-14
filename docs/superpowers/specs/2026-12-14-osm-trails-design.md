# Trails beyond Mountain Meanders

## Intent
Mountain Meanders covers Cape Town's scrambles well. What it doesn't cover is the problem: Cape Town's ordinary hikes, and almost everything outside Cape Town. (User, 2026-12-14.) The app should carry those trails too, honestly sourced, in every area alike.

## Goals
- **A, every area:** each named OpenStreetMap hiking or walking route (`route=hiking|foot|walking` relations) becomes a network line. Cape Town has 36 today. Tapping one shows a card with:
  - its name and distance;
  - its climb and descent, plus a small height profile;
  - its OSM difficulty, in plain words, from its paths' `sac_scale`;
  - links: its OSM `website` tag when it has one, and the OSM relation itself;
  - a link to the Mountain Meanders route page when one matches it.
- **B, later and trail by trail:** short factual notes from cited pages, on the same card, with their sources. This is the landmark-descriptions rule: text only from pages read in full, no copied text, no AI prose, and nothing where nothing is published. The most-walked trails come first.
- **Later:** search finds network trails as well as listed routes.

## Non-goals
- Route-list entries or route pages for these trails.
- Copying text from SummitPost, AllTrails, blogs or clubs. Approaching writers for permission (C) is the user's call, separately.

## Anti-goals
- A trail line that claims more certainty than its source has.
- A card that reads like AI prose.

## Approaches
The user picked 1 on 2026-12-14.
- **1, network lines (the Hex's mechanism):** they look and work the same in every area, and Navigate here follows them. **Chosen.**
- **2, route-list entries beside Mountain Meanders:** easier to find, but the list is shaped around Mountain Meanders, these entries would look empty, and the Hex has no list.

## Decided
- **New leg type:** `build_network.py` gains an `"osmRelation": <id>` leg that chains the relation's member ways into one line. A relation whose members don't join into a single line becomes one feature per joined piece. The basis is `osm` (solid).
- **Where the routes come from:** a new `tools/network/osm_relations.py` lists the named relations in a region's extract and writes the route spec, `tools/network/<region>-routes.json`, with the id, name, OSM tags and relation id. A hand-written spec, like the Hex's, can sit alongside it.
- **Cape Town** fills its empty slot, `data/network-cape-town.geojson`, by the same transform as the Hex.

## My calls (correct any)
- **Overlapping routes:** all named relations are kept, even where loops share stretches, for example Platteklip Gorge and the Platteklip Stream Trail loop. A tap on a shared stretch opens the topmost route, and its card lists the others: "Also part of: …".
- **Mountain Meanders matches:** routes it already covers stay too, because their network line is always visible while a Mountain Meanders line shows only when selected. The card links to the Mountain Meanders page when the names match.
- **Difficulty:** taken from the hardest `sac_scale` among a route's paths, with the scale's own words, e.g. "Mountain hiking (SAC T2)". Left out when the paths carry none.
- **Data:** the OSM extract of 2026-07-25, the same one as the tiles. Refreshing it is a separate job.
- **The Hex:** gets its named OSM relations the same way. Where one duplicates a hand-built line, the hand-built line wins.
