import { writable } from 'svelte/store';

export type GroupId =
  | 'peaks' | 'huts' | 'passes' | 'viewpoints' | 'water' | 'waterfalls' | 'caves' | 'camps' | 'gates'
  | 'places' | 'trip' | 'network' | 'rivers' | 'cliffs' | 'terrainNames' | 'contours' | 'hillshade';

const poi = (kind: string) => [`pois-${kind}-dot`, `pois-${kind}`];

/** What the Layers sheet turns on and off, by the style layer ids each toggle owns. */
export const LAYER_GROUPS: Record<GroupId, string[]> = {
  peaks: ['peaks-dot-small', 'peaks-dot', 'peaks-headline', 'peaks-major', 'peaks-minor'],
  huts: poi('hut'),
  passes: poi('pass'),
  viewpoints: poi('viewpoint'),
  water: poi('water'),
  waterfalls: poi('waterfall'),
  caves: poi('cave'),
  camps: poi('camp'),
  gates: poi('gate'),
  places: ['landmark-places'],
  trip: ['trip-line', 'trip-badge', 'trip-label'],
  network: ['network-line', 'network-approx', 'network-label'],
  rivers: ['waterways', 'waterways-label'],
  cliffs: ['cliffs', 'cliffs-teeth'],
  terrainNames: ['terrain-names', 'terrain-names-point'],
  contours: ['contours-index', 'contours-intermediate'],
  hillshade: ['hillshade']
};

export type Section = 'Landmarks' | 'Lines' | 'Ground';

/**
 * The Layers sheet's legend: a label, a section, one line on what it shows, and the symbol's
 * look (a CSS sample drawn beside the toggle).
 */
export const GROUP_INFO: Record<GroupId, { label: string; section: Section; help: string; swatch: string }> = {
  peaks: { label: 'Peaks', section: 'Landmarks', help: 'Summits with their names and heights. Tap one to read about it.', swatch: 'icon:peak' },
  huts: { label: 'Huts and shelters', section: 'Landmarks', help: 'Mountain huts, refuges and shelters. Many are locked or need a permit.', swatch: 'icon:hut' },
  passes: { label: 'Passes and saddles', section: 'Landmarks', help: 'Neks, saddles and road passes.', swatch: 'icon:pass' },
  viewpoints: { label: 'Viewpoints', section: 'Landmarks', help: 'Marked viewpoints and falls lookouts.', swatch: 'icon:viewpoint' },
  water: { label: 'Water', section: 'Landmarks', help: 'Springs, taps and drinking water mapped in OpenStreetMap.', swatch: 'icon:water' },
  waterfalls: { label: 'Waterfalls', section: 'Landmarks', help: 'Waterfalls mapped in OpenStreetMap.', swatch: 'icon:waterfall' },
  caves: { label: 'Caves', section: 'Landmarks', help: 'Cave entrances and overhangs.', swatch: 'icon:cave' },
  camps: { label: 'Campsites', section: 'Landmarks', help: 'Campsites, including kloof campsites that may be closed in season.', swatch: 'icon:camp' },
  gates: { label: 'Gates and stiles', section: 'Landmarks', help: 'Farm gates and stiles on paths and tracks.', swatch: 'icon:gate' },
  places: { label: 'Named places', section: 'Landmarks', help: 'Described places with no map point of their own, such as Milner Vlakte.', swatch: 'text:#5a5040' },
  trip: { label: 'My trip', section: 'Lines', help: 'Your planned days, with distance and climb. Tap a day for its notes.', swatch: 'band:#f28c28' },
  network: { label: 'Route network', section: 'Lines', help: 'Solid: follows mapped paths. Dashed purple: approximate, placed from route descriptions and the terrain.', swatch: 'lines:#b3261e:#6a4c93' },
  rivers: { label: 'Rivers and streams', section: 'Lines', help: 'Dashed where a stream is seasonal and may be dry.', swatch: 'line:#4a90c8' },
  cliffs: { label: 'Cliffs', section: 'Ground', help: 'Cliff lines. The teeth point downhill, down the face.', swatch: 'line:#5c4f42' },
  terrainNames: { label: 'Kloof and ridge names', section: 'Ground', help: 'Names of kloofs, gorges, valleys and ridges.', swatch: 'text:#8a6a4a' },
  contours: { label: 'Contours', section: 'Ground', help: 'Height lines every 20 m, darker every 100 m.', swatch: 'line:#b08968' },
  hillshade: { label: 'Shading', section: 'Ground', help: 'Relief shading, as if lit from the north-west.', swatch: 'band:#9a9a9a' }
};

export const GROUP_LABELS: Record<GroupId, string> = Object.fromEntries(
  Object.entries(GROUP_INFO).map(([g, i]) => [g, i.label])
) as Record<GroupId, string>;

export type Visibility = Record<GroupId, boolean>;
export const ALL_ON: Visibility = Object.fromEntries(
  Object.keys(LAYER_GROUPS).map((g) => [g, true])
) as Visibility;

const KEY = 'kaapspoor.layers';

/** The stored choice over everything-on, so a group added later starts on. */
export function readStoredVisibility(stored: string | null): Visibility {
  try {
    const parsed = stored ? JSON.parse(stored) : {};
    const out = { ...ALL_ON };
    for (const g of Object.keys(ALL_ON) as GroupId[]) if (typeof parsed[g] === 'boolean') out[g] = parsed[g];
    return out;
  } catch {
    return { ...ALL_ON };
  }
}

function initial(): Visibility {
  try {
    return readStoredVisibility(globalThis.localStorage?.getItem(KEY) ?? null);
  } catch {
    return { ...ALL_ON };
  }
}

export const layerVisibility = writable<Visibility>(initial());
layerVisibility.subscribe((v) => {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(v));
  } catch {
    /* not remembered */
  }
});

type MapLike = {
  getLayer(id: string): unknown;
  setLayoutProperty(id: string, name: string, value: unknown): unknown;
};

/** Applies the toggles to the current style. Run on every style load: a new style starts all visible. */
export function applyVisibility(map: MapLike, vis: Visibility): void {
  for (const [group, ids] of Object.entries(LAYER_GROUPS) as [GroupId, string[]][]) {
    for (const id of ids) {
      if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis[group] ? 'visible' : 'none');
    }
  }
}
