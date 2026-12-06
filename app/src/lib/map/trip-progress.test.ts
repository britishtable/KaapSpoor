import { describe, expect, it } from 'vitest';
import { naismithS, paceFactor, dayProgress, formatDuration } from './trip-progress';
import type { TrackPoint } from '$lib/track/track';

describe('naismithS', () => {
  it('allows an hour per 5 km plus an hour per 600 m of climb', () => {
    expect(naismithS(5000, 0)).toBe(3600);
    expect(naismithS(5000, 600)).toBe(7200);
  });
});

describe('formatDuration', () => {
  it.each([[600, '10 min'], [3600, '1 h'], [7800, '2 h 10']])('%ss is %s', (s, out) => {
    expect(formatDuration(s)).toBe(out);
  });
});

describe('paceFactor', () => {
  const pt = (lat: number, at: number, alt?: number): TrackPoint => ({ lon: 19.3, lat, at, accuracy: 5, alt });
  it('is 1 until there is half an hour of today to go on', () => {
    expect(paceFactor([pt(-33.5, 0), pt(-33.49, 20 * 60_000)], 20 * 60_000)).toBe(1);
  });
  it('compares the time taken with what Naismith allows for the same ground', () => {
    // 1.11 km in 30 min on the flat: Naismith allows 13.3 min, so the pace is about 2.25.
    const f = paceFactor([pt(-33.5, 0, 1000), pt(-33.49, 30 * 60_000, 1000)], 30 * 60_000);
    expect(f).toBeGreaterThan(2.1);
    expect(f).toBeLessThan(2.4);
  });
  it('stays within 0.6-2.5', () => {
    expect(paceFactor([pt(-33.5, 0), pt(-33.5001, 3 * 3600_000)], 3 * 3600_000)).toBe(2.5);
  });
  it('counts only today', () => {
    const yesterday = -24 * 3600_000;
    expect(paceFactor([pt(-33.5, yesterday), pt(-33.4, yesterday + 3600_000)], 0)).toBe(1);
  });
});

describe('dayProgress', () => {
  // A 2 km line due north, climbing 300 m evenly.
  const coords = Array.from({ length: 21 }, (_, i) => [19.3, -33.5 + i * 0.0009045, 1000 + i * 15] as [number, number, number]);
  const fix = (lat: number, lon = 19.3) => ({ lon, lat, accuracy: 6, at: 1_000_000 });
  it('on the line: distance and climb left, time left and arrival', () => {
    const p = dayProgress({ coords, fix: fix(-33.5 + 10 * 0.0009045), prev: null, now: 1_000_000, pace: 1 })!;
    expect(p.status.kind).toBe('on');
    expect(p.headline).toBe('1.0 km · +150 m to go');
    // Naismith: 1 km = 12 min, 150 m = 15 min.
    expect(p.detail).toMatch(/^~27 min left · arrive \d\d:\d\d$/);
  });
  it('off the line: says by how far', () => {
    const p = dayProgress({ coords, fix: fix(-33.5 + 10 * 0.0009045, 19.302), prev: null, now: 1_000_000, pace: 1 })!;
    expect(p.status.kind).toBe('off');
    expect(p.headline).toMatch(/^Off the day's line by 1\d\d m$/);
  });
});
