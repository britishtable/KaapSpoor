import { scrambleRange, type GradeRange } from './grade';
import type { RouteIndexEntry } from './types';

export type PurposeId = 'scrambles';

export interface PurposeDef {
  id: PurposeId;
  label: string;
  blurb: string;
}

export const PURPOSES: PurposeDef[] = [
  { id: 'scrambles', label: 'Scrambles', blurb: 'Graded routes, by how hard you want' }
];

export const EVERYTHING = { label: 'Everything', blurb: 'The whole map' };

export const FULL_RANGE: GradeRange = { lo: 1, hi: 5 };

export interface PurposeState {
  id: PurposeId | null;
  grades: GradeRange;
}

function parseGrades(raw: string | null): GradeRange {
  const m = raw?.match(/^([1-5])(?:-([1-5]))?$/);
  if (!m) return FULL_RANGE;
  const lo = Number(m[1]);
  const hi = m[2] ? Number(m[2]) : lo;
  return lo <= hi ? { lo, hi } : FULL_RANGE;
}

export function purposeFromUrl(url: URL): PurposeState {
  const id = PURPOSES.find((p) => p.id === url.searchParams.get('for'))?.id ?? null;
  if (!id) return { id: null, grades: FULL_RANGE };
  return { id, grades: parseGrades(url.searchParams.get('grades')) };
}

export function homeHref(base: string, at: { area: string | null; purpose: PurposeState }): string {
  const q = new URLSearchParams();
  if (at.area) q.set('area', at.area);
  if (at.purpose.id) {
    q.set('for', at.purpose.id);
    const { lo, hi } = at.purpose.grades;
    if (lo !== FULL_RANGE.lo || hi !== FULL_RANGE.hi) q.set('grades', lo === hi ? String(lo) : `${lo}-${hi}`);
  }
  const query = q.toString();
  return `${base}/${query ? `?${query}` : ''}`;
}

/** A scramble is a route with a guide scramble grade overlapping the range; OSM difficulty never makes one. */
export function isScramble(e: Pick<RouteIndexEntry, 'grade' | 'source'>, grades: GradeRange): boolean {
  const g = scrambleRange(e.grade);
  return g !== null && g.lo <= grades.hi && g.hi >= grades.lo;
}

export function purposeRows(entries: RouteIndexEntry[], p: PurposeState): RouteIndexEntry[] {
  if (p.id !== 'scrambles') return entries;
  const key = (e: RouteIndexEntry) => scrambleRange(e.grade)!;
  return entries
    .filter((e) => isScramble(e, p.grades))
    .sort((a, b) => key(a).lo - key(b).lo || key(a).hi - key(b).hi || a.title.localeCompare(b.title));
}

export function purposeCount(entries: RouteIndexEntry[], id: PurposeId): number {
  return purposeRows(entries, { id, grades: FULL_RANGE }).length;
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
  regions: { id: string; label: string; entries: RouteIndexEntry[] }[],
  openRegionId: string
): Partial<Record<PurposeId, Elsewhere>> {
  const out: Partial<Record<PurposeId, Elsewhere>> = {};
  for (const p of PURPOSES) {
    for (const r of regions) {
      if (r.id === openRegionId) continue;
      const count = purposeCount(r.entries, p.id);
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
