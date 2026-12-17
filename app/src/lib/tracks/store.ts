import { writable, type Readable } from 'svelte/store';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { formatDistance, totalAscentM, totalDistanceM, type Point3 } from '$lib/map/profile';
import type { TrackPoint } from '$lib/track/track';
import type { ParsedTrack, TrackPt } from './gpx';
import { withMapHeights, type TileReader } from './heights';

/**
 * My tracks: the tracks kept on this device, imported from GPX files or saved from a
 * recording. One kind of thing whichever way it came: shown on the map, followed, exported,
 * deleted. Nothing here leaves the device.
 */
export interface SavedTrack extends ParsedTrack {
  id: string;
  source: 'imported' | 'recorded';
  addedAt: number;
  /** Along the segments; a gap between two segments is not walked. */
  distanceM: number;
  /** Null when the track has no heights. */
  ascentM: number | null;
  /** Null when the track has no times. */
  startedAt: number | null;
  endedAt: number | null;
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  /** Whether it is drawn on the map. */
  visible: boolean;
  /** Set when the track came without heights and they were read from the map's terrain. */
  heightsFrom?: 'map';
}

interface TracksDB extends DBSchema {
  tracks: { key: string; value: SavedTrack };
}

let dbp: Promise<IDBPDatabase<TracksDB>> | null = null;
const db = () =>
  (dbp ??= openDB<TracksDB>('spoorsny-tracks', 1, {
    upgrade(d) {
      d.createObjectStore('tracks', { keyPath: 'id' });
    }
  }));

const list = writable<SavedTrack[]>([]);
export const savedTracks: Readable<SavedTrack[]> = { subscribe: list.subscribe };
const loadedFlag = writable(false);
/** Whether the device has been read: until then an absent track is not known to be gone. */
export const tracksLoaded: Readable<boolean> = { subscribe: loadedFlag.subscribe };

/** A segment as the map's line maths wants it: [lon, lat] or [lon, lat, height]. */
export const segmentCoords = (segment: TrackPt[]): Point3[] =>
  segment.map((p): Point3 => (p[2] === null ? [p[0], p[1]] : [p[0], p[1], p[2]]));

// Newest first; tracks of one file share a time and keep the file's order.
const order = (a: SavedTrack & { seq?: number }, b: SavedTrack & { seq?: number }) =>
  b.addedAt - a.addedAt || (a.seq ?? 0) - (b.seq ?? 0);

let loading: Promise<void> | null = null;
/** Reads the saved tracks from the device. Safe to call from every page that shows them. */
export function loadTracks(): Promise<void> {
  return (loading ??= (async () => {
    list.set((await (await db()).getAll('tracks')).sort(order));
    loadedFlag.set(true);
  })());
}

function measure(t: ParsedTrack): Pick<SavedTrack, 'distanceM' | 'ascentM' | 'startedAt' | 'endedAt' | 'bbox'> {
  let distanceM = 0;
  let ascentM: number | null = null;
  let startedAt: number | null = null;
  let endedAt: number | null = null;
  const bbox: SavedTrack['bbox'] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const segment of t.segments) {
    const coords = segmentCoords(segment);
    distanceM += totalDistanceM(coords);
    const up = totalAscentM(coords);
    if (up !== null) ascentM = (ascentM ?? 0) + up;
    for (const [lon, lat, , time] of segment) {
      bbox[0] = Math.min(bbox[0], lon);
      bbox[1] = Math.min(bbox[1], lat);
      bbox[2] = Math.max(bbox[2], lon);
      bbox[3] = Math.max(bbox[3], lat);
      if (time !== null) {
        startedAt = startedAt === null ? time : Math.min(startedAt, time);
        endedAt = endedAt === null ? time : Math.max(endedAt, time);
      }
    }
  }
  return { distanceM, ascentM: ascentM === null ? null : Math.round(ascentM), startedAt, endedAt, bbox };
}

/** Saves tracks read from one file, or one made from a recording. */
export async function addTracks(parsed: ParsedTrack[], source: SavedTrack['source']): Promise<SavedTrack[]> {
  await loadTracks();
  const addedAt = Date.now();
  const saved = parsed.map((t, seq) => ({
    ...t,
    id: crypto.randomUUID(),
    source,
    addedAt,
    seq,
    ...measure(t),
    visible: true
  }));
  const d = await db();
  const tx = d.transaction('tracks', 'readwrite');
  await Promise.all([...saved.map((t) => tx.store.put(t)), tx.done]);
  list.update((all) => [...all, ...saved].sort(order));
  return saved;
}

async function change(id: string, patch: Partial<SavedTrack>): Promise<void> {
  const d = await db();
  const t = await d.get('tracks', id);
  if (!t) return;
  const next = { ...t, ...patch };
  await d.put('tracks', next);
  list.update((all) => all.map((x) => (x.id === id ? next : x)));
}

/**
 * Gives a track that came without heights the map's, so it has a climb and a profile. Does
 * nothing for a track with heights of its own, and nothing when the terrain cannot be read
 * (no signal and the region not downloaded): asking again later is harmless.
 */
export async function giveHeights(id: string, read: TileReader): Promise<void> {
  const t = await (await db()).get('tracks', id);
  if (!t || t.ascentM !== null) return;
  const filled = await withMapHeights(t, read);
  if (filled) await change(id, { segments: filled.segments, ...measure(filled), heightsFrom: 'map' });
}

export async function renameTrack(id: string, name: string): Promise<void> {
  const clean = name.trim();
  if (clean) await change(id, { name: clean });
}

export const setTrackVisible = (id: string, visible: boolean): Promise<void> => change(id, { visible });

export async function deleteTrack(id: string): Promise<void> {
  await (await db()).delete('tracks', id);
  list.update((all) => all.filter((x) => x.id !== id));
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The track as GPX 1.1: its segments as they are, its marks as waypoints. */
export function trackGpx(t: ParsedTrack): string {
  const wpts = t.marks.map((m) => `  <wpt lat="${m.lat}" lon="${m.lon}"><name>${esc(m.name)}</name></wpt>`).join('\n');
  const segs = t.segments
    .map((s) => {
      const pts = s
        .map(([lon, lat, ele, time]) =>
          `      <trkpt lat="${lat}" lon="${lon}">${ele !== null ? `<ele>${ele}</ele>` : ''}${time !== null ? `<time>${new Date(time).toISOString()}</time>` : ''}</trkpt>`)
        .join('\n');
      return `    <trkseg>\n${pts}\n    </trkseg>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Spoorsny" xmlns="http://www.topografix.com/GPX/1/1">
${wpts}
  <trk>
    <name>${esc(t.name)}</name>
${segs}
  </trk>
</gpx>
`;
}

/** A finished recording as a track: one segment, each point's own height and time. */
export function fromRecording(
  points: TrackPoint[],
  marks: { lon: number; lat: number; note: string }[],
  name: string
): ParsedTrack {
  return {
    name,
    segments: [points.map((p): TrackPt => [p.lon, p.lat, p.alt ?? null, p.at])],
    marks: marks.map((m) => ({ lon: m.lon, lat: m.lat, name: m.note || 'Marked spot' }))
  };
}

function duration(ms: number): string {
  const min = Math.round(ms / 60_000);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

/** "Imported · 14.2 km · 1,120 m up · 5 h 10": what a track is, in one line. */
export function trackLine(t: SavedTrack): string {
  const parts = [t.source === 'imported' ? 'Imported' : 'Recorded', formatDistance(t.distanceM)];
  if (t.ascentM !== null) parts.push(`${t.ascentM.toLocaleString('en-US')} m up`);
  if (t.startedAt !== null && t.endedAt !== null && t.endedAt > t.startedAt) parts.push(duration(t.endedAt - t.startedAt));
  return parts.join(' · ');
}
