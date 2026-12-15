import { describe, expect, it } from 'vitest';
import { areaAt } from './area-at';

const square = (areaId: string, lo: number, hi: number) => ({
  type: 'Feature' as const,
  properties: { areaId },
  geometry: { type: 'Polygon' as const, coordinates: [[[lo, lo], [hi, lo], [hi, hi], [lo, hi], [lo, lo]]] }
});
const shapes = { type: 'FeatureCollection' as const, features: [square('big', 0, 10), square('small', 2, 4)] };
const both = new Set(['big', 'small']);

describe('areaAt', () => {
  it('names the smallest area holding the point', () => expect(areaAt([3, 3], shapes, both)).toBe('small'));
  it('names the outer area outside the inner one', () => expect(areaAt([8, 8], shapes, both)).toBe('big'));
  it('skips areas not asked about', () => expect(areaAt([3, 3], shapes, new Set(['big']))).toBe('big'));
  it('is null outside every area', () => expect(areaAt([20, 20], shapes, both)).toBeNull());
  it('is null with no shapes', () =>
    expect(areaAt([3, 3], { type: 'FeatureCollection', features: [] }, both)).toBeNull());
  it('does not depend on the order of the shapes', () =>
    expect(areaAt([3, 3], { ...shapes, features: [...shapes.features].reverse() }, both)).toBe('small'));
});
