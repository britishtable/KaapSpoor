import { describe, expect, it, vi } from 'vitest';
import { DEM_ZOOM, heightsFor, withMapHeights, type DemTile } from './heights';
import type { ParsedTrack } from './gpx';

// A 4x4 tile whose height is 100 m at the west edge and rises 10 m a pixel eastwards.
function tile(base = 100): DemTile {
  const size = 4;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const v = Math.round((base + x * 10 + 10000) * 10);
    data.set([(v >> 16) & 255, (v >> 8) & 255, v & 255, 255], (y * size + x) * 4);
  }
  return { size, data };
}
const n = 2 ** DEM_ZOOM;
// The tile holding 18.4 E, 33.95 S, and a longitude a given fraction of the way across it.
const tx = Math.floor(((18.4 + 180) / 360) * n);
const lonAt = (f: number) => ((tx + f) / n) * 360 - 180;

describe('heights read from the map', () => {
  it('reads each point’s height from the terrain tile under it, between the pixels', async () => {
    const read = vi.fn(async () => tile());
    // Pixel centres sit at 1/8, 3/8, 5/8, 7/8 of the tile: 100, 110, 120, 130 m.
    const got = await heightsFor([[lonAt(1 / 8), -33.95], [lonAt(3 / 8), -33.95], [lonAt(0.5), -33.95]], read);
    expect(got).toEqual([100, 110, 115]);
    expect(read).toHaveBeenCalledTimes(1); // one tile, read once however many points lie in it
    expect(read.mock.calls[0].slice(0, 2)).toEqual([DEM_ZOOM, tx]);
  });

  it('has no height where the map has no terrain, or the tile cannot be read', async () => {
    expect(await heightsFor([[18.4, -33.95]], async () => null)).toEqual([null]);
    expect(await heightsFor([[18.4, -33.95]], async () => { throw new Error('no signal'); })).toEqual([null]);
  });

  it('gives a track without heights the map’s, keeping its times and its segments', async () => {
    const t: ParsedTrack = { name: 'Plan', marks: [], segments: [[[lonAt(1 / 8), -33.95, null, 5], [lonAt(7 / 8), -33.95, null, null]], [[lonAt(3 / 8), -33.95, null, null], [lonAt(5 / 8), -33.95, null, null]]] };
    const out = await withMapHeights(t, async () => tile());
    expect(out!.segments.map((s) => s.map((p) => [p[2], p[3]]))).toEqual([[[100, 5], [130, null]], [[110, null], [120, null]]]);
    expect(out!.name).toBe('Plan');
  });

  it('leaves alone a track that has heights of its own, and one the map knows nothing about', async () => {
    const own: ParsedTrack = { name: 'Watch', marks: [], segments: [[[18.4, -33.95, 500, null], [18.41, -33.95, null, null]]] };
    expect(await withMapHeights(own, async () => tile())).toBeNull();
    const far: ParsedTrack = { name: 'Far', marks: [], segments: [[[28, -26, null, null], [28.01, -26, null, null]]] };
    expect(await withMapHeights(far, async () => null)).toBeNull();
  });
});
