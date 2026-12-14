import { describe, expect, it } from 'vitest';
import { CONE_IMAGE, CONE_TRAVEL_IMAGE, coneImage, positionFeatures, POSITION_LAYERS } from './position-layer';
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
    expect(POSITION_LAYERS.map((l) => l.id)).toEqual(['position-halo', 'position-facing', 'position', 'position-core']);
  });
  it('carries which way the phone faces, and where that comes from', () => {
    const fix = { lon: 19.66, lat: -33.38, accuracy: 12, at: 0 };
    expect(positionFeatures(fix, { deg: 30, source: 'compass' }).features[0].properties).toEqual({ coordsAccuracyM: 12, facing: 30, facingSource: 'compass' });
    expect(positionFeatures(fix, null).features[0].properties).not.toHaveProperty('facing');
  });
  it('draws the cone turned to the facing on the ground, a paler one for the direction of travel', () => {
    const l = POSITION_LAYERS.find((x) => x.id === 'position-facing') as { type: string; filter: unknown; layout: Record<string, unknown> };
    expect(l.type).toBe('symbol');
    expect(l.filter).toEqual(['has', 'facing']);
    expect(l.layout['icon-rotate']).toEqual(['get', 'facing']);
    expect(l.layout['icon-rotation-alignment']).toBe('map');
    expect(l.layout['icon-allow-overlap']).toBe(true);
    expect(l.layout['icon-image']).toEqual(['match', ['get', 'facingSource'], 'travel', CONE_TRAVEL_IMAGE, CONE_IMAGE]);
  });
});

describe('coneImage', () => {
  // Alpha of the pixel at `r` px from the centre, `deg` clockwise from straight up.
  const alphaAt = (img: ImageData, r: number, deg: number) => {
    const c = img.width / 2;
    const x = Math.round(c + r * Math.sin((deg * Math.PI) / 180));
    const y = Math.round(c - r * Math.cos((deg * Math.PI) / 180));
    return img.data[(y * img.width + x) * 4 + 3];
  };
  it('is a wedge pointing up, as wide as asked', () => {
    const img = coneImage(60, 0.35);
    expect(img.width).toBe(96);
    expect(img.height).toBe(96);
    expect(alphaAt(img, 30, 0)).toBeGreaterThan(0);
    expect(alphaAt(img, 30, 180)).toBe(0);
    expect(alphaAt(img, 30, 25)).toBeGreaterThan(0);
    expect(alphaAt(img, 30, 40)).toBe(0);
  });
  it('a narrower one for the direction of travel', () => {
    expect(alphaAt(coneImage(30, 0.2), 30, 25)).toBe(0);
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
