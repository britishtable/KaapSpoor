import type { LayerSpecification } from 'maplibre-gl';
import type { FeatureCollection, Point } from 'geojson';
import type { Fix } from '$lib/position/source';
import type { Facing } from '$lib/position/heading';
import { uncertaintyRadiusExpression } from './pins';

/** The hiker's position on the home map. The look is LocatorMap's: one dot means one thing. */
export const POSITION_SOURCE = 'position';
const HERE = '#1d4ed8';

type PositionProps = { coordsAccuracyM: number; facing?: number; facingSource?: 'compass' | 'travel' };

export function positionFeatures(fix: Fix | null, facing: Facing = null): FeatureCollection<Point, PositionProps> {
  return {
    type: 'FeatureCollection',
    features: fix
      ? [{
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [fix.lon, fix.lat] },
          properties: facing
            ? { coordsAccuracyM: fix.accuracy, facing: facing.deg, facingSource: facing.source }
            : { coordsAccuracyM: fix.accuracy }
        }]
      : []
  };
}

/** The images the facing cone is drawn with: the compass's, and a narrower, paler one for travel. */
export const CONE_IMAGE = 'facing-cone';
export const CONE_TRAVEL_IMAGE = 'facing-cone-travel';

/**
 * A wedge `widthDeg` wide pointing up from the centre, in the dot's blue, fading outwards.
 * Drawn pixel by pixel like the route arrow: an image shaped like ImageData, no canvas needed.
 */
export function coneImage(widthDeg: number, alpha: number, size = 96): ImageData {
  const data = new Uint8ClampedArray(size * size * 4);
  const c = size / 2;
  const reach = c - 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - c;
      const dy = c - y;
      const r = Math.hypot(dx, dy);
      if (r > reach || r < 4) continue;
      const off = Math.abs((Math.atan2(dx, dy) * 180) / Math.PI);
      if (off > widthDeg / 2) continue;
      const at = (y * size + x) * 4;
      data[at] = 0x1d;
      data[at + 1] = 0x4e;
      data[at + 2] = 0xd8;
      data[at + 3] = Math.round(255 * alpha * (1 - r / reach) + 1);
    }
  }
  return { data, width: size, height: size, colorSpace: 'srgb' } as ImageData;
}

/** A halo of the fix's real size on the ground, the way the phone faces, then a white-cored bull's-eye. */
export const POSITION_LAYERS: LayerSpecification[] = [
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
    id: 'position-facing',
    type: 'symbol',
    source: POSITION_SOURCE,
    filter: ['has', 'facing'],
    layout: {
      'icon-image': ['match', ['get', 'facingSource'], 'travel', CONE_TRAVEL_IMAGE, CONE_IMAGE],
      'icon-rotate': ['get', 'facing'],
      'icon-rotation-alignment': 'map',
      'icon-allow-overlap': true,
      'icon-ignore-placement': true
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
