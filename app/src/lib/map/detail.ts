/**
 * "Show details": Standard, or Sooner, which brings landmarks, trail lines, peaks and their
 * names in DETAIL_LEAD zoom levels earlier (a view about four times wider). The style keeps its
 * own minzooms; this lowers them at runtime with setLayerZoomRange, from the values each style
 * load starts with, so a toggle applies at once and never compounds.
 *
 * The trails archive carries the data that early (build-pois.sh writes each landmark's
 * tippecanoe minzoom DETAIL_LEAD below its kind's; the profile keeps paths from z10), so Sooner
 * shows what is there rather than empty tiles.
 */
import { writable } from 'svelte/store';
import { POI_KINDS } from './style';

export type Detail = 'standard' | 'sooner';
export const DETAIL_LEAD = 2;

/** The layers Sooner moves: every landmark icon and name, the paths and their names, and peaks. */
export const SOONER_LAYERS: string[] = [
  ...POI_KINDS.flatMap(([kind]) => [`pois-${kind}-dot`, `pois-${kind}`]),
  'paths',
  'paths-named',
  'peaks-dot-small',
  'peaks-dot',
  'peaks-major',
  'peaks-minor',
  'landmark-places',
  'network-label'
];

type MapLike = {
  getLayer(id: string): { minzoom?: number; maxzoom?: number } | undefined;
  setLayerZoomRange(id: string, minzoom: number, maxzoom: number): unknown;
};

/** The style's own starting zooms, read on style load before anything is shifted. */
export function minzoomsOf(map: MapLike): Record<string, number> {
  const base: Record<string, number> = {};
  for (const id of SOONER_LAYERS) {
    const min = map.getLayer(id)?.minzoom;
    if (min !== undefined) base[id] = min;
  }
  return base;
}

export function applyDetail(map: MapLike, base: Record<string, number>, detail: Detail): void {
  const lead = detail === 'sooner' ? DETAIL_LEAD : 0;
  for (const [id, min] of Object.entries(base)) {
    const layer = map.getLayer(id);
    if (layer) map.setLayerZoomRange(id, Math.max(0, min - lead), layer.maxzoom ?? 24);
  }
}

const KEY = 'kaapspoor.detail';

export function readStoredDetail(stored: string | null): Detail {
  return stored === 'sooner' ? 'sooner' : 'standard';
}

function initial(): Detail {
  try {
    return readStoredDetail(globalThis.localStorage?.getItem(KEY) ?? null);
  } catch {
    return 'standard';
  }
}

export const detail = writable<Detail>(initial());
detail.subscribe((d) => {
  try {
    globalThis.localStorage?.setItem(KEY, d);
  } catch {
    /* not remembered */
  }
});
