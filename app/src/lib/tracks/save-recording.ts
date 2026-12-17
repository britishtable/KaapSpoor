import { get } from 'svelte/store';
import { clearTrack, flushTrack, trackState, waypoints } from '$lib/track/recorder';
import type { TrackPoint } from '$lib/track/track';
import * as store from './store';

/** "Track 17 Dec 2026": the day the recording began. */
export function defaultTrackName(points: TrackPoint[]): string {
  const day = new Date(points[0]?.at ?? Date.now());
  return `Track ${day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/**
 * Files the finished recording in My tracks, with the spots marked while it ran, and only then
 * empties the recorder. If filing fails the recording is left as it was.
 */
export async function saveRecording(name: string): Promise<void> {
  await flushTrack();
  const points = get(trackState).points;
  if (points.length < 2) throw new Error('nothing recorded');
  const from = points[0].at;
  const to = points[points.length - 1].at;
  const marks = get(waypoints).filter((w) => w.at >= from && w.at <= to);
  await store.addTracks([store.fromRecording(points, marks, name.trim() || defaultTrackName(points))], 'recorded');
  await clearTrack();
}
