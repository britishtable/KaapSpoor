import { formatDistance } from '$lib/map/profile';

/** One recorded point of the breadcrumb track. `at` is the fix's own time, in ms. */
export interface TrackPoint {
  lon: number;
  lat: number;
  at: number;
  accuracy: number;
  /** Height in metres, when the GPS gave one. */
  alt?: number;
}

export const MIN_STEP_M = 15;
export const MAX_ACCURACY_M = 30;

function metres(a: TrackPoint, b: TrackPoint): number {
  const R = 6371008.8;
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Whether a fix belongs on the track: good enough (within 30 m), far enough on from the last
 * point (15 m), and newer than it. Background fixes arrive in late batches, sometimes twice.
 */
export function acceptFix(track: TrackPoint[], fix: TrackPoint, stepM = MIN_STEP_M): boolean {
  if (!(fix.accuracy <= MAX_ACCURACY_M)) return false;
  const last = track[track.length - 1];
  if (!last) return true;
  return fix.at > last.at && metres(last, fix) >= stepM;
}

export function trackDistanceM(track: TrackPoint[]): number {
  let d = 0;
  for (let i = 1; i < track.length; i++) d += metres(track[i - 1], track[i]);
  return d;
}

function duration(ms: number): string {
  const min = Math.round(ms / 60_000);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}`;
}

/** "6.2 km · 3 h 10": distance walked and time from the first point to the last. */
export function trackSummary(track: TrackPoint[]): string {
  const span = track.length ? track[track.length - 1].at - track[0].at : 0;
  return `${formatDistance(trackDistanceM(track))} · ${duration(span)}`;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The track as GPX 1.1, one segment, with each point's own time. */
export function toGpx(
  track: TrackPoint[],
  name: string,
  marks: { id?: number; lon: number; lat: number; at: number; note: string }[] = []
): string {
  const wpts = marks
    .map((w) => `<wpt lat="${w.lat}" lon="${w.lon}"><time>${new Date(w.at).toISOString()}</time><name>${esc(w.note || 'Marked spot')}</name></wpt>`)
    .join('\n  ');
  const pts = track
    .map((p) => `<trkpt lat="${p.lat}" lon="${p.lon}">${p.alt != null ? `<ele>${Math.round(p.alt)}</ele>` : ''}<time>${new Date(p.at).toISOString()}</time></trkpt>`)
    .join('\n      ');
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="KaapSpoor" xmlns="http://www.topografix.com/GPX/1/1">
  ${wpts}
  <trk>
    <name>${esc(name)}</name>
    <trkseg>
      ${pts}
    </trkseg>
  </trk>
</gpx>
`;
}
