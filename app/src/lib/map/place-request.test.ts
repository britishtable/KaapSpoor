import { describe, expect, it } from 'vitest';
import { placeFate } from './place-request';

const req = { name: 'Thomas Hut', kind: 'hut', lon: 19.4, lat: -33.5, regionId: 'hex-river' };

describe('placeFate', () => {
  it('goes once the map and the landmarks of the asked region are up', () => {
    expect(placeFate(req, 'hex-river', 'hex-river')).toBe('go');
  });
  it("waits while that region's landmarks are still loading", () => {
    expect(placeFate(req, 'hex-river', 'cape-town')).toBe('wait');
  });
  it('drops a request whose region has been left, so it cannot open on a later return', () => {
    expect(placeFate(req, 'cape-town', 'cape-town')).toBe('drop');
    expect(placeFate(req, 'cape-town', 'hex-river')).toBe('drop');
  });
});
