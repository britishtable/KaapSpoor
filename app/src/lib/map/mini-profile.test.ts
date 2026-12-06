import { describe, expect, it } from 'vitest';
import { miniProfile } from './mini-profile';

describe('miniProfile', () => {
  const pts = [{ distanceM: 0, elevationM: 1000 }, { distanceM: 500, elevationM: 1300 }, { distanceM: 1000, elevationM: 1100 }];
  it('draws an area from distance against height, highest point at the top', () => {
    const p = miniProfile(pts, 100, 40);
    expect(p.area.startsWith('M0,40 L0,')).toBe(true);
    expect(p.area.endsWith('L100,40 Z')).toBe(true);
    expect(p.top).toBe(1300);
    expect(p.bottom).toBe(1000);
  });
  it('places a marker by distance along', () => {
    expect(miniProfile(pts, 100, 40, 500).marker).toEqual({ x: 50, y: expect.any(Number) });
    expect(miniProfile(pts, 100, 40).marker).toBeNull();
  });
});
