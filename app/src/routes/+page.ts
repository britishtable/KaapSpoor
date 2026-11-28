import { base } from '$app/paths';
import type { AreasFile } from '$lib/data/area-map';
import type { RouteIndexEntry } from '$lib/data/types';
import type { PageLoad } from './$types';

export const prerender = true;

export const load: PageLoad = async ({ fetch }) => {
  const [entries, areas] = await Promise.all([
    fetch(`${base}/data/routes-index.json`).then((r) => r.json() as Promise<RouteIndexEntry[]>),
    fetch(`${base}/data/areas.json`).then((r) => r.json() as Promise<AreasFile>)
  ]);
  return { entries, areas: areas.areas };
};
