# R1 plan 6a (Android test app): follow-ups

## Emulator check, 2026-11-28

`Medium_Phone_API_36.1` (Android 16, Google Play services present), wiped before first launch, airplane
mode on from first launch. The debug APK was signed with the KaapSpoor key, and the WebView was driven over
its devtools socket.

| Check | Result |
|---|---|
| All 184 route files load from the bundle, offline | Pass, 184 of 184 |
| Home list | 133 routes, the in-region ones. That is `entriesInRegion`, the same as the website, not a gap |
| Home map: trail features rendered | Pass, 314 trail features at z8.6 |
| Lekkerwater (has a line): trails, line, profile | Pass. 26 trail and 4 `route-line` features. The profile reads "1.2 km, about 225 m of climb" |
| Suther Peak from Hout Bay (no line): trails, no profile | Pass, 8 trail and 44 contour features |
| Uncaught errors | None. The only console error is a 404 for `/favicon.ico` |
| Lekkerwater replayed with `adb emu geo fix`, one point a second | "On route" throughout. Distance done rose from 21 m to 1.1 km, and to go fell to 81 m |
| A 200 m sidestep, held 25 s | "Off route by 115 m", which is the measured distance to the line, because the line bends back towards the point. "On route" again within 10 s of returning |
| GPS while on: `dumpsys location` | One request on the `gps` provider, 10 s interval, attributed to `za.kaapspoor.app` |
| HOME with the watch on | GPS request `OFF`. It comes back on return |
| System Back off the route page with the watch on | GPS request `OFF` |
| Logged hike survives an update (`-PversionCodeOverride=9000`, `adb install -r`) | Pass, hike still listed |
| The same APK re-signed with a throwaway key | Refused: `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, installed app untouched |
| Release APK | `npm run android`, versionCode 347, no `application-debuggable` in `aapt2 dump badging`. **13.0 MB** (21.6 MB uncompressed, of which 9.0 MB is the three Cape Town tile files) |
| `npx vitest run`, `npm run check`, `npm run test:e2e` | 941 tests pass. Check is clean after one fix (below). e2e: 29 passed, 1 skipped, at both base paths |

Found and fixed here: `RouteReporting.svelte`'s `bind:this={root}` sat inside the `{#if}` that hides
sign-in without a server, so svelte-check warned that `root` wasn't `$state`. It was harmless, because only
a click handler reads it, but it is now `$state`.

## Notes from the check

- **The status changes at most every 10 s.** That is the plugin interval set in Task 4. A sidestep shorter
  than one interval never shows as "Off route", and a walker covers about 14 m between updates. The phone
  walk will show whether that feels slow.
- **`enableHighAccuracy: true` shows in `dumpsys` as a `BALANCED` request on the `gps` provider.** It was
  the GPS provider either way, and the fixes were 5 m. With Play services present, the request comes from
  the fused provider, which can behave differently on a real phone with poor sky view. The accuracy column
  of the walk below answers it.
- **The emulator now holds versionCode 9000.** Normal builds (347) are refused there as a downgrade until
  its data is wiped. That is the emulator only, as `android/README.md` warns.
- The e2e web server prints "failed to load config from vite.config.ts … threads.workerData". It does the
  same on `main`, so it predates this plan, and the build still succeeds.
- No `favicon.ico` exists for either build, so the app logs one 404 per launch. It is cosmetic.

## Not checked

- **A real phone.** No permission dialogs were seen. Permission was granted with `pm grant`, so the
  approximate-only and denied flows were covered only by Task 4's unit tests. The share sheet for export
  wasn't opened.
- **A screen lock** with the watch on. Only HOME and Back were checked.
- **A cold GPS start in the mountains.** The emulator's fixes arrive instantly.

## The phone walk (for the builder)

Install with `npm run android` over USB, put the phone in airplane mode, open a route with a line
(Lekkerwater, Pimple, Platteklip…) and tap **Show where I am**. Walk for about an hour.

| | |
|---|---|
| Date, route, phone model | |
| Time from tap to first "On route" | |
| How often the status changes while walking | |
| Accuracy (the ± figure, or how far the dot sits from the path you're on) | |
| Did "Off route by" appear when you left the line, and was the number about right? | |
| Battery at start / after one hour, with the screen on as you'd normally use it | |
| Readable in direct sun? (status line, distances, the dot on the map) | |
| Did the GPS icon go away when you locked the screen or left the app? | |
| Anything confusing, slow or wrong | |
