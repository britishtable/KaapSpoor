# My tracks: import a GPX, keep recordings, follow either

Date: 2026-12-17. Status: approved by the owner 2026-12-17 and built the same day; see "As built" at the end.

## Why

The owner wants to bring a GPX file into Spoorsny (from a watch, another app or a friend) and
use it two ways: mostly as a guide for an upcoming hike, and also as a record to keep. Later,
with social features, someone may share a route they made; that is out of scope here but must
not be blocked.

Today the app holds exactly one track, the one being recorded. It can be exported or cleared,
never filed. An import has nowhere to go without wiping it.

## Goals

- A GPX file becomes a saved track: listed, drawn on the map, with distance and, when the file
  has heights, ascent and a height profile.
- A finished recording can be saved into the same list, freeing the recorder for the next hike.
- Any saved track can be followed with the guidance already built for trip days.
- Works in the app and on the website. Everything stays on the device.

## Non-goals

- Sharing a track with other people, or syncing tracks to an account.
- Editing a track (trimming, joining, redrawing).
- Formats other than GPX (KML, FIT, TCX).
- Heights for a file that has none (reading them from the map's terrain).
- Matching an imported track to a Mountain Meanders route or a journal entry.

## Anti-goals

- An import that replaces or damages the track being recorded.
- A track uploaded anywhere without the hiker asking.
- A bad or huge file freezing the app, or failing with no plain explanation.

## Approaches considered

1. **A "My tracks" library.** Chosen by the owner 2026-12-17. Imports and saved recordings are
   one kind of thing; each can be shown, followed, renamed, exported, deleted.
2. **One imported guide at a time.** Half the work, keeps no record, a second import replaces
   the first.
3. **Tracks attached to journal entries.** Good for records, awkward for a hike not yet walked,
   and most files match no Mountain Meanders route.

## Design

### What a saved track is

Stored in the browser's own database on the device (IndexedDB `spoorsny-tracks`), one record
per track:

- `id` (random), `name`, `source` (`imported` or `recorded`), `addedAt`
- `segments`: one or more lines of points `[lon, lat, height?, time?]`. A gap in the file
  stays a gap: segments are never joined by a straight line.
- `marks`: named points from the file's waypoints, or the spots marked during a recording
- worked out once on saving: `distanceM`, `ascentM` (null without heights), `startedAt` and
  `endedAt` (null without times), bounding box
- `visible`: whether it is drawn on the map

### Reading a GPX file

- Every `<trk>` and every `<rte>` in a file becomes its own saved track, named from its
  `<name>`, else from the file's name. `<trkseg>`s are its segments. `<wpt>`s go to the first
  track of the file as marks.
- Points with a missing or impossible latitude or longitude are dropped. A track left with
  fewer than two points is not saved.
- Refused, with a sentence saying why: not XML or not GPX ("This isn't a GPX file."), no
  track or route in it ("This GPX file has no track in it."), over 20 MB ("This file is too
  big to import (20 MB at most).").
- All points are kept as stored. For drawing only, a track of more than 5,000 points is
  thinned.
- Importing the same file twice makes a second copy; the list shows both. (No silent
  de-duplication: two files can share a name.)

### The list: a "My tracks" page, from the menu

```
My tracks                                   [ Import GPX ]

 Hex traverse day 2                      ( shown on map ● )
 Imported · 14.2 km · 1,120 m up
 ------------------------------------------------------
 Track 17 Dec 2026                       ( hidden      ○ )
 Recorded · 6.4 km · 310 m up · 2 h 05
```

Newest first. Tapping a row opens the track: name (editable), the figures, the height profile
when there are heights, and **Show on map**, **Follow**, **Export GPX**, **Delete** (asks
once). An empty list says what the page is for and shows the Import button.

**Show on map** goes to the map framed on the track. If the track lies in one of the app's
regions the map switches to it; otherwise the track draws over whatever base map there is,
with a line saying "This track is outside Spoorsny's mapped areas."

### On the map

- Visible tracks draw as their own layer, in one colour that is none of: the recording's red,
  the guidance colour, the trip's colour. Marks draw as small labelled points.
- Tapping a track opens the usual info card: name, distance, ascent, the mini height profile,
  and **Follow this track**, **Hide**, **Details** (the track's page).
- Layers gains a "My tracks" switch that hides or shows them all without changing each
  track's own setting.

### Following a track

Guidance gains a third kind beside a point and a trip day: a saved track. It behaves as
"Follow this day" does: distance along, distance left, how far off the line you are, and it
survives a restart. Followed from its start to its end as stored; the track's page also
offers **Follow in reverse**. For a track of several segments, guidance follows them in
order and treats each gap as a straight hop, drawn dashed.

### Saving a recording

When a recording is stopped and has more than one point, the row beside the Record button
gains **Save** next to Export GPX and Clear track. Save asks for a name (filled in as
"Track 17 Dec 2026"), files the track and its marked spots in My tracks as `recorded`, and
only then empties the recorder. Clear track still discards.

### Opening a GPX from another app (Android)

Spoorsny offers itself for `.gpx` files: opening or sharing one from Files, WhatsApp, email
or a browser download opens the app, imports it, and shows the track's page. This is the
third and last part to build, since each phone's file apps describe GPX files differently and
it needs testing on the owner's phone.

### Built in three parts, each usable alone

1. The library: reading GPX, storage, the My tracks page, drawing on the map, the info card,
   export, delete, and Save for recordings.
2. Following a saved track.
3. Opening a GPX from another app on Android.

## My calls, for the owner to check

- Tracks are **not** part of "Export my data" in Settings: each exports as its own GPX. A
  year of tracks would make that one file very large.
- A track outside the mapped regions still imports and draws.
- One file with several tracks becomes several saved tracks, not one.
- No heights in the file means no ascent and no profile, shown as "No heights in this file".
- Saving a recording empties the recorder; the hiker is not asked a second time.
- Saved tracks are private to the device now. When accounts and sharing come, a track gains
  an owner and a "shared" setting; nothing here assumes otherwise.

## Left to the builder

- The track colour and line style, within "distinct from the three existing ones".
- How drawing is thinned for very long tracks.
- The exact Android intent filters, and how the file's bytes are read from another app.
- File and component layout, and test names.

## How it will be proven

- Unit tests for the GPX reader on real-world shapes: a watch export with heights and times,
  a planner's route with neither, several tracks in one file, several segments, waypoints
  only, broken XML, an empty track, an over-size file. The repo's own
  `data/multi-day/hex-traverse.gpx` is one of the cases.
- Unit tests for the store, and component tests for the page and the card.
- A browser test: import a file on the website, see it listed and drawn, follow it, delete it.
- On the owner's phone: import from the file picker, save a recording, follow a track, and
  open a GPX from Files and from WhatsApp.

## As built (2026-12-17)

Differences from the design above, each the builder's call:

- **A track outside the mapped regions is kept but not drawn.** The map is held inside the
  region it shows (its bounds are fixed per region), so it cannot go to a track elsewhere.
  Such a track's page says so and offers no "Show on map"; it can still be followed (the
  strip gives distances from GPS) and exported.
- **The Layers switch is a layer group** ("My tracks", under Lines), like every other switch.
- **A recording's marks** are the spots marked between its first and last point; the spots
  themselves stay in the recorder's list.
- **Android offers Spoorsny for five file types** (`application/gpx+xml`, `application/gpx`,
  `application/xml`, `text/xml`, `application/octet-stream`), because apps describe GPX files
  inconsistently. So Spoorsny also appears for other XML and unknown files; one that is not
  GPX is refused with the usual sentence.
- **The profile of a track with gaps** runs its segments end to end.

Proven: unit tests for the reader, store, layer, follow, save and opened-file paths; browser
tests for import, map drawing, following, region switching and deleting; on the emulator
(API 36), a GPX opened with the app while running and shared to it from a cold start. A bug
the browser test caught: a filter on `MultiLineString` drew nothing for one-segment tracks.
Not yet proven: the owner's phone, and real file apps (Files, WhatsApp, email).

### Heights from the map (the owner's note, 2026-12-17)

The design left a track without heights with no ascent and no profile. The owner pointed out
that the map has the heights: the ground under a walked line is the height that was walked.
So a track that came with no heights at all, and lies in a mapped region, has them read from
that region's terrain archive when its page is opened (`tracks/heights.ts`,
`tracks/terrain-reader.ts`), is stored with them, and says "Heights read from the map: the
file had none." With no signal and no downloaded map it stays without and is tried again on
the next opening. A track with heights of its own, even some, is never changed. Proven in the
browser: a planned line up Platteklip Gorge reads between 400 and 900 m of climb.
