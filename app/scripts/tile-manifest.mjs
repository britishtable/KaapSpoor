// Writes static/data/tile-regions.json: each region's four map files, their sizes and a
// version that changes whenever any of them does. The app carries a copy (so sizes show with
// no signal) and the site publishes one (so the app can tell when a downloaded region is old).
//
//   npm run tiles:manifest
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** The same four, in the same order, as TILE_ARCHIVES in src/lib/map/style.ts. */
export const TILE_NAMES = ['trails', 'contours', 'hillshade', 'terrain'];

function sha256(path) {
  return new Promise((done, fail) => {
    const hash = createHash('sha256');
    createReadStream(path)
      .on('data', (chunk) => hash.update(chunk))
      .on('error', fail)
      .on('end', () => done(hash.digest('hex')));
  });
}

/**
 * @typedef {{ name: string, bytes: number, sha256: string }} ManifestFile
 * @typedef {{ id: string, bytes: number, version: string, files: ManifestFile[] }} ManifestRegion
 */

/**
 * @param {string} tilesDir where the .pmtiles files are
 * @param {string[]} regionIds
 * @returns {Promise<{ regions: ManifestRegion[] }>}
 */
export async function buildManifest(tilesDir, regionIds) {
  /** @type {ManifestRegion[]} */
  const regions = [];
  for (const id of regionIds) {
    const paths = TILE_NAMES.map((name) => join(tilesDir, `${name}-${id}.pmtiles`));
    const absent = paths.filter((p) => !existsSync(p));
    if (absent.length > 0) {
      console.warn(`tile manifest: ${id} left out, missing ${absent.map((p) => p.split(/[\\/]/).pop()).join(', ')}`);
      continue;
    }
    /** @type {ManifestFile[]} */
    const files = [];
    for (let i = 0; i < paths.length; i++) {
      files.push({ name: TILE_NAMES[i], bytes: statSync(paths[i]).size, sha256: await sha256(paths[i]) });
    }
    regions.push({
      id,
      bytes: files.reduce((n, f) => n + f.bytes, 0),
      version: createHash('sha256').update(files.map((f) => f.sha256).join('')).digest('hex').slice(0, 16),
      files
    });
  }
  return { regions };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const ids = JSON.parse(readFileSync(resolve(app, '../tools/tiles/regions.json'), 'utf-8')).regions.map((r) => r.id);
  const manifest = await buildManifest(resolve(app, 'static/tiles'), ids);
  const out = resolve(app, 'static/data/tile-regions.json');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(manifest, null, 1) + '\n');
  console.log(`tile manifest: ${manifest.regions.map((r) => `${r.id} ${(r.bytes / 1e6).toFixed(1)} MB`).join(', ') || 'no regions'}`);
}
