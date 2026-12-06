# Trail tools for the Hex River week: design

2026-12-06, branch `hex-river`. The user asked for all eight, in this order, before leaving the afternoon of
2026-12-07. Everything works offline unless it says otherwise. The calls are Claude's; the user approved the list
("let's do all 8 in order").

## 1. Navigate to

- **Starting it.** The card (landmark, trip day, route line, waypoint) gets a **Navigate here** button. A trip
  day navigates to its end, and a route line to its far end.
- **What it shows.** A strip under the top bar with the target's name, its distance, a bearing in degrees and as
  a compass point ("112° ESE"), and an arrow drawn relative to the map's rotation. A thin straight line runs on
  the map from the dot to the target. The strip closes with ✕.
- **GPS.** Starting navigation turns live position on. Ending it leaves the locate button as it was.
- **Device compass:** not used. The arrow is relative to the map, which is north-up unless rotated.

## 2. Trip progress

- **Starting it.** A trip day's card gets **Follow this day**, which replaces any navigation target (one strip,
  one job).
- **What it shows:**
  - on route, or off it by a distance (the same 40 m threshold the guide routes use);
  - distance and climb left to the day's end, along the line from the nearest point to the end;
  - an estimated time left, and the arrival time.
- **Heights.** The trip builder writes DEM heights as each point's third value, so climb left is real ascent,
  not the height difference.
- **Time.** Naismith (5 km/h, plus 1 h per 600 m up), scaled by the hiker's pace. The pace is today's recorded
  time ÷ the Naismith time for the recorded distance and ascent. It needs at least 30 minutes of today's
  breadcrumb, and is clamped to 0.6–2.5; otherwise it is 1.

## 3. Emergency card

- **Opening it.** From the ☰ menu: **Emergency**, red, and first in the list.
- **What it shows:**
  - the last fix in decimal degrees and in degrees-minutes-seconds, with its accuracy and how old it is;
  - the nearest hut or shelter (from the landmarks file and a short per-region list), with distance and bearing;
  - the nearest way out, from `data/exits-<region>.json`: named road and parking access points;
  - rescue numbers, checked against an official source before they ship;
  - **Send my location by SMS**, which opens the messaging app with a prepared message. No data is needed.
- **Copy.** The text stays calm.

## 4. Mark a spot

- **Adding one.** A pin button beside the record button drops a waypoint at the current fix, or at the map
  centre with no fix, and asks for an optional note in the card.
- **Storage.** The waypoints are stored in the track database (version 2, a `waypoints` store).
- **On the map.** Drawn as small flags; tapping one shows its note and time, with Delete and Navigate here.
- **Export.** The waypoints go into the GPX export as `<wpt>`.

## 5. Battery saver

- **The switch.** In the ☰ menu. It is remembered.
- **When it is on:**
  - the breadcrumb records every 40 m instead of 15 m (the watcher restarts);
  - the live position updates every 30 s instead of 10 s;
  - the map caps its frame rate.
- **Battery readout.** While recording, the menu shows battery used per hour, where the WebView offers the
  Battery Status API; otherwise it hides.
- **Sunset.** Today's sunset is computed offline (NOAA algorithm) for the fix or the region's centre. It shows in
  the progress strip ("arrive ~17:40 · sunset 19:58") and in the menu.

## 6. Recorded tracks into the network (tool, for after the trip)

`tools/network/import-recorded.py <gpx> [--split-by-day]`:
- splits a recorded GPX by local day;
- suggests which approximate network routes each day overlaps (at least 70 % of a route within 60 m);
- with `--apply`, adds the overlapping stretches as `track` legs and removes the approximate routes they replace.

It is checked against `mostertshoek.gpx` before the trip.

## 7. Elevation profile per trip day

The trip card shows a small profile (an SVG area chart, distance against height) from the heights added in 2.
While following that day, it marks the hiker's position.

## 8. Last-known forecast

- **Fetching.** A 3-day forecast from Open-Meteo (no key) for the current region's centre: daily min and max
  temperature, rain, wind and gusts. It is fetched only on **Update forecast** in the ☰ menu, or automatically
  on Wi-Fi when it is over 3 hours old.
- **Showing it.** Stored on the phone, and shown with its age ("fetched 5 h ago") when there is no signal.
- **Data use:** a few kB, never in the background, and never on mobile data unasked.

## Not in this round

The device compass heading, turn-by-turn instructions, and sharing live position with others.
