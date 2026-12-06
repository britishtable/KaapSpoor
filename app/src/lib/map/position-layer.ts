import type { CircleLayerSpecification } from 'maplibre-gl';
import type { FeatureCollection, Point } from 'geojson';
import type { Fix } from '$lib/position/source';
import { uncertaintyRadiusExpression } from './pins';

/** The hiker's position on the home map. The look is LocatorMap's: one dot means one thing. */
export const POSITION_SOURCE = 'position';
const HERE = '#1d4ed8';

export function positionFeatures(fix: Fix | null): FeatureCollection<Point, { coordsAccuracyM: number }> {
  return {
    type: 'FeatureCollection',
    features: fix
      ? [{
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [fix.lon, fix.lat] },
          properties: { coordsAccuracyM: fix.accuracy }
        }]
      : []
  };
}

/** A halo of the fix's real size on the ground, then a white-cored bull's-eye. */
export const POSITION_LAYERS: CircleLayerSpecification[] = [
  {
    id: 'position-halo',
    type: 'circle',
    source: POSITION_SOURCE,
    paint: {
      'circle-radius': uncertaintyRadiusExpression(),
      'circle-color': HERE,
      'circle-opacity': 0.15,
      'circle-stroke-color': HERE,
      'circle-stroke-width': 1,
      'circle-stroke-opacity': 0.6
    }
  },
  {
    id: 'position',
    type: 'circle',
    source: POSITION_SOURCE,
    paint: { 'circle-radius': 9, 'circle-color': HERE, 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 2.5 }
  },
  {
    id: 'position-core',
    type: 'circle',
    source: POSITION_SOURCE,
    paint: { 'circle-radius': 3.5, 'circle-color': '#ffffff' }
  }
];
