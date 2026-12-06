# Hex River navigation: checks and follow-ups

## Phone check, 2026-12-06 (Task 4)

Samsung SM-A376B, release build versionCode 353, installed over USB with `npm run android`.

| Check | Result |
|---|---|
| App opens on Cape Town, as before | Pass |
| Region switch to Hex River | Pass: style swapped, camera framed on the range, peaks and towns labelled |
| Vitest | 960 passed |
| e2e (both base paths) | 30 passed, 1 skipped, after the geolocate test became the locate-button test, plus a new Hex River switch test |
| Locate button, permission dialog, dot | Not yet: needs the user's tap on the phone |
| Airplane mode | Not yet |

Not on the website: the Hex River and terrain archives are built locally and exist only in the app.
