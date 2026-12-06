import { writable, type Readable } from 'svelte/store';

export interface AreaState {
  /** The area the map is framed on; null is the whole-region overview. */
  areaId: string | null;
  hoveredAreaId: string | null;
  /** The area whose summary card is open, if any. */
  cardAreaId: string | null;
}

const state = writable<AreaState>({ areaId: null, hoveredAreaId: null, cardAreaId: null });

// Read-only for consumers, as with selection, so entering an area always
// clears the hover and card.
export const areaState: Readable<AreaState> = { subscribe: state.subscribe };

export function enterArea(id: string | null): void {
  state.set({ areaId: id, hoveredAreaId: null, cardAreaId: null });
}

export function hoverArea(id: string | null): void {
  state.update((s) => ({ ...s, hoveredAreaId: id }));
}

export function showCard(id: string | null): void {
  state.update((s) => ({ ...s, cardAreaId: id }));
}

/** Pure function of the URL, so it is safe to call only in the browser. Unknown ids read as the overview. */
export function areaFromUrl(url: URL, known: Set<string>): string | null {
  const id = url.searchParams.get('area');
  return id !== null && known.has(id) ? id : null;
}

/** `base` is SvelteKit's, '' at the root or '/KaapSpoor' at the subpath. */
export function areaHref(base: string, id: string | null): string {
  return id === null ? `${base}/` : `${base}/?area=${encodeURIComponent(id)}`;
}
