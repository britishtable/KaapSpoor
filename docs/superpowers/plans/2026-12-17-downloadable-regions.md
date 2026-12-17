# Downloadable Regions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Android app ships without maps, draws them from spoorsny.app, and keeps on the phone the regions a hiker downloads.

**Architecture:** In the app, the style names each tile archive by its public address; pmtiles reads it from the site by ranges unless a downloaded copy is registered under the same key. A build-time manifest gives each region's files, sizes and version. A region-packs store (modelled on the satellite `packs.ts`) downloads, verifies, updates and deletes regions through an injected filesystem.

**Tech Stack:** SvelteKit, Svelte 5 runes, TypeScript, MapLibre, pmtiles, Capacitor 8 (`@capacitor/filesystem`, new `@capacitor/network`), vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-17-downloadable-regions-design.md`

## Global Constraints

- All commands run from `app/`. Tests: `npx vitest run`, `npm run check`, `npx playwright test --workers=2`.
- The website's behaviour and addresses do not change: every new branch is behind `NATIVE` (`$lib/native/flag`) or `packsAvailable`-style injection.
- Public tile address: `https://spoorsny.app/tiles/<name>-<region>.pmtiles`; manifest: `https://spoorsny.app/data/tile-regions.json`.
- A region's files are exactly `TILE_ARCHIVES` = `trails`, `contours`, `hillshade`, `terrain`.
- On-phone layout: `packs/map-<region>/<name>.pmtiles` and `packs/map-<region>/pack.json` in `Directory.Data`. The satellite pack's path (`packs/satellite-<region>.pmtiles`) and behaviour stay as they are.
- Nothing downloads without the hiker's tap. No region is bundled.
- Storage keys, IndexedDB names and the signing setup keep their `kaapspoor` names.
- Never rebuild a tile or network file. Never commit `app/static/tiles/`.
- Commit messages: plain sentences in the repo's style, no Claude or AI attribution, no co-author trailer.
- Do not push, merge to main, or install on the phone: the owner approves those.

## Review Focus

- A download that dies part-way (signal lost, app closed) must leave the region absent, never "ready" (Task 3 tests).
- A failed update must leave the old version registered and readable (Task 3).
- A phone with no signal and no download must show the notice, and must not show it while tiles are loading from the site (Task 6).
- A manifest fetched from the site that is malformed or lists an unknown region must be ignored, falling back to the bundled copy (Task 1).
- The connection type being `unknown` must ask before downloading, as for mobile data (Task 5).

---

### Task 1: The region manifest

**Files:**
- Create: `app/scripts/tile-manifest.mjs`, `app/scripts/tile-manifest.test.ts`
- Create: `app/src/lib/map/tile-manifest.ts`, `app/src/lib/map/tile-manifest.test.ts`
- Modify: `app/package.json` (script `tiles:manifest`; `build` and `dev` run it after `build:data`), `app/scripts/build-native.mjs` (run it after `build:data`)

**Interfaces:**
- Produces (script): `buildManifest(tilesDir: string, regionIds: string[]): TileManifest`, and a CLI that writes `static/data/tile-regions.json`. Region ids come from `tools/tiles/regions.json`. A region missing any of its four files is left out, with a warning on stderr.
- Produces (app):
  ```ts
  export interface TileFile { name: 'trails'|'contours'|'hillshade'|'terrain'; bytes: number; sha256: string }
  export interface TileRegion { id: string; bytes: number; version: string; files: TileFile[] }
  export interface TileManifest { regions: TileRegion[] }
  export function parseManifest(value: unknown): TileManifest | null; // null unless well formed
  export const TILE_HOST = 'https://spoorsny.app';
  export const tileFileUrl = (name: string, regionId: string) => `${TILE_HOST}/tiles/${name}-${regionId}.pmtiles`;
  ```
  `version` is the sha256 of the four file hashes joined in `TILE_ARCHIVES` order, first 16 hex characters. `bytes` is the sum of the files.

- [ ] **Step 1: Write failing tests.** Script: a temp dir with four small files for `a` and three for `b` gives one region `a` whose `bytes` is the sum, whose `version` changes when one file's content changes, and no `b`. App: `parseManifest` returns null for `null`, `{}`, a region with three files, a file with a negative size, a region id not in `REGIONS`; returns the value for a well-formed manifest.
- [ ] **Step 2: Run** `npx vitest run scripts/tile-manifest.test.ts src/lib/map/tile-manifest.test.ts` — expect FAIL (modules missing).
- [ ] **Step 3: Implement** both modules and wire the npm scripts. Hash with `node:crypto` streaming, not by reading files whole.
- [ ] **Step 4: Run** the same tests — PASS. Run `npm run tiles:manifest` and check `static/data/tile-regions.json` lists four regions with bytes 10718452, 29426618, 45738611, 56901465.
- [ ] **Step 5: Commit.**

### Task 2: The app reads maps from the site unless a copy is registered

**Files:**
- Modify: `app/src/lib/map/style.ts` (`tileArchiveUrl`), `app/src/lib/map/style.test.ts`
- Modify: `app/src/lib/map/tiles.ts`, its test file
- Modify: `app/src/lib/components/MapView.svelte` only if it calls `releaseRegion`

**Interfaces:**
- Consumes: `tileFileUrl`, `TILE_HOST` (Task 1), `NATIVE`.
- Produces: `tileArchiveUrl(name, base, region)` returns `tileFileUrl(name, region.id)` when `NATIVE`, else today's `${base}/tiles/...`. `createTileProtocol()` no longer pre-registers bundled archives; it still adds every `extra` source. `allTileArchiveUrls` and `nativeSources` are removed. `releaseRegion(regionId)` evicts the `extra` sources whose key is one of that region's four addresses.

- [ ] **Step 1: Write failing tests.** With `NATIVE` mocked true, `tileArchiveUrl('trails','', hex)` is `https://spoorsny.app/tiles/trails-hex-river.pmtiles` and the style's `trails` source url is `pmtiles://` + that. With `NATIVE` false, the existing expectations hold unchanged. `createTileProtocol()` with nothing registered adds no source; after `registerArchive(key, url)` a new protocol and a live one both have it; `releaseRegion` evicts only that region's sources.
- [ ] **Step 2: Run** `npx vitest run src/lib/map/style.test.ts src/lib/map/tiles.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the two files, then `npx vitest run` and `npm run check` — PASS, 0 errors.
- [ ] **Step 5: Commit.**

### Task 3: The region-packs store

**Files:**
- Create: `app/src/lib/map/region-packs.ts`, `app/src/lib/map/region-packs.test.ts`
- Modify: `app/src/lib/map/packs.ts` (export the `PackFs` additions below; satellite behaviour unchanged)

**Interfaces:**
- Consumes: `TileManifest`, `TileRegion`, `tileFileUrl` (Task 1); `registerArchive`, `unregisterArchive` (tiles.ts).
- `PackFs` gains: `readText(path): Promise<string | null>`, `writeText(path, text): Promise<void>`, `removeDir(path): Promise<void>` (no error if absent), `moveDir(from, to): Promise<void>`.
- Produces:
  ```ts
  export type RegionPackStatus = 'unknown'|'absent'|'downloading'|'ready'|'error';
  export interface RegionPackState { status: RegionPackStatus; progress: number; version?: string; updateTo?: string; error?: string }
  export const regionPacks: Readable<Record<string, RegionPackState>>;
  export function configureRegionPacks(fs: PackFs, bundled: TileManifest): void;
  export const regionPacksAvailable: () => boolean;
  export function manifest(): TileManifest;                       // site copy once fetched, else bundled
  export function useSiteManifest(value: unknown): void;          // parseManifest; ignored when null; sets updateTo
  export async function checkRegionPack(regionId: string): Promise<void>;   // registers when ready; never downloads
  export async function downloadRegionPack(regionId: string): Promise<void>; // first download or update
  export async function deleteRegionPack(regionId: string): Promise<void>;
  export const usedBytes: Readable<number>;                       // sum of ready regions' bytes
  ```
- Behaviour pinned by the spec: a region is ready only when `pack.json` (`{ "version": "..." }`) and all four files exist. Download goes to `packs/map-<region>.new/`, files in `TILE_ARCHIVES` order, each checked against the manifest's `bytes`; `pack.json` is written last; then the old folder is removed, the new one moved into place, and the four keys registered. Any failure removes `.new`, and the state returns to what it was (`absent`, or `ready` with its old version) with `error` set. Progress is bytes done across the four files divided by the region's bytes. A second `downloadRegionPack` for a region already downloading does nothing.

- [ ] **Step 1: Write failing tests** with an in-memory `PackFs` fake: check with nothing → `absent`; check with four files but no `pack.json` → `absent` and nothing registered; download → `ready`, four `registerArchive` calls with the public keys, progress reaches 1; download failing on the third file → `absent`, `.new` gone, `error` set; a file shorter than its manifest size → the same; update failing → still `ready` on the old version, old files intact; update succeeding → new version, `updateTo` cleared; delete → `absent`, four `unregisterArchive` calls, folder gone; `useSiteManifest` with a different version sets `updateTo`, with rubbish changes nothing; `usedBytes` sums ready regions.
- [ ] **Step 2: Run** `npx vitest run src/lib/map/region-packs.test.ts` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** it, then `npx vitest run` — PASS.
- [ ] **Step 5: Commit.**

### Task 4: Phone filesystem, connection type, start-up

**Files:**
- Modify: `app/src/lib/native/pack-fs.ts`, `app/src/lib/native/pack-fs.test.ts`
- Create: `app/src/lib/native/connection.ts`, `app/src/lib/native/connection.test.ts`
- Modify: `app/src/lib/native/start.ts`, `app/src/lib/native/start.test.ts`
- Modify: `app/package.json` (`@capacitor/network`, matching the installed Capacitor major), then `npx cap sync android`

**Interfaces:**
- Produces: `nativePackFs` implements the four new `PackFs` methods with `Filesystem.readFile`/`writeFile` (UTF-8), `rmdir({ recursive: true })`, `rename`. `connection(): Promise<'wifi'|'cellular'|'none'|'unknown'>` from `Network.getStatus()`. `startNative()` additionally calls `configureRegionPacks(nativePackFs, bundled)` where `bundled` is the parsed `${base}/data/tile-regions.json`, runs `checkRegionPack` for every region, then (not awaited, failures ignored) fetches the site manifest and passes it to `useSiteManifest`.

- [ ] **Step 1: Write failing tests** with the Capacitor modules mocked as the existing tests do: `removeDir` on a missing folder resolves; `readText` on a missing file is null; `connection()` maps `wifi`, `cellular`, `none` and anything else to `unknown`; `startNative` configures region packs and checks all four regions, and a failed site fetch does not reject.
- [ ] **Step 2: Run** `npx vitest run src/lib/native` — FAIL.
- [ ] **Step 3: Implement**, install the plugin, sync.
- [ ] **Step 4: Run** `npx vitest run src/lib/native` and `npm run check` — PASS.
- [ ] **Step 5: Commit** (include the changed Android Gradle/plugin files that `cap sync` writes for the new plugin only; leave `capacitor.build.gradle` and `capacitor.settings.gradle` changes that predate this work out unless sync rewrote them for this plugin, and say so in the report).

### Task 5: Downloaded maps in Settings and the layers sheet

**Files:**
- Create: `app/src/lib/components/RegionPackRow.svelte`, `RegionPackRow.test.ts`
- Create: `app/src/lib/components/DownloadedMaps.svelte`, `DownloadedMaps.test.ts`
- Modify: `app/src/routes/settings/+page.svelte`, `app/src/routes/settings/settings.test.ts`
- Modify: `app/src/lib/components/LayersSheet.svelte`, `LayersSheet.test.ts`

**Interfaces:**
- Consumes: Task 3's store and functions; `connection()` (Task 4), injected as a prop `connection?: () => Promise<...>` defaulting to the native one so tests need no Capacitor; `REGIONS` for names; `packs`, `PACKS`, `downloadPack`, `deletePack` for the satellite row.
- Produces: `<RegionPackRow regionId />` showing, by state: `Download (46 MB)`; `Downloading… 37%`; `On this phone · 46 MB` with `Delete`; `Update available (46 MB)` with the old copy still marked on this phone; `Download failed: <error>` with `Try again`. Sizes via the existing `mb()` helper's rule. On tap: `wifi` starts at once; `cellular` or `unknown` shows "You are on mobile data. Download 46 MB?" with `Download` and `Cancel`; `none` disables the button, labelled `No signal`. `<DownloadedMaps />` renders a heading "Downloaded maps", a line "Using 57 MB on this phone" from `usedBytes`, one `RegionPackRow` per manifest region, and under a region that has a satellite pack, that pack's row with today's wording. Both render nothing when `regionPacksAvailable()` is false, so the website shows neither.
- Settings shows `<DownloadedMaps />` as its first section. `LayersSheet` shows the current region's `RegionPackRow` under the "Map" radio.

- [ ] **Step 1: Write failing component tests** for each state's text, the three connection branches (start at once / ask then start on Download / ask then nothing on Cancel / disabled on none), Delete calling `deleteRegionPack`, the total line, and that nothing renders when packs are unavailable.
- [ ] **Step 2: Run** `npx vitest run src/lib/components/RegionPackRow.test.ts src/lib/components/DownloadedMaps.test.ts src/lib/components/LayersSheet.test.ts src/routes/settings` — FAIL.
- [ ] **Step 3: Implement**, using the settings page's and layers sheet's existing classes; controls at least 44 px tall.
- [ ] **Step 4: Run** the same, then `npx vitest run` and `npm run check` — PASS.
- [ ] **Step 5: Commit.**

### Task 6: The no-signal notice on the map

**Files:**
- Create: `app/src/lib/map/map-availability.ts`, `map-availability.test.ts`
- Create: `app/src/lib/components/MapUnavailable.svelte`, `MapUnavailable.test.ts`
- Modify: `app/src/lib/components/MapView.svelte`, `MapView.test.ts`

**Interfaces:**
- Produces: `mapUnavailable(input: { native: boolean; packStatus: RegionPackStatus | undefined; online: boolean; tileErrors: number; tilesLoaded: number }): boolean` — true only when `native`, the status is not `ready`, and either `online` is false or (`tileErrors` ≥ 3 and `tilesLoaded` is 0). `<MapUnavailable regionName />` shows "No signal, and the <region> map is not on this phone." with a link "Downloaded maps" to `${base}/settings`. `MapView` counts the map's `error` events whose source is one of the region's four tile sources and its `sourcedata` tile loads, resets both when the region changes or the browser fires `online`, and shows the notice from `mapUnavailable`.

- [ ] **Step 1: Write failing tests**: the truth table (website never; ready never; offline and absent yes; online with 3 errors and 0 loads yes; online with errors but 1 load no; online with 2 errors no), the component's text and link, and a `MapView` test that the notice is absent by default.
- [ ] **Step 2: Run** the three test files — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** them, then `npx vitest run` and `npm run check` — PASS.
- [ ] **Step 5: Commit.**

### Task 7: The app build carries no maps

**Files:**
- Modify: `app/scripts/native-assets.mjs`, `app/scripts/native-assets.test.ts`
- Modify: `app/scripts/build-native.mjs`
- Modify: `app/native-build.test.ts`
- Modify: `app/android/README.md`, `README.md` (one paragraph each on downloaded maps)

**Interfaces:**
- Produces: `missingAssets` no longer requires any `.pmtiles`; it requires `data/tile-regions.json`. `build-native.mjs`, after `vite build`, deletes `build-native/tiles`. `native-build.test.ts` asserts `build-native` holds `data/tile-regions.json` and no file ending `.pmtiles` anywhere, replacing the three tile-presence lines.

- [ ] **Step 1: Change the tests first** as above — run `npx vitest run scripts/native-assets.test.ts native-build.test.ts`; the asset test FAILS (the build test is guarded on `build-native` existing).
- [ ] **Step 2: Implement**, then `npm run build:native`.
- [ ] **Step 3: Run** the two tests — PASS; report the size of `build-native` (expected about 11 MB).
- [ ] **Step 4: Full check:** `npx vitest run`, `npm run check`, `npm run build`, `npx playwright test --workers=2`. Known local flakes are listed in the repo's memory notes; rerun a failing one alone before calling it a failure.
- [ ] **Step 5: Commit.** Do not run `npm run android`: installing on the phone is the owner's call, and the report should say the build is ready for it.
