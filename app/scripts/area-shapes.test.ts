import { describe, it, expect } from 'vitest';
import {
  partition,
  largestComponent,
  outline,
  seedPoints,
  cellCentre,
  type Grid
} from './area-shapes';
import type { RouteIndexEntry } from '../src/lib/data/types';

const M_PER_DEG = 111_320;
const LAT0 = -34;

/** A grid of `n` x `n` cells of `cellM`, south-west corner at (18, LAT0). */
function gridOf(n: number, cellM: number): Grid {
  const dLat = (n * cellM) / M_PER_DEG;
  const dLon = (n * cellM) / (M_PER_DEG * Math.cos(((LAT0 + dLat / 2) * Math.PI) / 180));
  return { west: 18, south: LAT0, east: 18 + dLon, north: LAT0 + dLat, cellM };
}

function metres(a: [number, number], b: [number, number]): number {
  const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  return Math.hypot((a[0] - b[0]) * M_PER_DEG * k, (a[1] - b[1]) * M_PER_DEG);
}

function maskOf(rows: string[]): boolean[][] {
  return rows.map((r) => [...r].map((ch) => ch === '#'));
}

describe('partition', () => {
  const grid = gridOf(20, 100); // 2 km square
  const centre = cellCentre(grid, 10, 10);
  const a: [number, number] = [centre[0] - 500 / (M_PER_DEG * Math.cos((LAT0 * Math.PI) / 180)), centre[1]];
  const b: [number, number] = [centre[0] + 500 / (M_PER_DEG * Math.cos((LAT0 * Math.PI) / 180)), centre[1]];
  const reachM = 400;

  it('gives no cell to two areas, and none to cells beyond reach of every seed', () => {
    const seeds = new Map<string, [number, number][]>([
      ['a', [a]],
      ['b', [b]]
    ]);
    const masks = partition(seeds, grid, () => true, reachM);
    const ma = masks.get('a')!;
    const mb = masks.get('b')!;
    expect(ma.length).toBe(20);
    expect(ma[0].length).toBe(20);
    let far = 0;
    let owned = 0;
    for (let r = 0; r < 20; r++) {
      for (let c = 0; c < 20; c++) {
        expect(ma[r][c] && mb[r][c]).toBe(false);
        const p = cellCentre(grid, r, c);
        const nearest = Math.min(metres(p, a), metres(p, b));
        if (nearest > reachM + 1) {
          far++;
          expect(ma[r][c] || mb[r][c]).toBe(false);
        }
        if (ma[r][c] || mb[r][c]) owned++;
      }
    }
    expect(far).toBeGreaterThan(0);
    expect(owned).toBeGreaterThan(0);
  });

  it('gives a sea cell to no area', () => {
    const seeds = new Map<string, [number, number][]>([['a', [a]]]);
    const seaCell = cellCentre(grid, 10, 5); // the cell right at seed a
    const isLand = (lon: number, lat: number) =>
      !(Math.abs(lon - seaCell[0]) < 1e-9 && Math.abs(lat - seaCell[1]) < 1e-9);
    const masks = partition(seeds, grid, isLand, reachM);
    expect(masks.get('a')![10][5]).toBe(false);
    expect(masks.get('a')![10][6]).toBe(true);
  });
});

describe('largestComponent', () => {
  it('drops a single-cell island and keeps the 3 x 3 block', () => {
    const mask = maskOf([
      '.......',
      '.###...',
      '.###...',
      '.###...',
      '.......',
      '.....#.'
    ]);
    expect(largestComponent(mask)).toEqual(
      maskOf(['.......', '.###...', '.###...', '.###...', '.......', '.......'])
    );
  });
});

describe('outline', () => {
  it('rings a 3 x 3 block in a closed ring around its centre', () => {
    const grid = gridOf(7, 100);
    const mask = maskOf(['.......', '.......', '..###..', '..###..', '..###..', '.......', '.......']);
    const ring = outline(mask, grid);
    expect(ring.length).toBeGreaterThanOrEqual(4);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    // Point-in-polygon (ray cast) for the block's centre cell.
    const [x, y] = cellCentre(grid, 3, 3);
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i];
      const [xj, yj] = ring[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    expect(inside).toBe(true);
    // And it hugs the block: no vertex further than one cell from the centre's block edge.
    for (const p of ring) expect(metres(p, [x, y])).toBeLessThan(250);
  });
});

describe('seedPoints', () => {
  const entry = (over: Partial<RouteIndexEntry>): RouteIndexEntry =>
    ({ coordsSource: 'crawl', coords: null, ...over }) as RouteIndexEntry;

  it('takes route coords (not area-approx) and every 4th drawn vertex, per side', () => {
    const entries = [
      entry({ id: 'r1', area: ['Table-Mountain', 'lions-head'], coords: { lat: -33.9, lon: 18.4, zoom: 16 } }),
      entry({ id: 'r2', area: ['Table-Mountain', 'lions-head'], coords: { lat: -33.8, lon: 18.3, zoom: 16 }, coordsSource: 'area-approx' }),
      entry({ id: 'r3', area: ['Table-Mountain'], coords: { lat: -33.95, lon: 18.41, zoom: 16 } })
    ];
    const lines = [
      {
        properties: { routeId: 'r1' },
        geometry: { coordinates: [[1, 1], [2, 2], [3, 3], [4, 4], [5, 5, 100]] }
      }
    ];
    const seeds = seedPoints(entries, lines);
    expect([...seeds.keys()]).toEqual(['table-mountain--lions-head']);
    expect(seeds.get('table-mountain--lions-head')).toEqual([
      [18.4, -33.9],
      [1, 1],
      [5, 5]
    ]);
  });
});
