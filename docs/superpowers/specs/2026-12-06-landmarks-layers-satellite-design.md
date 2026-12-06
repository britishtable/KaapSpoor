# Landmark descriptions, map detail, satellite, Cape Town zones: design

2026-12-06, branch `hex-river`. The work follows the Hex River navigation build. Its order was set by the user: trip value first, and the zones merge last.

## Intent

Make the app better for anyone navigating, not only this trip:
- tap a landmark to learn what it is;
- see more of the ground and understand what the map shows;
- optionally see the ground as imagery;
- have the Cape Town area washes in the same build.

## 1. Landmark descriptions (first)

- **What a description is.** Tapping a peak, hut, pass, cave, viewpoint, waterfall or campsite shows a short explanation of what it is (1–3 sentences). Each one is written only from what is published online about that landmark, with its sources listed underneath as links.
- **Nothing invented.** A landmark with nothing written about it online gets no description. Its popup shows only its name, type and height. Text is never padded or written from general knowledge.
- **Data.** Each region gets `data/landmarks-<region>.json`, committed and copied to `static/data` at build time. Each entry holds `name`, `kind`, `lon`, `lat`, `text`, `sources[{title, url}]` and `checked` (the date). The app loads it once per region, so it works offline. A few hundred entries come to well under 1 MB.
- **Matching a tap.** The tapped tile feature is matched to an entry by name, within 500 m. The `ele` value from the tile is shown either way.
- **Research.** It starts with Hex River's notable named landmarks: huts, major peaks, Milner Vlakte and the amphitheatre, passes, falls, caves and the Witels. Sources are web pages read in full, such as SummitPost, the MCSA, the UCT MSC, Wikipedia, and trip reports. Cape Town follows. Hits from a search alone, without reading the page, don't count.

## 2. UI fixes (second)

An on-phone pass over the map screen: control crowding, the bottom sheet's height in Hex River (where the list is empty), popup sizes, and touch targets. Each fix is checked on the phone.

## 3. Map detail, legend, tap-anything (third)

- **More drawn detail from OSM:**
  - cliffs (`natural=cliff`, drawn as a toothed line);
  - scree and bare rock (in landcover);
  - gorge, kloof, valley and ridge names (`natural=valley|gorge|ridge`, as labels);
  - gates and stiles;
  - springs (already in `pois`);
  - waterfalls (`waterway=waterfall`, as a point).
- **A legend in Layers.** Each toggle gets a one-line explanation and a sample of its symbol: solid vs dashed network lines, the trip highlighter, the landmark colours, and seasonal streams.
- **Tap-anything.** Tapping a path, track, river or cliff shows its name and its useful OSM tags: `sac_scale` as a difficulty in words, `trail_visibility`, `intermittent`, and access.

## 4. Satellite (fourth), optional and never automatic

The Layers panel gets a map style choice: **Map (default)**, **Satellite (offline)** and **Satellite (online)**.

- **Satellite (offline).** Sentinel-2 cloudless imagery at 10 m per pixel, one pack per region, about 40–80 MB for Hex River.
  - It's a download the user starts, with its size shown first, and it is never fetched automatically.
  - The pack is stored on the phone and read like the bundled archives.
  - Until it's downloaded, choosing this style offers the download instead.
  - Licence: CC BY-NC-SA. That's fine for personal use; a paid app would need another source.
- **Satellite (online).** Esri World Imagery, streamed.
  - It stays off until chosen, and choosing it each session shows a warning that it uses mobile data.
  - Nothing is prefetched or cached in advance.
  - Below z11, or with no signal, the offline pack (if downloaded) or the normal map shows instead.
- **Overlays stay.** Trails, the network, the trip and labels draw on top of either imagery style. Contours and shading can be toggled.

## 5. Cape Town zones merge (last)

Merge `main`'s area map (the area washes, area panel and data) into `hex-river`. MapView needs a hand merge, and the area washes apply to Cape Town only. The existing area-map e2e tests must pass.

## Non-goals

Satellite imagery for Cape Town in this round, editing descriptions in the app, and descriptions in Afrikaans.
