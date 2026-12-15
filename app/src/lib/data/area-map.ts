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
const GROUPINGS = new Set(['cape-country--winelands']);

/** A route's area id is its route-id prefix, so membership never depends on coords. */
/** The leading part of a route's guide path that names its area: two levels, three under a grouping. */
export function areaPathOf(entry: Pick<RouteIndexEntry, 'area'>): string[] {
  const two = entry.area.slice(0, 2);
  // The guide's "Winelands" chapter groups several mountain areas; the area is the level below it.
  return GROUPINGS.has(two.map(slugify).join('--')) && entry.area.length > 2 ? entry.area.slice(0, 3) : two;
}

export function areaIdOf(entry: Pick<RouteIndexEntry, 'area'>): string {
  return areaPathOf(entry).map(slugify).join('--');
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

/**
 * Is this route listed on its own, outside every area? One filed under the region itself
 * (scripts/trails.ts), or one whose guide area has no definition: a region with a single guide
 * area (the Cederberg) has no washes and lists its routes flat.
 */
export function isLoneRoute(entry: Pick<RouteIndexEntry, 'area'>, regionId: string, defined: Set<string>): boolean {
  const id = areaIdOf(entry);
  return id === regionId || (id.includes('--') && !defined.has(id));
}

/**
 * The areas that are this region's: each holds at least one of the region's routes (`entries`),
 * and at least half of all its routes (`all`, every region's) are the region's. A region shows
 * no wash for a neighbour's area, even where one route of it falls in the overlap of two maps.
 */
export function areasWithRoutes(areas: AreaDef[], entries: RouteIndexEntry[], all: RouteIndexEntry[] = entries): AreaDef[] {
  return areas.filter((a) => {
    const here = routesInArea(entries, a.id).length;
    return here > 0 && here * 2 >= routesInArea(all, a.id).length;
  });
}

export function washIds(level: AreaLevel, areas: AreaDef[]): string[] {
  if (level.kind === 'top') return areas.filter((a) => a.parent === null).map((a) => a.id);
  if (level.kind === 'sides') return areas.filter((a) => a.parent === TABLE_MOUNTAIN).map((a) => a.id);
  return [];
}

/** "1 route", "43 routes". */
export function routesLabel(n: number): string {
  return `${n} ${n === 1 ? 'route' : 'routes'}`;
}

/**
 * The area the panel offers to go into, from where the map is looking: the one under the
 * map's centre once zoomed past the washes. Never the level the reader is already on.
 */
export function offeredArea(args: {
  pastWashes: boolean;
  level: AreaLevel;
  filtering: boolean;
  viewArea: string | null;
  areaId: string | null;
  routeCount: number;
}): string | null {
  const { pastWashes, level, filtering, viewArea, areaId, routeCount } = args;
  if (!pastWashes || level.kind === 'inside' || filtering) return null;
  if (viewArea === null || viewArea === areaId || routeCount === 0) return null;
  return viewArea;
}

/** Filtering the list: a status or location filter is chosen. */
export function isFiltering(opts: FilterOptions): boolean {
  return opts.status !== 'all' || opts.located !== 'all';
}

/**
 * Whether the map is zoomed past where this level's washes help, so the routes
 * themselves draw. `washMaxZoom` is the level's own threshold (area-style's
 * washMaxZoom), the one the washes fade by, so no route line appears under a
 * wash at full strength. A region with no areas has no washes to wait for: its
 * routes draw from the opening view, or it would open as bare ground.
 */
export function isPastWashes(args: { zoom: number; washMaxZoom: number; hasAreas: boolean }): boolean {
  return !args.hasAreas || args.zoom >= args.washMaxZoom;
}

/**
 * The routes that get a pin. Filtering pins every match.
 * Otherwise a pin stands in for a line: past the washes every route with no
 * line, and inside an area that area's at any zoom. The selected route is
 * always pinned.
 */
export function pinEntries(args: {
  level: AreaLevel;
  shown: RouteIndexEntry[];
  /** Every route of the region, filtered or not: where the selected route is looked up. Defaults to `shown`. */
  all?: RouteIndexEntry[];
  filtering: boolean;
  pastWashes: boolean;
  selectedId: string | null;
}): RouteIndexEntry[] {
  const { level, shown, filtering, pastWashes, selectedId } = args;
  const unlined = (es: RouteIndexEntry[]) => es.filter((e) => !e.hasLine);
  // Inside an area the dots are its own, whatever the zoom: they wear its colour.
  const base =
    level.kind === 'inside'
      ? unlined(routesInArea(shown, level.areaId))
      : filtering
        ? shown
        : pastWashes
          ? unlined(shown)
          : [];
  if (selectedId === null || base.some((e) => e.id === selectedId)) return base;
  // From every route, not the filtered ones: a route picked by search is on the map whatever
  // the filter says, or its preview would open over a map that does nothing.
  const selected = (args.all ?? shown).find((e) => e.id === selectedId);
  return selected ? [...base, selected] : base;
}

/**
 * The routes whose lines draw: past the washes every one with a line, whatever
 * its source or area; below that, only an entered area's.
 */
export function trailRouteIds(args: { level: AreaLevel; shown: RouteIndexEntry[]; pastWashes: boolean }): string[] {
  const { level, shown, pastWashes } = args;
  const from = pastWashes ? shown : level.kind === 'inside' ? routesInArea(shown, level.areaId) : [];
  return from.filter((e) => e.hasLine).map((e) => e.id);
}

/** With "All routes, faintly" on: every lined route that is not already drawn at full strength. */
export function faintRouteIds(args: { on: boolean; shown: RouteIndexEntry[]; drawn: string[] }): string[] {
  if (!args.on) return [];
  const drawn = new Set(args.drawn);
  return args.shown.filter((e) => e.hasLine && !drawn.has(e.id)).map((e) => e.id);
}

/** Each lined route's area colour, by route id. A route in no coloured area is left out. */
export function trailColors(entries: RouteIndexEntry[], areaColors: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const e of entries) {
    const color = e.hasLine ? areaColors[areaIdOf(e)] : undefined;
    if (color) out[e.id] = color;
  }
  return out;
}
