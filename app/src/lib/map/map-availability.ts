import type { RegionPackStatus } from './region-packs';

/**
 * Whether to tell the hiker the map cannot be shown: in the app only, for a region that is
 * not on the phone, when there is no connection, or the phone claims one but three reads of
 * the map failed and none came through (a dead signal that still reports itself connected).
 * Never while the map is in fact loading from the site, nor before the phone has been searched
 * for a downloaded copy.
 */
export function mapUnavailable(input: {
  native: boolean;
  packStatus: RegionPackStatus | undefined;
  online: boolean;
  tileErrors: number;
  tilesLoaded: number;
}): boolean {
  if (!input.native || input.packStatus === 'ready') return false;
  // Not yet searched for on the phone: a downloaded region is about to load, so say nothing.
  if (input.packStatus === undefined || input.packStatus === 'unknown') return false;
  return !input.online || (input.tileErrors >= 3 && input.tilesLoaded === 0);
}

/** The style's sources that are a region's own map (TILE_ARCHIVES in style.ts). */
const MAP_SOURCES = new Set(['trails', 'contours', 'hillshade', 'terrain']);

/** Counts the map's failed and finished reads of the region's own sources, from its events. */
export function tileWatch() {
  let tileErrors = 0;
  let tilesLoaded = 0;
  return {
    error(e: { sourceId?: string }) {
      if (e.sourceId && MAP_SOURCES.has(e.sourceId)) tileErrors++;
    },
    data(e: { dataType?: string; sourceId?: string; tile?: unknown }) {
      if (e.dataType === 'source' && e.tile && e.sourceId && MAP_SOURCES.has(e.sourceId)) tilesLoaded++;
    },
    reset() {
      tileErrors = 0;
      tilesLoaded = 0;
    },
    counts: () => ({ tileErrors, tilesLoaded })
  };
}
