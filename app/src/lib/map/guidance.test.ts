import { describe, expect, it } from 'vitest';
import { bearingDeg, compassPoint, pointReadout } from './guidance';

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
