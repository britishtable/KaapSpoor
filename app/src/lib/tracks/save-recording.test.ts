import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrackPoint } from '$lib/track/track';

let rec: typeof import('$lib/track/recorder');
let store: typeof import('./store');
let save: typeof import('./save-recording');
let emit: (f: TrackPoint) => void;
const p = (lat: number, at: number): TrackPoint => ({ lon: 19.32, lat, at, accuracy: 5, alt: 800 });

beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  vi.resetModules();
  rec = await import('$lib/track/recorder');
  store = await import('./store');
  save = await import('./save-recording');
  await rec.initTrack({ async start(onFix) { emit = onFix; return async () => {}; } });
  await rec.startTrack();
  emit(p(-33.48, 1_000));
  emit(p(-33.481, 60_000));
  await rec.addWaypoint({ lon: 19.32, lat: -33.4805, at: 30_000, note: 'Spring' });
  await rec.addWaypoint({ lon: 19.0, lat: -33.0, at: 999_000, note: 'From another day' });
  await rec.stopTrack();
});

describe('saving a recording into My tracks', () => {
  it('names a track for the day it was recorded', () => {
    expect(save.defaultTrackName([p(-33.48, Date.UTC(2026, 11, 17, 8))])).toBe('Track 17 Dec 2026');
  });

  it('files the track with the spots marked during it, then empties the recorder', async () => {
    await save.saveRecording('Morning loop');
    const [t] = get(store.savedTracks);
    expect(t).toMatchObject({ name: 'Morning loop', source: 'recorded', startedAt: 1_000, endedAt: 60_000 });
    expect(t.segments[0]).toEqual([[19.32, -33.48, 800, 1_000], [19.32, -33.481, 800, 60_000]]);
    expect(t.marks).toEqual([{ lon: 19.32, lat: -33.4805, name: 'Spring' }]);
    expect(get(rec.trackState).points).toEqual([]);
  });

  it('empties nothing when the track could not be filed', async () => {
    const boom = vi.spyOn(store, 'addTracks').mockRejectedValue(new Error('disk full'));
    await expect(save.saveRecording('x')).rejects.toThrow();
    expect(get(rec.trackState).points).toHaveLength(2);
    boom.mockRestore();
  });

  it('saves nothing from a recording of fewer than two points', async () => {
    await rec.clearTrack();
    await expect(save.saveRecording('x')).rejects.toThrow();
    expect(get(store.savedTracks)).toEqual([]);
  });
});
