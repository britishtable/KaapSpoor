import { describe, it, expect } from 'vitest';
import {
  areaIdOf, routesInArea, areaSummary, levelFor, washIds, pinEntries, trailRouteIds, isBrowsing,
  type AreaDef
} from './area-map';
import type { RouteIndexEntry } from './types';

function entry(id: string, area: string[], over: Partial<RouteIndexEntry> = {}): RouteIndexEntry {
  return { id, title: id, area, coords: null, coordsSource: null, coordsAccuracyM: null, coordsOsm: null,
    mentionedPaths: [],
    hasLine: false,
    grade: null, gradeSource: null, graded: false, time: null, heightGain: null, isFullEntry: true, source: 'mountain-meanders', difficulty: null, ...over };
}

function def(id: string, parent: string | null): AreaDef {
  return { id, name: id, short: id, parent, color: '#000', overview: '', popular: [] };
}

const areas: AreaDef[] = [
  def('table-mountain', null),
  def('peninsula--simonstown', null),
  def('peninsula--noordhoek', null),
  def('table-mountain--atlantic-west', 'table-mountain'),
  def('table-mountain--back-table', 'table-mountain')
];

const side = entry('table-mountain--atlantic-west--a', ['Table-Mountain', 'atlantic-west'], { hasLine: true });
const back = entry('table-mountain--back-table--b', ['Table-Mountain', 'back-table']);
const outlier = entry('peninsula--simonstown--k', ['peninsula', 'simonstown'], {
  coords: { lon: 18.323, lat: -34.148 } as RouteIndexEntry['coords']
});
const other = entry('peninsula--noordhoek--n', ['peninsula', 'noordhoek']);
const all = [side, back, outlier, other];

describe('areaIdOf', () => {
  it('joins the first two slugified segments', () => {
    expect(areaIdOf({ area: ['Table-Mountain', 'atlantic-west'] })).toBe('table-mountain--atlantic-west');
    expect(areaIdOf({ area: ['Table-Mountain'] })).toBe('table-mountain');
  });
});

describe('routesInArea', () => {
  it('table-mountain includes the sides and the Back Table', () => {
    const ids = routesInArea(all, 'table-mountain').map((e) => e.id);
    expect(ids).toEqual([side.id, back.id]);
  });
  it('membership never reads coords', () => {
    expect(routesInArea(all, 'peninsula--simonstown')).toEqual([outlier]);
  });
});

describe('areaSummary', () => {
  it('counts routes, lines and grade range', () => {
    const es = [
      entry('table-mountain--x--1', ['Table-Mountain', 'x'], { grade: '1 ***', hasLine: true }),
      entry('table-mountain--x--2', ['Table-Mountain', 'x'], { grade: '3 **' }),
      entry('table-mountain--x--3', ['Table-Mountain', 'x'], { grade: '5 ****', hasLine: true })
    ];
    expect(areaSummary(es, 'table-mountain')).toEqual({
      routes: 3, withLines: 2, grades: { low: '1', high: '5' }
    });
  });
  it('gives null grades when none parse', () => {
    expect(areaSummary([entry('table-mountain--x--1', ['Table-Mountain', 'x'], { grade: 'Moderate walk' })], 'table-mountain').grades).toBeNull();
    expect(areaSummary([], 'table-mountain')).toEqual({ routes: 0, withLines: 0, grades: null });
  });
});

describe('levelFor and washIds', () => {
  it('maps ids to levels', () => {
    expect(levelFor('nonsense', areas)).toEqual({ kind: 'top' });
    expect(levelFor(null, areas)).toEqual({ kind: 'top' });
    expect(levelFor('table-mountain', areas)).toEqual({ kind: 'sides' });
    expect(levelFor('peninsula--simonstown', areas)).toEqual({ kind: 'inside', areaId: 'peninsula--simonstown' });
  });
  it('washes top-level areas, then the sides, then nothing', () => {
    expect(washIds({ kind: 'top' }, areas)).toEqual(['table-mountain', 'peninsula--simonstown', 'peninsula--noordhoek']);
    expect(washIds({ kind: 'sides' }, areas)).toEqual(['table-mountain--atlantic-west', 'table-mountain--back-table']);
    expect(washIds({ kind: 'inside', areaId: 'x' }, areas)).toEqual([]);
  });
});

describe('pinEntries', () => {
  const inside = { kind: 'inside', areaId: 'table-mountain--atlantic-west' } as const;
  const lined = entry('table-mountain--atlantic-west--l', ['Table-Mountain', 'atlantic-west'], { hasLine: true });
  const unlined = entry('table-mountain--atlantic-west--u', ['Table-Mountain', 'atlantic-west']);
  const shown = [lined, unlined, outlier];

  it('top shows pins only while browsing', () => {
    expect(pinEntries({ level: { kind: 'top' }, shown, browsing: false, selectedId: null })).toEqual([]);
    expect(pinEntries({ level: { kind: 'top' }, shown, browsing: true, selectedId: null })).toEqual(shown);
  });
  it('inside excludes lined routes and other areas', () => {
    expect(pinEntries({ level: inside, shown, browsing: true, selectedId: null })).toEqual([unlined]);
  });
  it('always includes the selected entry exactly once', () => {
    const out = pinEntries({ level: inside, shown, browsing: false, selectedId: lined.id });
    expect(out.map((e) => e.id)).toEqual([unlined.id, lined.id]);
    const again = pinEntries({ level: inside, shown, browsing: false, selectedId: unlined.id });
    expect(again.map((e) => e.id)).toEqual([unlined.id]);
    expect(pinEntries({ level: { kind: 'top' }, shown, browsing: true, selectedId: outlier.id }).filter((e) => e.id === outlier.id)).toHaveLength(1);
  });
  it('gives [] for an area emptied by filtering', () => {
    expect(pinEntries({ level: inside, shown: [], browsing: true, selectedId: null })).toEqual([]);
    expect(trailRouteIds(inside, [])).toEqual([]);
  });
});

describe('trailRouteIds', () => {
  it('inside lists lined routes of the area only', () => {
    const lined = entry('a--b--1', ['a', 'b'], { hasLine: true });
    const unlined = entry('a--b--2', ['a', 'b']);
    const elsewhere = entry('a--c--3', ['a', 'c'], { hasLine: true });
    expect(trailRouteIds({ kind: 'inside', areaId: 'a--b' }, [lined, unlined, elsewhere])).toEqual([lined.id]);
    expect(trailRouteIds({ kind: 'top' }, [lined])).toEqual([]);
  });
});

describe('isBrowsing', () => {
  const none = { query: '', status: 'all', located: 'all' } as const;

  it('is off at the opening level with no search, no filter and a low zoom', () => {
    expect(isBrowsing({ opts: none, zoom: 10, washMaxZoom: 12 })).toBe(false);
  });
  it('is on while searching', () => {
    expect(isBrowsing({ opts: { ...none, query: 'gorge' }, zoom: 10, washMaxZoom: 12 })).toBe(true);
    expect(isBrowsing({ opts: { ...none, query: '   ' }, zoom: 10, washMaxZoom: 12 })).toBe(false);
  });
  it('is on when a status or location filter is chosen, as on the live site', () => {
    expect(isBrowsing({ opts: { ...none, status: 'done' }, zoom: 10, washMaxZoom: 12 })).toBe(true);
    expect(isBrowsing({ opts: { ...none, status: 'todo' }, zoom: 10, washMaxZoom: 12 })).toBe(true);
    expect(isBrowsing({ opts: { ...none, located: 'unmapped' }, zoom: 10, washMaxZoom: 12 })).toBe(true);
    expect(isBrowsing({ opts: { ...none, located: 'mapped' }, zoom: 10, washMaxZoom: 12 })).toBe(true);
  });
  it("is on from the level's own wash threshold", () => {
    expect(isBrowsing({ opts: none, zoom: 11.99, washMaxZoom: 12 })).toBe(false);
    expect(isBrowsing({ opts: none, zoom: 12, washMaxZoom: 12 })).toBe(true);
    // The Table Mountain fit at 1920x1080 (z12.55) is not browsing at the sides level.
    expect(isBrowsing({ opts: none, zoom: 12.55, washMaxZoom: 13.5 })).toBe(false);
  });
});
