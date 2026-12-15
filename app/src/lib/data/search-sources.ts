/**
 * The lists the search looks through (search.ts), gathered from what the app already ships:
 * the route index and areas the page has loaded, and each region's landmark file.
 */
import { writable } from 'svelte/store';
import { REGIONS, entriesInRegion } from '$lib/map/region';
import { kindLabel } from '$lib/map/landmarks';
import { areaIdOf, routesInArea, type AreaDef } from './area-map';
import { summariseGrade } from './grade';
import type { RouteIndexEntry } from './types';
import type { SearchSources } from './search';

/** Every region's routes and areas, set by the home page for the toolbar's search to read. */
export const searchCatalog = writable<{ entries: RouteIndexEntry[]; areas: AreaDef[] }>({ entries: [], areas: [] });

/**
 * Routes and areas as search sources. A route's region is the one whose map covers it, decided
 * as the panel decides it (entriesInRegion: by area, so unlocated routes come along); a route no
 * region covers cannot be gone to and is left out, as is an area with no routes.
 */
export function routeAndAreaSources(entries: RouteIndexEntry[], areas: AreaDef[]): Pick<SearchSources, 'routes' | 'areas' | 'regions'> {
  const regionOf = new Map<string, string>();
  const covered: RouteIndexEntry[] = [];
  for (const region of REGIONS) {
    for (const e of entriesInRegion(entries, region)) {
      if (regionOf.has(e.id)) continue;
      regionOf.set(e.id, region.id);
      covered.push(e);
    }
  }
  const area = new Map(areas.map((a) => [a.id, a]));
  const routes = covered.map((e) => {
    const level = summariseGrade(e.grade).level;
    const detail = [area.get(areaIdOf(e))?.name, level ? `grade ${level}` : null].filter(Boolean).join(' · ');
    return { id: e.id, title: e.title, ...(e.aliases ? { aliases: e.aliases } : {}), regionId: regionOf.get(e.id)!, detail };
  });
  const areaSources = areas.flatMap((a) => {
    const inside = routesInArea(covered, a.id);
    if (!inside.length) return [];
    const count = `${inside.length} ${inside.length === 1 ? 'route' : 'routes'}`;
    const parent = a.parent ? area.get(a.parent)?.name : null;
    return [{ id: a.id, name: a.name, regionId: regionOf.get(inside[0].id)!, detail: parent ? `${parent} · ${count}` : count }];
  });
  return { routes, areas: areaSources, regions: REGIONS.map((r) => ({ id: r.id, label: r.label })) };
}

/** Every region's described places. A file that cannot be read is skipped: the rest still search. */
export async function loadPlaces(fetchFn: typeof fetch, base: string): Promise<SearchSources['places']> {
  const perRegion = await Promise.all(
    REGIONS.map(async (region) => {
      try {
        const res = await fetchFn(`${base}/data/landmarks-${region.id}.json`);
        if (!res.ok) return [];
        const list = ((await res.json()).landmarks ?? []) as { name: string; kind: string; lon: number; lat: number }[];
        return list.map((l) => ({ name: l.name, kind: l.kind, kindLabel: kindLabel(l.kind), lon: l.lon, lat: l.lat, regionId: region.id }));
      } catch {
        return [];
      }
    })
  );
  return perRegion.flat();
}
