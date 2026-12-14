# One Route List Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Network routes become ordinary route entries (list, search, preview, page), merged with Mountain Meanders where they are the same route; Cape Point inside the map.
**Spec:** `docs/superpowers/specs/2026-12-14-one-route-list-design.md`

## Global Constraints
- Ids:
  - `osm-<relation>` for OSM routes;
  - `<region>--<route>` for hand-built Hex routes, e.g. `hex-river--pells-perry`;
  - merged routes keep their guide id.
- Same-as pairs live in `data/route-same-as.json` (guide id → OSM relation). Exact title matches are found automatically. Nothing fuzzy.
- No text beyond facts and the sourced notes.
- No Co-Authored-By trailer.

## Review Focus
- **A relation in several pieces:** it is one entry. Its distance is the sum of the pieces, and selecting it draws every piece.
- **A merged guide route that already has a drawn line:** it keeps it, and the OSM line isn't added.
- **A route whose midpoint is on an area border:** the smallest containing polygon wins, deterministically.
- **The Hex panel:** it no longer hides. Its list holds 24 routes.
- **Existing guide-only routes:** byte-identical index entries, apart from the new `source`/`difficulty` fields.

### Task 1: Trail entries at build time
- Create `app/scripts/trails.ts`: `trailRoutes(networks: {regionId, features}[], areaShapes, guideIndex, sameAs, notes) -> { entries, content, lines, merged: Map<guideId, TrailExtra> }`.
- Modify `transform.ts`:
  - append the entries and content;
  - add the trail extras to merged guide content;
  - append the lines to route-lines output;
  - set `hasLine`.
- Tests in `scripts/trails.test.ts`:
  - grouping pieces;
  - ids;
  - the area by the smallest polygon;
  - lone routes;
  - exact and same-as merges;
  - lines carry routeId with role main;
  - the stats sum;
  - notes attached by relation;
  - the Hex hand-built routes get `kaapspoor` and their basis.

### Task 2: Types and the panel
- `RouteIndexEntry` gains `source` and `difficulty`.
- `RouteContent` gains optional `trail`: `{ basis, difficulty, descentM, notes, links, sources }`.
- `RouteRow` shows the difficulty when there is no grade.
- `+page.svelte`:
  - the top level adds "Other routes" (lone routes);
  - a region with no areas shows "Routes";
  - the panel shows for any region with routes.
- Tests: RouteRow, the library page (Hex list shows), and the grade filter.

### Task 3: Preview, route page and card
- `RoutePreview` and `route/[id]` render `trail`:
  - the source label;
  - the difficulty;
  - the basis line;
  - the notes, with "From" links;
  - the links.
- Guide-only routes are unchanged.
- MapView's network card links "Open route".
- Tests:
  - RoutePreview unit;
  - e2e: search "Pipe Track" previews it with its notes;
  - the Hex list opens "Pells Hut";
  - a network tap links to the route.

### Task 4: Cape Point
- `tools/tiles/regions.json`: Cape Town south to −34.37.
- Rebuild the four Cape Town archives and the Cape Town network. Run `build:data`.
- Run the e2e.
- Ask before replacing the release assets.

### Task 5: Ship
- Full unit run, check and e2e.
- Install on the phone.
- Push (the user approved "go ahead" for this work, with publishing at the end); watch the deploy.
- Update memory.
