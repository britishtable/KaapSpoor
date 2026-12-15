import type { RouteIndexEntry } from './types';

/** The panel's filters. Finding a route by name is the map's search (search.ts), not a filter. */
export interface FilterOptions {
  status: 'all' | 'done' | 'todo';
  located: 'all' | 'mapped' | 'unmapped';
}

export function filterEntries(
  entries: RouteIndexEntry[],
  opts: FilterOptions,
  doneIds: Set<string>
): RouteIndexEntry[] {
  return entries.filter((e) => {
    if (opts.status === 'done' && !doneIds.has(e.id)) return false;
    if (opts.status === 'todo' && doneIds.has(e.id)) return false;
    if (opts.located === 'mapped' && !e.coords) return false;
    if (opts.located === 'unmapped' && e.coords) return false;
    return true;
  });
}
