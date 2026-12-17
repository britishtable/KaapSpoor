# A native track recorder: every point kept, whatever the screen is doing

Date: 2026-12-17. Status: approved by the owner 2026-12-17 and built the same day; see "As built" at the end.

## Why

On a test walk the owner's recording had long silences, each followed by a straight line to
where they then were. The phone is a Samsung on Android 17, Spoorsny was not exempt from
battery optimisation, and battery saver was probably on.

Reading the code found two weaknesses that fit, beyond the phone's settings:

- **Points are lost in batches.** With the screen off Android delivers fixes late and several
  at a time. The plugin in use (`@capacitor-community/background-geolocation` 1.3.1) forwards
  only the last fix of each batch (`locationResult.getLastLocation()`), so the walk between is
  a straight line.
- **Nothing is saved until the page runs.** The plugin's service hands each fix to the
  WebView, and JavaScript writes it to IndexedDB. A WebView that Android has frozen saves
  nothing, and a killed process loses what was in flight.

The owner's decision (2026-12-17): if the only cost of a native recorder is work now, do it.
It has no cost to the hiker: the same GPS use, a few hundred kilobytes of storage for a long
day.

## Goals

- Every fix Android delivers during a recording is judged and, if it is a new point, written
  to the phone's storage by Android code, with no dependence on the WebView.
- A recording carries on by itself after Android kills and restarts the app's process.
- The hiker is told, before recording, the two phone settings that let it run undisturbed,
  with a button to the right settings page.
- Each recording leaves a log that shows whether points arrived late, in batches or not at
  all, so a bad track can be explained.
- The recorder's contract with the page is one that an iOS recorder can meet later.

## Non-goals

- iOS. The page-side contract is designed for it; the Swift side is its own piece of work.
- Sending position anywhere (check-in, live sharing).
- Changing what the track looks like, its export, waypoints, or the live position dot.
- A wake lock held for the whole recording. Added only if the log shows it is needed.

## Anti-goals

- A recording that silently is not recording.
- Asking for "allow all the time" location: recording runs as a foreground service with its
  notification, which needs only "while using the app".
- Draining the battery faster than today's recorder.

## Approaches considered

1. **Our own recorder inside the Android project.** Chosen. A foreground service that writes
   points itself, and a small Capacitor plugin the page talks to.
2. **Keep the community plugin, add prompts and a log.** Leaves both weaknesses above.
3. **Fork the community plugin.** Fixes the batch loss but still saves through the WebView,
   and leaves us maintaining someone else's structure.

## Design

### Android side (`app/android/app/src/main/java/za/spoorsny/app/track/`)

- **`TrackStore`** (plain Java, unit-tested): an append-only file `files/track/points.csv`,
  one line per point (`seq,timeMs,lat,lon,accuracy,altitude`), flushed on every write.
  `append`, `readAfter(seq)`, `count`, `clear`. A torn last line (the process died mid-write)
  is ignored on read.
- **`TrackFilter`** (plain Java, unit-tested): the page's rule, `acceptFix` in
  `src/lib/track/track.ts`, in Java: a fix is a new point when it is later than the last and
  at least `stepM` metres from it. A test pins the two implementations to the same cases.
- **`TrackRecorderService`**: a foreground service of type `location`.
  - Asks the fused location provider for high-accuracy fixes every 2 s, allowed to arrive up
    to 20 s late in batches, and reads **every** fix of each batch in time order.
  - Each accepted point is appended to `TrackStore` at once, then offered to the page if it
    is listening.
  - Its state (recording, step, started-at) is in `SharedPreferences`. It returns
    `START_STICKY`; restarted by Android with no instructions, it reads that state and
    carries on the same track.
  - The notification says "Recording your track" with the point count and a Stop action.
- **`TrackLog`**: `files/track/log.txt`, one line per event: service started, restarted,
  stopped; each batch (size, oldest and newest fix age on arrival); location becoming
  unavailable or available; the phone's power-save and battery-exemption state at start and
  whenever they change. Kept for the current and previous recording.
- **`TrackRecorderPlugin`** (registered in `MainActivity`): `start({ stepM })`, `stop()`,
  `setStep({ stepM })`, `status()` → `{ recording, count, lastSeq }`,
  `pointsAfter({ seq })` → points, `clear()`, `health()` →
  `{ notifications, batteryUnrestricted, powerSave, location }`, `openBatterySettings()`,
  `shareLog()`, and a `points` event while the page is listening.

### Page side

- `src/lib/native/track-source.ts` implements the existing `TrackSource` over the new
  plugin. On start, on every return to view (`visibilitychange`), and on each `points` event
  it asks `pointsAfter(lastSeq)` and feeds them to the recorder in order. The recorder's own
  rule drops anything it already has, so a point is never doubled.
- `recorder.ts` keeps its IndexedDB copy, so drawing, export and waypoints are unchanged.
  `clearTrack()` also clears the native store. On start-up, if the native side says it is
  recording, the page attaches to it instead of starting a second recording.
- The community plugin and its dependency are removed.

### Before recording starts

Tapping Record checks `health()`. If notifications are off or battery use is not
unrestricted, a sheet says so in plain words:

- "Allow notifications, so the recording keeps running with the screen off." (asks Android's
  permission dialog)
- "Set battery use to Unrestricted. Otherwise your phone may pause Spoorsny with the screen
  off and leave gaps in the track." with **Open battery settings**.
- If the phone's power saving is on: "Power saving is on. It can pause location with the
  screen off."

Each has its own state shown (done or not), and **Record anyway** is always there. The sheet
does not appear when everything is in order.

### While and after recording

- If the native side reports that location became unavailable, or no point has arrived for
  5 minutes while moving was expected, the Record button shows the existing problem state.
- Settings gains **Share recording log**, which shares the log file for the current and
  previous recording.

## My calls, for the owner to check

- Fixes may arrive up to 20 s late in batches: all are kept, and batching lets the phone
  sleep between them, which uses less battery than waking for each.
- The battery setting is reached by opening the app's own settings page, not by Android's
  one-tap exemption dialog, which Google Play restricts.
- The track's points stay in two places on the phone (Android's file and the page's copy);
  the file is the one that cannot be lost.
- No wake lock unless a real walk's log shows gaps without one.

## Left to the builder

- Class and method layout within the package, and test names.
- The notification's exact wording and icon, within the above.
- How the page learns the native side is already recording at start-up.

## How it will be proven

- Java unit tests for `TrackStore` and `TrackFilter`; page unit tests for the new source.
- On the emulator, a scripted route fed in with the screen off and the app's process killed
  part-way: the stored track must have every point of the route.
- On the owner's phone: one walk of twenty minutes or more with the screen off, battery use
  unrestricted; then the log is read. A second walk with power saving on shows what that
  costs.

## As built (2026-12-17)

Differences from the design above, each the builder's call:

- **Delivery depends on whether the app is in view.** In view, positions arrive as they are
  made, so the line on the map keeps up; out of view they are batched up to 20 s. The first
  emulator run showed the line trailing 20 s behind with batching always on.
- **The notifications sentence is different.** A foreground service runs without the
  notification permission; the notification only shows that it is running. The sheet says
  "Allow notifications, so you can see that Spoorsny is recording and stop it without opening
  the app."
- **No "no point for 5 minutes" warning.** The recorder cannot tell standing still from a lost
  signal. It reports only what Android reports: no GPS fix.
- **The page asks the recorder whether a recording is on** at start-up, because the
  notification's Stop can end one while the page is not running.
- **The step changes without a restart**, so the battery saver switching does not split the log.
- **An old remembered position is never accepted** as the first point.

Proven on the emulator (API 36): batches with the screen off stored in full; the process
killed with `kill -9` and the recorder restarted by Android within about two seconds on the
same track ("resume by=android" in the log); 74 points numbered in order with no repeats; the
page showing the whole track on reopening; Stop from the notification; Clear emptying both
copies; the log shared from Settings. Not yet proven: a real walk on the owner's phone.
