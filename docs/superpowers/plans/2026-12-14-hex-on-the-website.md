# The Hex on the Website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish the current app, with both areas and without recording or personal hike data, as the website.

**Architecture:**
- Personal files leave git, both now and in the unpushed history.
- Recording controls render only in the native build.
- The deploy workflow fetches every region's v2 archives.
- `main` fast-forwards to the cleaned branch and is pushed.

**Tech Stack:** SvelteKit/Svelte 5, Vitest, Playwright, GitHub Actions, git filter-branch.

**Spec:** `docs/superpowers/specs/2026-12-14-hex-on-the-website-design.md`

## Global Constraints
- These paths are never in a pushed commit:
  - `data/trip-hex-river.geojson`
  - `data/trips/`
  - `tools/network/hex-river-trip.json`
- They stay on disk locally and are git-ignored.
- The record and "Mark this spot" buttons are absent when `NATIVE` is false; everything else is unchanged.
- No Co-Authored-By trailer in commits (user rule).

## Review Focus
- **A region with no trip file** (the website's Hex): there are no trip lines and no errors. The transform already writes an empty FeatureCollection; CI is the proof.
- **The CI checkout has none of the personal files:** e2e must pass with them absent. Run e2e locally with them moved away.
- **A truncated download** of any of the 8 archives fails the deploy; every archive has a floor.
- **The rewritten history:** `git log --all` on the pushed refs finds none of the paths.
- **The server workflow on push:** `./mvnw -B verify` passes locally before pushing.

---

### Task 1: Personal files out of git

**Files:** `.gitignore`, plus an index removal of the three paths.

- [ ] Add the three paths to `.gitignore`. Run `git rm --cached` on them, then check the files are still on disk.
- [ ] Move them aside temporarily. Run `node scripts/transform` (or whatever builds `static/data`) and the e2e suites. Expected: they pass, and `static/data/trip-hex-river.geojson` has 0 features. Put the files back.
- [ ] Commit "chore: the personal trip and GPX files stay on this computer, out of git".

### Task 2: No recording on the web

**Files:** `app/src/lib/components/MapView.svelte` (the `locate-slot`), plus a test in `app/e2e/map.spec.ts`.

- [ ] Write an e2e test: "the website has no record or mark buttons, and keeps locate". Expected: `Mark this spot` count 0, the track button count 0, `Locate` visible.
- [ ] Run it. Expected: FAIL.
- [ ] Wrap the mark button and `<TrackButton>` in `{#if NATIVE}`.
- [ ] Run the test, plus any existing e2e that used those buttons, and update them to match. Expected: PASS.
- [ ] Commit.

### Task 3: Deploy both areas

**Files:** `.github/workflows/deploy.yml`

- [ ] Download `*.pmtiles` from `tiles-cape-town-v2` and `tiles-hex-river-v2`, and fonts from one of them.
- [ ] Set floors at about 60% of each current size, for all 8 archives.
- [ ] Locally: run `npm test`, `npm run check`, the `gen:api` diff, `npm run test:e2e` (both configs) and `BASE_PATH=/KaapSpoor npm run build` with check-size. Expected: all pass, and the size stays well under 1 GB.
- [ ] Locally: `cd server && ./mvnw -B verify`. Expected: BUILD SUCCESS.
- [ ] Commit.

### Task 4: Clean the history and publish

- [ ] Make backup ref `backup/hex-river-before-clean`. Run filter-branch with an `--index-filter` that removes the three paths over `origin/main..hex-river`.
- [ ] Verify that `git log origin/main..hex-river -- <paths>` is empty and that the tree of the tip is unchanged apart from those paths.
- [ ] Fast-forward `main` to `hex-river` and push `main`.
- [ ] Watch the Deploy and Server runs. Expected: both green, and the live site offers both areas.
