import type { LineString } from 'geojson';
import { formatDistance, isPoint3, pointAtDistance, totalDistanceM } from './profile';

export const NETWORK_LAYERS = ['network-line', 'network-approx'] as const;

const BASIS: Record<string, string> = {
  osm: 'Follows paths and tracks mapped in OpenStreetMap',
  track: 'Follows a recorded GPS track',
  approximate: 'Approximate: placed from route descriptions and the terrain, not a mapped path'
};

export interface NetworkSummary {
  title: string;
  basis: string;
  distance: string;
  note: string | null;
}

/** What a tapped network line says about itself. Distance is profile.ts's, the one definition. */
export function networkSummary(f: {
  properties: Record<string, unknown> | null;
  geometry: LineString | { type: string; coordinates: number[][] };
}): NetworkSummary {
  const p = f.properties ?? {};
  const coords = (f.geometry.coordinates as number[][]).filter(isPoint3);
  return {
    title: String(p.name ?? 'Route'),
    basis: BASIS[String(p.basis)] ?? BASIS.approximate,
    distance: formatDistance(totalDistanceM(coords)),
    note: p.note ? String(p.note) : null
  };
}

type Line = { properties: Record<string, unknown> | null; geometry: { type: string; coordinates: number[][] } };

/**
 * The whole network line a tap landed on. A tapped feature comes from a map tile:
 * clipped to that tile and simplified, so measuring it gives the length of a piece.
 */
export function fullFeature<T extends Line>(
  collection: { features: Line[] } | null,
  tapped: T
): T | Line {
  const id = tapped.properties?.id;
  return collection?.features.find((f) => f.properties?.id === id) ?? tapped;
}

type Collection = { type: 'FeatureCollection'; features: { type: 'Feature'; properties: Record<string, unknown> | null; geometry: { type: string; coordinates: unknown } }[] };

/**
 * The network plus one point halfway along each line, for its name. Labels placed
 * along the lines themselves almost never fit on these winding, tile-clipped paths.
 */
export function withLabelPoints<T extends Collection>(fc: T): Collection {
  const points = fc.features
    .filter((f) => f.geometry.type === 'LineString')
    .map((f) => {
      const coords = (f.geometry.coordinates as number[][]).filter(isPoint3);
      const p = f.properties ?? {};
      return {
        type: 'Feature' as const,
        properties: { labelOf: p.id, name: p.name, basis: p.basis },
        geometry: { type: 'Point', coordinates: pointAtDistance(coords, totalDistanceM(coords) / 2) }
      };
    });
  return { type: 'FeatureCollection', features: [...fc.features, ...points] };
}
