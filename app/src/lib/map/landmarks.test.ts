import { describe, expect, it } from 'vitest';
import raw from '../../../../data/landmarks-hex-river.json?raw';
import { landmarkFor, landmarkPopup, type Landmark } from './landmarks';
import { regionById } from './region';

const data = JSON.parse(raw) as { landmarks: Landmark[] };

describe('data/landmarks-hex-river.json', () => {
  it.each(data.landmarks.map((l) => [l.name, l] as const))('%s has text, sources and a place in the region', (_, l) => {
    expect(l.text.length).toBeGreaterThan(20);
    expect(l.sources.length).toBeGreaterThan(0);
    for (const s of l.sources) expect(s.url).toMatch(/^https?:\/\//);
    const b = regionById('hex-river').bbox;
    expect(l.lon).toBeGreaterThanOrEqual(b.west);
    expect(l.lon).toBeLessThanOrEqual(b.east);
    expect(l.lat).toBeGreaterThanOrEqual(b.south);
    expect(l.lat).toBeLessThanOrEqual(b.north);
  });
});

describe('landmarkFor', () => {
  const L = (name: string, lon: number, lat: number): Landmark => ({ name, kind: 'peak', lon, lat, text: 'x'.repeat(30), sources: [] });
  const list = [L('Waaihoek Peak', 19.3165, -33.4715), L('Pells Hut', 19.3196, -33.4883)];
  it('finds the landmark at the tapped feature even when OSM names it differently', () => {
    expect(landmarkFor(list, { name: 'Waaihoekpiek', lon: 19.3166, lat: -33.4716 })?.name).toBe('Waaihoek Peak');
  });
  it('finds nothing for a feature far from every landmark', () => {
    expect(landmarkFor(list, { name: 'Elsewhere', lon: 19.5, lat: -33.5 })).toBeNull();
  });
  it('prefers the same name over a nearer different one', () => {
    const two = [L('Hoare Hut', 19.3205, -33.4821), L('Mamacos Hut', 19.3179, -33.478)];
    expect(landmarkFor(two, { name: 'Mamacos Hut', lon: 19.3195, lat: -33.481 })?.name).toBe('Mamacos Hut');
  });
});

describe('landmarkPopup', () => {
  it('shows the description and where it comes from', () => {
    const l: Landmark = { name: 'Perry Refuge', kind: 'hut', lon: 0, lat: 0, text: 'A small emergency shelter.', sources: [{ title: 'Perry Refuge - MCSA', url: 'https://www.mcsacapetown.co.za/perry-refuge/' }] };
    expect(landmarkPopup(l, { name: 'Perry Refuge', ele: null })).toEqual({
      title: 'Perry Refuge', sub: 'Hut', text: 'A small emergency shelter.',
      sources: [{ title: 'Perry Refuge - MCSA', host: 'mcsacapetown.co.za', url: 'https://www.mcsacapetown.co.za/perry-refuge/' }]
    });
  });
  it('says so when nothing published was found, and still gives the height', () => {
    expect(landmarkPopup(null, { name: 'Conical Peak', ele: '2045', kind: 'peak' })).toEqual({
      title: 'Conical Peak', sub: 'Peak · 2,045 m', text: null, sources: []
    });
  });
});
