import { writable } from 'svelte/store';
import type { RasterLayerSpecification, RasterSourceSpecification } from 'maplibre-gl';
import type { Region } from './region';

/**
 * What lies under the map's lines and labels: the drawn map, or satellite imagery.
 *
 * Both satellite choices are optional and never the default. Offline imagery is a pack the
 * hiker downloads on purpose; online imagery streams over mobile data and is never restored
 * after a restart, so the app cannot use data that nobody asked it to.
 */
export type Imagery = 'map' | 'sat-offline' | 'sat-online';

export const ESRI_TILES = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';

/** Downloadable offline imagery, per region: Copernicus Sentinel-2, 10 m, z10-15. */
export const PACKS: Partial<Record<string, { url: string; bytes: number; year: number }>> = {
  'hex-river': {
    url: 'https://github.com/britishtable/Spoorsny/releases/download/satellite-hex-river-v1/satellite-hex-river.pmtiles',
    bytes: 60_340_232,
    // Scenes from 2024-11-30 to 2026-03-15.
    year: 2026
  }
};

/** The key the tile protocol knows a downloaded pack by, wherever the file sits on the phone. */
export const packKey = (regionId: string) => `/packs/satellite-${regionId}.pmtiles`;

const KEY = 'kaapspoor.imagery';

export function readStoredImagery(stored: string | null): Imagery {
  return stored === 'sat-offline' ? 'sat-offline' : 'map';
}

function initial(): Imagery {
  try {
    return readStoredImagery(globalThis.localStorage?.getItem(KEY) ?? null);
  } catch {
    return 'map';
  }
}

export const imagery = writable<Imagery>(initial());
imagery.subscribe((v) => {
  try {
    globalThis.localStorage?.setItem(KEY, v);
  } catch {
    /* not remembered */
  }
});

export function imagerySource(kind: Imagery, _base: string, region: Region): RasterSourceSpecification | null {
  if (kind === 'sat-online') {
    return {
      type: 'raster',
      tiles: [ESRI_TILES],
      tileSize: 256,
      maxzoom: 18,
      attribution: 'Imagery © Esri, Maxar, Earthstar Geographics, and the GIS User Community'
    };
  }
  if (kind === 'sat-offline') {
    const year = PACKS[region.id]?.year ?? 2025;
    return {
      type: 'raster',
      url: `pmtiles://${packKey(region.id)}`,
      tileSize: 256,
      minzoom: 10,
      maxzoom: 15,
      attribution: `Contains modified Copernicus Sentinel data ${year}`
    };
  }
  return null;
}

export function imageryLayer(): RasterLayerSpecification {
  return { id: 'imagery', type: 'raster', source: 'imagery', paint: { 'raster-fade-duration': 0 } };
}

/**
 * The layer imagery is drawn just under. On the country backdrop that is the first layer after
 * the backdrop's fills, the region's paper floor and the sea, all of which are opaque and
 * would hide it (they did: satellite showed paper). Every line and name stays on top. In a
 * style with no backdrop, just above the background.
 */
export function imageryBefore(layers: { id: string }[]): string | undefined {
  const ids = layers.map((l) => l.id);
  const lastUnder = Math.max(...['region-floor', 'hillshade', 'backdrop-ocean', 'region-outline-line'].map((id) => ids.indexOf(id)));
  return ids[lastUnder >= 0 ? lastUnder + 1 : 1];
}

/** Drawn-map fills that would hide the imagery under them. */
export const HIDDEN_UNDER_IMAGERY = ['landcover', 'hillshade'];
