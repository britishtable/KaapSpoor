# Native Track Recorder Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Android code records the track: every fix judged and saved natively, surviving a frozen page and a killed process, with a pre-recording health check and a shareable log.

**Architecture:** A foreground location service in the app's own Android project appends accepted points to a file and logs what it sees. A Capacitor plugin exposes start/stop/read/health to the page. The page's existing `TrackSource` is re-implemented over that plugin and replays stored points by sequence number, so `recorder.ts`, drawing and export barely change.

**Tech Stack:** Java (Android SDK 36, minSdk 24), Google Play services location, Capacitor 8, JUnit 4, SvelteKit/Svelte 5, vitest.

**Spec:** `docs/superpowers/specs/2026-12-17-native-track-recorder-design.md`

## Global Constraints

- Android sources live in `app/android/app/src/main/java/za/spoorsny/app/track/`; unit tests in `app/android/app/src/test/java/za/spoorsny/app/track/`.
- Gradle runs from `app/android` with `JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"`: `./gradlew :app:testDebugUnitTest`.
- Page commands run from `app/`: `npx vitest run`, `npm run check`.
- The point rule is `acceptFix` in `app/src/lib/track/track.ts`: accuracy ≤ 30 m, later than the last point, at least `stepM` metres from it (15, or 40 with battery saver). Java must agree on the shared cases in `app/src/lib/track/accept-cases.json`.
- Location request: high accuracy, interval 2000 ms, max wait 20000 ms; every fix of a batch is processed in time order.
- Only "while using the app" location: no `ACCESS_BACKGROUND_LOCATION`. No wake lock. No `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`.
- Storage names keep `kaapspoor` where they exist (IndexedDB `kaapspoor-track`).
- The website bundle must not gain Capacitor code (`build-output.test.ts`).
- Commit messages: plain sentences, no AI attribution. No push, merge or phone install without the owner.

## Review Focus

- A batch of several fixes must yield every qualifying point, not only the last (Task 1 filter test, Task 6 emulator run).
- A process killed mid-recording must resume the same track with no duplicate and no lost stored point (Task 1 torn-line test, Task 6).
- The page returning to view after a long freeze must take every stored point exactly once (Task 4).
- Recording started with notifications denied or battery optimised must still record, after saying so (Task 5).
- Clearing the track must clear the native file too, or old points replay into the new track (Task 4).

---

### Task 1: The point rule and the point file, in Java

**Files:** Create `track/TrackFilter.java`, `track/TrackStore.java`, their tests `TrackFilterTest.java`, `TrackStoreTest.java`; create `app/src/lib/track/accept-cases.json`; modify `app/src/lib/track/track.test.ts`.

**Interfaces (produces):**
- `accept-cases.json`: `[{ "name", "stepM", "last": {lat,lon,at,accuracy}|null, "fix": {...}, "accept": bool }]`, at least: first point; too inaccurate (31 m); exactly 30 m accuracy; too close; just far enough; older than last; same time.
- `final class TrackFilter { static boolean accept(Point last /* nullable */, Point fix, double stepM); static double metres(Point a, Point b); }`
- `final class Point { final long seq; final long timeMs; final double lat, lon; final float accuracy; final Double altitude; }`
- `final class TrackStore { TrackStore(File dir); synchronized Point append(long timeMs, double lat, double lon, float accuracy, Double altitude); List<Point> readAfter(long seq); long lastSeq(); Point last(); int count(); void clear(); }` — file `points.csv`, line `seq,timeMs,lat,lon,accuracy,altitude` (altitude empty when absent), flushed and synced per append; `seq` starts at 1; a torn or malformed last line is skipped and the next append still gets the next seq.

- [ ] Write the cases file and make `track.test.ts` assert `acceptFix` on every case — run, PASS (existing rule).
- [ ] Write `TrackFilterTest` reading the same file (path `../../src/lib/track/accept-cases.json` from the module dir) and `TrackStoreTest` (append/readAfter/count/lastSeq, reopen keeps seq, torn last line skipped, clear) — run gradle test, FAIL (classes missing).
- [ ] Implement; run gradle test — PASS. Commit.

### Task 2: The service and its log

**Files:** Create `track/TrackLog.java`, `track/TrackRecorderService.java`, `track/TrackState.java`; modify `AndroidManifest.xml`, `app/android/app/build.gradle` (`com.google.android.gms:play-services-location:21.3.0`); test `TrackLogTest.java`.

**Interfaces (produces):**
- `TrackState` over `SharedPreferences("track")`: `recording`, `stepM`, `startedAt`.
- `TrackLog(File dir)`: `event(String kind, String detail)` appends `isoTime kind detail` to `log.txt`; `rotate()` moves `log.txt` to `log.prev.txt` (called when a recording starts); `File[] files()`.
- `TrackRecorderService`: static `start(Context, double stepM)`, `stop(Context)`, `setStep(Context, double)`; `static interface Listener { void onPoints(long lastSeq); void onProblem(String message); }` with `static void setListener(Listener)`; `START_STICKY`; on a null intent resumes from `TrackState`; foreground notification channel `track`, text "Recording your track", a Stop action; manifest `<service android:name=".track.TrackRecorderService" android:foregroundServiceType="location" android:exported="false"/>` plus `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_LOCATION`, `POST_NOTIFICATIONS` permissions.
- Log kinds: `start`, `resume`, `stop`, `batch size=N oldestAgeMs=.. newestAgeMs=.. kept=K`, `availability on|off`, `power saveMode=.. unrestricted=..`.

- [ ] `TrackLogTest` (append, rotate keeps previous, files) — FAIL, implement, PASS.
- [ ] Implement the service; `./gradlew :app:assembleDebug` — BUILD SUCCESSFUL. Commit.

### Task 3: The plugin

**Files:** Create `track/TrackRecorderPlugin.java`; modify `MainActivity.java` (`registerPlugin(TrackRecorderPlugin.class)` before `super.onCreate`); modify `app/android/app/src/main/res/xml/file_paths.xml` if the log's folder is not shareable.

**Interfaces (produces), plugin name `TrackRecorder`:** `start({stepM})`, `stop()`, `setStep({stepM})`, `status()` → `{recording, count, lastSeq}`, `pointsAfter({seq})` → `{points:[{seq,at,lat,lon,accuracy,alt?}]}`, `clear()`, `health()` → `{notifications, batteryUnrestricted, powerSave, location}` (location: `granted|denied`), `requestNotifications()`, `openBatterySettings()` (`ACTION_APPLICATION_DETAILS_SETTINGS`), `shareLog()`; events `points {lastSeq}` and `problem {message}`. `start` requests location permission when missing and rejects with code `NOT_AUTHORIZED` if refused.

- [ ] Implement; `./gradlew :app:assembleDebug` — BUILD SUCCESSFUL. Commit.

### Task 4: The page reads the native recorder

**Files:** Rewrite `app/src/lib/native/track-source.ts`; create `app/src/lib/native/track-source.test.ts`; modify `app/src/lib/track/recorder.ts` + test (optional `clear?()` on `TrackSource`, called by `clearTrack`); `npm uninstall @capacitor-community/background-geolocation`; `npx cap update android`.

**Interfaces:** `TrackSource` gains `clear?(): Promise<void>`. The native source: `start` calls plugin `start`, then drains `pointsAfter(lastSeq)` now, on every `points` event and on `visibilitychange` to visible; each point goes to `onFix` in seq order; `lastSeq` is kept in module state and starts at 0 so a resumed app replays the whole stored track (the recorder's rule drops what it has); `problem` events go to `onError`; a rejected start with `NOT_AUTHORIZED` gives today's "Location is off for Spoorsny…" message. The stop function removes listeners and calls plugin `stop`.

- [ ] Tests with the plugin mocked: drains on start; drains on event; drains on return to view; never delivers a seq twice; maps the error; stop stops; `clearTrack` calls `clear`. FAIL → implement → PASS.
- [ ] `npx vitest run`, `npm run check`, `npm run build` then `npx vitest run build-output.test.ts`. Commit.

### Task 5: The check before recording, and the log in Settings

**Files:** Create `app/src/lib/native/track-health.ts` (+test), `app/src/lib/components/RecordCheck.svelte` (+test); modify `MapView.svelte` (Record goes through the check in the app), `app/src/routes/settings/+page.svelte` (+test).

**Interfaces:** `trackHealth(): Promise<{notifications:boolean,batteryUnrestricted:boolean,powerSave:boolean}>`, `askNotifications()`, `openBatterySettings()`, `shareRecordingLog()`. `needsAttention(h)` is true when notifications are off, battery is not unrestricted, or power saving is on. `<RecordCheck health onrecord oncancel onrecheck />` shows only the items that need attention with the spec's sentences, buttons "Allow notifications", "Open battery settings", and always "Record anyway" and "Cancel"; it re-reads health when the app returns to view. Settings shows "Share recording log" in the app only.

- [ ] Tests: sheet hidden when healthy (record starts at once); each item's sentence and button; Record anyway starts; Cancel does not; Settings button app-only. FAIL → implement → PASS.
- [ ] `npx vitest run`, `npm run check`. Commit.

### Task 6: Prove it

- [ ] `./gradlew :app:testDebugUnitTest`; `npx vitest run`; `npm run check`; `npx playwright test --workers=2`.
- [ ] Emulator (`Medium_Phone_API_36.1`): install the debug build, start a recording, feed a scripted route of at least 60 fixes with `adb emu geo fix`, screen off, `am kill` the process half-way, reopen; pull `files/track/points.csv` and `log.txt` and check every route point at least 15 m from the last is stored once, and the log shows `resume`.
- [ ] Report the build ready for the owner's phone walk; do not install.
