/**
 * The names on the map, as a list the search can read: peaks, kloofs, ridges, streams, crags
 * and the landmarks a walker looks for. They live inside the map tiles, where nothing can
 * search them; this reads each region's tiles and writes data/map-names-<region>.json.
 *
 *   npm run names          (after a tile rebuild; the output is committed)
 *
 * Roads, paths and towns are left out: routes are searched as routes, and this is not a
 * street finder. Cafes, trig beacons and information boards are left out for the same reason.
 */
import { open, writeFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface RawName {
  layer: string;
  props: Record<string, unknown>;
  type: 'Point' | 'LineString';
  /** [lon, lat]; one for a point. */
  coords: number[][];
}
export interface MapName { name: string; kind: string; lon: number; lat: number; ele?: number }
type Bbox = { west: number; south: number; east: number; north: number };

/** Landmark kinds the search has no use for. */
const NOT_SEARCHED = new Set(['food', 'beacon', 'info', 'toilets', 'gate']);
/** A stream the map names as the kloof it runs down. */
const KLOOF_NAME = /(kloof|ravine|gorge|gully)$/i;

function kindOf(raw: RawName): string | null {
  const p = raw.props;
  switch (raw.layer) {
    case 'peaks': return 'peak';
    case 'cliffs': return 'cliff';
    case 'terrain_names': return p.natural === 'ridge' || p.natural === 'arete' ? 'ridge' : 'kloof';
    case 'waterways': return KLOOF_NAME.test(String(p.name).trim()) ? 'kloof' : p.waterway === 'river' ? 'river' : 'stream';
    case 'pois': return typeof p.kind === 'string' && !NOT_SEARCHED.has(p.kind) ? p.kind : null;
    default: return null;
  }
}

const metres = (a: number[], b: number[]) => {
  const x = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * (Math.PI / 180));
  return Math.hypot(x, b[1] - a[1]) * 111_320;
};
/** Two points this close under one name are one place the tiles hold twice. */
const SAME_POINT_M = 300;
/** Pieces of one line this close are one line: tiles cut a kloof wherever they meet. */
const SAME_LINE_M = 1500;
const round = (n: number) => Math.round(n * 1e5) / 1e5;

/** One entry for each named place, however many tiles and pieces the map holds it in. */
export function collectNames(raw: RawName[], bbox: Bbox): MapName[] {
  type Item = { name: string; kind: string; point: boolean; coords: number[][]; ele: number | null };
  const groups = new Map<string, Item[]>();
  for (const r of raw) {
    const name = typeof r.props.name === 'string' ? r.props.name.trim() : '';
    const kind = name ? kindOf(r) : null;
    if (!kind || !r.coords.length) continue;
    const ele = Number(r.props.ele);
    const key = `${kind}|${name.toLowerCase()}`;
    const item = { name, kind, point: r.type === 'Point', coords: r.coords, ele: Number.isFinite(ele) && ele > 0 ? ele : null };
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }

  const out: MapName[] = [];
  for (const items of groups.values()) {
    // Single-link: a piece joins a place when it is near any piece already in it.
    const places: Item[][] = [];
    for (const item of items) {
      const near = places.filter((place) =>
        place.some((other) => {
          const limit = item.point && other.point ? SAME_POINT_M : SAME_LINE_M;
          return item.coords.some((a) => other.coords.some((b) => metres(a, b) <= limit));
        })
      );
      const joined = [item, ...near.flat()];
      for (const place of near) places.splice(places.indexOf(place), 1);
      places.push(joined);
    }
    for (const place of places) {
      const at = place.find((i) => i.point)?.coords[0] ?? middleVertex(place.flatMap((i) => i.coords));
      if (at[0] < bbox.west || at[0] > bbox.east || at[1] < bbox.south || at[1] > bbox.north) continue;
      const ele = place.find((i) => i.ele !== null)?.ele;
      const first = place[place.length - 1];
      out.push({ name: first.name, kind: first.kind, lon: round(at[0]), lat: round(at[1]), ...(ele != null ? { ele } : {}) });
    }
  }
  // The map holds a nek as a pass and, in its peak layer, as a saddle: it is the pass.
  const passes = out.filter((n) => n.kind === 'pass');
  const kept = out.filter((n) => {
    if (n.kind !== 'peak') return true;
    const pass = passes.find((p) => p.name.toLowerCase() === n.name.toLowerCase() && metres([p.lon, p.lat], [n.lon, n.lat]) <= SAME_POINT_M);
    if (pass && pass.ele == null && n.ele != null) pass.ele = n.ele;
    return !pass;
  });
  return kept.sort((a, b) => a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind) || a.lon - b.lon || a.lat - b.lat);
}

/** The vertex nearest the middle of a line's vertices: a point that is on the line. */
function middleVertex(coords: number[][]): number[] {
  const mean = [coords.reduce((s, c) => s + c[0], 0) / coords.length, coords.reduce((s, c) => s + c[1], 0) / coords.length];
  return coords.reduce((best, c) => (metres(c, mean) < metres(best, mean) ? c : best));
}

/** Every named feature in a region's trail tiles at their deepest zoom. */
async function readTiles(path: string, bbox: Bbox): Promise<RawName[]> {
  const { PMTiles } = await import('pmtiles');
  const { VectorTile } = await import('@mapbox/vector-tile');
  const { PbfReader } = await import('pbf');
  const file = await open(path);
  const archive = new PMTiles({
    getKey: () => path,
    getBytes: async (offset: number, length: number) => {
      const buf = Buffer.alloc(length);
      await file.read(buf, 0, length, offset);
      return { data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + length) as ArrayBuffer };
    }
  });
  const z = (await archive.getHeader()).maxZoom;
  const n = 2 ** z;
  const col = (lon: number) => Math.floor(((lon + 180) / 360) * n);
  const row = (lat: number) => {
    const r = (lat * Math.PI) / 180;
    return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n);
  };
  const raw: RawName[] = [];
  for (let x = col(bbox.west); x <= col(bbox.east); x++) {
    for (let y = row(bbox.north); y <= row(bbox.south); y++) {
      const tile = await archive.getZxy(z, x, y);
      if (!tile) continue;
      let bytes = Buffer.from(tile.data);
      if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes);
      const layers = new VectorTile(new PbfReader(bytes)).layers;
      for (const [layer, features] of Object.entries(layers)) {
        for (let i = 0; i < features.length; i++) {
          const f = features.feature(i);
          if (!f.properties.name) continue;
          const g = f.toGeoJSON(x, y, z).geometry;
          const props = f.properties as Record<string, unknown>;
          if (g.type === 'Point') raw.push({ layer, props, type: 'Point', coords: [g.coordinates] });
          else if (g.type === 'MultiPoint') for (const c of g.coordinates) raw.push({ layer, props, type: 'Point', coords: [c] });
          else if (g.type === 'LineString') raw.push({ layer, props, type: 'LineString', coords: g.coordinates });
          else if (g.type === 'MultiLineString') for (const c of g.coordinates) raw.push({ layer, props, type: 'LineString', coords: c });
        }
      }
    }
  }
  await file.close();
  return raw;
}

async function main(): Promise<void> {
  const here = dirname(fileURLToPath(import.meta.url));
  const regions = JSON.parse(readFileSync(resolve(here, '../../tools/tiles/regions.json'), 'utf-8')).regions as { id: string; bbox: Bbox | number[] }[];
  for (const region of regions) {
    const b = region.bbox;
    const bbox = Array.isArray(b) ? { west: b[0], south: b[1], east: b[2], north: b[3] } : b;
    const names = collectNames(await readTiles(resolve(here, `../static/tiles/trails-${region.id}.pmtiles`), bbox), bbox);
    const file = {
      region: region.id,
      comment: 'Names read from the map tiles by app/scripts/map-names.ts (npm run names). Rebuild after the tiles change; do not edit by hand.',
      names
    };
    await writeFile(resolve(here, `../../data/map-names-${region.id}.json`), JSON.stringify(file, null, 1) + '\n');
    const by = names.reduce<Record<string, number>>((m, x) => ({ ...m, [x.kind]: (m[x.kind] ?? 0) + 1 }), {});
    console.log(`${region.id}: ${names.length} names`, by);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) void main();
