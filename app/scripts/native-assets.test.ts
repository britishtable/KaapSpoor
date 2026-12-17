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

// 101 glyph files, the content the app carries, and the list of maps it can download.
function complete() {
  for (let i = 0; i < 101; i++) put(`fonts/Open Sans Regular/${i}.pbf`);
  put('data/tile-regions.json');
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
  it('asks for no map files: the app reads them from the site or from downloaded regions', () => {
    complete();
    expect(missingAssets(dir).filter((m) => m.includes('.pmtiles'))).toEqual([]);
  });

  it('is empty for a complete folder', () => {
    complete();
    expect(missingAssets(dir)).toEqual([]);
  });

  it.each([
    ['data/tile-regions.json', 'tile-regions.json'],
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

});

describe('nativeEnv', () => {
  it('forces the server and base path empty and sets the flag', () => {
    expect(
      nativeEnv({ VITE_API_BASE_URL: 'http://localhost:8080', BASE_PATH: '/KaapSpoor', PATH: 'x' })
    ).toEqual({ VITE_API_BASE_URL: '', BASE_PATH: '', VITE_KS_NATIVE: '1', PATH: 'x' });
  });
});
