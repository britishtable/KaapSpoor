import { render } from '@testing-library/svelte';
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

vi.mock('maplibre-gl', () => {
  class Map {
    addControl(control: { kind: string }) {
      controls.push(control.kind);
      return this;
    }
    on() {
      return this;
    }
    fitBounds() {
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

import MapView from './MapView.svelte';

beforeEach(() => {
  controls.length = 0;
  flag.native = false;
});

describe('MapView controls', () => {
  it('offers the locate button on the web', () => {
    render(MapView, { entries: [] });
    expect(controls).toEqual(['attribution', 'navigation', 'geolocate']);
  });

  it('has no locate button in the app: it would run the GPS with no route page open', () => {
    flag.native = true;
    render(MapView, { entries: [] });
    expect(controls).toEqual(['attribution', 'navigation']);
  });
});
