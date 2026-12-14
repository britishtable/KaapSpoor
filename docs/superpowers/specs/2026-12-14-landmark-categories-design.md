# Landmark categories — design

2026-12-14 · branch `hex-river` (it carries the icon and Layers work this builds on)

## Why

After using the Cape Town map, the user found two problems:

- In places the landmarks are cluttered with similar things: landmarks, water, huts.
- Some "huts" looked like people's houses.

OSM explains both:

- The map treats every `amenity=shelter` as a hut. Of 119 Cape Town "huts", 81 are bus and taxi shelters, 24 are untyped shelters, a few are picnic shelters or gazebos, and **6 are real mountain huts**.
- Inside Table Mountain National Park alone, OSM has about 960 tagged points of kinds the map ignores: 105 parking areas, 94 information boards, 78 survey beacons, 35 toilets, 32 ruins, cannons, memorials, wrecks, picnic sites and cafés.

The user's direction: landmarks are more varied than the map shows. Give the varied ones categories and icons of their own. Kinds that aren't essential to hiking start **off**, and each one can be turned on in Layers. The user approved the split below.

This is the first item on the user's list. The ones after it are:
- the Hex on the website, with the personal trip removed
- better trail sources and information
- more Western Cape areas
- multi-day hikes

## Goals

- Every landmark on the map is something a hiker would recognise for what its icon says. A bus shelter is never a hut.
- The categories:

| Default | Category (kind) | OSM source |
|---|---|---|
| on | Huts `hut` | `tourism=alpine_hut\|wilderness_hut`; `amenity=shelter` with `shelter_type=weather_shelter\|basic_hut\|rock_shelter` |
| on | Water `water` | `natural=spring`, `amenity=drinking_water`, `man_made=water_tap` |
| on | Caves `cave` | `natural=cave_entrance` |
| on | Passes `pass` | `mountain_pass=yes`, `natural=saddle` |
| on | Waterfalls `waterfall` | `waterway=waterfall`, `natural=waterfall` (see *Found while checking*) |
| on | Viewpoints `viewpoint` | `tourism=viewpoint` |
| on | Campsites `camp` | `tourism=camp_site` |
| on | Peaks | as today (its own `peaks` layer) |
| on | **Trailheads** `trailhead` (new) | `highway=trailhead`; `amenity=parking` |
| on | **Toilets** `toilets` (new) | `amenity=toilets` |
| on | **Trig beacons** `beacon` (new) | `man_made=survey_point` |
| off | **History** `history` (new) | `historic=ruins\|fort\|cannon\|memorial\|monument\|wreck\|archaeological_site\|castle\|tomb` |
| off | **Picnic spots** `picnic` (new) | `tourism=picnic_site`, `leisure=firepit`, `amenity=bbq` |
| off | **Food and drink** `food` (new) | `amenity=cafe\|restaurant` |
| off | **Information boards** `info` (new) | `tourism=information` with `information=board\|map` |
| off | **Other shelters** `shelter` (new) | `amenity=shelter` of any other `shelter_type` (picnic, gazebo, untyped), **except** `public_transport` |
| off | Gates `gate` | `barrier=gate\|stile`, access not private (see *Found while checking*) |

- **Dropped entirely:**
  - shelters with `shelter_type=public_transport`
  - benches, bins, street cabinets, ATMs, post boxes, picnic tables
  - anything else not in the table
- **Not in town.** The on-by-default kinds that also fill suburbs (`trailhead`, `toilets`, `water`) are kept only outside built-up land. "Built-up" means inside a `landuse=residential|commercial|retail|industrial` polygon from the same extract. This rule keeps a park's tap and the trailhead parking at Kloof Corner, and drops the promenade fountains and the mall parking. It applies to every region (the Hex too).
- **Icons.** Each new kind gets an icon in the existing style: a white glyph on a disc in the kind's colour.
  - The legend in Layers shows it.
  - A tap opens a card titled with the name, or the kind's label when unnamed.
  - History cards say what the thing is ("Ruin", "Cannon", "Memorial"), taken from the `historic` value.
- **Defaults.** Off-by-default groups start off for everyone, including existing users. A user whose stored settings predate this sees gates off once. Any choice they make afterwards is kept.

## Found while checking (the builder check)

- **Gates and waterfalls have never reached the map.** `trails-profile.yml` emits them under the `waterways` layer, while `style.ts` reads them from `pois`. The current Cape Town archive has 9,924 gates and 53 waterfalls in `waterways` at z14, and none in `pois`.
  - *My call:* both move into the new `pois` step and out of `waterways`. Waterfalls then show for the first time (on by default). Gates become a real, off-by-default option.
  - *My call:* the not-in-town rule also applies to gates, since suburban gates are the same clutter.
- **Publishing.** The website deploys from release `tiles-cape-town-v1` (`.github/workflows/deploy.yml`). Overwriting it would change the website's huts without this branch's style.
  - *My call:* publish the rebuilt archives under new tags `tiles-<region>-v2`, with `fonts.tar.gz` alongside, and point the app build at v2.
  - The website stays on v1 until the "Hex on the website" item moves it.
- **Descriptions on the wrong card.** `landmarkFor` matches the nearest described entry within 400 m of any kind. An unnamed toilet or parking area beside a described hut would open the hut's card.
  - *My call:* a description applies only when its kind matches the tapped feature's kind. `pass` and `saddle` count as one kind. The new kinds never take one until the descriptions sweep writes entries for them.

## Non-goals

- **The descriptions sweep for Cape Town landmarks.** That is the next piece of work. It uses the existing per-region `landmarks-<region>.json`, and only for landmarks with published, cited text.
- **New kinds beyond the table.** For example benches and toilets in town.
- **Putting the Hex and these categories on the website.** That is item 2 on the list. This branch is app-only until then.

## Anti-goals

- **A town object shown as a hiking landmark** in a default-on category, as the bus shelters were.
- **A category that starts on and clutters the view when zoomed out.** New kinds appear only from the zoom given below.
- **A landmark disappearing silently.** A real mountain hut, spring, cave or pass in OSM must still be on the map. The build reports any old `hut`/`water` feature that the new rules drop, so the drops can be read.

## Approaches

- **A. Sort at tile build (chosen).**
  - Classify OSM points into the kinds above when the region's map tiles are built, drop the rest, and apply the not-in-town rule there.
  - It's offline, identical in app and web, and the dropped points never ship.
  - Planetiler's YAML schema can't do the spatial rule, so the `pois` layer moves to a small tested step:
    1. osmium extracts the candidate points and the built-up polygons from the region extract.
    2. A Python classifier (pytest) sorts and filters them.
    3. tippecanoe builds the layer.
    4. `tile-join` adds it to the trails archive under the same `pois` layer name and attributes.
  - Planetiler stops emitting `pois`.
- **B. Ship more raw tags and sort on the phone.** Bigger tiles, sorting work on every phone, and the clutter still ships. Rejected.
- **C. A per-region landmarks file holding every landmark.** Landmarks would come from two places that must stay in step. About 2,000 gates make a large file. Rejected. The per-region file stays for descriptions only.

## Design

### Build (`tools/tiles/`)

- **`build-pois.sh <region>`** runs after `build-trails.sh` and is called from it.
  1. Runs `osmium tags-filter` on the region extract for every source tag in the table, plus the built-up `landuse` values. Then `osmium export` to GeoJSON (points, plus a point on each area).
  2. Runs `classify_pois.py`.
  3. Runs tippecanoe with the `pois` layer and attributes `kind`, `name`, `ele`, `subtype`.
  4. Runs `tile-join` into `trails-<region>.pmtiles`.
- **`classify_pois.py`** has these functions:
  - `classify(tags) -> (kind, subtype) | None`: the table. `subtype` holds the `historic`, `shelter_type` or `information` value, for cards.
  - `in_town(point, polygons) -> bool`: point-in-polygon with a grid index (no shapely; numpy is fine).
  - It writes the kept points and prints counts per kind, plus every old-rule `hut`/`water` it dropped, with its name and OSM id.
- **Minimum zooms:** existing kinds unchanged. Trailhead 13, beacon 13, toilets 14, history 13, picnic 14, food 14, shelter 14, info 15. The gate stays at 14.
- **`verify-layers.sh`** still passes. Add a check that at least one `hut` and one `trailhead` exist in the Cape Town archive.
- **Rebuild and publish.** Both regions' trails archives are rebuilt and published as release assets under new `tiles-<region>-v2` tags (see *Found while checking*). The tile size is reported with `report-size.mjs`.
- **Remove from `trails-profile.yml`:** the `pois` layer, and the gate and waterfall rules in `waterways`.

### App

- **Style (`style.ts`):** `POI_KINDS` gains `trailhead`, `toilets`, `beacon`, `history`, `picnic`, `food`, `info` and `shelter`, each with a colour and minimum zoom. Their layers are built by the existing `poiLayers`.
- **Icons (`landmark-icons.ts`):** new glyphs for each new kind:
  - trailhead: a "P" sign with a boot-print or post
  - toilets: a WC figure
  - beacon: a triangle with a dot
  - history: a column
  - picnic: a table
  - food: a cup
  - info: an "i"
  - shelter: a roof
- **Layers (`layer-groups.ts`):**
  - Groups `trailheads`, `toilets`, `beacons`, `history`, `picnic`, `food`, `info` and `shelters`, each with a label and help text.
  - The Landmarks section is split into **Essentials** (the on-by-default kinds) and **More** (the off-by-default kinds), so the switch-ons are easy to find.
  - `DEFAULT_VISIBILITY` replaces `ALL_ON` as the base. The off-by-default groups are `history`, `picnic`, `food`, `info`, `shelters` and `gates`.
  - Stored settings gain a version. A record without one is read with the newly off-by-default groups reset to their defaults. Everything else stored is kept.
- **Cards (`landmarks.ts`):** kind labels for the new kinds. History uses its `subtype` ("Ruin", "Cannon", "Memorial", "Fort", "Wreck" and so on).
- **Taps:** `LANDMARK_LAYERS` already follows `POI_KINDS`, so new kinds answer taps.
- **Descriptions:** `landmarkFor` takes the tapped feature's kind and matches only entries of that kind (`pass` and `saddle` count as one).

## Testing

- **pytest for `classify_pois.py`:**
  - every row of the table
  - the public-transport shelter, which is dropped
  - an untyped shelter, which goes to `shelter`
  - parking inside and outside a residential polygon
  - a water tap inside town, which is dropped
  - the dropped-hut report
- **Vitest:**
  - the new kinds' style layers
  - icons and colours, pinned as now
  - layer groups and the Essentials/More sections
  - `DEFAULT_VISIBILITY`, and the migration of an old stored record (gates becomes off, a stored choice for huts is kept)
  - card labels
- **Playwright:** in Cape Town, at a known bus-shelter location, no hut is rendered. At Kloof Corner, a trailhead is rendered. Turning History on shows a ruin.
- **Phone:** the user checks Cape Town clutter and that the "houses" are gone.

## Left to the builder

- The icon artwork and colours (distinct from existing kinds, readable at 18 px).
- The exact osmium filter expression.
- The grid size for the point-in-polygon index.
- Whether `ele` is carried for beacons (useful: survey points often have it).

## Addendum 2026-12-14: history is a main landmark

The user, after the first build: "as an explorer, history landmarks are really cool and I think other hikers feel the same way". Push history to a main type and check for missing ones (ruins near the BOS 400).

- History is on by default, listed with the main landmarks. Stored settings from before take the new default once (settings version 3).
- History also takes in `ruins=yes`, `building=ruins`, bunkers (`military`/`building=bunker`), `historic=battlefield`, and `historic=yes|heritage|building|manor|house`. That brings in the Maori Bay ruins near the BOS 400, the Karbonkelberg WWII observation post, and the Llandudno and Signal Hill bunkers.
- Two groups:
  - Ruins, forts, cannons, wrecks, castles, archaeological sites, battlefields and bunkers count anywhere.
  - Heritage buildings, memorials, monuments, tombs and unnamed derelict buildings go through the park/1 km rule, so the city centre's heritage houses and plaques stay off the hiking map.
- Unnamed history points within 75 m of another merge, so a cluster of ruined buildings shows once. Named sites never merge.
