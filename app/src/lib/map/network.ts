import type { LineString } from 'geojson';
import { formatDistance, isPoint3, type Point3, pointAtDistance, totalAscentM, totalDescentM, totalDistanceM } from './profile';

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
  /** "↑200 m ↓50 m", or null for a line without heights. */
  climb: string | null;
  /** OSM's sac_scale in its own words, for a named OSM route that has one. */
  difficulty: string | null;
  /** The route's own website, then its OpenStreetMap relation: in the card's sources shape. */
  links: { title: string; host: string; url: string }[];
}

/** OSM's SAC hiking scale, in the scale's own words (wiki.openstreetmap.org/wiki/Key:sac_scale). */
export const SAC: Record<string, string> = {
  hiking: 'Hiking (SAC T1)',
  mountain_hiking: 'Mountain hiking (SAC T2)',
  demanding_mountain_hiking: 'Demanding mountain hiking (SAC T3)',
  alpine_hiking: 'Alpine hiking (SAC T4)',
  demanding_alpine_hiking: 'Demanding alpine hiking (SAC T5)',
  difficult_alpine_hiking: 'Difficult alpine hiking (SAC T6)'
};

export function linksOf(p: Record<string, unknown>): NetworkSummary['links'] {
  const out: NetworkSummary['links'] = [];
  if (typeof p.website === 'string') {
    try {
      const u = new URL(p.website);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        out.push({ title: 'Route website', host: u.hostname.replace(/^www\./, ''), url: u.href });
      }
    } catch {
      /* not a web address: left out */
    }
  }
  if (p.osmRelation != null) {
    out.push({ title: 'On OpenStreetMap', host: 'OpenStreetMap', url: `https://www.openstreetmap.org/relation/${p.osmRelation}` });
  }
  return out;
}

/** The other routes on a tapped stretch, each once, never the tapped route itself. */
export function alsoOn(names: string[], self: string): string[] {
  return [...new Set(names)].filter((n) => n !== self);
}

const norm = (s: string) => s.toLowerCase().replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
/** Whether two route names are the same name: case, apostrophes and spacing aside, nothing looser. */
export const sameRouteName = (a: string, b: string) => norm(a) === norm(b);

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
    note: p.note ? String(p.note) : null,
    climb: climbOf(coords),
    difficulty: SAC[String(p.sac)] ?? null,
    links: linksOf(p)
  };
}

function climbOf(coords: Point3[]): string | null {
  const up = totalAscentM(coords);
  const down = totalDescentM(coords);
  return up == null || down == null ? null : `↑${Math.round(up)} m ↓${Math.round(down)} m`;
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

const SUFFIX: Record<string, string> = { approximate: ' (approx)', mixed: ' (part approx)' };

/** A point at half a line's length. */
function midpoint(coords: number[][]): number[] {
  const c = coords.filter(isPoint3);
  return pointAtDistance(c, totalDistanceM(c) / 2);
}

/**
 * The network plus one name point per route, halfway along all its legs. Labels placed
 * along the lines themselves almost never fit on these winding, tile-clipped paths, and a
 * route split into a mapped and a dashed leg is still one route with one name.
 */
export function withLabelPoints<T extends Collection>(fc: T): Collection {
  const routes = new Map<string, { coords: number[][]; props: Record<string, unknown> }>();
  for (const f of fc.features) {
    if (f.geometry.type !== 'LineString') continue;
    const p = f.properties ?? {};
    const key = String(p.route ?? p.id);
    const coords = f.geometry.coordinates as number[][];
    const r = routes.get(key);
    if (r) r.coords.push(...coords.slice(1));
    else routes.set(key, { coords: [...coords], props: p });
  }
  const points = [...routes].map(([route, { coords, props }]) => ({
    type: 'Feature' as const,
    properties: {
      labelOf: route,
      routeBasis: props.routeBasis ?? props.basis,
      label: `${props.name}${SUFFIX[String(props.routeBasis ?? props.basis)] ?? ''}`
    },
    geometry: { type: 'Point', coordinates: midpoint(coords) }
  }));
  return { type: 'FeatureCollection', features: [...fc.features, ...points] };
}

type DayProps = { label?: unknown; distanceM?: unknown; ascentM?: unknown; descentM?: unknown; note?: unknown };

const km = (m: unknown) => formatDistance(Number(m));

/**
 * The trip's days plus a label point halfway along each: name, distance and climb.
 * "+" rather than an arrow: the map's glyph set (Open Sans) has no arrows.
 */
export function tripLabelPoints<T extends Collection>(fc: T): Collection {
  const points = fc.features
    .filter((f) => f.geometry.type === 'LineString')
    .map((f) => {
      const p = (f.properties ?? {}) as DayProps & Record<string, unknown>;
      return {
        type: 'Feature' as const,
        properties: {
          labelOf: p.id,
          label: `${p.label} · ${km(p.distanceM)} · +${p.ascentM} m`,
          badge: tripBadge(String(p.label ?? ''))
        },
        geometry: { type: 'Point', coordinates: midpoint(f.geometry.coordinates as number[][]) }
      };
    });
  return { type: 'FeatureCollection', features: [...fc.features, ...points] };
}

/** What a tapped day of the trip says about itself. */
export function tripSummary(f: { properties: Record<string, unknown> | null }): {
  title: string; stats: string; note: string | null; water: string | null; streams: string | null; source: string | null;
} {
  const p = (f.properties ?? {}) as DayProps & Record<string, unknown>;
  let streams: string | null = null;
  if (typeof p.streamsCrossed === 'number') {
    const n = p.streamsCrossed;
    const seasonal = Number(p.streamsSeasonal ?? 0);
    const names = Array.isArray(p.streamNames) && p.streamNames.length ? `: ${p.streamNames.join(', ')}` : '';
    streams = n === 0
      ? 'Crosses no streams mapped in OpenStreetMap; small ones often are not.'
      : `Crosses ${n} mapped stream${n === 1 ? '' : 's'}${seasonal ? ` (${seasonal} seasonal)` : ''}${names}`;
  }
  return {
    title: String(p.label ?? 'Day'),
    stats: `${km(p.distanceM)} · ↑${p.ascentM} m ↓${p.descentM} m`,
    note: p.note ? String(p.note) : null,
    water: p.water ? String(p.water) : null,
    streams,
    source: p.source ? String(p.source) : null
  };
}

/** A day's short badge for the map: "Day A" is A, "Day 1 (alt: path)" is "1 alt", "Day 1 (optional)" is "1+". */
export function tripBadge(label: string): string {
  const m = label.match(/^Day\s+(\S+)(.*)$/i);
  if (!m) return label;
  const rest = m[2].toLowerCase();
  if (rest.includes('alt')) return `${m[1]} alt`;
  if (rest.includes('optional')) return `${m[1]}+`;
  return m[1];
}

/** The network's paint while the trip shows (faint and thin) and while it doesn't. */
export function networkEmphasis(tripOn: boolean): { 'line-opacity': number; 'line-width': unknown } {
  return tripOn
    ? { 'line-opacity': 0.45, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1, 14, 2] }
    : { 'line-opacity': 0.9, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 1.5, 14, 3.5] };
}
