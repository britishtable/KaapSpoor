# R1 Plan 6a: Android Test App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Android app, installed on the builder's phone, that shows every route, the Cape Town map and live position with no signal and no account.

**Architecture:** A native mode of the existing SvelteKit build (a build-time flag) emits a single-page app that Capacitor wraps. Native behaviour sits in `app/src/lib/native/`, loaded only in that mode. Live position uses plan 5's `PositionSource`, with a Capacitor implementation.

**Tech Stack:** SvelteKit/Svelte 5, Vite, Capacitor 8 (`core`, `android`, `cli`, `geolocation`, `app`, `share`, `filesystem`), Gradle, Vitest, Playwright, the Android emulator.

**Spec:** `docs/superpowers/specs/2026-11-24-r1-plan6a-android-design.md`

## Prerequisites

- Gradle: `JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"`; `app/android/local.properties` with `sdk.dir=C:/Users/keega/AppData/Local/Android/Sdk` (forward slashes).
- `adb` from Git Bash: set `MSYS_NO_PATHCONV=1` for `/sdcard/...` paths.
- AVD `Medium_Phone_API_36.1`. Headless screencaps are blank, so drive the WebView through its devtools socket: `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`.
- A fresh worktree needs `npm install` in `app/` and `app/static/tiles/*.pmtiles` plus `app/static/fonts/` copied from the main checkout.

## Global Constraints

- App ID `za.kaapspoor.app`, name `KaapSpoor`, minSdk 24, compile and target SDK 36. Capacitor 8.x only.
- **The website doesn't change for readers.** No `@capacitor/*` code in the web bundle. Both e2e configs (`npm run test:e2e`) pass unchanged.
- **Flag:** `VITE_KS_NATIVE=1` at build time. `app/src/lib/native/flag.ts` exports `NATIVE: boolean`, the only place it is read in app code.
- **No server in this build:** `VITE_API_BASE_URL` is forced empty.
- **GPS runs only** while live position is on, a route page is open and the app is in the foreground.
- **The position never leaves the device.** No background location permission.
- **Signing:** one fixed key outside the repo. The build fails without it and never falls back to another.
- `android:allowBackup="false"`.
- Copy, exact:
  - Approximate: "KaapSpoor only has your approximate location. Allow precise location in your phone's settings to see where you are on the route."
  - Location off: "Location is off on this phone. Turn it on in Settings."
  - Denied, app only: "Location is off for KaapSpoor. You can turn it on in your phone's settings."
  - Export failure: "Couldn't export your data. Try again."
- Touch targets ≥ 48 px, WCAG AA. Svelte 5 trims edge whitespace: write `{' '}`.
- Commits carry **no `Co-Authored-By` trailer** and no Claude attribution. Only Kotlin, Java, Gradle and config that Capacitor generates is committed, plus the edits named here.

## Review Focus

1. **The permission dialog may itself hide the page.** Plan 5 retries a denied permission on every return, so a denial could reopen the dialog in a loop. One tap shows at most one dialog. (Task 4)
2. **A stop before the plugin's watch id arrives**, such as leaving a route at once. The GPS must not stay on. (Task 4)
3. **A developer's `.env.local` naming a local server.** It must not end up in the app. (Task 2)
4. **A missing or different signing key.** The build stops, because installing the result would mean deleting the hikes. (Task 3)
5. **Missing tiles, fonts or route data.** They are gitignored, and the gap shows only offline. The build stops. (Task 2)

---

### Task 1: Measure whether tile range reads work

Throwaway. Nothing here is committed but the result.

**Files:**
- Create (scratchpad only): a copy of `spikes/gps-test/`
- Modify: this plan, "Measurement result" below

**Interfaces:**
- Produces: the **Range verdict**, `works` or `broken`, which decides Task 6.

- [ ] **Step 1: Build the probe.** Copy `spikes/gps-test/` to the scratchpad, change its app ID to `za.kaapspoor.rangetest`, and put `trails-cape-town.pmtiles` in `www/`. Its page fetches `trails-cape-town.pmtiles` with `Range: bytes=a-b` for `0-16383`, `16384-32767`, `1000000-1000499`, the last 500 bytes, and ten concurrent ranges. For each it records status, byte length and SHA-256. It also loads one tile through the app's installed `pmtiles` version, `new PMTiles(url).getZxy(13, 4514, 4914)`, or the nearest tile that exists in the archive, and hashes that.
- [ ] **Step 2: Run on the emulator, twice.** Once with default packaging and once with `aaptOptions { noCompress 'pmtiles' }`. Read the results over the devtools socket.
- [ ] **Step 3: Compare with Node** hashing the same ranges of the file on disk. `works` means every range and the tile match, in status 206 and in length, under at least one packaging. Anything else is `broken`.
- [ ] **Step 4: Record and commit.** Fill in the result, including which packaging. `git commit -m "docs: plan 6a range-read measurement"`

**Measurement result:** broken. Android emulator (API 36, WebView via Capacitor 8 WebViewLocalServer), both default packaging and `noCompress 'pmtiles'` behave identically. Range requests answer 206 with correct Content-Length and Content-Range, but the body runs from the requested offset to end of file (e.g. `bytes=0-16383` gives 5774061 bytes, `16384-32767` gives 5757677), so only ranges ending at EOF match Node. pmtiles `getZxy` fails with "Failed to fetch" for every existing tile (13/4514/4920, 13/4517/4918); (13,4514,4914) is not in the archive. Task 6 is needed.

---

### Task 2: The native build mode

**Files:**
- Create: `app/src/lib/native/flag.ts`, `app/scripts/build-native.mjs`, `app/scripts/native-assets.mjs`, `app/src/routes/route/[id]/+page.ts`
- Modify: `app/svelte.config.js`, `app/src/routes/+layout.ts`, `app/src/routes/route/[id]/+page.server.ts`, `app/src/routes/+page.ts`, `app/package.json`, `.gitignore` (`app/build-native/`)
- Test: `app/scripts/native-assets.test.ts`, `app/src/routes/route/route-load.test.ts`, `app/native-build.test.ts`

**Interfaces:**
- Produces:
  - `NATIVE: boolean` from `$lib/native/flag`, true only when `import.meta.env.VITE_KS_NATIVE === '1'`.
  - `missingAssets(staticDir: string): string[]`, the human names of what is absent or below its size floor.
  - `nativeEnv(env: Record<string, string | undefined>): Record<string, string | undefined>`, exported from `native-assets.mjs`.
  - `npm run build:native`, output `app/build-native/`.
- The floors are those in `.github/workflows/deploy.yml`: trails > 4041842, contours > 780113 and hillshade > 1468006 bytes; more than 100 `.pbf` fonts; plus `data/routes-index.json`, `data/route-lines.geojson`, at least one `data/routes/*.json`, and `maplibre/maplibre-gl-worker.mjs`.

- [ ] **Step 1: Write the failing tests.**
  - `native-assets.test.ts`, on temporary folders: a complete folder gives `[]`; each item removed in turn is named; a truncated `trails-cape-town.pmtiles` is named. `nativeEnv({ VITE_API_BASE_URL: 'http://localhost:8080', BASE_PATH: '/KaapSpoor', PATH: 'x' })` equals `{ VITE_API_BASE_URL: '', BASE_PATH: '', VITE_KS_NATIVE: '1', PATH: 'x' }` (Review Focus 3).
  - `route-load.test.ts`: `load` fetches `data/routes/<id>.json` and returns `{ route }`; a 404 response throws SvelteKit's `error(404)`.
  - `native-build.test.ts`, quiet unless `build-native/` exists, as `build-output.test.ts` is: `index.html`, `data/routes-index.json` and the three tile files exist; there is no `draw/` and no `route/`; no file under `_app` contains `localhost:8080`. And, when `build/` exists, none of its `_app` files contains `registerPlugin` (the web bundle has no Capacitor).
- [ ] **Step 2: Run and confirm they fail.** `cd app && npx vitest run scripts/native-assets.test.ts src/routes/route/route-load.test.ts` → FAIL, modules not found.
- [ ] **Step 3: Implement.**
  - Move the route `load` to `+page.ts` (universal); `+page.server.ts` keeps only `entries` and `prerender`.
  - Set `prerender = !NATIVE` in the layout, home and route files, and `ssr = !NATIVE` in the layout.
  - In `svelte.config.js`, when `process.env.VITE_KS_NATIVE === '1'`: adapter `pages`/`assets` `build-native`, `fallback: 'index.html'`, `base` `''`.
  - `build-native.mjs` runs `copy:maplibre`, `build:data`, the `missingAssets` check (exit 1, listing them, before the build), then `vite build` under `nativeEnv(process.env)`. A process variable beats `.env.local` in Vite, even when empty; the built-output test proves it.
- [ ] **Step 4: Build both and test.** `echo VITE_API_BASE_URL=http://localhost:8080 > .env.local && npm run build:native && rm .env.local && npm run build && npx vitest run && npm run check && npm run test:e2e` → all pass, with `build-native/index.html` present.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): a native build mode, bundled content loaded at run time"`

---

### Task 3: The Android project, signing and install

**Files:**
- Create: `app/capacitor.config.json`, `app/android/` (by `npx cap add android`), `app/scripts/android.mjs`, `app/scripts/android-key.mjs`, `app/android/README.md`
- Modify: `app/package.json` (Capacitor 8 dependencies; `android`, `android:key` scripts), `.gitignore` (`app/android/keystore.properties`, `*.jks`), `app/android/app/build.gradle`, `AndroidManifest.xml`, launcher icons
- Test: `app/scripts/android.test.ts`

**Interfaces:**
- Consumes: `npm run build:native` (Task 2).
- Produces:
  - `npm run android:key`: creates `~/.kaapspoor/kaapspoor-test.jks` with a random password and writes `app/android/keystore.properties` (`storeFile`, `storePassword`, `keyAlias=kaapspoor`, `keyPassword`). It refuses to overwrite either file, and prints where they are and that both need backing up.
  - `npm run android [-- --debug]`: `build:native`, `cap sync android`, Gradle, then `adb install -r` to the only connected device. With none or several it prints the APK's path instead.
  - `keyProblem(propsText: string | null, storeExists: boolean): string | null`, in `android.mjs`.

- [ ] **Step 1: Write the failing tests** for `keyProblem`: null props, a missing field and an absent store file each give a message naming `npm run android:key`, or for the absent store file "restore it from your backup"; complete gives `null` (Review Focus 4).
- [ ] **Step 2: Run and confirm they fail.**
- [ ] **Step 3: Implement.**
  - `capacitor.config.json`: the app ID and name, `webDir: "build-native"`.
  - `build.gradle`: both `debug` and `release` use the one signing config from `keystore.properties`, and Gradle throws `GradleException` when it is missing; `versionCode` is `git rev-list --count HEAD`, `versionName` `0.1.<count>`; `noCompress 'pmtiles'` if Task 1's packaging needed it. `release` is not debuggable.
  - Manifest: `allowBackup="false"`, `INTERNET`, `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, and no background location.
  - A plain adaptive icon: the white-cored bull's-eye on `#c1663f`.
  - The README: first-time key, USB install, sending the APK by hand, backing the key up.
- [ ] **Step 4: Verify on the emulator.** `npm run android:key && npm run android -- --debug`, then over the devtools socket: the URL is `https://localhost/`, the route list shows 184 routes, and a route page opens. Move `keystore.properties` aside and confirm that both `npm run android` and Gradle alone fail with the message; put it back.
- [ ] **Step 5: Commit**, after checking that `git status` lists no key or `keystore.properties`. `git commit -m "feat(app): Android project, one fixed signing key, install script"`

---

### Task 4: Native live position

**Files:**
- Create: `app/src/lib/native/position.ts`, `app/src/lib/native/start.ts`
- Modify: `app/src/lib/position/source.ts`, `app/src/lib/position/live.ts`, `app/src/lib/components/LivePosition.svelte`, `app/src/lib/components/MapView.svelte`, `app/src/routes/+layout.svelte`
- Test: `app/src/lib/native/position.test.ts`, a new `app/src/lib/components/MapView.test.ts` (with the maplibre mock pattern of `LocatorMap.test.ts`), and the existing `live.test.ts`, `LivePosition.test.ts`

**Interfaces:**
- Produces:
  - `PositionSource.watch(onFix, onError, ask: boolean): () => void`. `ask` allows a permission dialog. `live.ts` passes `true` from `startLive` and `false` when the page returns to view. `webSource` ignores it.
  - `PositionProblem` gains `'approximate' | 'off'`. Both stop the watch and clear the fix, and are tried again on return, as `denied` is.
  - `nativeSource: PositionSource`, over `@capacitor/geolocation`.
  - `startNative(): Promise<void>` in `start.ts`. It calls `setSource(nativeSource)`; Task 5 adds to it.
- Rules for `nativeSource.watch`:
  - `checkPermissions()` first. With fine location granted, watch. Otherwise, if `ask`, `requestPermissions({ permissions: ['location'] })` once and look at that result.
  - Fine granted → watch. Only coarse granted → `approximate`. Neither → `denied`. Never ask when `ask` is false (Review Focus 1).
  - Watch with `{ enableHighAccuracy: true, maximumAge: 5000 }`, mapping `timestamp` to `at`. Error `OS-PLUG-GLOC-0003` → `denied`; `0007` and `0009` → `off`; anything else → `unavailable`.
  - A permission check rejected because location is switched off → `off`.
  - The returned stop works at every await: after it, no callback fires and no watch is left (Review Focus 2).

- [ ] **Step 1: Write the failing tests**, with `@capacitor/geolocation` mocked by controllable promises.
  - `position.test.ts`: `granted watches without asking`; `prompt with ask requests once then watches`; `prompt without ask reports denied and never requests`; `coarse only reports approximate`; `codes 0003/0007/0009/0002 map to denied/off/off/unavailable`; `stop before permissions resolve never watches`; `stop before the id resolves clears that id when it does`; `stop after clears the id once`; `a fix after stop is ignored`; `a fix maps lon, lat, accuracy, at`.
  - `live.test.ts`: `startLive asks, and a return to view does not`; `approximate and off clear the fix, stop the watch, and are retried on return`; `a denial whose dialog hid and showed the page asks only once`, a fake source recording `ask`: start, hide, show, deny → asks are `[true, false]`.
  - `LivePosition.test.ts`: the approximate and off copy; the denied copy is the phone's when `NATIVE` (mock `$lib/native/flag`) and the browser's otherwise.
  - `MapView.test.ts`: `GeolocateControl` is added on the web and not when `NATIVE`. It would run the GPS with no route page open.
- [ ] **Step 2: Run and confirm they fail.**
- [ ] **Step 3: Implement.** In `+layout.svelte`, `if (NATIVE) void import('$lib/native/start').then((m) => m.startNative())` in `onMount`, so the website bundles none of it.
- [ ] **Step 4: Run and confirm they pass.** `npx vitest run && npm run check`.
- [ ] **Step 5: Verify on the emulator.** `adb emu geo fix 18.358803 -33.996960`. Fresh install, deny once: one dialog and the phone's denied line. Grant approximate: its line. Grant precise: "On route" on Lekkerwater. Turn location off: its line. Home button: `adb shell dumpsys location` lists no active request from `za.kaapspoor.app`. Return: it resumes.
- [ ] **Step 6: Commit.** `git commit -m "feat(app): live position through the phone's own location in the Android app"`

---

### Task 5: Behaving like an app

**Files:**
- Create: `app/src/lib/native/export.ts`
- Modify: `app/src/lib/native/start.ts`, `app/src/routes/settings/+page.svelte`, `app/src/app.css`, `app/src/lib/components/HikeLog.svelte`, `app/src/lib/components/RouteReporting.svelte`
- Test: `app/src/lib/native/export.test.ts`, `app/src/lib/native/start.test.ts`, `settings.test.ts`, `HikeLog.test.ts`, the reporting tests

**Interfaces:**
- Consumes: `startNative()` (Task 4); `apiBaseUrl()` from `$lib/api/config`.
- Produces: `shareExport(json: string): Promise<void>`. It writes `kaapspoor-data.json` to the cache directory and opens the share sheet. A cancelled share resolves; any other failure rejects.

- [ ] **Step 1: Write the failing tests.**
  - `export.test.ts` (plugins mocked): writes the text as UTF-8 to `Directory.Cache` and shares that URI; `Share canceled` resolves; a write failure rejects.
  - `start.test.ts`: back with history calls `history.back()`, and without it calls `App.minimizeApp()`, never `exitApp`; the viewport meta gains `viewport-fit=cover`.
  - `settings.test.ts`: when `NATIVE`, Export calls `shareExport` with the same JSON the download would hold, and a rejection shows the export failure copy; on the web the download is unchanged.
  - `HikeLog.test.ts` and the reporting tests: with `apiBaseUrl()` null and signed out, no "Sign in to report what you see."; with a URL, it shows as today.
- [ ] **Step 2: Run and confirm they fail.**
- [ ] **Step 3: Implement.** Insets: `body { box-sizing: border-box; padding: var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) …right …bottom …left }`, which is zero in a desktop browser.
- [ ] **Step 4: Run and confirm they pass.** `npx vitest run && npm run check && npm run test:e2e`.
- [ ] **Step 5: Verify on the emulator.** Nothing sits under the status or navigation bar, in light and dark. Back from a route reaches the list; back again backgrounds the app, and reopening finds the active hike. Export opens the sheet and the saved file imports again. The Mountain Meanders link opens the browser.
- [ ] **Step 6: Commit.** `git commit -m "feat(app): back, export and screen edges in the Android app; no sign-in without a server"`

---

### Task 6: Tiles from memory (only if the Range verdict is `broken`)

If it is `works`, record "not needed" in the ledger and skip this task.

**Files:**
- Create: `app/src/lib/native/tile-source.ts`, `app/src/lib/map/tiles.ts`
- Modify: `app/src/lib/components/MapView.svelte`, `app/src/lib/components/LocatorMap.svelte`
- Test: `app/src/lib/native/tile-source.test.ts`

**Interfaces:**
- Produces: `WholeFileSource implements pmtiles.Source` (constructor `(url: string)`), which fetches the file once with no `Range` header, shares that one request between concurrent callers, and slices it. A failed load is retried on the next read. `createTileProtocol(): Protocol` in `tiles.ts`: plain on the web, and with the three archives registered through `WholeFileSource` when `NATIVE`.

- [ ] **Step 1: Write the failing tests:** one fetch for three concurrent reads; the exact bytes at an offset and at the end; a rejected fetch is retried by the next read; no `Range` header.
- [ ] **Step 2: Run and confirm they fail.**
- [ ] **Step 3: Implement**, replacing both `new Protocol()` calls. Both maps use one shared set of sources, so a route page doesn't load 8.7 MB again.
- [ ] **Step 4: Run and confirm they pass.** `npx vitest run && npm run check && npm run test:e2e`.
- [ ] **Step 5: Commit.** `git commit -m "feat(app): bundled tiles read from memory in the Android app"`

---

### Task 7: The whole app, offline, and the hand-over

**Files:**
- Create: `docs/superpowers/specs/2026-11-24-r1-plan6a-followups.md`

- [ ] **Step 1: Airplane mode from first launch** on a freshly wiped emulator, with the `release` APK reinstalled as `debug` where the devtools socket is needed. Assert over it: 184 routes listed; on the home map and on a route with and a route without a line, `queryRenderedFeatures` returns trail features; the profile draws; no uncaught errors.
- [ ] **Step 2: Walk Lekkerwater.** Replay its line with `adb emu geo fix`, one point a second, in airplane mode. The status stays "On route", distance done rises, and a 200 m sidestep gives "Off route by".
- [ ] **Step 3: Update over the top.** Log a hike, make an empty commit's worth of `versionCode` (`-PversionCodeOverride`, added to `build.gradle` for this), install with `adb install -r`, and confirm the hike is still there. Then confirm that an APK signed with a different throwaway key is refused by `adb`.
- [ ] **Step 4: Release APK.** `npm run android`; confirm it isn't debuggable (`aapt2 dump badging` shows no `application-debuggable`) and record its size.
- [ ] **Step 5: Everything else still passes.** `npx vitest run && npm run check && npm run test:e2e`.
- [ ] **Step 6: Write the follow-ups doc**: what was checked and what wasn't; and the phone walk for the builder, with blanks for how often fixes come, accuracy, battery over an hour and readability in sun. Commit. `git commit -m "docs: plan 6a checks and the phone walk"`
