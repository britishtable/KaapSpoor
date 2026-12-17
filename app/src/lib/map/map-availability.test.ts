import { describe, expect, it } from 'vitest';
import { mapUnavailable, tileWatch } from './map-availability';

const base = { native: true, packStatus: 'absent' as const, online: true, tileErrors: 0, tilesLoaded: 0 };

describe('mapUnavailable', () => {
  it('is never true on the website', () => {
    expect(mapUnavailable({ ...base, native: false, online: false, tileErrors: 9 })).toBe(false);
  });
  it('is never true for a region on the phone', () => {
    expect(mapUnavailable({ ...base, packStatus: 'ready', online: false, tileErrors: 9 })).toBe(false);
  });
  it('is true with no connection and no download', () => {
    expect(mapUnavailable({ ...base, online: false })).toBe(true);
    expect(mapUnavailable({ ...base, online: false, packStatus: 'downloading' })).toBe(true);
  });
  it('says nothing until the phone has been searched: a downloaded region is about to load', () => {
    expect(mapUnavailable({ ...base, online: false, packStatus: undefined })).toBe(false);
    expect(mapUnavailable({ ...base, online: false, packStatus: 'unknown' })).toBe(false);
    expect(mapUnavailable({ ...base, packStatus: undefined, tileErrors: 5 })).toBe(false);
  });
  it('is true when the phone claims a connection but three reads failed and none came through', () => {
    expect(mapUnavailable({ ...base, tileErrors: 3 })).toBe(true);
  });
  it('is not true while the map is in fact loading from the site', () => {
    expect(mapUnavailable({ ...base, tileErrors: 3, tilesLoaded: 1 })).toBe(false);
    expect(mapUnavailable({ ...base, tileErrors: 2 })).toBe(false);
    expect(mapUnavailable(base)).toBe(false);
  });
});

describe('tileWatch', () => {
  it("counts failed and finished reads of the region's own map sources only", () => {
    const w = tileWatch();
    w.error({ sourceId: 'trails' });
    w.error({ sourceId: 'hillshade' });
    w.error({ sourceId: 'imagery' });
    w.error({});
    w.data({ dataType: 'source', sourceId: 'contours', tile: {} });
    w.data({ dataType: 'source', sourceId: 'contours' });
    w.data({ dataType: 'style' });
    w.data({ dataType: 'source', sourceId: 'route-lines', tile: {} });
    expect(w.counts()).toEqual({ tileErrors: 2, tilesLoaded: 1 });
    w.reset();
    expect(w.counts()).toEqual({ tileErrors: 0, tilesLoaded: 0 });
  });
});
