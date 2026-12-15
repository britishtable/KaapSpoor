import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { missingAssets, nativeEnv } from './native-assets.mjs';

let dir: string;

function put(rel: string, bytes = 1) {
  const p = join(dir, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, Buffer.alloc(bytes));
}

// Just over each floor in deploy.yml, and 101 glyph files.
function complete() {
  put('tiles/trails-cape-town.pmtiles', 4041843);
  put('tiles/contours-cape-town.pmtiles', 780114);
  put('tiles/hillshade-cape-town.pmtiles', 1468007);
  put('tiles/terrain-cape-town.pmtiles', 500001);
  put('tiles/trails-hex-river.pmtiles', 2000001);
  put('tiles/contours-hex-river.pmtiles', 5000001);
  put('tiles/hillshade-hex-river.pmtiles', 5000001);
  put('tiles/terrain-hex-river.pmtiles', 5000001);
  put('tiles/trails-cape-winelands.pmtiles', 7000001);
  put('tiles/contours-cape-winelands.pmtiles', 5000001);
  put('tiles/hillshade-cape-winelands.pmtiles', 6000001);
  put('tiles/terrain-cape-winelands.pmtiles', 3000001);
  put('tiles/trails-cederberg.pmtiles', 1500001);
  put('tiles/contours-cederberg.pmtiles', 5000001);
  put('tiles/hillshade-cederberg.pmtiles', 5000001);
  put('tiles/terrain-cederberg.pmtiles', 3000001);
  for (let i = 0; i < 101; i++) put(`fonts/Open Sans Regular/${i}.pbf`);
  put('data/routes-index.json');
  put('data/route-lines.geojson');
  put('data/network-hex-river.geojson');
  put('data/routes/a.json');
  put('maplibre/maplibre-gl-worker.mjs');
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ks-native-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('missingAssets', () => {
  it('is empty for a complete folder', () => {
    complete();
    expect(missingAssets(dir)).toEqual([]);
  });

  it.each([
    ['tiles/trails-cape-town.pmtiles', 'trails-cape-town.pmtiles'],
    ['tiles/contours-cape-town.pmtiles', 'contours-cape-town.pmtiles'],
    ['tiles/hillshade-cape-town.pmtiles', 'hillshade-cape-town.pmtiles'],
    ['tiles/terrain-cape-town.pmtiles', 'terrain-cape-town.pmtiles'],
    ['tiles/trails-hex-river.pmtiles', 'trails-hex-river.pmtiles'],
    ['tiles/contours-hex-river.pmtiles', 'contours-hex-river.pmtiles'],
    ['tiles/hillshade-hex-river.pmtiles', 'hillshade-hex-river.pmtiles'],
    ['tiles/terrain-hex-river.pmtiles', 'terrain-hex-river.pmtiles'],
    ['data/routes-index.json', 'routes-index.json'],
    ['data/route-lines.geojson', 'route-lines.geojson'],
    ['data/network-hex-river.geojson', 'network-hex-river.geojson'],
    ['data/routes/a.json', 'data/routes'],
    ['maplibre/maplibre-gl-worker.mjs', 'maplibre-gl-worker.mjs']
  ])('names %s when it is absent', (rel, name) => {
    complete();
    rmSync(join(dir, rel));
    const missing = missingAssets(dir);
    expect(missing).toHaveLength(1);
    expect(missing[0]).toContain(name);
  });

  it('names the fonts when there are too few', () => {
    complete();
    rmSync(join(dir, 'fonts'), { recursive: true });
    put('fonts/Open Sans Regular/0.pbf');
    const missing = missingAssets(dir);
    expect(missing).toHaveLength(1);
    expect(missing[0]).toContain('fonts');
  });

  it('names a truncated tile file', () => {
    complete();
    put('tiles/trails-cape-town.pmtiles', 100);
    const missing = missingAssets(dir);
    expect(missing).toHaveLength(1);
    expect(missing[0]).toContain('trails-cape-town.pmtiles');
  });
});

describe('nativeEnv', () => {
  it('forces the server and base path empty and sets the flag', () => {
    expect(
      nativeEnv({ VITE_API_BASE_URL: 'http://localhost:8080', BASE_PATH: '/KaapSpoor', PATH: 'x' })
    ).toEqual({ VITE_API_BASE_URL: '', BASE_PATH: '', VITE_KS_NATIVE: '1', PATH: 'x' });
  });
});
