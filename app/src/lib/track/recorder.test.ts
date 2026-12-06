import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TrackPoint } from './track';

type Emit = (f: TrackPoint) => void;
function fakeSource() {
  const s = {
    emit: null as Emit | null,
    stops: 0,
    starts: 0,
    async start(onFix: Emit) {
      s.starts++;
      s.emit = onFix;
      return async () => { s.stops++; s.emit = null; };
    }
  };
  return s;
}
const p = (lat: number, at: number): TrackPoint => ({ lon: 19.32, lat, at, accuracy: 5 });

let mod: typeof import('./recorder');
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  vi.resetModules();
  mod = await import('./recorder');
});

describe('track recorder', () => {
  it('records accepted fixes and drops the rest', async () => {
    const src = fakeSource();
    await mod.initTrack(src);
    await mod.startTrack();
    src.emit!(p(-33.48, 1));
    src.emit!(p(-33.48005, 2)); // 5 m on: dropped
    src.emit!(p(-33.4802, 3));
    await mod.flushTrack();
    expect(get(mod.trackState).points).toHaveLength(2);
    expect(get(mod.trackState).recording).toBe(true);
  });

  it('keeps the track and resumes recording after the app restarts', async () => {
    const src = fakeSource();
    await mod.initTrack(src);
    await mod.startTrack();
    src.emit!(p(-33.48, 1));
    await mod.flushTrack();
    vi.resetModules();
    const again = await import('./recorder');
    const src2 = fakeSource();
    await again.initTrack(src2);
    expect(get(again.trackState).points).toHaveLength(1);
    expect(get(again.trackState).recording).toBe(true);
    expect(src2.starts).toBe(1);
  });

  it('stops the GPS and stays stopped across a restart', async () => {
    const src = fakeSource();
    await mod.initTrack(src);
    await mod.startTrack();
    await mod.stopTrack();
    expect(src.stops).toBe(1);
    vi.resetModules();
    const again = await import('./recorder');
    const src2 = fakeSource();
    await again.initTrack(src2);
    expect(get(again.trackState).recording).toBe(false);
    expect(src2.starts).toBe(0);
  });

  it('clears the track', async () => {
    const src = fakeSource();
    await mod.initTrack(src);
    await mod.startTrack();
    src.emit!(p(-33.48, 1));
    await mod.flushTrack();
    await mod.clearTrack();
    expect(get(mod.trackState).points).toEqual([]);
  });
});

describe('track recorder start-up', () => {
  it('starts one watch even when start is tapped while the GPS is still starting', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const src = { starts: 0, async start() { src.starts++; await gate; return async () => {}; } };
    await mod.initTrack(src);
    const a = mod.startTrack();
    const b = mod.startTrack();
    await new Promise((r) => setTimeout(r, 50)); // both starts are now waiting on the GPS
    release();
    await Promise.all([a, b]);
    expect(src.starts).toBe(1);
  });
});
