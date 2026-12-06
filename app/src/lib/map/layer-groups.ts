import { writable } from 'svelte/store';

export type GroupId =
  | 'peaks' | 'huts' | 'passes' | 'viewpoints' | 'water' | 'caves' | 'camps'
  | 'places' | 'trip' | 'network' | 'rivers' | 'contours' | 'hillshade';

const poi = (kind: string) => [`pois-${kind}-dot`, `pois-${kind}`];

/** What the Layers sheet turns on and off, by the style layer ids each toggle owns. */
export const LAYER_GROUPS: Record<GroupId, string[]> = {
  peaks: ['peaks-headline', 'peaks-major', 'peaks-minor'],
  huts: poi('hut'),
  passes: poi('pass'),
  viewpoints: poi('viewpoint'),
  water: poi('water'),
  caves: poi('cave'),
  camps: poi('camp'),
  places: ['landmark-places'],
  trip: ['trip-line', 'trip-label'],
  network: ['network-line', 'network-approx', 'network-label'],
  rivers: ['waterways', 'waterways-label'],
  contours: ['contours-index', 'contours-intermediate'],
  hillshade: ['hillshade']
};

export const GROUP_LABELS: Record<GroupId, string> = {
  peaks: 'Peaks',
  huts: 'Huts and shelters',
  passes: 'Passes and saddles',
  viewpoints: 'Viewpoints',
  water: 'Water',
  caves: 'Caves',
  camps: 'Campsites',
  places: 'Named places',
  trip: 'My trip',
  network: 'Route network',
  rivers: 'Rivers and streams',
  contours: 'Contours',
  hillshade: 'Shading'
};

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
