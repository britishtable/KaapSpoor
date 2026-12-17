/**
 * Explore on the map: the written-up places drawn from the landmark data itself, in a layer of their
 * own, so a place the map tiles have no point or label for still shows; and every other landmark
 * quieted, not hidden, while it is on.
 */
import type { FeatureCollection, Point } from 'geojson';
import type { SymbolLayerSpecification } from 'maplibre-gl';
import { ICON_KINDS, iconId } from './landmark-icons';
import { POI_KINDS } from './style';
import { EXPLORE_KIND_ORDER } from '$lib/data/explore';
import type { Landmark } from './landmarks';

export const EXPLORE_SOURCE = 'explore';
export const EXPLORE_LAYER = 'explore-places';

/** The icon a kind wears: its own, a saddle the pass's, and a plain mark for a kind with none. */
export function exploreIcon(kind: string): string {
  if (ICON_KINDS[kind]) return iconId(kind);
  return iconId(kind === 'saddle' ? 'pass' : 'mark');
}

export function exploreFeatures(places: Landmark[]): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: places.map((l) => {
      const at = EXPLORE_KIND_ORDER.indexOf(l.kind);
      return {
        type: 'Feature',
        properties: { name: l.name, kind: l.kind, icon: exploreIcon(l.kind), rank: at < 0 ? EXPLORE_KIND_ORDER.length : at },
        geometry: { type: 'Point', coordinates: [l.lon, l.lat] }
      };
    })
  };
}

/**
 * Larger than the base map's landmark icons (which reach 1 at z15) and from further out, named from
 * z11, where the base map names most kinds from z12 to z14. Icons always draw; names give way in a
 * crowd, history first.
 */
export function exploreLayer(): SymbolLayerSpecification {
  return {
    id: EXPLORE_LAYER,
    type: 'symbol',
    source: EXPLORE_SOURCE,
    minzoom: 8,
    layout: {
      'icon-image': ['get', 'icon'],
      'icon-size': ['interpolate', ['linear'], ['zoom'], 8, 0.75, 12, 1, 15, 1.3],
      'icon-allow-overlap': true,
      'icon-ignore-placement': true,
      'text-field': ['step', ['zoom'], '', 11, ['get', 'name']],
      'text-font': ['Open Sans Regular'],
      'text-size': ['interpolate', ['linear'], ['zoom'], 11, 11.5, 15, 13.5],
      'text-variable-anchor': ['top', 'bottom', 'right', 'left'],
      'text-radial-offset': 1.25,
      'text-max-width': 9,
      'text-optional': true,
      'symbol-sort-key': ['get', 'rank']
    },
    paint: { 'text-color': '#22201c', 'text-halo-color': '#fff', 'text-halo-width': 1.6 }
  };
}

/** The base map's landmarks and peaks: what Explore quiets, as layer id and the paint properties that fade it. */
export const QUIET_LAYERS: [string, string[]][] = [
  ['peaks-dot-small', ['circle-opacity', 'circle-stroke-opacity']],
  ...['peaks-dot', 'peaks-headline', 'peaks-major', 'peaks-minor'].map((id): [string, string[]] => [id, ['icon-opacity', 'text-opacity']]),
  ...POI_KINDS.flatMap(([k]): [string, string[]][] => [
    [`pois-${k}-dot`, ['icon-opacity']],
    [`pois-${k}`, ['text-opacity']]
  ])
];

/** How far a quieted landmark fades: still there to read, plainly behind the places played up. */
export const QUIET_OPACITY = 0.35;

type MapLike = { getLayer(id: string): unknown; setPaintProperty(id: string, name: string, value: unknown): unknown };

/** Fades the base map's landmarks while Explore is on, and restores them (none of them sets an opacity of its own). */
export function quietLandmarks(map: MapLike, on: boolean): void {
  for (const [id, props] of QUIET_LAYERS) {
    if (!map.getLayer(id)) continue;
    for (const prop of props) map.setPaintProperty(id, prop, on ? QUIET_OPACITY : 1);
  }
}
