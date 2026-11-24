import { readFileSync } from 'node:fs';
import type { RouteIndexEntry } from '$lib/data/types';
import { NATIVE } from '$lib/native/flag';
import type { EntryGenerator } from './$types';

// The native build has no prerendered routes: the page loads at run time.
export const prerender = !NATIVE;

// entries() runs during the build and does NOT receive SvelteKit's asset-serving
// fetch, so read the generated index straight off disk (cwd is app/).
export const entries: EntryGenerator = () => {
  const index = JSON.parse(readFileSync('static/data/routes-index.json', 'utf-8')) as RouteIndexEntry[];
  return index.map((e) => ({ id: e.id }));
};
