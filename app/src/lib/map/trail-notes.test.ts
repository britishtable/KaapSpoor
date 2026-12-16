import { describe, it, expect } from 'vitest';
import { noteFor, type TrailNote } from './trail-notes';

const files = Object.entries(import.meta.glob('../../../../data/trail-notes-*.json', { eager: true, import: 'default' }) as Record<string, { region: string; checked: string; trails: TrailNote[] }>);
const networks = import.meta.glob('../../../../data/network-*.geojson', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;

describe('noteFor', () => {
  const sources = [{ title: 'T', url: 'https://x.org/a' }];
  const list: TrailNote[] = [
    { osmRelation: 7, name: 'A', text: 'Steep.', sources },
    { osmWay: 9, name: 'B', text: 'Sandy.', sources }
  ];
  it("finds a route's note by its OSM relation", () => {
    expect(noteFor(list, { osmRelation: 7 })?.text).toBe('Steep.');
    expect(noteFor(list, { osmRelation: '7' })?.text).toBe('Steep.');
  });
  it("finds a named path's note by its OSM way", () => {
    expect(noteFor(list, { osmWay: 9 })?.text).toBe('Sandy.');
  });
  it('never gives a way the note of a relation with the same number, or the other way round', () => {
    expect(noteFor(list, { osmWay: 7 })).toBeNull();
    expect(noteFor(list, { osmRelation: 9 })).toBeNull();
  });
  it('finds none for a route without one, or a line that is not an OSM route', () => {
    expect(noteFor(list, { osmRelation: 8 })).toBeNull();
    expect(noteFor(list, {})).toBeNull();
  });
});

describe.each(files)('%s', (_, file) => {
  const net = JSON.parse(networks[`../../../../data/network-${file.region}.geojson`] ?? '{"features":[]}') as { features: { properties: { osmRelation?: number; osmWay?: number; name: string } }[] };
  it('was checked on a real date', () => {
    expect(file.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
  it.each(file.trails.map((t) => [t.name, t] as const))('%s is a route on the map, with text and a cited page', (_, t) => {
    expect((t.osmRelation == null) !== (t.osmWay == null)).toBe(true);
    const on = net.features.filter((f) =>
      t.osmRelation != null ? f.properties.osmRelation === t.osmRelation : f.properties.osmRelation == null && f.properties.osmWay === t.osmWay
    );
    expect(on.length).toBeGreaterThan(0);
    expect(on[0].properties.name).toBe(t.name);
    expect(t.text.length).toBeGreaterThan(40);
    expect(t.sources.length).toBeGreaterThan(0);
    for (const s of t.sources) expect(s.url).toMatch(/^https:\/\//);
  });
  it('has one note per route', () => {
    const ids = file.trails.map((t) => (t.osmRelation != null ? `r${t.osmRelation}` : `w${t.osmWay}`));
    expect(new Set(ids).size).toBe(ids.length);
  });
});
