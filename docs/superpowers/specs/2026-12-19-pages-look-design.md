# The pages' look, and a shorter route overview

Approved by the owner 2026-12-19 ("the ui for settings, my tracks and accounts (and the full
route page) looks a bit too primitive"; "the overview of routes (before full route) should be
shorter").

## Why

The map's chrome has a designed vocabulary (warm surface, round controls, soft shadows, pills).
The pages behind the menu did not use it: a row of text links for navigation, bare headings,
outlined rectangles, the browser's own file picker, radio buttons and checkboxes. The overview
beside the map printed the route's whole write-up before the way on to the route page.

## Approaches

1. **The map's look, on the pages** (chosen). One material across the app; nothing the owner
   already likes is redone.
2. A new identity for map and pages. Redoes chrome the owner is happy with.
3. Platform-native styling. Two looks to keep, and neither is the app's own.

## What was built

- **Vocabulary** in `app.css`: `.ks-page`, `.ks-btn` (tonal; `-primary`, `-quiet`, `-danger`,
  `-small`, `-wide`), `.ks-group` with `.ks-group-title`, `.ks-row-title`, `.ks-row-about`,
  `.ks-input`, `.ks-switch`, `.ks-choice`, and the tokens `--ks-page-raised`, `--ks-page-tonal`,
  `--ks-page-tonal-strong`. All follow the colour scheme. One filled button a screen.
- **Navigation**: the pages' bar is one round "Map" control. It goes back in history when the
  page was reached from the map (so the map is as it was left), and to the map afresh otherwise.
- **Settings, Account, My tracks**: rebuilt on the vocabulary. Wording of controls is unchanged.
- **Route page**: the figures are a legend table (label, value, hairline), because the guide's
  figures are sentences more often than numbers. Its parts' buttons and fields use the shared
  shapes. More than six related routes fold behind "Related routes (N)".
- **Route overview** (`RoutePreview`): grade as level and stars, distance and ascent in one
  line, time and height gain one line each, the provenance note, the named paths, and four lines
  of summary (`routeSummary`: the overview, else the description, else the first section that is
  not where to park). A trail with no write-up keeps its facts. "Open full route" stays in
  reach under the scrolling part.

## Not done

- Fonts stay the system's.
- The map page's own lists, sheets and cards were not touched.
- Export and Delete on a track stayed as buttons, not behind a menu.
