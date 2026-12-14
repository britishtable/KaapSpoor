# OSM Trails Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every named OSM hiking or walking route becomes a network line in each area, and a tap on one shows a card with its distance, climb, profile, difficulty, links and overlaps.

**Architecture:**
- A new extractor turns a region's OSM relations into route-spec entries, each carrying its own joined line.
- `build_network.py` takes those as `line` legs alongside the hand-written spec. Where an OSM route repeats a hand-built line, the hand-built line wins.
- The app's network card reads the new properties.

**Tech Stack:** Python 3 with osmium-tool (OPL) in WSL, numpy DEM; SvelteKit/Svelte 5 with Vitest and Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-osm-trails-design.md`

## Global Constraints
- Relations: `type=route` with `route` in hiking, foot or walking, a non-empty `name`, and at least one member way inside the region.
- Basis is `osm` (solid).
- Feature id `osm-<relationId>`, or `osm-<relationId>-<n>` for each joined piece of a relation that doesn't join into one line.
- Difficulty words, by sac_scale: hiking → "Hiking (SAC T1)", mountain_hiking → T2, demanding_mountain_hiking → T3, alpine_hiking → T4, demanding_alpine_hiking → T5, difficult_alpine_hiking → T6. The hardest value among member ways wins; none, no line.
- Links: `website` tag → "Route website"; always `https://www.openstreetmap.org/relation/<id>` → "On OpenStreetMap".
- No new prose. The card states facts only.
- Data is the 2026-07-25 extract in `~/kaapspoor-tiles/downloads/region.osm.pbf`.

## Review Focus
- **Members in reverse order or reversed direction:** the chain must still join end to end. Test with a reversed member.
- **A relation crossing the region edge:** only the inside members count; a piece ends at the edge.
- **A tap where two routes share a path:** "Also part of" lists each other name once, never the tapped one.
- **A Mountain Meanders name match:** case and punctuation must not matter, e.g. "Kasteelspoort" vs "Kasteelspoort". Only exact matches after normalising count; no fuzzy matching.
- **The Hex:** the existing 20 hand-built features are unchanged after the rebuild, apart from heights.

---

### Task 1: The extractor
**Files:**
- Create `tools/network/osm_relations.py`
- Create `tools/network/test_osm_relations.py`

**Interfaces, produces:**
- `parse_opl(lines) -> (nodes: dict[int,(lon,lat)], ways: dict[int,{'nodes':[int],'tags':dict}], rels: dict[int,{'members':[('w',id,role)],'tags':dict}])`
- `chain(way_node_lists: list[list[int]]) -> list[list[int]]`, joined pieces, reversing ways as needed.
- `routes_from(nodes, ways, rels, bbox) -> list[spec route]`. Each spec route is `{"id","name","from":None,"to":None,"source":"OpenStreetMap relation <id>","osm":{"relation":id,"website"?,"sac"?},"legs":[{"line":[[lon,lat],...]}]}`.
- CLI: `python3 osm_relations.py <region.opl> W S E N <out.json>`

- [ ] Write the tests:
  - two ways given reversed still chain into one piece;
  - two disjoint ways give two pieces;
  - the hardest sac_scale wins;
  - an unnamed relation is skipped;
  - a `website` tag is carried;
  - OPL tag escapes decode (`%20%`).
- [ ] Run them and watch them fail.
- [ ] Implement.
- [ ] Run them and watch them pass.
- [ ] Commit.

### Task 2: `line` legs, carried properties and the hand-built-wins rule
**Files:**
- Modify `tools/network/build_network.py`
- Test `tools/network/test_network_lines.py`

- [ ] Write the tests:
  - `line` leg: it gives basis `osm` and keeps its coordinates.
  - Properties: a route's `osm` dict comes out as `osmRelation`, `website` and `sac`.
  - `overlaps_existing(line, others, within_m=30) -> float`: the fraction of the line's length within 30 m of other lines. A spec route marked `"osm"` with overlap ≥ 0.8 against the hand-built features is dropped.
- [ ] Make `main` accept a comma-separated list of spec files in the `<spec.json>` argument.
- [ ] Watch the tests fail, implement, watch them pass, commit.

### Task 3: Build both regions' networks
**Files:**
- Create `tools/network/build-osm-routes.sh <region>`. It runs in WSL. It:
  - extracts the bbox with osmium;
  - exports the relations, their ways and their nodes as OPL;
  - writes `tools/network/<region>-osm-routes.json`;
  - exports the ways geojson that build_network needs;
  - warps the DEM to `.npy`.
- Data: `data/network-cape-town.geojson` (new) and `data/network-hex-river.geojson` (rebuilt).
- Sources notes: `data/network-<region>-sources.md`.

- [ ] Build Cape Town. Expected: about 36 routes, and none fails to chain silently. Print the pieces per relation.
- [ ] Rebuild the Hex with both specs. Expected: the hand-built features keep their ids and coordinates.
- [ ] Run `npm run build:data`. Commit the data and the generated specs.

### Task 4: The card
**Files:**
- Modify `app/src/lib/map/network.ts`: `networkSummary` gains `climb: string|null`, `difficulty: string|null` and `links: {label,url}[]`, plus `alsoOn(names: string[], self: string) -> string[]`.
- Modify `app/src/lib/components/MapView.svelte`, the network click handler:
  - profile from the whole feature's coordinates;
  - sources from the links;
  - a line "Also part of: A, B";
  - a link to the Mountain Meanders route page when `normName(entry.title) === normName(name)`.
- Tests: `network.test.ts`, plus e2e in `e2e/trail-guidance.spec.ts` or a new `e2e/osm-trails.spec.ts`. The e2e test: tapping the Pipe Track in Cape Town opens a card with "On OpenStreetMap" and a distance.

- [ ] Write the unit tests (summary fields, difficulty words, alsoOn dedupe and excluding self, normName) and the e2e test. Watch them fail.
- [ ] Implement. Watch them pass.
- [ ] Run the full vitest suite, svelte-check and the landmark, guidance and map e2e tests.
- [ ] Commit.

### Task 5: Ship
- [ ] Install on the phone with `npm run android`.
- [ ] Push to `main`. The user approved shipping this work with "go ahead".
- [ ] Watch the deploy.
- [ ] Update memory.
