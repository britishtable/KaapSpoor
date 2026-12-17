import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { get } from 'svelte/store';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseGpx, type ParsedTrack } from './gpx';

let mod: typeof import('./store');
beforeEach(async () => {
  globalThis.indexedDB = new IDBFactory();
  vi.resetModules();
  mod = await import('./store');
});

// 0.001 deg of latitude is 111.2 m.
const climb: ParsedTrack = {
  name: 'Climb',
  segments: [
    [[19.3, -33.4, 100, 1_000], [19.3, -33.401, 150, 61_000], [19.3, -33.402, 140, 121_000]],
    [[19.31, -33.41, 140, 200_000], [19.31, -33.411, 200, 260_000]]
  ],
  marks: [{ lon: 19.3, lat: -33.4005, name: 'Spring' }]
};
const flat: ParsedTrack = { name: 'Plan', segments: [[[18.4, -33.9, null, null], [18.41, -33.9, null, null]]], marks: [] };

describe('the saved tracks', () => {
  it('starts empty', async () => {
    await mod.loadTracks();
    expect(get(mod.savedTracks)).toEqual([]);
  });

  it('works a track’s figures out once, on saving', async () => {
    const [t] = await mod.addTracks([climb], 'imported');
    expect(t.source).toBe('imported');
    expect(t.visible).toBe(true);
    // Three steps of 111.2 m; the gap between the segments is not walked.
    expect(t.distanceM).toBeCloseTo(333.6, 0);
    // 100→150 and 140→200; the 10 m dip is not a climb.
    expect(t.ascentM).toBe(110);
    expect(t.startedAt).toBe(1_000);
    expect(t.endedAt).toBe(260_000);
    expect(t.bbox).toEqual([19.3, -33.411, 19.31, -33.4]);
    expect(t.id).toMatch(/.{8,}/);
  });

  it('has no ascent and no times for a file without heights or times', async () => {
    const [t] = await mod.addTracks([flat], 'imported');
    expect(t.ascentM).toBeNull();
    expect(t.startedAt).toBeNull();
    expect(t.endedAt).toBeNull();
  });

  it('lists newest first and keeps them across a restart', async () => {
    let clock = 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => (clock += 1000));
    await mod.addTracks([climb], 'imported');
    await mod.addTracks([flat], 'recorded');
    expect(get(mod.savedTracks).map((t) => t.name)).toEqual(['Plan', 'Climb']);
    vi.resetModules();
    const again = await import('./store');
    await again.loadTracks();
    expect(get(again.savedTracks).map((t) => [t.name, t.source])).toEqual([['Plan', 'recorded'], ['Climb', 'imported']]);
    vi.restoreAllMocks();
  });

  it('gives two tracks from one file their own ids, in the file’s order', async () => {
    const saved = await mod.addTracks([climb, flat], 'imported');
    expect(new Set(saved.map((t) => t.id)).size).toBe(2);
    expect(get(mod.savedTracks).map((t) => t.name)).toEqual(['Climb', 'Plan']);
  });

  it('renames, hides and deletes', async () => {
    const [t] = await mod.addTracks([climb], 'imported');
    await mod.renameTrack(t.id, '  Day one ');
    await mod.setTrackVisible(t.id, false);
    expect(get(mod.savedTracks)[0]).toMatchObject({ name: 'Day one', visible: false });
    await mod.renameTrack(t.id, '   '); // a blank name is no name: the old one stays
    expect(get(mod.savedTracks)[0].name).toBe('Day one');
    await mod.deleteTrack(t.id);
    expect(get(mod.savedTracks)).toEqual([]);
    vi.resetModules();
    const again = await import('./store');
    await again.loadTracks();
    expect(get(again.savedTracks)).toEqual([]);
  });

  it('writes a track as GPX that reads back the same', async () => {
    const [t] = await mod.addTracks([{ ...climb, name: 'Up & <over>' }], 'imported');
    const [back] = parseGpx(mod.trackGpx(t), 'x.gpx');
    expect(back.name).toBe('Up & <over>');
    expect(back.segments).toEqual(climb.segments);
    expect(back.marks).toEqual(climb.marks);
    const [plain] = await mod.addTracks([flat], 'imported');
    expect(parseGpx(mod.trackGpx(plain), 'x.gpx')[0].segments).toEqual(flat.segments);
  });

  it('turns a recording into a track: its points, heights, times and marked spots', () => {
    const t = mod.fromRecording(
      [{ lon: 19.3, lat: -33.4, at: 1000, accuracy: 5, alt: 900 }, { lon: 19.3, lat: -33.401, at: 2000, accuracy: 5 }],
      [{ lon: 19.3, lat: -33.4005, note: '' }, { lon: 19.3, lat: -33.4006, note: 'Water' }],
      'Track 17 Dec 2026'
    );
    expect(t).toEqual({
      name: 'Track 17 Dec 2026',
      segments: [[[19.3, -33.4, 900, 1000], [19.3, -33.401, null, 2000]]],
      marks: [{ lon: 19.3, lat: -33.4005, name: 'Marked spot' }, { lon: 19.3, lat: -33.4006, name: 'Water' }]
    });
  });

  it('gives a track without heights the map’s, once, and leaves a track with its own alone', async () => {
    const read = vi.fn(async () => {
      // Every pixel 250 m, but the east half 400 m: a climb for a line running east.
      const size = 2;
      const data = new Uint8ClampedArray(size * size * 4);
      [250, 400, 250, 400].forEach((m, i) => { const v = (m + 10000) * 10; data.set([(v >> 16) & 255, (v >> 8) & 255, v & 255, 255], i * 4); });
      return { size, data };
    });
    const [plain] = await mod.addTracks([{ name: 'Plan', segments: [[[18.37, -33.95, null, null], [18.41, -33.95, null, null]]], marks: [] }], 'imported');
    await mod.giveHeights(plain.id, read);
    const got = get(mod.savedTracks)[0];
    expect(got.heightsFrom).toBe('map');
    expect(got.ascentM).toBeGreaterThan(50);
    expect(got.segments[0].every((p) => p[2] !== null)).toBe(true);
    const calls = read.mock.calls.length;
    await mod.giveHeights(plain.id, read); // already has them
    expect(read.mock.calls.length).toBe(calls);

    const [own] = await mod.addTracks([climb], 'imported');
    await mod.giveHeights(own.id, read);
    expect(get(mod.savedTracks).find((t) => t.id === own.id)!.heightsFrom).toBeUndefined();
    expect(read.mock.calls.length).toBe(calls);
  });

  it('leaves a track as it is when the terrain cannot be read', async () => {
    const [plain] = await mod.addTracks([flat], 'imported');
    await mod.giveHeights(plain.id, async () => { throw new Error('no signal'); });
    expect(get(mod.savedTracks)[0]).toMatchObject({ ascentM: null });
    expect(get(mod.savedTracks)[0].heightsFrom).toBeUndefined();
  });

  it('says what a track is in one line', async () => {
    const [a] = await mod.addTracks([climb], 'imported');
    expect(mod.trackLine(a)).toBe('Imported · 334 m · 110 m up · 4 min');
    const [b] = await mod.addTracks([flat], 'recorded');
    expect(mod.trackLine(b)).toBe('Recorded · 923 m');
  });
});
