# Search: out of the way, and finds more than routes

Date: 2026-12-15. Status: awaiting approval.

## Why

The home panel always shows a "Search routes…" box and two dropdowns that both read "All". The user finds this intrusive: it is useful while searching and clutter the rest of the time, and it only finds route titles in the open region. The app has to balance being feature-heavy with leaving room to just explore the map. This follows the quiet map (2026-12-15), which took the same view of route lines.

## Goals

- Nothing about search is on screen until the reader asks for it, beyond one button.
- One search finds routes, described places (huts, caves, waterfalls and the other landmarks), areas and regions, across every region.
- Picking a result takes the map there and opens the thing picked.
- Works with no connection, on the website and on the phone, from files the app already ships.

## Non-goals

- Peak, kloof and path names. They live only inside the map tiles; searching them needs a name index built with the tiles. A follow-up, not this work. (Builder's call, see "Calls made for the user".)
  - **Done 2026-12-15, as the follow-up:** `npm run names` (app/scripts/map-names.ts) reads each region's tiles into `data/map-names-<region>.json`: peaks, kloofs, ridges, streams, crags and the landmarks nothing is written about. They search as Places. Path, road and town names stay out, as do cafes, trig beacons and information boards.
- Typo tolerance ("Kastelspoort"). Later, if it is missed.
- Searching route descriptions, trail notes or the hike log.
- Any online lookup of addresses or places.

## Anti-goals

- A search field that is visible when nobody is searching.
- Results that only make sense in the panel: on a phone the map is the main thing and the panel is a sheet.
- A search that silently finds nothing in the other region.

## Constraints

- SvelteKit, Svelte 5 runes, MapLibre, as the rest of `app/`. No new dependency for matching.
- The map toolbar (`MapToolbar.svelte`) already holds the menu, the region chip, 3D and Layers; on a 390 px phone it has room for one more round button.
- Landmarks are per region (`landmarks-<region>.json`); routes are one file for all regions (`routes-index.json`); areas are one file (`areas.json`).
- The page reads the open region from the `currentRegion` store; switching region is already a supported action.

## Approaches

1. **A search button on the map, next to the region chip. Chosen by the user.** It opens a field over the map with grouped results. The panel loses its search box. Matches the phone, where the map is primary.
2. Keep search in the panel, collapsed to an icon. Smaller change, but on a phone the sheet must be pulled up to search and results compete with the area list.
3. A permanent slim field in the toolbar. Rejected: still always there.

## What the reader sees

### Closed

Search is on the home map only (the toolbar lives there); route pages are unchanged.

The toolbar gains one round button with a magnifying glass, after the region chip. Label for screen readers: "Search". On a keyboard, `/` opens it when no field has focus.

The panel no longer has the search box. Its two dropdowns go behind a one-line text control, "Filter", at the top of the panel (see "The filter").

### Open

The button's place is taken by a field across the top of the map (the toolbar's other buttons hide while it is open), focused, with the placeholder "Search routes, places, areas". A close button sits at its right end; Escape also closes. Closing clears the text.

With nothing typed: nothing below the field. (No recent searches, no suggestions.)

With text: a list drops below the field, over the map, in groups in this order, each with a small heading and at most 6 rows:

```
AREAS
  Lion's Head · Table Mountain · 14 routes
ROUTES
  Lions Head 360 route · Lion's Head · grade 2
  Lion's Head B (Twirly-Whirly route) · Lion's Head · grade 4
  + 3 more routes
PLACES
  Lion's Head summit beacon · beacon
REGIONS
  (only when a region's name matches)
```

(The rows above are an illustration of the layout, not real results.)

- A group with no match is not shown. No match at all: one line, "Nothing found for '<text>'".
- "+ N more" expands that group in place.
- A result in another region says so at the end of its row: "· Hex River".
- Up and down arrows move through rows, Enter picks, as a list box.
- On a phone the list may scroll; the bottom sheet stays where it was.

### Picking a result

Search closes, then:

| Picked | What happens |
|---|---|
| Route | The region switches if needed; the route is selected exactly as from the list (preview opens, map goes to its line or pin). |
| Place | The region switches if needed; the map flies to it at a zoom where it is drawn, and its card opens as if it had been tapped. |
| Area | The region switches if needed; the area is entered, as from the area list. |
| Region | The region switches, as from the region chip. |

Browser Back after picking behaves as it does today for the same action taken by hand.

## Matching

- Case, accents, apostrophes and hyphens are ignored: "lions head" finds "Lion's Head", "arete" finds "Arête".
- Every word typed must appear in the name, in any order; a word matches from the start of a word in the name ("kast" finds "Kasteelspoort", "poort" does not).
- A route merged from two sources (`route-same-as.json`, or an exact title match) is found by either name: "Lion's Head Summit" finds "Lions Head 360 route".
- Places also match on their kind: "hut" lists the huts.
- Order within a group: names that start with the text first, then the open region before others, then alphabetical.

## The filter

The two dropdowns (done status; mapped or not) stay, behind a "Filter" control at the top of the panel at every level:

- Closed and nothing chosen: the single word "Filter".
- Something chosen: it says what, with a way to clear, for example "Filter: Done ×".
- Open: the two dropdowns, as today.

Filtering behaves as it does today (including putting pins on the map for the routes that match). Typing no longer narrows the panel's list; `opts.query` and the panel's "matches" tree go.

## Data

- Routes and areas: already loaded by the page.
- Places: both regions' landmark files are fetched the first time search opens. If one cannot be fetched, its places are simply absent; no error is shown.
- Other names of a merged route: the data build writes them onto the route's index entry (a new optional `aliases: string[]`).

## Left to the builder

- Component and file structure; where the pure matching function lives (it must be a pure, unit-tested function).
- The exact look of the field and list, within the app's existing type and colour.
- The zoom a place is flown to.
- How the place card is opened from outside the map component.

## Calls made for the user (check these)

1. Peak and kloof names are not in this version.
2. "Filter" shows at every level, not only above a route list as first suggested: at the top level, choosing "Done" is what puts your done routes on the map, and that would otherwise be lost.
3. Typing in search no longer pins every matching route on the map; results are a list.
4. At most 6 rows per group, with "+ N more".
5. Closing search clears what was typed.
6. `/` opens search on a keyboard.
