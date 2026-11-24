import { error } from '@sveltejs/kit';
import { base } from '$app/paths';
import { NATIVE } from '$lib/native/flag';
import type { RouteContent } from '$lib/data/types';
import type { PageLoad } from './$types';

export const prerender = !NATIVE;

// Universal, so the native single page app can load a route at run time; the
// web build still runs it at prerender, where fetch serves the generated files.
export const load: PageLoad = async ({ params, fetch }) => {
  const res = await fetch(`${base}/data/routes/${params.id}.json`);
  if (!res.ok) error(404, 'Route not found');
  return { route: (await res.json()) as RouteContent };
};
