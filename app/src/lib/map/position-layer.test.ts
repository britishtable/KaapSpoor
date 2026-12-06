import { describe, expect, it } from 'vitest';
import { positionFeatures, POSITION_LAYERS } from './position-layer';
import { regionContaining } from './region';

describe('positionFeatures', () => {
  it('is empty with no fix', () => {
    expect(positionFeatures(null).features).toEqual([]);
  });
  it('is one point carrying the fix accuracy for the halo', () => {
    const fc = positionFeatures({ lon: 19.66, lat: -33.38, accuracy: 12, at: 0 });
    expect(fc.features).toHaveLength(1);
    expect(fc.features[0].geometry).toEqual({ type: 'Point', coordinates: [19.66, -33.38] });
    expect(fc.features[0].properties).toEqual({ coordsAccuracyM: 12 });
  });
  it('draws the halo under the dot under its core', () => {
    expect(POSITION_LAYERS.map((l) => l.id)).toEqual(['position-halo', 'position', 'position-core']);
  });
});

describe('regionContaining', () => {
  it('finds Hex River for Matroosberg', () => {
    expect(regionContaining(19.66, -33.38)?.id).toBe('hex-river');
  });
  it('finds no region in the Atlantic', () => {
    expect(regionContaining(0, 0)).toBeNull();
  });
});
