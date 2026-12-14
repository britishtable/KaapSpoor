# Trail routing, facing direction and landmark icons — design

2026-12-14 · branch `hex-river` (app-only, not deployed to Pages)

## Why

The user took the app into the Hex River Mountains (9-13 Dec 2026). Most of it worked. Three things
got in the way, and this design fixes them:

1. **Navigate here gave the straight-line distance.** Much of the traverse was off-trail, with the dashed
   (approximate) line as the general way to walk. Terrain and elevation mean you can't walk straight
   to a landmark. The user wants both: the straight-line distance, and how much walking is really
   left.
2. **No direction.** The map shows where you are but not which way you're facing, so it's hard to
   turn the map into a direction to walk.
3. **Landmarks are coloured dots.** Icons for each type would read better.

## Goals

- Navigate here follows the network to the landmark: solid OSM lines and dashed approximate lines,
  as the build tool made them. It shows the distance and climb along the route next to the
  straight-line distance and bearing.
- The rest of the route is highlighted on the map. The guidance arrow points the way to walk now,
  not at the far landmark.
- The position dot shows which way the phone is facing, whether you're moving or standing still.
- Each landmark type has its own icon, keeping its current colour.

## Non-goals

- Working out new routes over the terrain on the phone (option B, rejected below).
- Turn-by-turn prompts, spoken guidance and off-route alarms.
- Changing Follow this day. It already follows its drawn line. It does get the new arrow and facing
  direction for free.
- The website build. This stays on the app-only branch.

## Anti-goals (a failure even if it works)

- **A route the app made up and presents as a path.** Every metre the app draws is either a
  network line, with its solid or dashed basis kept, or a straight connecting stretch that is
  visibly marked and labelled "straight line".
- **Hiding the straight-line distance.** It always stays in the strip.
- **A facing direction that is quietly wrong.** If the compass is missing or unreliable, the cone is
  hidden or marked uncertain rather than shown pointing confidently.
- **Draining the battery.** The orientation sensor runs only while the app is in front. It stays off
  when the screen is off and when the app is in the background. In battery saver it stays on (changed 2026-12-14 after the phone check: a long day is when the direction is needed) but redraws at most twice a second.

## Approaches

- **A. Follow the network, including dashed lines (chosen).** Join the hiker and the landmark to the
  nearest network points and take the shortest path between them over the network graph. Any gap
  at either end is drawn as a marked straight connecting stretch. It only uses lines that were
  chosen with care, it's cheap on a phone, and `snap.ts` already has the graph and shortest-path
  code.
- **B. Plan over the elevation model on the phone.** This works anywhere, but it's heavy and nobody
  reviews the result. The 40 m elevation data can't see small cliff bands, so it could send someone
  toward a drop. Rejected.
- **C. A, plus pre-built terrain links to off-network landmarks.** A later addition if A leaves real
  gaps. The build tool would make the links at home, where they can be checked, and add them as
  dashed lines. Out of scope now.

The user picked A.

## Design

### 1. Routed Navigate here

**Data.** `build_network.py` writes an elevation on every network coordinate (`[lon, lat, z]`, as it
already does for the trip layer at line 241), so the app can compute the climb with `profile.ts`.
The network geojson is rebuilt.

**Graph.** At region load, build a `SnapGraph` from `network-<region>.geojson`. Line ends that come
within **25 m** of another line's end or interior are joined, because routes built leg by leg
through the same landmark should meet. The build tool reports any end it couldn't join, so a broken
junction shows up at build time, not on the mountain.

**Route.** When Navigate here starts, and again on every fix that moves the hiker **more than 25 m**:

- *Target end:* the network point nearest the landmark. If that's more than 30 m from the landmark,
  a straight connecting stretch runs from there to the landmark.
- *Hiker end:* the network point nearest the hiker.
  - If the hiker is within **75 m** of a line, they count as on it.
  - Otherwise the route starts with a straight connecting stretch to the nearest line point. The
    strip then says "Off the line: 340 m to rejoin, 128° true" until they rejoin.
- *Middle:* `routeBetween` over the graph. If no path exists (the hiker and the landmark are on
  network pieces that don't connect), it falls back to today's straight-line guidance with the
  note "No mapped way there: straight line only". It never draws a made-up link.

**Strip.**

```
➤  Perry Refuge
   6.4 km to walk · 820 m up · ~3 h 10      (straight 3.1 km, 212° true)
```

- The time uses the existing `naismithS` / `paceFactor`, the same as Follow this day.
- The arrow points at the route point **150 m ahead** of the hiker's position along the route. When
  the hiker is off the line, it points at the place where they rejoin.
- The straight-line distance and true bearing always show, in smaller text.

**Map.** The remaining route is drawn over the network in the guidance colour, as one line layer
above the network. Network parts keep their own style: dashed where the line is approximate.
Straight connecting stretches get a dotted style plus a "straight line" label.

**Saved guidance.** The stored `{kind:'point'}` stays as it is. The route is worked out again from
it when the app opens, so nothing new needs migrating.

### 2. Facing direction

**Source.** Use `deviceorientationabsolute` in the Android WebView, which gives alpha relative to
magnetic north.

- Heading = `(360 − alpha + screenAngle) mod 360`, adjusted for screen rotation.
- Convert to true north with the region's declination. Add a `declination` field to the region
  config: **−25** for the Hex, as the emergency sheet already states. That gives
  true = magnetic + declination.
- Smooth the reading over about 300 ms so the cone doesn't jitter.

**Fallback.** If the event never fires or reports no absolute value, use the GPS direction of travel
whenever the last two fixes are more than 15 m apart. If neither is available, show no cone.

**Look.** A soft wedge (about 60° wide) behind the blue dot, pointing the way the phone faces. It's
a symbol layer rotated with `icon-rotate` and `icon-rotation-alignment: map`. When the heading comes
from GPS travel, a narrower, paler wedge marks it as "direction of travel".

**Arrow.** The guidance arrow rotates by `targetBearing − facing` when there's a facing direction,
so it points the way to walk relative to the phone. With no facing direction it keeps today's
`targetBearing − mapBearing`.

**Lifecycle.** The listener runs only while the GPS is on and the page is visible (`visibilitychange`).
Battery saver keeps it but slows redraws to twice a second.

### 3. Landmark icons

- One small SVG glyph per type: hut, peak, pass/saddle, cave, cliff, water/river, waterfall, camp,
  gate, viewpoint, place.
- Each is drawn as a white glyph in a round badge filled with that type's current colour, so the
  colour still groups types at a glance.
- The images are made in code and loaded with `map.addImage` at a pixel ratio of 2. There's no
  sprite file, and the font is left alone.
- The `pois-*-dot`, `peaks-dot` and landmark circle layers become symbol layers using these icons,
  at the same zooms. Labels keep their offsets.
- Small peaks may keep a plain dot below z12 so the overview isn't cluttered.

## Testing

- Unit tests for joining lines, routing on and off the line, the no-path fallback, the 150 m look-ahead
  point, heading maths with rotation and declination, and the travel-direction fallback.
- Playwright on a local stack with a faked position and orientation, per [live-browser-checks].
- Install on the user's phone for the real check. Compass behaviour can only be judged on the
  device.

## Left to the builder

- The exact icon artwork, and the guidance colour for the remaining route.
- Where the routing module lives (suggested: `app/src/lib/map/trail-route.ts`).
- The exact smoothing filter for the compass.
- Whether to throttle route recalculation further if it shows up in profiling.
