# Downloadable regions: a small app, maps kept on the phone by choice

Date: 2026-12-17. Status: approved by the owner 2026-12-17.

## Why

The Android app carries every region's map inside it: 137 MB of a 148 MB app for four
regions. Google Play caps an app's download near 200 MB, and Spoorsny is meant to go national,
so the app cannot keep growing with each region. A hiker in Johannesburg should not download
the Cederberg to open the app.

The owner's decision (2026-12-17): **online by default, download to keep.** The app ships
without maps. With signal it draws the map from spoorsny.app as the website does. A hiker
downloads the regions they want, and those then work with no signal. No region is built in.

## Goals

- The app without maps is about 11 MB.
- With signal, every region's map works with nothing downloaded.
- A region can be downloaded, shown with its size, used with no signal, and deleted.
- A downloaded region whose map has since been rebuilt says so and can be updated.
- With no signal and no download, the app says plainly why the map is empty and what to do.

## Non-goals

- The website stays online-only. No service worker.
- Nothing downloads by itself: not on first run, not on Wi-Fi, not as an update.
- No payment gate. (The Release 1 design makes offline maps a paid feature from Release 4;
  nothing here builds that.)
- Route content (routes, write-ups, lines, multi-day hikes: 7 MB) stays inside the app.
- The satellite pack's own behaviour does not change. It only gains a row in the new list.
- No tile rebuilds, no new regions.

## Anti-goals

- A map that looks ready but is half a download. A region is offline only when all four of
  its files are complete.
- A hiker losing a working offline map through an app update or a failed update download.
- Using mobile data nobody asked for beyond drawing the map on screen.

## Constraints found in the code

- A region's map is four PMTiles files: `trails`, `contours`, `hillshade`, `terrain`
  (`TILE_ARCHIVES` in `app/src/lib/map/style.ts`). Sizes today: Cape Town 10.7 MB,
  Cederberg 29.4 MB, Cape Winelands 45.7 MB, Hex River 56.9 MB.
- The files are published as GitHub releases `tiles-<region>-v2` and copied onto the site by
  `.github/workflows/deploy.yml`, so `https://spoorsny.app/tiles/<name>-<region>.pmtiles`
  already serves each one, with byte ranges.
- The Android WebView's local server mishandles `Range`, so a file on the phone is read
  whole through `WholeFileSource` (`app/src/lib/native/tile-source.ts`). A remote file is
  read by ranges through pmtiles' own `FetchSource`, as the website does.
- The style names an archive by `tileArchiveUrl(name, base, region)`; in the app `base` is
  `''`, so today the key is a path on the WebView's own server.
- The site answers the app's read as needed (checked 2026-12-17): a ranged request with
  `Origin: https://localhost` returns 206 with `Access-Control-Allow-Origin: *`.
- The satellite pack already has the pieces: `PackFs` and `nativePackFs` (download to a
  `.part` file, rename when complete, progress, delete), `registerArchive` /
  `unregisterArchive` in `tiles.ts`, and download rows in `LayersSheet.svelte`.

## Approaches considered

1. **Online by default, download to keep.** Chosen by the owner. A new user sees a map at
   once and decides what to keep; it reuses the satellite pack's machinery.
2. **Download required.** A region shows nothing until downloaded. Simpler, but the app
   opens on a blank map and a 50 MB decision.
3. **One region built in, the rest downloadable.** Rejected by the owner: a built-in Cape
   Town means nothing to a hiker elsewhere in the country.

## Design

### Where a map comes from (app only)

- The app's style names every archive by its public address,
  `https://spoorsny.app/tiles/<name>-<region>.pmtiles`. The website keeps its relative
  addresses and is unchanged.
- Not downloaded: nothing is registered for that key, so pmtiles reads it from the site by
  byte ranges.
- Downloaded: each of the region's four files is registered under the same key with
  `registerArchive(key, localFileUrl)`, so the map reads the phone's copy and never the site.
- The app build stops copying `static/tiles/` into `build-native`. A build test asserts the
  native build contains no `.pmtiles`.

### The region manifest

- A build step writes `data/tile-regions.json` from the files in `static/tiles/`: for each
  region its total bytes and, for each file, its bytes and a content hash. The region's
  `version` is a hash of its four file hashes.
- The manifest is published on the site with the tiles and a copy is built into the app, so
  sizes show with no signal.
- With signal, the Downloaded maps screen fetches the site's manifest. A downloaded region
  whose stored version differs from the site's shows "Update available".

### Downloading, updating, deleting

- Files go to `packs/map-<region>/<name>.pmtiles` in the app's data directory, each through
  the existing `.part`-then-rename download.
- A region is **ready** only when all four files are present and a small
  `packs/map-<region>/pack.json` (the version, written last) exists. On start-up the app
  registers ready regions only; a folder without `pack.json` is treated as absent and its
  leftovers are removed on the next download or delete.
- Progress is one figure for the region, by bytes across the four files.
- A failed download leaves the region absent (or, for an update, on its old version: the new
  files are downloaded to a second folder and swapped in only when all four are complete).
- Delete unregisters the four keys, removes the folder, and the map goes back to the site.
- Downloads run only while the app is open. Leaving the screen does not stop one; closing
  the app does, and the region stays absent.

### What the hiker sees

- **Settings gains "Downloaded maps"**: one row per region with its name, size and state
  (Download 46 MB / Downloading 37% / On this phone, with Delete / Update available 46 MB).
  The Hex River satellite pack is listed under its region as a second row. A line at the top
  shows the total space used.
- **On the map**, the layers sheet shows the current region's row, where the satellite pack
  row is now.
- **No signal and the region is not downloaded:** a notice over the map, "No signal, and
  this region's map is not on this phone", with a button to Downloaded maps. Routes, lists
  and write-ups still work, since they are inside the app.
- **Mobile data (owner's decision, 2026-12-17).** On Wi-Fi a download starts at once. On
  mobile data the app asks first: "You are on mobile data. Download 46 MB?" with Download and
  Cancel. The connection type comes from `@capacitor/network`. When the phone cannot say
  which it is on, the app asks, as for mobile data. With no connection the button is
  disabled and says "No signal".

### Moving existing installs

The first build with this change no longer has maps inside it. A phone that updates has no
downloaded regions and draws from the site until its owner downloads some. Nothing else on
the phone (hikes, tracks, the satellite pack) is touched.

## My calls, for the owner to check

- Maps are streamed and downloaded from spoorsny.app, not from the GitHub releases: one
  address for both, and release files do not serve the app's ranged reads reliably.
- The list lives in Settings, with the current region's row repeated in the layers sheet.
- A region is all four files or nothing; the 3D terrain file is not optional.
- An update replaces the old copy only after the new one is complete.

## Left to the builder

- The exact component split, store shape and test names.
- How the no-signal notice detects its state (a failed tile read plus `navigator.onLine`,
  or the map's error event), provided it never shows while tiles are in fact loading.
- Wording of the rows, within the states above.

## Risks

- **Hosting.** GitHub Pages has a soft limit of 100 GB of traffic a month. Fine for testing
  and an early release; before a public launch the tiles should move to storage built for
  downloads. Not part of this work.
- **Memory.** A downloaded region is read whole into memory, as the built-in maps are
  today, so this is no worse than now.
