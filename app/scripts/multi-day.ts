/**
 * Multi-day hikes as route entries. Each hike in data/multi-day-<region>.json, with its day lines from
 * data/multi-day-<region>.geojson (tools/multi-day/build.py), becomes a route like any other: its own
 * entry, or, when it names the `route` it is, that entry with the hike's facts added. Either way the
 * entry carries `multiDay`: a summary on the index (for the list and the purpose), the whole hike on
 * the content (for the page). See docs/superpowers/specs/2026-12-16-purposes-and-multi-day-design.md
 * and docs/superpowers/plans/2026-12-17-multi-day-data-contract.md.
 */
import type { FeatureCollection, Polygon } from 'geojson';
import type { RouteContent, RouteIndexEntry } from '../src/lib/data/types';
import { totalDistanceM, type Point3 } from '../src/lib/map/profile';
import { areaNamesOf, areaPathAt, midpoint, type TrailLine } from './trails';

export interface MultiDayPlace { name: string; lon: number; lat: number }
export interface MultiDaySleep extends MultiDayPlace { kind: string }
export interface MultiDaySource { title: string; url: string }

/** One hike as hand-kept in data/multi-day-<region>.json. */
export interface MultiDayHikeSpec {
  id: string;
  name: string;
  basis: 'walked' | 'osm' | 'approximate';
  walked?: string;
  route?: string;
  line: unknown[];
  days: { from: MultiDayPlace; to: MultiDayPlace; sleep: MultiDaySleep | null }[];
  waypoints: { name: string; lon: number; lat: number; note?: string; warning?: boolean }[];
  text?: string;
  sources?: MultiDaySource[];
  permits?: { who: string; url: string; email?: string; phone?: string }[];
  variants?: { text: string; source: MultiDaySource | null };
}
export interface MultiDayFile { region: string; hikes: MultiDayHikeSpec[] }

export interface DayPart { basis: 'walked' | 'osm' | 'track' | 'approximate'; network?: string; distanceM: number }
/** A day line as tools/multi-day/build.py writes it. */
export interface DayFeature {
  type: 'Feature';
  properties: {
    hike: string; day: number; from: string; to: string; sleep: MultiDaySleep | null;
    distanceM: number; ascentM: number; descentM: number;
    basis: 'mapped' | 'approximate'; parts: DayPart[];
    /** Added here: the route entry the hike is, so the map can match a day to the selection. */
    routeId?: string;
  };
  geometry: { type: 'LineString'; coordinates: number[][] };
}
export interface DayCollection { type: 'FeatureCollection'; features: DayFeature[] }

export interface MultiDayDay {
  day: number; from: string; to: string; sleep: MultiDaySleep | null;
  distanceM: number; ascentM: number; descentM: number;
  basis: 'mapped' | 'approximate'; parts: DayPart[];
}
export interface MultiDayWaypoint {
  name: string; lon: number; lat: number; note: string | null; warning: boolean;
  /** The day whose line passes nearest, and how far along the whole hike that is. */
  day: number; alongM: number;
  /** How far the waypoint lies from the line. */
  offM: number;
}
/** What the list and the purpose read: on routes-index.json. */
export interface MultiDaySummary {
  hike: string; days: number; distanceM: number; ascentM: number;
  /** Nights spent somewhere named: days with a `sleep`. */
  sleeps: number;
  basis: MultiDayHikeSpec['basis']; walked: string | null;
}
/** The whole hike: on routes/<id>.json. */
export interface MultiDayHike extends MultiDaySummary {
  name: string; region: string;
  descentM: number;
  dayList: MultiDayDay[];
  waypoints: MultiDayWaypoint[];
  text: string | null;
  sources: MultiDaySource[];
  permits: NonNullable<MultiDayHikeSpec['permits']>;
  variants: MultiDayHikeSpec['variants'] | null;
}

export interface MultiDayInput { regionId: string; file: MultiDayFile; days: DayCollection }

const flat = (c: number[]): Point3 => [c[0], c[1]];
const gapM = (a: number[], b: number[]) => totalDistanceM([flat(a), flat(b)]);

/** The days' lines joined into one, each join point once. */
export function joinDays(days: DayFeature[]): number[][] {
  const out: number[][] = [];
  for (const d of days) {
    const c = d.geometry.coordinates;
    out.push(...(out.length && gapM(out[out.length - 1], c[0]) < 1 ? c.slice(1) : c));
  }
  return out;
}

/** Each waypoint placed on the nearest day line, in walking order. */
export function placeWaypoints(spec: MultiDayHikeSpec, days: DayFeature[]): MultiDayWaypoint[] {
  const placed = spec.waypoints.map((w, order) => {
    let best = { off: Infinity, day: 0, along: 0 };
    let before = 0;
    for (const d of days) {
      const c = d.geometry.coordinates;
      let walked = before;
      for (let i = 0; i < c.length; i++) {
        if (i > 0) walked += gapM(c[i - 1], c[i]);
        const off = gapM(c[i], [w.lon, w.lat]);
        if (off < best.off) best = { off, day: d.properties.day, along: walked };
      }
      before = walked;
    }
    return {
      order,
      w: {
        name: w.name, lon: w.lon, lat: w.lat, note: w.note ?? null, warning: w.warning === true,
        day: best.day, alongM: Math.round(best.along), offM: Math.round(best.off)
      }
    };
  });
  return placed.sort((a, b) => a.w.alongM - b.w.alongM || a.order - b.order).map((p) => p.w);
}

export function hikeOf(regionId: string, spec: MultiDayHikeSpec, days: DayFeature[]): MultiDayHike {
  if (days.length !== spec.days.length) {
    throw new Error(`multi-day ${spec.id}: ${spec.days.length} days in the file, ${days.length} built; run tools/multi-day/build.py`);
  }
  const dayList = days.map(({ properties: p }) => ({
    day: p.day, from: p.from, to: p.to, sleep: p.sleep, distanceM: p.distanceM, ascentM: p.ascentM,
    descentM: p.descentM, basis: p.basis, parts: p.parts
  }));
  const sum = (k: 'distanceM' | 'ascentM' | 'descentM') => dayList.reduce((a, d) => a + d[k], 0);
  return {
    hike: spec.id, name: spec.name, region: regionId, basis: spec.basis, walked: spec.walked ?? null,
    days: dayList.length, sleeps: dayList.filter((d) => d.sleep).length,
    distanceM: sum('distanceM'), ascentM: sum('ascentM'), descentM: sum('descentM'),
    dayList, waypoints: placeWaypoints(spec, days),
    text: spec.text ?? null, sources: spec.sources ?? [], permits: spec.permits ?? [], variants: spec.variants ?? null
  };
}

const summaryOf = (h: MultiDayHike): MultiDaySummary => ({
  hike: h.hike, days: h.days, distanceM: h.distanceM, ascentM: h.ascentM, sleeps: h.sleeps, basis: h.basis, walked: h.walked
});

/**
 * The route list with every region's multi-day hikes in it, the standalone hikes' whole lines added to
 * the route lines, and each region's day lines told the route they belong to.
 */
export function withMultiDay(args: {
  index: RouteIndexEntry[];
  content: RouteContent[];
  lines: TrailLine[];
  shapes: FeatureCollection<Polygon, { areaId: string; parent: string | null }>;
  regions: MultiDayInput[];
}) {
  const index = [...args.index];
  const content = [...args.content];
  const lines = [...args.lines];
  const dayLines = new Map<string, DayCollection>();
  const areaNames = areaNamesOf(args.index);
  for (const { regionId, file, days } of args.regions) {
    const out: DayFeature[] = [];
    for (const spec of file.hikes) {
      const mine = days.features.filter((f) => f.properties.hike === spec.id).sort((a, b) => a.properties.day - b.properties.day);
      const hike = hikeOf(regionId, spec, mine);
      const id = spec.route ?? `${regionId}--${spec.id}`;
      const at = index.findIndex((e) => e.id === id);
      if (spec.route) {
        // The hike is a route already listed: one entry, with the hike's facts added.
        if (at < 0) throw new Error(`multi-day ${spec.id}: no route ${spec.route}`);
        const c = content.findIndex((e) => e.id === id);
        index[at] = { ...index[at], multiDay: summaryOf(hike) } as RouteIndexEntry;
        // Its numbers are the hike's, days summed, not those of the longest stretch of the route's line.
        content[c] = { ...content[c], lineStats: { distanceM: hike.distanceM, ascentM: hike.ascentM }, multiDay: hike } as RouteContent;
      } else {
        if (at >= 0) throw new Error(`multi-day ${spec.id}: the id ${id} is taken`);
        const whole = joinDays(mine);
        const basis = mine.some((d) => d.properties.basis === 'approximate') ? 'approximate' : 'mapped';
        const mid = midpoint([whole]);
        const entry = {
          id, title: spec.name, area: areaPathAt(mid, args.shapes, areaNames, regionId),
          coords: { lat: mid[1], lon: mid[0], zoom: 12 },
          coordsSource: 'line', coordsAccuracyM: null, coordsOsm: null,
          mentionedPaths: [], hasLine: true,
          grade: null, gradeSource: null, graded: false, time: null, heightGain: null, isFullEntry: false,
          source: 'kaapspoor', difficulty: null
        } satisfies RouteIndexEntry;
        index.push({ ...entry, multiDay: summaryOf(hike) } as RouteIndexEntry);
        content.push({
          ...entry, sections: {}, description: '', related: [], attachments: [], photoCount: 0, sourceUrl: '',
          segments: [{ segmentId: `${id}/main/main`, role: 'main', name: null, note: null }],
          lineStats: { distanceM: hike.distanceM, ascentM: hike.ascentM },
          multiDay: hike
        } as RouteContent);
        lines.push({
          type: 'Feature',
          properties: { routeId: id, segmentId: `${id}/main/main`, role: 'main', basis },
          geometry: { type: 'LineString', coordinates: whole }
        });
      }
      out.push(...mine.map((f) => ({ ...f, properties: { ...f.properties, routeId: id } })));
    }
    dayLines.set(regionId, { type: 'FeatureCollection', features: out });
  }
  return { index, content, lines, dayLines };
}
