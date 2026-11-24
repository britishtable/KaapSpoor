import { base } from '$app/paths';
import { NATIVE } from '$lib/native/flag';
import type { RouteIndexEntry } from '$lib/data/types';
import type { PageLoad } from './$types';

export const prerender = !NATIVE;

export const load: PageLoad = async ({ fetch }) => {
  const entries = (await (await fetch(`${base}/data/routes-index.json`)).json()) as RouteIndexEntry[];
  return { entries };
};
