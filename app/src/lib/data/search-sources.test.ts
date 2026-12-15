import { describe, expect, it } from 'vitest';
import { loadPlaces, routeAndAreaSources } from './search-sources';
import type { RouteIndexEntry } from './types';
import type { AreaDef } from './area-map';

const entry = (id: string, title: string, area: string[], coords: { lat: number; lon: number } | null, grade: string | null = '3 ***'): RouteIndexEntry => ({
  id, title, area, coords: coords ? { ...coords, zoom: 15 } : null, coordsSource: coords ? 'crawl' : null, coordsAccuracyM: null, coordsOsm: null,
  mentionedPaths: [], hasLine: false, grade, gradeSource: grade ? 'label' : null, graded: !!grade, time: null, heightGain: null,
  isFullEntry: true, source: 'mountain-meanders', difficulty: null
});
const area = (id: string, name: string, parent: string | null): AreaDef => ({ id, name, short: name, parent, color: '#000', overview: '', popular: [] });

const entries = [
  entry('tm-aw-a', 'Blind Gully', ['Table-Mountain', 'atlantic-west'], { lat: -33.97, lon: 18.39 }),
  entry('tm-aw-b', 'Nowhere Gully', ['Table-Mountain', 'atlantic-west'], null, null),
  { ...entry('hex-1', 'Pells Hut – Waaihoek Peak', ['hex-river'], { lat: -33.4, lon: 19.6 }, null), aliases: ['Waaihoek'] },
  entry('cc-1', 'Swartberg Gully', ['cape-country', 'cape-karoo'], { lat: -33.35, lon: 22.05 })
];
const areas = [area('table-mountain', 'Table Mountain', null), area('table-mountain--atlantic-west', 'Atlantic (West)', 'table-mountain'), area('peninsula--empty', 'Empty', null)];

describe('routeAndAreaSources', () => {
  const got = routeAndAreaSources(entries, areas);
  const route = (id: string) => got.routes.find((r) => r.id === id);

  it('places a route in the region its ground is in', () => {
    expect(route('tm-aw-a')!.regionId).toBe('cape-town');
    expect(route('hex-1')!.regionId).toBe('hex-river');
  });
  it("places an unlocated route with its area's region", () => expect(route('tm-aw-b')!.regionId).toBe('cape-town'));
  it('leaves out a route no region covers', () => expect(route('cc-1')).toBeUndefined());
  it('says where a route is and how hard, leaving out what is not known', () => {
    expect(route('tm-aw-a')!.detail).toBe('Atlantic (West) · grade 3');
    expect(route('tm-aw-b')!.detail).toBe('Atlantic (West)');
    expect(route('hex-1')!.detail).toBe('');
  });
  it('carries the other names', () => expect(route('hex-1')!.aliases).toEqual(['Waaihoek']));
  it('lists the areas that have routes, with their parent and count', () => {
    expect(got.areas).toEqual([
      { id: 'table-mountain', name: 'Table Mountain', regionId: 'cape-town', detail: '2 routes' },
      { id: 'table-mountain--atlantic-west', name: 'Atlantic (West)', regionId: 'cape-town', detail: 'Table Mountain · 2 routes' }
    ]);
  });
  it('lists every region', () => expect(got.regions.map((r) => r.id).sort()).toEqual(['cape-town', 'hex-river']));
});

describe('loadPlaces', () => {
  const file = (name: string) => ({ ok: true, json: async () => ({ landmarks: [{ name, kind: 'hut', lon: 19, lat: -33, text: 't', sources: [] }] }) });
  it("reads every region's landmarks, with what each is", async () => {
    const fetchFn = (async (url: string) => file(url.includes('hex-river') ? 'Thomas Hut' : 'MCSA Hut')) as unknown as typeof fetch;
    const got = await loadPlaces(fetchFn, '/base');
    expect(got).toContainEqual({ name: 'Thomas Hut', kind: 'hut', kindLabel: 'Hut', lon: 19, lat: -33, regionId: 'hex-river' });
    expect(got).toContainEqual({ name: 'MCSA Hut', kind: 'hut', kindLabel: 'Hut', lon: 19, lat: -33, regionId: 'cape-town' });
  });
  it('asks under the base path', async () => {
    const asked: string[] = [];
    await loadPlaces((async (url: string) => { asked.push(url); return file('x'); }) as unknown as typeof fetch, '/KaapSpoor');
    expect(asked.sort()).toEqual(['/KaapSpoor/data/landmarks-cape-town.json', '/KaapSpoor/data/landmarks-hex-river.json']);
  });
  it('skips a file that is not there, and keeps the rest', async () => {
    const fetchFn = (async (url: string) => (url.includes('hex-river') ? { ok: false, status: 404 } : file('MCSA Hut'))) as unknown as typeof fetch;
    expect((await loadPlaces(fetchFn, '')).map((p) => p.name)).toEqual(['MCSA Hut']);
  });
  it('is empty, not an error, with no connection', async () => {
    const fetchFn = (async () => { throw new TypeError('offline'); }) as unknown as typeof fetch;
    expect(await loadPlaces(fetchFn, '')).toEqual([]);
  });
});
