import type { LineString } from 'geojson';
import { formatDistance, isPoint3, totalDistanceM } from './profile';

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
