import { describe, expect, it } from 'vitest';
import network from '../../../../data/network-hex-river.geojson?raw';
import { regionById } from './region';
import { networkSummary, fullFeature, withLabelPoints } from './network';

const fc = JSON.parse(network) as {
  features: { properties: Record<string, string>; geometry: { type: string; coordinates: number[][] } }[];
};

describe('data/network-hex-river.geojson', () => {
  it('has unique ids', () => {
    const ids = fc.features.map((f) => f.properties.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it.each(fc.features.map((f) => [f.properties.id, f] as const))('%s is a valid line inside the region', (_, f) => {
    expect(['osm', 'track', 'approximate']).toContain(f.properties.basis);
    expect(f.properties.name).toBeTruthy();
    expect(f.properties.source).toBeTruthy();
    expect(f.geometry.type).toBe('LineString');
    expect(f.geometry.coordinates.length).toBeGreaterThanOrEqual(2);
    const { west, south, east, north } = regionById('hex-river').bbox;
    for (const [lon, lat] of f.geometry.coordinates) {
      expect(lon).toBeGreaterThanOrEqual(west);
      expect(lon).toBeLessThanOrEqual(east);
      expect(lat).toBeGreaterThanOrEqual(south);
      expect(lat).toBeLessThanOrEqual(north);
    }
  });
});

describe('networkSummary', () => {
  const line = (basis: string) => ({
    properties: { name: 'Pells Hut to Perry Refuge', basis, note: 'No water in summer.' },
    geometry: { type: 'LineString' as const, coordinates: [[19.3, -33.5], [19.31, -33.5]] }
  });
  it('says the line is approximate when it is', () => {
    const s = networkSummary(line('approximate'));
    expect(s.title).toBe('Pells Hut to Perry Refuge');
    expect(s.basis).toBe('Approximate: placed from route descriptions and the terrain, not a mapped path');
    expect(s.distance).toBe('927 m');
    expect(s.note).toBe('No water in summer.');
  });
  it('says a mapped line follows paths on the map', () => {
    expect(networkSummary(line('osm')).basis).toBe('Follows paths and tracks mapped in OpenStreetMap');
  });
});

describe('fullFeature', () => {
  const whole = {
    type: 'FeatureCollection' as const,
    features: [{ type: 'Feature' as const, properties: { id: 'a', name: 'A', basis: 'osm' },
      geometry: { type: 'LineString' as const, coordinates: [[19.3, -33.5], [19.31, -33.5], [19.32, -33.5]] } }]
  };
  it('measures the whole line, not the tile piece that was tapped', () => {
    const piece = { properties: { id: 'a', name: 'A', basis: 'osm' }, geometry: { type: 'LineString', coordinates: [[19.3, -33.5], [19.301, -33.5]] } };
    expect(networkSummary(fullFeature(whole, piece)).distance).toBe('1.9 km');
  });
  it('falls back to the tapped piece when the line is unknown', () => {
    const piece = { properties: { id: 'zz' }, geometry: { type: 'LineString', coordinates: [[19.3, -33.5], [19.301, -33.5]] } };
    expect(fullFeature(whole, piece)).toBe(piece);
    expect(fullFeature(null, piece)).toBe(piece);
  });
});

describe('withLabelPoints', () => {
  const fc = {
    type: 'FeatureCollection' as const,
    features: [{ type: 'Feature' as const, properties: { id: 'a', name: 'A', basis: 'approximate' },
      geometry: { type: 'LineString' as const, coordinates: [[19.3, -33.5], [19.32, -33.5]] } }]
  };
  it('adds one label point halfway along each line, carrying its name and basis', () => {
    const out = withLabelPoints(fc);
    expect(out.features).toHaveLength(2);
    const pt = out.features[1];
    expect(pt.geometry.type).toBe('Point');
    expect((pt.geometry.coordinates as number[])[0]).toBeCloseTo(19.31, 4);
    expect(pt.properties).toEqual({ labelOf: 'a', name: 'A', basis: 'approximate' });
  });
  it('leaves the lines as they were', () => {
    expect(withLabelPoints(fc).features[0]).toBe(fc.features[0]);
  });
});
