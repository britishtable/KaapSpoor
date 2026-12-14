import { describe, it, expect } from 'vitest';
import { noteFor, type TrailNote } from './trail-notes';

const files = Object.entries(import.meta.glob('../../../../data/trail-notes-*.json', { eager: true, import: 'default' }) as Record<string, { region: string; checked: string; trails: TrailNote[] }>);
const networks = import.meta.glob('../../../../data/network-*.geojson', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

describe('noteFor', () => {
  const list: TrailNote[] = [{ osmRelation: 7, name: 'A', text: 'Steep.', sources: [{ title: 'T', url: 'https://x.org/a' }] }];
  it("finds a route's note by its OSM relation", () => {
    expect(noteFor(list, 7)?.text).toBe('Steep.');
  });
  it('finds none for a route without one, or a line that is not an OSM route', () => {
    expect(noteFor(list, 8)).toBeNull();
    expect(noteFor(list, undefined)).toBeNull();
  });
});

describe.each(files)('%s', (_, file) => {
  const net = JSON.parse(networks[`../../../../data/network-${file.region}.geojson`] ?? '{"features":[]}') as { features: { properties: { osmRelation?: number; name: string } }[] };
  it('was checked on a real date', () => {
    expect(file.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it.each(file.trails.map((t) => [t.name, t] as const))('%s is a route on the map, with text and a cited page', (_, t) => {
    const on = net.features.filter((f) => f.properties.osmRelation === t.osmRelation);
    expect(on.length).toBeGreaterThan(0);
    expect(on[0].properties.name).toBe(t.name);
    expect(t.text.length).toBeGreaterThan(40);
    expect(t.sources.length).toBeGreaterThan(0);
    for (const s of t.sources) expect(s.url).toMatch(/^https:\/\//);
  });
  it('has one note per route', () => {
    const ids = file.trails.map((t) => t.osmRelation);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
