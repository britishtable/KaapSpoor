import type { AreaDef } from '../data/area-map';
import type { RouteIndexEntry } from '../data/types';

/** Shared fixtures for the area component tests. Not a test file itself. */
export function entry(id: string, area: string[], over: Partial<RouteIndexEntry> = {}): RouteIndexEntry {
  return { id, title: id, area, coords: null, coordsSource: null, coordsAccuracyM: null, coordsOsm: null,
    mentionedPaths: [], hasLine: false,
    grade: null, gradeSource: null, graded: false, time: null, heightGain: null, isFullEntry: true, source: 'mountain-meanders', difficulty: null, ...over };
}

export function def(id: string, short: string, parent: string | null, over: Partial<AreaDef> = {}): AreaDef {
  return { id, name: short, short, parent, color: '#a08a2e', overview: `${short} overview.`, popular: [], ...over };
}

export const AREAS: AreaDef[] = [
  def('table-mountain', 'Table Mountain', null, { color: '#9c5b3c' }),
  def('table-mountain--atlantic-west', 'Twelve Apostles', 'table-mountain', { name: 'Atlantic (West)' }),
  def('peninsula--hout-bay', 'Hout Bay', null),
  def('peninsula--chapmans-peak-drive-noordhoek', "Chapman's Peak", null),
  def('peninsula--silvermine', 'Silvermine', null, {
    popular: [
      { routeId: 'peninsula--silvermine--a', sources: [] },
      { routeId: 'peninsula--silvermine--b', sources: [] },
      { routeId: 'peninsula--silvermine--c', sources: [] }
    ]
  }),
  def('peninsula--simonstown', "Simon's Town", null)
];

export const ENTRIES: RouteIndexEntry[] = [
  entry('table-mountain--atlantic-west--k', ['Table-Mountain', 'atlantic-west'], { title: 'Kasteelspoort', grade: '2 **', hasLine: true }),
  entry('table-mountain--atlantic-west--l', ['Table-Mountain', 'atlantic-west'], { title: 'Llandudno Ravine', grade: '4 *' }),
  entry('table-mountain--back-table-ie-top', ['Table-Mountain'], { title: 'Back Table' }),
  entry('peninsula--hout-bay--x', ['peninsula', 'hout-bay'], { title: 'Suther Peak' }),
  entry('peninsula--silvermine--a', ['peninsula', 'silvermine'], { title: 'Circuit of the Ridges', grade: '1 *' }),
  entry('peninsula--silvermine--b', ['peninsula', 'silvermine'], { title: 'Steenberg Buttress', grade: '5 **' }),
  entry('peninsula--silvermine--c', ['peninsula', 'silvermine'], { title: 'Kalk Bay Kam', grade: '3' })
];
