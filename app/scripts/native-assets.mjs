// What the native build needs on disk before it starts. Tiles, fonts and route
// data are gitignored, so a missing one would not fail the build: the app would
// install fine and show a blank map the first time it is offline.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Size floors from .github/workflows/deploy.yml: presence is not validity, a
// truncated download still exists.
const tiles = [
  ['trails-cape-town.pmtiles', 4041842],
  ['contours-cape-town.pmtiles', 780113],
  ['hillshade-cape-town.pmtiles', 1468006],
  // Built locally by tools/tiles for the app only; floors are about half the
  // first build's sizes, enough to catch an absent or truncated file.
  ['terrain-cape-town.pmtiles', 500000],
  ['trails-hex-river.pmtiles', 2000000],
  ['contours-hex-river.pmtiles', 5000000],
  ['hillshade-hex-river.pmtiles', 5000000],
  ['terrain-hex-river.pmtiles', 5000000],
  ['trails-cape-winelands.pmtiles', 7000000],
  ['contours-cape-winelands.pmtiles', 5000000],
  ['hillshade-cape-winelands.pmtiles', 6000000],
  ['terrain-cape-winelands.pmtiles', 3000000],
  ['trails-cederberg.pmtiles', 1500000],
  ['contours-cederberg.pmtiles', 5000000],
  ['hillshade-cederberg.pmtiles', 5000000],
  ['terrain-cederberg.pmtiles', 3000000]
];
const MIN_FONT_GLYPHS = 100;

function sizeOf(path) {
  return existsSync(path) ? statSync(path).size : -1;
}

function countFiles(dir, ext) {
  if (!existsSync(dir)) return 0;
  return readdirSync(dir, { withFileTypes: true }).reduce(
    (n, e) =>
      n + (e.isDirectory() ? countFiles(join(dir, e.name), ext) : e.name.endsWith(ext) ? 1 : 0),
    0
  );
}

/** @param {string} staticDir @returns {string[]} the human names of what is absent or too small */
export function missingAssets(staticDir) {
  const missing = [];
  for (const [name, floor] of tiles) {
    if (sizeOf(join(staticDir, 'tiles', name)) <= floor) {
      missing.push(`tiles/${name} (absent or under ${floor} bytes)`);
    }
  }
  if (countFiles(join(staticDir, 'fonts'), '.pbf') <= MIN_FONT_GLYPHS) {
    missing.push(`fonts (${MIN_FONT_GLYPHS} or fewer .pbf glyph files)`);
  }
  for (const f of ['data/routes-index.json', 'data/route-lines.geojson', 'data/network-hex-river.geojson', 'maplibre/maplibre-gl-worker.mjs']) {
    if (sizeOf(join(staticDir, f)) < 0) missing.push(f);
  }
  if (countFiles(join(staticDir, 'data', 'routes'), '.json') < 1) {
    missing.push('data/routes/*.json (no route files)');
  }
  return missing;
}

/**
 * The environment for the native `vite build`. A process variable beats
 * .env.local in Vite even when it is empty, so a developer's local server
 * address cannot reach the app.
 * @param {Record<string, string | undefined>} env
 * @returns {Record<string, string | undefined>}
 */
export function nativeEnv(env) {
  return { ...env, VITE_API_BASE_URL: '', BASE_PATH: '', VITE_KS_NATIVE: '1' };
}
