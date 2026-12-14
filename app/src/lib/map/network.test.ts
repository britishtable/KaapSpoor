import { describe, expect, it } from 'vitest';
import network from '../../../../data/network-hex-river.geojson?raw';
import { regionById } from './region';
import { networkSummary, fullFeature, withLabelPoints, tripLabelPoints, tripSummary, tripBadge, networkEmphasis } from './network';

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
  const leg = (id: string, route: string, basis: string, routeBasis: string, coords: number[][]) => ({
    type: 'Feature' as const,
    properties: { id, route, name: 'Pells Hut – Perry Refuge', basis, routeBasis },
    geometry: { type: 'LineString' as const, coordinates: coords }
  });
  const fc2 = {
    type: 'FeatureCollection' as const,
    features: [
      leg('r-1', 'r', 'osm', 'mixed', [[19.3, -33.5], [19.31, -33.5]]),
      leg('r-2', 'r', 'approximate', 'mixed', [[19.31, -33.5], [19.34, -33.5]])
    ]
  };
  it('labels a route once, halfway along all its legs', () => {
    const points = withLabelPoints(fc2).features.filter((f) => f.geometry.type === 'Point');
    expect(points).toHaveLength(1);
    expect((points[0].geometry.coordinates as number[])[0]).toBeCloseTo(19.32, 3);
  });
  it('says a part-mapped route is part approximate, and a dashed one approximate', () => {
    const label = (rb: string) =>
      (withLabelPoints({ type: 'FeatureCollection', features: [leg('x', 'x', 'osm', rb, [[19.3, -33.5], [19.31, -33.5]])] })
        .features[1].properties as Record<string, unknown>).label;
    expect(label('mixed')).toBe('Pells Hut – Perry Refuge (part approx)');
    expect(label('approximate')).toBe('Pells Hut – Perry Refuge (approx)');
    expect(label('osm')).toBe('Pells Hut – Perry Refuge');
  });
  it('leaves the lines as they were', () => {
    expect(withLabelPoints(fc2).features[0]).toBe(fc2.features[0]);
  });
});

describe('trip', () => {
  const day = {
    type: 'Feature' as const,
    properties: { id: 'day-a', label: 'Day A', distanceM: 8400, ascentM: 213, descentM: 387, note: 'Sleep at Perry.' },
    geometry: { type: 'LineString' as const, coordinates: [[19.3, -33.5], [19.32, -33.5]] }
  };
  it('labels each day halfway along with its distance and climb', () => {
    const out = tripLabelPoints({ type: 'FeatureCollection', features: [day] });
    const pt = out.features[1];
    expect((pt.geometry.coordinates as number[])[0]).toBeCloseTo(19.31, 3);
    expect(pt.properties).toMatchObject({ label: 'Day A · 8.4 km · +213 m' });
  });
  it('summarises a day for its popup', () => {
    expect(tripSummary(day)).toEqual({
      title: 'Day A', stats: '8.4 km · ↑213 m ↓387 m', note: 'Sleep at Perry.', water: null, streams: null, source: null
    });
  });
  it('says where to find water, which mapped streams the day crosses, and where the line came from', () => {
    const d = { properties: { ...day.properties, water: 'Fill up at Perry Refuge.', streamsCrossed: 2, streamsSeasonal: 1,
      streamNames: ['Valsrivier'], source: "Route drawn by the group's planner (M2M.gpx)." } };
    expect(tripSummary(d)).toMatchObject({
      water: 'Fill up at Perry Refuge.',
      streams: 'Crosses 2 mapped streams (1 seasonal): Valsrivier',
      source: "Route drawn by the group's planner (M2M.gpx)."
    });
  });
  it('does not call no mapped streams no water', () => {
    const d = { properties: { ...day.properties, streamsCrossed: 0, streamsSeasonal: 0, streamNames: [] } };
    expect(tripSummary(d).streams).toBe('Crosses no streams mapped in OpenStreetMap; small ones often are not.');
  });
});

// Trip files are the hiker's own and stay out of git (.gitignore), so this checks whichever are
// on this computer, and none in CI.
const tripFiles = Object.entries(import.meta.glob('../../../../data/trip-*.geojson', { query: '?raw', import: 'default', eager: true }) as Record<string, string>);
describe.skipIf(tripFiles.length === 0).each(tripFiles)('%s', (_, raw) => {
  const trip = JSON.parse(raw) as typeof fc;
  it.each(trip.features.map((f) => [f.properties.id, f] as const))('%s is a day line with its stats', (_, f) => {
    expect(f.geometry.type).toBe('LineString');
    expect(f.properties.label).toBeTruthy();
    for (const k of ['distanceM', 'ascentM', 'descentM']) expect(typeof (f.properties as Record<string, unknown>)[k]).toBe('number');
  });
});

describe('trip badges', () => {
  it.each([
    ['Day A', 'A'], ['Day B', 'B'], ['Day 1', '1'], ['Day 1 (alt: path)', '1 alt'], ['Day 1 (optional)', '1+'], ['Day 4', '4']
  ])('%s is badged %s', (label, badge) => {
    expect(tripBadge(label)).toBe(badge);
  });
  it('puts the badge on the label point', () => {
    const fc = { type: 'FeatureCollection' as const, features: [{ type: 'Feature' as const,
      properties: { id: 'day-a', label: 'Day A', distanceM: 1000, ascentM: 10, descentM: 0 },
      geometry: { type: 'LineString' as const, coordinates: [[19.3, -33.5], [19.31, -33.5]] } }] };
    expect(tripLabelPoints(fc).features[1].properties).toMatchObject({ badge: 'A' });
  });
});

describe('networkEmphasis', () => {
  it('draws the network faint and thin while the trip shows, so the trip stands out', () => {
    expect(networkEmphasis(true)['line-opacity']).toBeLessThan(0.6);
    expect(networkEmphasis(false)['line-opacity']).toBeGreaterThan(0.8);
  });
});
