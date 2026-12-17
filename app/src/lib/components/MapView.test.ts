import { render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The same maplibre-gl mock as LocatorMap.test.ts, cut down: this test asks only
// which controls the map is given. It never fires 'load'.
const flag = vi.hoisted(() => ({ native: false }));
vi.mock('$lib/native/flag', () => ({
  get NATIVE() {
    return flag.native;
  }
}));

const controls: string[] = [];
const styles: { sources: Record<string, { url?: string }> }[] = [];
const bounds: unknown[] = [];
const fits: unknown[] = [];

vi.mock('maplibre-gl', () => {
  class Map {
    addControl(control: { kind: string }) {
      controls.push(control.kind);
      return this;
    }
    on() {
      return this;
    }
    once() {
      return this;
    }
    setMissingStyleImageResolver() {
      return this;
    }
    fitBounds(b: unknown) {
      fits.push(b);
      return this;
    }
    setStyle(style: { sources: Record<string, { url?: string }> }) {
      styles.push(style);
      return this;
    }
    setMaxBounds(b: unknown) {
      bounds.push(b);
      return this;
    }
    remove() {}
  }
  class AttributionControl { kind = 'attribution'; }
  class NavigationControl { kind = 'navigation'; }
  class GeolocateControl { kind = 'geolocate'; }
  class Popup {}
  return {
    Map,
    Popup,
    AttributionControl,
    NavigationControl,
    GeolocateControl,
    addProtocol: vi.fn(),
    removeProtocol: vi.fn(),
    setWorkerUrl: vi.fn()
  };
});

vi.mock('pmtiles', () => {
  class Protocol {
    tile = vi.fn();
    add = vi.fn();
  }
  class PMTiles {}
  return { Protocol, PMTiles };
});

import { get } from 'svelte/store';
import { flushSync } from 'svelte';
import MapView from './MapView.svelte';
import { currentRegion, regionById } from '$lib/map/region';
import { selection, setSelected } from '$lib/map/selection';

beforeEach(() => {
  controls.length = 0;
  styles.length = 0;
  bounds.length = 0;
  fits.length = 0;
  currentRegion.set(regionById('cape-town'));
  flag.native = false;
});

// Start-up has looked on the phone and found no downloaded region.
async function searched() {
  const { configureRegionPacks, checkRegionPack } = await import('$lib/map/region-packs');
  const { currentRegion } = await import('$lib/map/region');
  const { get } = await import('svelte/store');
  const id = get(currentRegion).id;
  const nothing = async () => null;
  configureRegionPacks(
    { exists: nothing, size: nothing, readText: nothing, download: async () => '', remove: async () => {}, toUrl: (u) => u, writeText: async () => {}, removeDir: async () => {}, moveDir: async () => {}, listDir: async () => [] },
    { regions: [{ id, bytes: 1, version: 'v', files: [] }] }
  );
  await checkRegionPack(id);
}

describe('MapView controls', () => {
  it("has one locate button, the app's own, on the web", () => {
    render(MapView, { entries: [] });
    expect(controls).toEqual(['attribution', 'navigation']);
    expect(screen.getByRole('button', { name: 'Show where I am' })).toBeTruthy();
  });

  it('has the same locate button in the app, which runs the GPS only once tapped', () => {
    flag.native = true;
    render(MapView, { entries: [] });
    expect(controls).toEqual(['attribution', 'navigation']);
    expect(screen.getByRole('button', { name: 'Show where I am' })).toBeTruthy();
  });
});

describe('MapView region switch', () => {
  it("rebuilds the style from the new region's archives and clamps the camera to it", () => {
    render(MapView, { entries: [] });
    currentRegion.set(regionById('hex-river'));
    flushSync();
    expect(styles.at(-1)?.sources.trails.url).toMatch(/trails-hex-river\.pmtiles$/);
    const b = regionById('hex-river').bbox;
    expect(bounds.at(-1)).toEqual([[b.west - 0.3, b.south - 0.3], [b.east + 0.3, b.north + 0.3]]);
  });

  it('drops a selection from the region it leaves', () => {
    render(MapView, { entries: [] });
    setSelected('table-mountain--x');
    currentRegion.set(regionById('hex-river'));
    flushSync();
    expect(get(selection).selectedId).toBeNull();
  });

  it("opens a region on its walking area, not its whole tile extent", () => {
    render(MapView, { entries: [] });
    currentRegion.set(regionById('hex-river'));
    flushSync();
    const f = regionById('hex-river').focus!;
    expect(fits.at(-1)).toEqual([[f.west, f.south], [f.east, f.north]]);
  });

  it('says nothing about signal on the website, or in the app while there is a connection', () => {
    render(MapView, { entries: [] });
    expect(screen.queryByText(/No signal, and the/)).toBeNull();
    flag.native = true;
    render(MapView, { entries: [] });
    expect(screen.queryByText(/No signal, and the/)).toBeNull();
  });

  it('in the app, with no connection and no download, says why the map is empty', async () => {
    flag.native = true;
    await searched();
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(MapView, { entries: [] });
    expect(screen.getByText(/No signal, and the .+ map is not on this phone\./)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Downloaded maps' })).toBeTruthy();
    onLine.mockRestore();
  });

  it('draws the map again when the signal comes back: a failed first read is never retried on its own', async () => {
    flag.native = true;
    await searched();
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    render(MapView, { entries: [] });
    const before = styles.length;
    window.dispatchEvent(new Event('online'));
    await vi.waitFor(() => expect(screen.queryByText(/No signal, and the/)).toBeNull());
    expect(styles.length).toBe(before + 1);
    onLine.mockRestore();
  });
});
