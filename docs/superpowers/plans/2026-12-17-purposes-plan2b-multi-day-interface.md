# Plan 2b: the Multi-day hikes interface

Design: `docs/superpowers/specs/2026-12-16-purposes-and-multi-day-design.md` (the authority). Data:
`docs/superpowers/plans/2026-12-17-multi-day-data-contract.md`. This plan connects the built data to the
app: the purpose, the list, the hike in the preview and on its page, and the days on the map.

## Files

| File | What |
|---|---|
| `app/src/lib/data/multi-day.ts` (new) | The shared types, moved from `scripts/multi-day.ts` (which imports them back), plus `DayPublished`. Pure helpers: `hikeLine(summary)` for a list row, `walkedLabel('2026-12')`, `dayDistance(day)`, `firstSentence(text)`, `sleepWord(kind, n)`. |
| `app/src/lib/data/types.ts` | `multiDay?: MultiDaySummary` on `RouteIndexEntry`, `multiDay?: MultiDayHike` on `RouteContent`. |
| `app/scripts/multi-day.ts` | A day may carry `published: {distanceM, source}`; the summary gains `publishedDistanceM` (sum, only when every day has one) and `sleepKind` (the kind every sleep shares, else null). |
| `data/multi-day-hex-river.json` | Arangieskop's two days: `published` 9,500 m and 11,400 m, source Robertson Tourism (the page's own words: "The up route ... is approximately 9.5km long ... the down route ... is about 11,4 km"). |
| `app/src/lib/data/purposes.ts` | `'multi-day'` first in `PURPOSES` (the design's picker order); `landmarks` per purpose: what the map keeps at full strength. |
| `app/src/lib/map/explore-layer.ts` | `quietLandmarks(map, keep: string[] \| null)`: null quiets nothing, `[]` everything (Explore, unchanged), else every kind but these. `QUIET_LAYERS` carries each layer's kind. |
| `app/src/lib/map/multi-day-state.ts` (new) | The hike open in the preview and its chosen day: `openHike`, `showHike`, `chooseDay`, `closeHike`. |
| `app/src/lib/map/multi-day-layer.ts` (new) | `DAY_COLOURS`, source and layer ids, `dayLayers()`, `dayLineFeatures`, `hikePointFeatures` (nights and waypoints), `dayBounds`. |
| `app/src/lib/components/MultiDayView.svelte` (new) | The purpose's panel: `PurposeList` with a row per hike reading "4 days · 26.1 km · 3 huts". |
| `app/src/lib/components/MultiDayHike.svelte` (new) | A hike's facts: summary line, days (each a button that chooses the day, with its own mini profile), sleeps with the write-up's first sentence, On the ground, the variants sentence, sources, permits. |
| `PurposeList.svelte`, `purpose-views.ts`, `RouteRow.svelte` | Optional `elsewhere` + `onregion` on the empty state (only Multi-day passes them); `detail` line on a row. |
| `RoutePreview.svelte`, `route/[id]/+page.svelte`, `StatsStrip.svelte` | The hike's block; the whole-line distance, plan and profile give way to the days for a multi-day hike. |
| `MapView.svelte`, `+page.svelte` | Day lines, nights and waypoints while a hike is open; per-purpose quieting; the hike's ordinary line hidden while its days draw. |
| `app/e2e/multi-day.spec.ts` (new) | As the task lists. |

## Copy

- Picker: "Multi-day hikes", blurb "Hut-to-hut and overnight routes" (the design's sketch, sentence case as the others).
- Empty: "No multi-day hikes in {where} yet." and, where another region has some, the picker's own "2 in Hex River".
- Row detail: "4 days · 26.1 km · 3 huts"; Arangieskop "2 days · 20.9 km published · 1 hut".
- Hike summary: "4 days · 26.1 km · ↑ 2,462 m · walked December 2026"; for an OSM line "line mapped on OpenStreetMap".
- Day: "Day 1", "Thomas Hut car park (Fairy Glen) to Thomas Hut", "5.1 km · ↑ 952 m"; published: "9.5 km published · ↑ 1,245 m".
  Under the days: "Day distances as published by <source>." "Sleep: Thomas Hut" then the write-up's first sentence.
- "On the ground": each waypoint's name exactly as in the data; a warning carries a visible "Warning" tag and its own colour;
  a point far from the line says "1.9 km from the line" (from `offM`, 250 m and over).

## Calls where the design is silent

1. Hikes listed by title: the design gives the order for the other purposes, not this one.
2. Day choice lives in a store, not the address: the home page address carries no selection today (a route preview is not in
   it either), and adding one for days only would make Back step through days. The day button says `aria-pressed`.
3. A sleep links to its card on the map (the preview, which sits beside the map); the route page, which has no landmark
   card, shows the first sentence and the write-up's sources.
4. Arangieskop's total in its row is the sum of the two published figures (20.9 km), labelled published; its measured
   17.2 km is shown nowhere: the whole-line distance, the plan's figures and the profile's km give way to the days on a
   multi-day hike's page and card. Climb stays measured (nothing published), as `↑`.
5. Kept at full strength under the purpose: hut, shelter, camp, water, pass and the peaks. Shelter is added to the
   design's list: a refuge is a place to sleep.
6. Day colours (map paint, literal, beside the other map colours in `multi-day-layer.ts`): five dark, separated hues on a
   white casing; the day's number drawn along its line and on its night marker, so hue is never the only cue.
7. A day line answers a tap with a card: the day's figures and profile, and Navigate here to either end.
8. Choosing a day on a phone leaves the sheet as it is.

## Tests

Unit: `multi-day.ts` helpers; `scripts/multi-day.test.ts` published fields; purposes (`multi-day` routes, count, empty,
elsewhere, url); `quietLandmarks` keep lists; `multi-day-layer` features, bounds, colour contrast; `multi-day-state`.
Component: `MultiDayView`, `MultiDayHike` (days, warning tag, published labels, sources, permits), `PurposeList` elsewhere,
`RouteRow` detail, `PurposeControl` order. E2E: `app/e2e/multi-day.spec.ts`.

## As built

- Arangieskop's published figures are both on the Robertson Tourism page already cited (its saved copy, line 64:
  "The up route ... is approximately 9.5km long (7 Hours) and the down route ... is about 11,4 km (6 hours)"). The build
  tool cuts geometry and ignores the field; the transform carries it.
- An opened hike frames all its days: Arangieskop's OSM line is in pieces and the selection framed only the first.
- The hike's ordinary line and its area-coloured trail step aside while its days draw.
- `RouteContent` no longer extends `RouteIndexEntry`: both extend `RouteEntry`, so each names its own `multiDay`.
- Not covered by an automated test: tapping a day line on the map (its card, and Navigate here to either end).
