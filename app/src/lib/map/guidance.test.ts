import { describe, expect, it } from 'vitest';
import { bearingDeg, compassPoint, pointReadout } from './guidance';
import { lineEnd, lineStart, readStoredGuidance } from './guidance';

describe('bearingDeg', () => {
  it('is 0 due north, 90 due east, 180 due south and 270 due west', () => {
    expect(bearingDeg({ lon: 19.3, lat: -33.5 }, { lon: 19.3, lat: -33.4 })).toBeCloseTo(0, 0);
    expect(bearingDeg({ lon: 19.3, lat: -33.5 }, { lon: 19.4, lat: -33.5 })).toBeCloseTo(90, 0);
    expect(bearingDeg({ lon: 19.3, lat: -33.4 }, { lon: 19.3, lat: -33.5 })).toBeCloseTo(180, 0);
    expect(bearingDeg({ lon: 19.4, lat: -33.5 }, { lon: 19.3, lat: -33.5 })).toBeCloseTo(270, 0);
  });
});

describe('compassPoint', () => {
  it.each([[0, 'N'], [22, 'NNE'], [112, 'ESE'], [180, 'S'], [349, 'N'], [270, 'W']])('%s° is %s', (deg, p) => {
    expect(compassPoint(deg)).toBe(p);
  });
});

describe('pointReadout', () => {
  it('says how far and which way, from the fix to the target', () => {
    const r = pointReadout({ lon: 19.3849, lat: -33.496 }, { lon: 19.4054, lat: -33.4806 });
    expect(r.distance).toBe('2.6 km');
    expect(r.bearing).toMatch(/^4\d° true NE$/);
    expect(r.deg).toBeGreaterThan(40);
  });
});

describe('lineEnd', () => {
  it('is the last point of a line, or of the last part of a multi-line', () => {
    expect(lineEnd({ type: 'LineString', coordinates: [[1, 2], [3, 4]] })).toEqual([3, 4]);
    expect(lineEnd({ type: 'MultiLineString', coordinates: [[[1, 2], [3, 4]], [[5, 6], [7, 8]]] })).toEqual([7, 8]);
    expect(lineEnd({ type: 'Point', coordinates: [1, 2] })).toBeNull();
    expect(lineStart({ type: 'MultiLineString', coordinates: [[[1, 2], [3, 4]], [[5, 6], [7, 8]]] })).toEqual([1, 2]);
  });
});

describe('remembered guidance', () => {
  it('comes back after a restart, and ignores anything malformed', () => {
    expect(readStoredGuidance(JSON.stringify({ kind: 'day', id: 'day-2', label: 'Day 2' }))).toEqual({ kind: 'day', id: 'day-2', label: 'Day 2' });
    expect(readStoredGuidance(JSON.stringify({ kind: 'point', name: 'X', lon: 19, lat: -33 }))).toEqual({ kind: 'point', name: 'X', lon: 19, lat: -33 });
    expect(readStoredGuidance(JSON.stringify({ kind: 'track', id: 'abc', label: 'Hex day 2', reverse: true, junk: 1 }))).toEqual({ kind: 'track', id: 'abc', label: 'Hex day 2', reverse: true });
    expect(readStoredGuidance(JSON.stringify({ kind: 'track', id: 'abc', label: 'Hex day 2' }))).toEqual({ kind: 'track', id: 'abc', label: 'Hex day 2', reverse: false });
    expect(readStoredGuidance('{"kind":"track","label":"no id"}')).toBeNull();
    expect(readStoredGuidance('{"kind":"point","name":"X"}')).toBeNull();
    expect(readStoredGuidance('nope')).toBeNull();
    expect(readStoredGuidance(null)).toBeNull();
  });
});
