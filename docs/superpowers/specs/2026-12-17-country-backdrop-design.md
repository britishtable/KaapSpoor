# A sparse map of South Africa behind the regions

Date: 2026-12-17. Status: design, awaiting the owner's approval.

## Intent

Today each region is a sealed map: a grey surround, a camera held inside the region's box, and
a full change of map when the region changes. With four regions that reads as four separate
small maps, and anything outside them (a saved track, the hiker's own position, a hike in a
region not yet built) cannot be shown at all.

The owner wants one country to look at: a sparse map of all South Africa, with the regions as
patches of detail on it. Regions stay the unit for downloads and are still selectable. The
owner's reasons, in their words: it "may improve the flow of the app", it "will look a lot
better when we have more regions", and South Africa "has more to offer than just the Western
Cape (which itself has more regions for us to complete)".

## Goals

- The grey surround is replaced by a sparse country map: coast, provinces, main roads, towns,
  large water, reserves and soft relief.
- The hiker can pan and zoom anywhere in the country. Moving into another region brings up that
  region's detail without choosing it from a list.
- Regions can be seen and chosen on the map when zoomed out.
- A saved track, the live position and a followed track can be shown anywhere in the country.
- The backdrop is always there: with no signal and nothing downloaded there is still a map.
- Adding a region later stays "an entry in `regions.json` plus a build".

## Non-goals

- Loading several regions' detail at once with no switching (approach B below). The backdrop
  can grow into it.
- New regions, or any detail outside the existing four.
- Detail for neighbouring countries beyond what makes the country map read correctly.
- 3D terrain, contours or paths outside a region.
- Changing what a download is, or what the lists and search show.

## Anti-goals

- The backdrop passing for a hiking map. Outside a region, zoomed in, the app must say plainly
  that there is no detailed map there, not leave a hiker guessing whether paths are missing.
- Opening on the whole country: on a phone the four regions are specks in one corner.
- A flash of blank or of bare backdrop each time the region changes while panning.
- A slower start or a heavier app out of proportion to what this gives (budget below).
- Region debris: a region's roads, labels or landcover trailing past its edge onto the backdrop,
  or the backdrop drawn twice over a region's own detail.

## What the spike measured (2026-12-17, throwaway)

Built in WSL under `~/kaapspoor-tiles/spike-overview`; scripts and screenshots in the session
scratchpad, none of it in the repo.

| Piece | Size |
|---|---|
| Vector backdrop, zoom 0-9, from the Geofabrik South Africa extract | 3.8 MB |
| Relief from Copernicus 90 m heights, WebP, sharp to zoom 8 | 8.0 MB |
| The same, sharp to zoom 9 | 33.8 MB |
| The same as PNG, zoom 8 / zoom 9 | 16.2 / 67.5 MB |

For comparison the four regions total 143 MB and the Android app is 11 MB.

Seen in the spike and to be put right in the real build:

- Province lines run out to sea (the boundaries include territorial waters): clip them to land.
- Lesotho and Eswatini are empty holes, and there is no national border distinct from the
  provincial ones.
- The data stops at a hard rectangle with bare paper beyond it.
- At zoom 9.5 the zoom-8 relief is soft but reads fine as a backdrop; the zoom-9 version is
  sharper and not worth 26 MB more.

## Approaches

- **A. Backdrop (chosen by the owner).** The sparse map replaces the grey surround. The camera
  is free across the country. One region's detail is loaded at a time, and the app changes
  region by itself as the hiker moves into another. Regions remain the unit for downloads, the
  lists, search and the forecast, so most of the app is untouched.
- **B. One seamless map.** Every region's detail loaded at once, no switching. Smoother at the
  borders, but a downloaded region is held whole in memory on the phone, so the reading code
  would have to be reworked first, and "the current region" would have to be removed from
  everything that reads it. Not chosen now; A does not close the door on it.
- **C. Leave the regions sealed** and special-case a track outside them on blank paper. Cheap,
  but fixes one symptom and keeps the four-small-maps feel. Rejected.

## Design

Decisions marked *(my call)* were made by Claude and are the owner's to overrule.

### The backdrop's files

- Two archives, built by a new script in `tools/tiles/` beside the region ones: a vector one
  (zoom 0-9) and a relief one (WebP, sharp to zoom 8). *(my call: zoom 8)*
- Budget: 6 MB vector, 10 MB relief. The size report fails the build past either.
- Contents: sea, national and provincial borders, motorways and trunk roads from zoom 4,
  primary roads from 7, secondary from 9, cities from 3, towns from 6, villages from 9, large
  water from 5, rivers from 8, national parks and reserves from 6.
- Lesotho and Eswatini are included at the same level of detail, since the Drakensberg and the
  Lowveld run across those borders. *(my call)*
- The backdrop covers a margin beyond the country so there is no hard edge in view; the camera
  is held to the country plus that margin.

### Where the files live

- On the website they are served with the other tiles.
- The Android app carries them inside itself (about 12 MB on an 11 MB app). They are not a
  download, are not listed in Settings, and are updated with the app. *(my call)*

### The map

- Every region's style gains the backdrop underneath. The grey mask and the dashed region edge
  go; the camera clamp to the region goes.
- A region's own layers must end cleanly at its box. This is the main technical risk: the
  region archives carry whole tiles, so detail overflows the box by a tile's width, which the
  grey mask hides today. The builder settles how (filtering to the box, clipping at build, or
  layer order) by looking at each region's four edges at overview, mid and close zooms.
- The backdrop's relief fades out as the region's own finer relief fades in, so a region is
  never shaded twice; outside a region it fades out by about zoom 11, where it would be mush.
- The map still opens framed on the last region used, exactly as now.
- The hiker can zoom out to the whole country.

### Changing region

- The region chip and its list stay.
- When the map comes to rest with its centre inside a different region, zoomed in far enough
  that the region fills a good part of the screen, that region becomes the current one. The
  camera does not move, and the selection, lists and forecast follow as they do on a manual
  switch. *(my call: by the map's centre, on rest, not while the finger is down)*
- Where two regions overlap (Winelands and Hex River do), the current one stays current until
  the centre leaves it.
- Outside every region the last region stays current: the list beside the map does not empty.
- Zoomed out, each region is drawn as a tinted outline with its name; tapping one frames it and
  makes it current. The outlines fade as the hiker zooms into a region.
- No flash on a switch: the backdrop stays drawn throughout.

### Outside the regions

- Zoomed in past the backdrop's detail and outside every region, a quiet line says there is no
  detailed map here yet. *(my call on wording, to be seen on a phone)*
- **Saved tracks:** "Show on map" works for any track in the country. The "outside Spoorsny's
  mapped areas" message remains only for a track outside the backdrop itself.
- **Live position:** the map follows the hiker anywhere. The "you are in another region" prompt
  on the locate button goes, since moving there changes region by itself.
- **No signal, region not downloaded:** the backdrop still draws, and the existing notice says
  the region's detailed map needs signal or a download.

### Unchanged

Downloads and their Settings list, the lists and search per region, write-ups, the forecast,
the small locator maps on route pages, 3D inside a region.

## Left to the builder

- How a region's layers are ended at its box (above), with screenshots of the edges.
- How the phone reads the two carried archives without holding more in memory than needed.
- The zoom thresholds for switching region, for the outlines fading, and for the "no detailed
  map here" line, each checked at the lowest and highest zoom a real screen gives.
- Colours and line weights of the backdrop, kept quieter than any region's own map.

## Order of work

1. The build script and the two archives, within budget, with the spike's defects fixed.
2. The backdrop under each region, the free camera, the mask gone, edges clean.
3. Changing region by moving, and the region outlines.
4. Tracks, live position and the "no detailed map" line outside the regions.
5. The archives carried in the Android app; checked on the emulator with no signal.
