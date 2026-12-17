import { get, writable, type Readable } from 'svelte/store';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { acceptFix, MIN_STEP_M, type TrackPoint } from './track';

/**
 * The breadcrumb track: where the hiker has walked, recorded until they stop it.
 *
 * Every accepted point is written to IndexedDB as it arrives, and the recording flag with
 * it, so a track survives Android killing the app: on the next start initTrack() loads the
 * points and, if it was recording, starts the GPS again and carries on the same track.
 */

/** Where fixes come from: the Android background service, or the browser. */
export interface TrackSource {
  /** Starts delivering fixes; resolves to a function that stops them. */
  start(
    onFix: (f: TrackPoint) => void,
    onError: (message: string) => void,
    stepM?: number,
    /** Called when the recording was stopped outside the page (the notification's Stop). */
    onStopped?: () => void
  ): Promise<() => Promise<void>>;
  /** A source that keeps its own copy of the track (Android's recorder) empties it. */
  clear?(): Promise<void>;
  /** Changes the step of a running recording, where the source can without restarting. */
  setStep?(m: number): Promise<void>;
  /** Whether the source is recording by itself: it, not the page's note, knows. */
  recording?(): Promise<boolean>;
}

/** A spot the hiker marked, with an optional note. */
export interface Waypoint {
  id: number;
  lon: number;
  lat: number;
  at: number;
  note: string;
}

interface TrackDB extends DBSchema {
  points: { key: number; value: TrackPoint };
  meta: { key: string; value: unknown };
  waypoints: { key: number; value: Omit<Waypoint, 'id'> };
}

export interface TrackState {
  recording: boolean;
  points: TrackPoint[];
  problem: string | null;
}

const state = writable<TrackState>({ recording: false, points: [], problem: null });
export const trackState: Readable<TrackState> = { subscribe: state.subscribe };

let dbPromise: Promise<IDBPDatabase<TrackDB>> | null = null;
const db = () =>
  (dbPromise ??= openDB<TrackDB>('kaapspoor-track', 2, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('points', { autoIncrement: true });
        d.createObjectStore('meta');
      }
      if (oldVersion < 2) d.createObjectStore('waypoints', { autoIncrement: true });
    }
  }));

const wpStore = writable<Waypoint[]>([]);
export const waypoints: Readable<Waypoint[]> = { subscribe: wpStore.subscribe };

async function loadWaypoints(): Promise<void> {
  const d = await db();
  const tx = d.transaction('waypoints');
  const list: Waypoint[] = [];
  for (let c = await tx.store.openCursor(); c; c = await c.continue()) list.push({ id: c.key as number, ...c.value });
  wpStore.set(list);
}

/** Marks a spot; resolves to its id. */
export async function addWaypoint(w: { lon: number; lat: number; at: number; note?: string }): Promise<number> {
  const id = (await (await db()).add('waypoints', { lon: w.lon, lat: w.lat, at: w.at, note: w.note ?? '' })) as number;
  await loadWaypoints();
  return id;
}

export async function noteWaypoint(id: number, note: string): Promise<void> {
  const d = await db();
  const w = await d.get('waypoints', id);
  if (!w) return;
  await d.put('waypoints', { ...w, note }, id);
  await loadWaypoints();
}

export async function deleteWaypoint(id: number): Promise<void> {
  await (await db()).delete('waypoints', id);
  await loadWaypoints();
}

let source: TrackSource | null = null;
let stop: (() => Promise<void>) | null = null;
let points: TrackPoint[] = [];
// Writes in arrival order; flushTrack() waits for the queue.
let writes: Promise<unknown> = Promise.resolve();

// Metres between recorded points: 15, or 40 with the battery saver on.
let stepM = MIN_STEP_M;

function onFix(fix: TrackPoint): void {
  if (!acceptFix(points, fix, stepM)) return;
  points = [...points, fix];
  state.update((s) => ({ ...s, points, problem: null }));
  writes = writes.then(async () => (await db()).add('points', fix)).catch(() => {});
}

function onError(message: string): void {
  state.update((s) => ({ ...s, problem: message }));
}

/** The recording was stopped outside the page: there is no watch left to stop. */
function onStopped(): void {
  stop = null;
  state.update((s) => ({ ...s, recording: false }));
  writes = writes.then(async () => (await db()).put('meta', false, 'recording')).catch(() => {});
}

// The GPS start in flight: a second start while Android's permission dialog is open must
// not open a second watch.
let starting: Promise<void> | null = null;

function beginWatch(): Promise<void> {
  if (!source || stop) return Promise.resolve();
  const s = source;
  starting ??= s.start(onFix, onError, stepM, onStopped).then((stopFn) => {
    stop = stopFn;
    starting = null;
  }, (e) => {
    starting = null;
    throw e;
  });
  return starting;
}

/** Changes the recording step; a running recording restarts its GPS watch with it. */
export async function setTrackStep(m: number): Promise<void> {
  if (m === stepM) return;
  stepM = m;
  // A watch still starting was asked for the old step: wait for it, then restart it.
  if (starting) await starting.catch(() => {});
  if (!stop) return;
  if (source?.setStep) {
    // The Android recorder changes its step as it runs: no gap, and one log for the walk.
    await source.setStep(m).catch(() => {});
    return;
  }
  const s = stop;
  stop = null;
  try {
    await s();
  } catch {
    // The old watch may linger; the step filter on each fix still applies the new step.
  }
  if (get(state).recording) await beginWatch();
}

/** Loads the saved track and, if it was recording when the app last ran, resumes it. */
export async function initTrack(s: TrackSource): Promise<void> {
  if (source) return; // once per app run: the Android start-up, or the web map's first mount
  source = s;
  const d = await db();
  points = await d.getAll('points');
  let recording = (await d.get('meta', 'recording')) === true;
  if (s.recording) {
    // A source that records by itself knows better than the page's note: it may have been
    // stopped from its notification, or be running still, while the page was not.
    const really = await s.recording().catch(() => recording);
    if (really !== recording) await d.put('meta', really, 'recording');
    recording = really;
  }
  state.set({ recording, points, problem: null });
  await loadWaypoints();
  if (recording) await beginWatch();
}

export async function startTrack(): Promise<void> {
  await (await db()).put('meta', true, 'recording');
  state.update((s) => ({ ...s, recording: true, problem: null }));
  await beginWatch();
}

export async function stopTrack(): Promise<void> {
  await (await db()).put('meta', false, 'recording');
  const s = stop;
  stop = null;
  await s?.();
  state.update((st) => ({ ...st, recording: false }));
}

/** Empties the track. Recording, if on, carries on into the empty track. */
export async function clearTrack(): Promise<void> {
  await writes;
  await source?.clear?.().catch(() => {});
  await (await db()).clear('points');
  points = [];
  state.update((s) => ({ ...s, points }));
}

/** Waits until every accepted point is on disk. */
export async function flushTrack(): Promise<void> {
  await writes;
}
