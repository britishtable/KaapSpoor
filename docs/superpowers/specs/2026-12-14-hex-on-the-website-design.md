# The Hex on the website

## Intent
The website and the phone are one app. Areas exist only so a hiker never downloads a whole province of empty land, so the Hex River is simply a second area, with the same capabilities as Cape Town. The website is the app without recording, because nobody carries a computer on a hike. (User, 2026-12-14.)

## Goals
- The website offers both areas, Cape Town and the Hex River, with the current map: Layers and its legend, landmark icons, categories and sourced descriptions, Show details, 3D terrain, online satellite, the network's solid and dashed lines, Navigate here and the facing cone, the forecast, and the emergency sheet with its ways out.
- The user's personal hike data is not published, either in the files or in git history:
  - `data/trip-hex-river.geojson`, the day-by-day trip;
  - `tools/network/hex-river-trip.json`, the plan it is built from;
  - `data/trips/*.gpx`, the group's GPX and the recorded Mostertshoek track.

## Non-goals
- Launching Release 1. Accounts, reviews, reports and sync stay hidden because the website build has no server (`apiBaseUrl()` returns null). This keeps the "no public launch until all six releases" decision.
- Removing the trip *feature*. The code stays, and a region without a trip file draws no trip. Multi-day hikes come later.

## Anti-goals
- Personal data reachable on GitHub, including in an old commit.
- A website that differs from the phone in anything other than recording.

## Approaches
The user picked B on 2026-12-14.
- **A, the Hex on the old website:** add the area switch, the tiles and the network to what `origin/main` runs today. It is the smallest change, but it would mean maintaining two apps.
- **B, one app:** publish the current app, with its Release 1 code, from `main`. Server features hide themselves, and recording hides on the web. **Chosen.** The user approved pushing the Release 1 code, server included, to GitHub.

## Decided
- **Personal files leave git but stay on the user's computer.** They are git-ignored, so local network rebuilds, which read `data/trips/mostertshoek.gpx`, and the phone's trip layer keep working.
- **Git history:** the unpushed commits are rewritten without those paths before anything is pushed. A backup ref keeps the old history locally.
- **The network's "track" line stays.** It is a route shape built from the recorded track, with no times, so it is the same kind of thing as the dashed lines.
- **Recording on the web:** the record and "Mark this spot" buttons show only in the native app (`NATIVE`).
- **Deploy:** the workflow takes each region's archives from `tiles-<region>-v2` and checks a size floor for every archive.

## Left to the builder
- The size floors' exact values. About 60% of each current file, as before.
- Test wording.
