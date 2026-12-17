# Purposes, plan 3: Explore, and purposes made multi-purpose

**Goal:** a reader picks "Explore" and gets the open region's places that have a write-up
(`data/landmarks-<region>.json`), as a list grouped by kind and drawn on the map, each opening its
existing sourced card. In doing so the purpose code stops assuming Scrambles, so a third purpose
(Multi-day hikes) is one definition plus its own view component.

**Spec:** `docs/superpowers/specs/2026-12-16-purposes-and-multi-day-design.md` (Explore row of the
table, "Picking a purpose", "How it behaves", "What would make this a failure").

## Constraints

- No data, tool or server change: the landmark files are already shipped to `/data/`.
- Scrambles' copy and behaviour do not change; `e2e/purposes.spec.ts` and every unit test pass as they are.
- A purpose lives only in the address (`?for=explore`, kinds turned off as `&hide=cave,peak`).
- MapView: one source, one layer, one prop, one exported reader; nothing in the cluster or area label layers.

## Files

| File | Change |
|---|---|
| `app/src/lib/data/purposes.ts` | `PurposeId = 'scrambles' \| 'explore'`; `PurposeDef` gains `routes`, `places`, `empty`; `PurposeState.hidden?`; address reads and writes `hide`; `purposeCount` and `purposeElsewhere` take places |
| `app/src/lib/data/explore.ts` (new) | `EXPLORE_KIND_ORDER`, `kindPlural`, `firstSentence`, `exploreGroups`, `placesInShape`, `toggleKind`, `loadWriteUps` |
| `app/src/lib/map/explore-layer.ts` (new) | `EXPLORE_SOURCE`, `exploreLayer()`, `exploreFeatures()`, `QUIET_LAYERS`, `quietLandmarks(map, on)` |
| `app/src/lib/map/landmark-icons.ts` | a plain `mark` icon for kinds with none of their own |
| `app/src/lib/map/purpose-state.ts` | equality includes `hidden` |
| `app/src/lib/components/PurposeControl.svelte` | rows from `PURPOSES`; a purpose with no count yet is not listed; arrow keys, Home, End |
| `app/src/lib/components/PurposeList.svelte` | the frame: `count`, `empty` and a `children` snippet; empty copy from the purpose's definition |
| `app/src/lib/components/ScramblesView.svelte` (new) | grade range plus route rows (moved from the page) |
| `app/src/lib/components/ExploreView.svelte` (new) | kind chips plus grouped place rows |
| `app/src/lib/components/KindChips.svelte` (new) | the kinds, as pressed buttons to turn off |
| `app/src/lib/components/PlaceRow.svelte` (new) | a place: name and its write-up's first sentence |
| `app/src/lib/components/purpose-views.ts` (new) | `PURPOSE_VIEWS: Record<PurposeId, Component<PurposeViewProps>>` |
| `app/src/lib/components/MapView.svelte` | `places` prop; the explore source and layer; base landmarks quieted while it is set; `centre()` |
| `app/src/routes/+page.svelte` | loads the write-ups and area shapes in the browser; generic counts; the view from the registry |

## Signatures

```ts
// purposes.ts
export type PurposeId = 'scrambles' | 'explore';
export interface PurposeState { id: PurposeId | null; grades: GradeRange; hidden?: string[] }
export interface PurposeDef {
  id: PurposeId; label: string; blurb: string;
  routes(entries: RouteIndexEntry[], p: PurposeState): RouteIndexEntry[]; // [] lists no routes
  places(list: Landmark[], p: PurposeState): Landmark[];                  // [] lists no places
  empty(where: string, p: PurposeState): string;
}
export function purposeCount(entries: RouteIndexEntry[], id: PurposeId, places?: Landmark[]): number;
export function purposeElsewhere(regions: { id; label; entries; places? }[], open: string): Partial<Record<PurposeId, Elsewhere>>;

// explore.ts
export function exploreGroups(places: Landmark[], centre: [number, number]): { kind: string; label: string; places: Landmark[] }[];
export function placesInShape(places: Landmark[], rings: number[][][]): Landmark[];
export function toggleKind(hidden: string[], kind: string): string[];
export function firstSentence(text: string): string;
```

## Copy

- Picker: "Explore" / "Places with a story: huts, ruins, caves, wrecks, waterfalls" / count of write-ups.
- Heading: "Explore in Cape Town · 67"; "Explore in Lion's Head · n" in an area.
- Kind chips (group "Kinds"): History, Caves, Waterfalls, Viewpoints, Huts, ... (plural labels).
- Empty: "No places with a write-up in X." ; with kinds turned off: "No places of the kinds chosen in X."
- Scrambles' empty line stays "No scrambles at this grade in X."

## Calls where the design is silent

1. Kinds after history: caves, waterfalls, viewpoints, huts, shelters, campsites, peaks, passes,
   saddles, kloofs, rivers, streams, cliffs, ridges, ranges, named places, water, the rest.
2. "Nearest the map's centre" is measured from a centre fixed when the list is formed (Explore
   chosen, region changed, area entered or left): the entered area's middle, else the map's centre,
   else the region's opening frame. Panning never reorders the list under a finger.
3. A row is a button: the name, and the write-up's first sentence (two lines at most). Tapping it
   goes to the place and opens its card through the search's place request; on a phone the sheet folds.
4. The kinds turned off are in the address (`hide=`), replaced in place like the grades, so Back
   still leaves the purpose in one step.
5. The map draws the write-ups from the landmark data in a layer of its own (larger icons, named
   from z11), so a place with no point in the tiles shows; other landmarks and peaks drop to 35%
   opacity, route pins and lines are not drawn, area washes stay (they narrow the list).
6. Explore is listed in the picker once the write-ups have loaded; a count not yet known is not offered.

## Tests

- Unit: `explore.test.ts` (order, groups, shape, toggle, sentence), `purposes.test.ts` additions
  (explore address, `hide` parsing, counts and elsewhere with places), `explore-layer.test.ts`,
  `purpose-state.test.ts` (hidden equality), `PurposeControl.svelte.test.ts` (keys, three rows),
  `KindChips.test.ts`, `PlaceRow.test.ts`, `ExploreView.test.ts`.
- End to end: `app/e2e/explore.spec.ts`: picking Explore; region list and area list; a row opens
  its write-up; Wolfberg Cracks (Cederberg; a kloof, so no icon in the tiles, and labelled there only as "Wolfbergskeure") is listed, drawn and opens. Wolfberg Arch, Maltese Cross, Lot's Wife and Englishman's Grave have no entry in the landmark file, so they cannot be listed until one is written; the Hex's short
  list; chip and Back; not remembered; phone folded shows the chip; a kind turned off.
