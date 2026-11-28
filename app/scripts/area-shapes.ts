/**
 * Infers data/areas.geojson -- the colour washes of the opening map -- from
 * where each area's routes actually run.
 *
 * `npm run areas:shapes` runs it, once. The output is committed and then
 * corrected by hand, so the tool refuses to overwrite it without --force.
 *
 * The method is a nearest-seed partition of a metric grid, not a hull per
 * area: every land cell goes to the area whose route point is nearest, if one
 * is within `REACH_M`, so neighbouring washes meet along a shared edge and
 * never overlap, and no wash stretches across empty ground to an outlier. A
 * cell is land where the DEM is at least 2 m, which keeps washes off the sea
 * (the repo has no coastline file). Each area keeps its largest connected
 * piece; Table Mountain is the union of its six sides.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDem } from '../dem-sample';
import { DEM } from '../vite-plugin-route-lines';
import { areaIdOf } from '../src/lib/data/area-map';
import { entriesInRegion, SHIPPED_REGION } from '../src/lib/map/region';
import type { RouteIndexEntry } from '../src/lib/data/types';

const CELL_M = 75;
const REACH_M = 900;
const LAND_M = 2;
const SIMPLIFY_M = 30;
const TABLE_MOUNTAIN = 'table-mountain';

const M_PER_DEG = 111_320;

export interface Grid {
  west: number;
  south: number;
  east: number;
  north: number;
  cellM: number;
}

type LonLat = [number, number];

interface LineLike {
  properties: { routeId: string };
  geometry: { coordinates: number[][] };
}

/** Degrees per cell, and the grid's size. Row 0 is the SOUTH edge. */
function shape(grid: Grid) {
  const midLat = (grid.south + grid.north) / 2;
  const kx = Math.cos((midLat * Math.PI) / 180);
  const dLat = grid.cellM / M_PER_DEG;
  const dLon = grid.cellM / (M_PER_DEG * kx);
  const rows = Math.max(1, Math.round((grid.north - grid.south) / dLat));
  const cols = Math.max(1, Math.round((grid.east - grid.west) / dLon));
  return { kx, dLat, dLon, rows, cols };
}

export function cellCentre(grid: Grid, row: number, col: number): LonLat {
  const { dLat, dLon } = shape(grid);
  return [grid.west + (col + 0.5) * dLon, grid.south + (row + 0.5) * dLat];
}

/**
 * Per side or Peninsula area: its routes' coords (an `area-approx` coord is
 * a guess at the area, not a place on a route) plus every 4th vertex of its
 * drawn lines. Routes whose area has no second level seed nothing.
 */
export function seedPoints(
  entries: RouteIndexEntry[],
  lines: LineLike[]
): Map<string, LonLat[]> {
  const seeds = new Map<string, LonLat[]>();
  const areaOfRoute = new Map<string, string>();
  const add = (id: string, p: LonLat) => {
    const list = seeds.get(id);
    if (list) list.push(p);
    else seeds.set(id, [p]);
  };
  for (const e of entries) {
    if (e.area.length < 2) continue;
    const id = areaIdOf(e);
    areaOfRoute.set(e.id, id);
    if (e.coords && e.coordsSource !== 'area-approx') add(id, [e.coords.lon, e.coords.lat]);
  }
  for (const line of lines) {
    const id = areaOfRoute.get(line.properties.routeId);
    if (!id) continue;
    line.geometry.coordinates.forEach((c, i) => {
      if (i % 4 === 0) add(id, [c[0], c[1]]);
    });
  }
  return seeds;
}

function emptyMask(rows: number, cols: number): boolean[][] {
  return Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));
}

/**
 * Each land cell goes to the area of its nearest seed within `reachM`, and to
 * none beyond. One owner per cell, so the masks never share a cell.
 */
export function partition(
  seeds: Map<string, LonLat[]>,
  grid: Grid,
  isLand: (lon: number, lat: number) => boolean,
  reachM: number
): Map<string, boolean[][]> {
  const { kx, rows, cols } = shape(grid);
  const masks = new Map<string, boolean[][]>();
  for (const id of seeds.keys()) masks.set(id, emptyMask(rows, cols));

  // Seeds bucketed by `reachM` squares, in metres from the grid's corner, so
  // a cell only measures against the 3 x 3 buckets around it.
  const toXY = (lon: number, lat: number): [number, number] => [
    (lon - grid.west) * M_PER_DEG * kx,
    (lat - grid.south) * M_PER_DEG
  ];
  const buckets = new Map<string, { id: string; x: number; y: number }[]>();
  for (const [id, points] of seeds) {
    for (const [lon, lat] of points) {
      const [x, y] = toXY(lon, lat);
      const key = `${Math.floor(x / reachM)},${Math.floor(y / reachM)}`;
      const list = buckets.get(key);
      const seed = { id, x, y };
      if (list) list.push(seed);
      else buckets.set(key, [seed]);
    }
  }

  const reach2 = reachM * reachM;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const [lon, lat] = cellCentre(grid, r, c);
      const [x, y] = toXY(lon, lat);
      const bx = Math.floor(x / reachM);
      const by = Math.floor(y / reachM);
      let best: string | null = null;
      let bestD = reach2;
      for (let i = bx - 1; i <= bx + 1; i++) {
        for (let j = by - 1; j <= by + 1; j++) {
          for (const s of buckets.get(`${i},${j}`) ?? []) {
            const d = (s.x - x) ** 2 + (s.y - y) ** 2;
            if (d <= bestD) {
              bestD = d;
              best = s.id;
            }
          }
        }
      }
      if (best !== null && isLand(lon, lat)) masks.get(best)![r][c] = true;
    }
  }
  return masks;
}

/** The largest 4-connected piece of the mask; everything else cleared. */
export function largestComponent(mask: boolean[][]): boolean[][] {
  const rows = mask.length;
  const cols = rows ? mask[0].length : 0;
  const label = Array.from({ length: rows }, () => new Array<number>(cols).fill(-1));
  let bestLabel = -1;
  let bestSize = 0;
  let next = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!mask[r][c] || label[r][c] !== -1) continue;
      const id = next++;
      let size = 0;
      const stack: [number, number][] = [[r, c]];
      label[r][c] = id;
      while (stack.length) {
        const [y, x] = stack.pop()!;
        size++;
        for (const [ny, nx] of [
          [y + 1, x],
          [y - 1, x],
          [y, x + 1],
          [y, x - 1]
        ]) {
          if (ny < 0 || nx < 0 || ny >= rows || nx >= cols) continue;
          if (!mask[ny][nx] || label[ny][nx] !== -1) continue;
          label[ny][nx] = id;
          stack.push([ny, nx]);
        }
      }
      if (size > bestSize) {
        bestSize = size;
        bestLabel = id;
      }
    }
  }
  return label.map((row) => row.map((l) => l !== -1 && l === bestLabel));
}

/** Douglas-Peucker on an open polyline, in the same units as `tol`. */
function simplify(points: [number, number][], tol: number): [number, number][] {
  if (points.length < 3) return points;
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = points[a];
    const [bx, by] = points[b];
    const len = Math.hypot(bx - ax, by - ay);
    let far = -1;
    let farD = tol;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = points[i];
      const d =
        len === 0
          ? Math.hypot(px - ax, py - ay)
          : Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / len;
      if (d > farD) {
        farD = d;
        far = i;
      }
    }
    if (far !== -1) {
      keep[far] = true;
      stack.push([a, far], [far, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/**
 * The mask's outer boundary as a closed lon/lat ring, counter-clockwise.
 *
 * Marching squares over cell centres at the 0.5 iso-level, so the line runs
 * half a cell outside the outermost filled centres -- along the cells' edges'
 * midpoints. Saddles separate the diagonal cells, matching the 4-connectivity
 * of largestComponent. Of the rings found, the one with the largest area is
 * the outline (others are holes). Simplified with Douglas-Peucker at 30 m.
 */
export function outline(mask: boolean[][], grid: Grid): LonLat[] {
  const rows = mask.length;
  const cols = rows ? mask[0].length : 0;
  const at = (r: number, c: number) => r >= 0 && c >= 0 && r < rows && c < cols && mask[r][c];

  // Points in doubled index space ((2r, 2c) is a cell centre) so keys are exact.
  const key = (y: number, x: number) => `${y},${x}`;
  const adj = new Map<string, string[]>();
  const link = (p: string, q: string) => {
    (adj.get(p) ?? adj.set(p, []).get(p)!).push(q);
    (adj.get(q) ?? adj.set(q, []).get(q)!).push(p);
  };

  for (let r = -1; r < rows; r++) {
    for (let c = -1; c < cols; c++) {
      const a = at(r, c);
      const b = at(r, c + 1);
      const cc = at(r + 1, c + 1);
      const d = at(r + 1, c);
      const ab = key(2 * r, 2 * c + 1);
      const bc = key(2 * r + 1, 2 * c + 2);
      const cd = key(2 * r + 2, 2 * c + 1);
      const da = key(2 * r + 1, 2 * c);
      const edges: string[] = [];
      if (a !== b) edges.push(ab);
      if (b !== cc) edges.push(bc);
      if (cc !== d) edges.push(cd);
      if (d !== a) edges.push(da);
      if (edges.length === 2) link(edges[0], edges[1]);
      else if (edges.length === 4) {
        if (a) {
          link(ab, da);
          link(bc, cd);
        } else {
          link(ab, bc);
          link(cd, da);
        }
      }
    }
  }

  // Chain the segments into rings.
  const seen = new Set<string>();
  let best: [number, number][] = [];
  let bestArea = 0;
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const ring: string[] = [start];
    seen.add(start);
    let prev = start;
    let cur = adj.get(start)![0];
    while (cur !== start && !seen.has(cur)) {
      seen.add(cur);
      ring.push(cur);
      const [n1, n2] = adj.get(cur)!;
      const nxt = n1 === prev ? n2 : n1;
      prev = cur;
      cur = nxt;
    }
    const pts = ring.map((k) => {
      const [y, x] = k.split(',').map(Number);
      return [(x / 2) * grid.cellM, (y / 2) * grid.cellM] as [number, number];
    });
    let area = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % pts.length];
      area += x1 * y2 - x2 * y1;
    }
    if (Math.abs(area) > Math.abs(bestArea)) {
      bestArea = area;
      best = pts;
    }
  }
  if (best.length === 0) return [];
  if (bestArea < 0) best.reverse(); // counter-clockwise, the GeoJSON exterior

  // Simplify as an open line from a fixed vertex back to itself.
  const simplified = simplify([...best, best[0]], SIMPLIFY_M);
  const { dLat, dLon } = shape(grid);
  const ring = simplified.map(
    ([x, y]) =>
      [
        Math.round((grid.west + (x / grid.cellM + 0.5) * dLon) * 1e6) / 1e6,
        Math.round((grid.south + (y / grid.cellM + 0.5) * dLat) * 1e6) / 1e6
      ] as LonLat
  );
  ring[ring.length - 1] = ring[0];
  return ring;
}

const OUT = resolve(process.cwd(), '..', 'data', 'areas.geojson');
const INDEX = resolve(process.cwd(), 'static', 'data', 'routes-index.json');
const LINES = resolve(process.cwd(), '..', 'data', 'route-lines.geojson');

async function main() {
  if (existsSync(OUT) && !process.argv.includes('--force')) {
    console.error('data/areas.geojson exists; pass --force to replace it (this discards hand corrections)');
    process.exitCode = 1;
    return;
  }
  const dem = await openDem(DEM);
  if (!dem) {
    console.error(`Could not open the DEM at ${DEM}.`);
    process.exitCode = 1;
    return;
  }

  const entries = entriesInRegion(JSON.parse(readFileSync(INDEX, 'utf-8')) as RouteIndexEntry[]);
  const lines = (JSON.parse(readFileSync(LINES, 'utf-8')) as { features: LineLike[] }).features;
  const seeds = seedPoints(entries, lines);

  const grid: Grid = { ...SHIPPED_REGION.bbox, cellM: CELL_M };
  const isLand = (lon: number, lat: number) => (dem.sample(lon, lat) ?? -Infinity) >= LAND_M;
  const masks = partition(seeds, grid, isLand, REACH_M);

  const kept = new Map<string, boolean[][]>();
  for (const [id, mask] of [...masks].sort(([a], [b]) => a.localeCompare(b))) {
    kept.set(id, largestComponent(mask));
  }
  const sides = [...kept].filter(([id]) => id.startsWith(`${TABLE_MOUNTAIN}--`));
  const union = sides[0][1].map((row, r) => row.map((_, c) => sides.some(([, m]) => m[r][c])));
  kept.set(TABLE_MOUNTAIN, union);

  const features = [...kept].map(([areaId, mask]) => ({
    type: 'Feature' as const,
    properties: {
      areaId,
      parent: areaId.startsWith(`${TABLE_MOUNTAIN}--`) ? TABLE_MOUNTAIN : null
    },
    geometry: { type: 'Polygon' as const, coordinates: [outline(mask, grid)] }
  }));

  writeFileSync(OUT, JSON.stringify({ type: 'FeatureCollection', features }, null, 1) + '\n', 'utf-8');

  console.log(`cellM ${CELL_M}, reachM ${REACH_M}; cells per area:\n`);
  for (const [id, mask] of kept) {
    const cells = mask.reduce((n, row) => n + row.filter(Boolean).length, 0);
    console.log(`  ${id}: ${cells}`);
  }
  console.log(`\n${features.length} area(s) written to ${OUT}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
