# R1 plan 6a: Android test app (design)

**Status:** awaiting approval. It refines plan 6 of `2026-11-18-platform-and-release1-design.md`
(§6 "Native content", §7.1).

## Intent

Put KaapSpoor on the builder's own Android phone, so that live position can be tried on a real trail
with no signal. Everything so far has been checked with simulated positions on a desktop.

Plan 6 is split, because only the first part is free and needs nobody else's service:

| Part | Contents | Waits on |
|---|---|---|
| **6a (this)** | Android app, bundled content, native location, no accounts | Nothing |
| **6b** | Hosted server, accounts in the app, secure token storage, Google sign-in, content refresh | A hosting choice and its cost |
| **6c** | iOS app, Apple sign-in | Apple Developer account ($99/yr), a cloud Mac |

## Goals

- Installed on an Android phone, the app opens in airplane mode and shows the route list, every route
  page, the Cape Town map with its tiles, and the drawn lines and profiles.
- Live position works there through Capacitor's geolocation plugin, behind plan 5's `PositionSource`.
- Hikes can be started, finished, logged and planned, as on the web.
- Updating to a newer test build keeps the hikes. They can also be exported off the phone.
- The website's own build and behaviour don't change for readers.

## Not in this plan

Accounts, sync, reports and reviews; background or screen-off GPS; push notifications; offline map
packs and tiles beyond Cape Town (plan 7); iOS; the Play Store. **Content refresh moves to 6b:** the
public site is behind `main` until launch, so refreshing from it would replace newer content with older.

## Failure even if it technically works

- The GPS runs while the app is in the background or no route page is open.
- An update or reinstall silently loses hikes.
- The app looks broken offline, or offers a sign-in that cannot succeed.

## Approaches

1. **A separate app build from the same code. Picked by the user.** A single-page shell loads the
   bundled JSON at run time. It costs a second build mode to test, and lets content arrive without a
   reinstall later.
2. **Wrap the website's built files.** Quickest, but every content fix needs a new install and 6b
   would redo it.
3. **Point the app at the live site.** No offline use. Rejected.

## Decided by the user

Android first, with no accounts and no costs (option A), and approach 1.

## Design (my calls, for correction)

**Identity.** App ID `za.kaapspoor.app`, name "KaapSpoor". It can't change after a store release.
Plain placeholder icon. Capacitor 8, minimum Android 7 (API 24), target API 36, as in the spike.

**Build.** `app/android/` is committed. A native mode of the same Vite build (`npm run build:native`,
output `app/build-native/`) turns prerendering and SSR off and emits an `index.html` fallback. Route
pages load `data/routes/<id>.json` through one universal load used by both builds; `entries` stays on
the server side for the website's prerender. `/draw` is in neither. The native build fails, loudly, if
tiles, fonts or route data are missing: they are gitignored, and an app without them looks fine until
it is offline.

**Tiles: measured first.** Capacitor's local server answers a byte-range request with a 206 but hands
over the file from its start (`WebViewLocalServer.java:371-397`). Android's WebView may do the skipping
itself. **Task 1 measures this on the emulator, before anything depends on it**, by comparing bytes
read at several offsets with the file on disk.
- *Correct:* keep range reads, with `pmtiles` files stored uncompressed in the APK.
- *Wrong:* a `pmtiles` `Source` that loads each file once into memory (8.7 MB in all). It is for
  bundled tiles only. Plan 7's packs get file storage, as the main spec says.

**Location.** A Capacitor `PositionSource`, installed at start-up in the app only.
- The plugin returns its watch id asynchronously. A stop that arrives first must still end the watch.
- Foreground only: a hidden app stops the watch, through the store plan 5 already has.
- **Approximate location.** Android lets the user grant only that (around 2 km), which would read
  "Waiting for a better GPS fix" for ever. It needs its own line: "KaapSpoor only has your approximate
  location. Allow precise location in your phone's settings to see where you are on the route."
- **Location switched off on the phone:** "Location is off on this phone. Turn it on in Settings."
- The permission-denied line says the phone's settings, not the browser's.
- The report form and the home map's locate button call the browser API directly. Reports are
  unavailable here, and 6b moves the form. The home map's button must work or be hidden.

**Data on the phone.**
- Every test build is signed with one fixed key, outside the repo, with its path read from a local
  file. Losing or changing it forces an uninstall, which deletes the hikes. The build says so if it is
  missing, and never falls back to another key.
- Settings → Export uses Android's share sheet, since a WebView ignores the browser download. Import
  keeps the file picker, checked on the device.
- Android's automatic cloud backup is off. Hikes are personal, and from 6b tokens live there too.

**App behaviour.** Back goes to the previous page, and at the first page sends the app to the
background, so a hike in progress is untouched. Nothing sits under the status or navigation bar.
Links to other sites open in the browser. With no server in the build, nothing invites signing in:
"Sign in to report what you see" is hidden, which also fixes a dead end on today's public site.

**Getting it on the phone.** `npm run android` builds the APK and installs it over USB if a phone is
connected; otherwise it prints the APK's path, to send across by hand.

## Checking it

- **Unit tests:** the position source (late id, denied, approximate, location off), the universal load,
  hidden sign-in, export, and the build's refusal to run without tiles.
- **Emulator:** airplane mode from first launch; home map, a route with a line and one without; live
  position from a replayed track along Lekkerwater; background stops the watch; back button; export,
  then update over the top and confirm the hikes remain.
- **Website:** both existing e2e suites pass unchanged.
- **The builder's phone:** a short walk, which only the user can do. It records how often fixes come,
  their accuracy, battery used over an hour, and readability in sun.

## Left to the builder

File layout, plugin versions, the icon's look, how the native mode is switched on.
