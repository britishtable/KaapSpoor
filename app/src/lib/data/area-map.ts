import { slugify } from './ids';
import { summariseGrade } from './grade';
import type { RouteIndexEntry } from './types';
import type { FilterOptions } from './filter';

export interface AreaDef {
  id: string;
  name: string;
  short: string;
  parent: string | null;
  color: string;
  overview: string;
  popular: { routeId: string; sources: { title: string; url?: string; note?: string }[] }[];
}

/** The shape of data/areas.json, in panel order. */
export interface AreasFile {
  areas: AreaDef[];
}

const TABLE_MOUNTAIN = 'table-mountain';

/** A route's area id is its route-id prefix, so membership never depends on coords. */
export function areaIdOf(entry: Pick<RouteIndexEntry, 'area'>): string {
  return entry.area.slice(0, 2).map(slugify).join('--');
}

export function routesInArea(entries: RouteIndexEntry[], areaId: string): RouteIndexEntry[] {
  const id = (e: RouteIndexEntry) => areaIdOf(e);
  if (areaId === TABLE_MOUNTAIN) {
    return entries.filter((e) => id(e) === TABLE_MOUNTAIN || id(e).startsWith(`${TABLE_MOUNTAIN}--`));
  }
  return entries.filter((e) => id(e) === areaId);
}

export interface AreaSummary {
  routes: number;
  withLines: number;
  grades: { low: string; high: string } | null;
}

/** Leading number of a level ("3-4" -> 3); null for lettered grades. */
function levelRank(level: string): number | null {
  const m = level.match(/^\d+/);
  return m ? Number(m[0]) : null;
}

export function areaSummary(entries: RouteIndexEntry[], areaId: string): AreaSummary {
  const inArea = routesInArea(entries, areaId);
  const levels = inArea
    .map((e) => summariseGrade(e.grade).level)
    .filter((l): l is string => l !== null)
    .map((level) => ({ level, rank: levelRank(level) }))
    .filter((l): l is { level: string; rank: number } => l.rank !== null)
    .sort((a, b) => a.rank - b.rank);
  return {
    routes: inArea.length,
    withLines: inArea.filter((e) => e.hasLine).length,
    grades: levels.length ? { low: levels[0].level, high: levels[levels.length - 1].level } : null
  };
}

export type AreaLevel =
  | { kind: 'top' }
  | { kind: 'sides' }
  | { kind: 'inside'; areaId: string };

export function levelFor(areaId: string | null, areas: AreaDef[]): AreaLevel {
  if (areaId === null || !areas.some((a) => a.id === areaId)) return { kind: 'top' };
  if (areaId === TABLE_MOUNTAIN) return { kind: 'sides' };
  return { kind: 'inside', areaId };
}

export function washIds(level: AreaLevel, areas: AreaDef[]): string[] {
  if (level.kind === 'top') return areas.filter((a) => a.parent === null).map((a) => a.id);
  if (level.kind === 'sides') return areas.filter((a) => a.parent === TABLE_MOUNTAIN).map((a) => a.id);
  return [];
}

export function pinEntries(args: {
  level: AreaLevel;
  shown: RouteIndexEntry[];
  browsing: boolean;
  selectedId: string | null;
}): RouteIndexEntry[] {
  const { level, shown, browsing, selectedId } = args;
  const base =
    level.kind === 'inside'
      ? routesInArea(shown, level.areaId).filter((e) => !e.hasLine)
      : browsing
        ? shown
        : [];
  if (selectedId === null || base.some((e) => e.id === selectedId)) return base;
  const selected = shown.find((e) => e.id === selectedId);
  return selected ? [...base, selected] : base;
}

export function trailRouteIds(level: AreaLevel, shown: RouteIndexEntry[]): string[] {
  if (level.kind !== 'inside') return [];
  return routesInArea(shown, level.areaId).filter((e) => e.hasLine).map((e) => e.id);
}

/**
 * Whether the reader is looking for routes themselves, so every matching
 * route's pin shows, as before areas: searching, choosing a status or
 * location filter (on the live site those filter the opening map's pins),
 * or zoomed past where this level's washes help. `washMaxZoom` is the
 * level's own threshold (area-style's washMaxZoom), the one the washes fade
 * by, so pins never appear while the washes are still at full strength.
 */
export function isBrowsing(args: {
  opts: FilterOptions;
  zoom: number;
  washMaxZoom: number;
}): boolean {
  const { opts, zoom, washMaxZoom } = args;
  return opts.query.trim() !== '' || opts.status !== 'all' || opts.located !== 'all' || zoom >= washMaxZoom;
}
