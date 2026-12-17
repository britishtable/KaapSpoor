import { scrambleRange, type GradeRange } from './grade';
import type { RouteIndexEntry } from './types';
import type { Landmark } from '$lib/map/landmarks';

/**
 * What a reader came for. Adding one: its id here, its entry in PURPOSES, and its view in
 * components/purpose-views.ts (the type there wants one for every id).
 */
export type PurposeId = 'multi-day' | 'scrambles' | 'explore';

export const FULL_RANGE: GradeRange = { lo: 1, hi: 5 };

export interface PurposeState {
  id: PurposeId | null;
  /** Scrambles' grade range; the full range for any other purpose. */
  grades: GradeRange;
  /** Explore's kinds turned off, sorted; absent for any other purpose. */
  hidden?: string[];
}

export interface PurposeDef {
  id: PurposeId;
  label: string;
  /** Its one line in the picker. */
  blurb: string;
  /** The routes it lists and the map pins, in its order: none for a purpose that lists no routes. */
  routes(entries: RouteIndexEntry[], p: PurposeState): RouteIndexEntry[];
  /**
   * Whether it lists written-up places. Such a purpose's places draw on the map in their own layer
   * over a quieted base map, and its count waits for the landmark files to load.
   */
  listsPlaces: boolean;
  /** The written-up places it lists and the map draws: none for a purpose that lists no places. */
  places(list: Landmark[], p: PurposeState): Landmark[];
  /** The panel's line when it has nothing to show in `where` (a region or an area). */
  empty(where: string, p: PurposeState): string;
  /**
   * What it does to the base map's landmarks: null leaves them as the reader has them; otherwise
   * every kind but those in `keep` is quieted (`peak` stands for the peak layers).
   */
  landmarks: { keep: string[] } | null;
}

/** A scramble is a route with a guide scramble grade overlapping the range; OSM difficulty never makes one. */
export function isScramble(e: Pick<RouteIndexEntry, 'grade'>, grades: GradeRange): boolean {
  const g = scrambleRange(e.grade);
  return g !== null && g.lo <= grades.hi && g.hi >= grades.lo;
}

function scrambleRoutes(entries: RouteIndexEntry[], p: PurposeState): RouteIndexEntry[] {
  const key = (e: RouteIndexEntry) => scrambleRange(e.grade)!;
  return entries
    .filter((e) => isScramble(e, p.grades))
    .sort((a, b) => key(a).lo - key(b).lo || key(a).hi - key(b).hi || a.title.localeCompare(b.title));
}

/** A multi-day hike is a route entry that carries `multiDay` (scripts/multi-day.ts). */
const multiDayRoutes = (entries: RouteIndexEntry[]): RouteIndexEntry[] =>
  entries.filter((e) => e.multiDay).sort((a, b) => a.title.localeCompare(b.title));

export const PURPOSES: PurposeDef[] = [
  {
    // First, as the design's picker lists it. Its own map (the days, nights and waypoints of the hike
    // opened) is drawn by MapView from the open hike, not from here.
    id: 'multi-day', label: 'Multi-day hikes', blurb: 'Hut-to-hut and overnight routes',
    routes: multiDayRoutes,
    listsPlaces: false,
    places: () => [],
    empty: (where) => `No multi-day hikes in ${where} yet.`,
    // The design's table: huts, camps, water, passes and peaks played up; a shelter is a place to sleep too.
    landmarks: { keep: ['hut', 'shelter', 'camp', 'water', 'pass', 'peak', 'place'] }
  },
  {
    id: 'scrambles', label: 'Scrambles', blurb: 'Graded routes, by how hard you want',
    routes: scrambleRoutes,
    listsPlaces: false,
    places: () => [],
    empty: (where) => `No scrambles at this grade in ${where}.`,
    landmarks: null
  },
  {
    // "Worth exploring" is "something is written about it": every entry in landmarks-<region>.json.
    id: 'explore', label: 'Explore', blurb: 'Places with a story: huts, ruins, caves, wrecks, waterfalls',
    // Route lines and pins are what Explore quiets (the design's table).
    routes: () => [],
    listsPlaces: true,
    places: (list, p) => (p.hidden?.length ? list.filter((l) => !p.hidden!.includes(l.kind)) : list),
    empty: (where, p) => (p.hidden?.length ? `No places of the kinds chosen in ${where}.` : `No places with a write-up in ${where}.`),
    landmarks: { keep: [] }
  }
];

export const EVERYTHING = { label: 'Everything', blurb: 'The whole map' };

export const purposeDef = (id: PurposeId | null): PurposeDef | null => PURPOSES.find((p) => p.id === id) ?? null;

function parseGrades(raw: string | null): GradeRange {
  const m = raw?.match(/^([1-5])(?:-([1-5]))?$/);
  if (!m) return FULL_RANGE;
  const lo = Number(m[1]);
  const hi = m[2] ? Number(m[2]) : lo;
  return lo <= hi ? { lo, hi } : FULL_RANGE;
}

/** Kinds named in the address: lower-case words only, each once, sorted; anything else is dropped. */
function parseHidden(raw: string | null): string[] {
  const kinds = (raw ?? '').split(',').filter((k) => /^[a-z_]+$/.test(k));
  return [...new Set(kinds)].sort();
}

export function purposeFromUrl(url: URL): PurposeState {
  const id = PURPOSES.find((p) => p.id === url.searchParams.get('for'))?.id ?? null;
  if (!id) return { id: null, grades: FULL_RANGE };
  if (id === 'explore') return { id, grades: FULL_RANGE, hidden: parseHidden(url.searchParams.get('hide')) };
  if (id === 'scrambles') return { id, grades: parseGrades(url.searchParams.get('grades')) };
  return { id, grades: FULL_RANGE };
}

export function homeHref(base: string, at: { area: string | null; purpose: PurposeState }): string {
  const q = new URLSearchParams();
  if (at.area) q.set('area', at.area);
  if (at.purpose.id) {
    q.set('for', at.purpose.id);
    const { lo, hi } = at.purpose.grades;
    if (lo !== FULL_RANGE.lo || hi !== FULL_RANGE.hi) q.set('grades', lo === hi ? String(lo) : `${lo}-${hi}`);
    if (at.purpose.hidden?.length) q.set('hide', at.purpose.hidden.join(','));
  }
  const query = q.toString();
  return `${base}/${query ? `?${query}` : ''}`;
}

/** The routes the purpose lists and the map pins, in its order; every route, as it came, with none on. */
export function purposeRows(entries: RouteIndexEntry[], p: PurposeState): RouteIndexEntry[] {
  const def = purposeDef(p.id);
  return def ? def.routes(entries, p) : entries;
}

/** The written-up places the purpose lists and the map draws; none with no purpose on. */
export function purposePlaces(list: Landmark[], p: PurposeState): Landmark[] {
  return purposeDef(p.id)?.places(list, p) ?? [];
}

/** All a purpose has in a region, nothing turned off: its routes and its places. */
export function purposeCount(entries: RouteIndexEntry[], id: PurposeId, places: Landmark[] = []): number {
  const p: PurposeState = { id, grades: FULL_RANGE };
  return purposeRows(entries, p).length + purposePlaces(places, p).length;
}

export interface Elsewhere {
  regionId: string;
  regionName: string;
  count: number;
}

/**
 * For each purpose, the other region with the most matches, to offer when the open region has
 * none. The open region is never offered, and a purpose with no matches anywhere else is left out.
 */
export function purposeElsewhere(
  regions: { id: string; label: string; entries: RouteIndexEntry[]; places?: Landmark[] }[],
  openRegionId: string
): Partial<Record<PurposeId, Elsewhere>> {
  const out: Partial<Record<PurposeId, Elsewhere>> = {};
  for (const p of PURPOSES) {
    for (const r of regions) {
      if (r.id === openRegionId) continue;
      const count = purposeCount(r.entries, p.id, r.places);
      const best = out[p.id];
      if (count > 0 && (best === undefined || count > best.count)) out[p.id] = { regionId: r.id, regionName: r.label, count };
    }
  }
  return out;
}

export function toggleGrade(range: GradeRange, g: number): GradeRange {
  // Only the five grades there are: anything else leaves the range as it was.
  if (!Number.isInteger(g) || g < FULL_RANGE.lo || g > FULL_RANGE.hi) return range;
  if (g < range.lo) return { lo: g, hi: range.hi };
  if (g > range.hi) return { lo: range.lo, hi: g };
  if (range.lo === range.hi) return range;
  if (g === range.lo) return { lo: range.lo + 1, hi: range.hi };
  if (g === range.hi) return { lo: range.lo, hi: range.hi - 1 };
  return { lo: g, hi: g };
}

export function stepUp(done: RouteIndexEntry[]): GradeRange | null {
  const his = done.map((e) => scrambleRange(e.grade)?.hi).filter((h): h is number => h !== undefined);
  if (his.length === 0) return null;
  const next = Math.max(...his) + 1;
  return next > FULL_RANGE.hi ? null : { lo: next, hi: next };
}
