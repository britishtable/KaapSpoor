import { test, expect, type Page } from '@playwright/test';

// Each region's map is drawn on a sparse map of the whole country (src/lib/map/backdrop.ts).
// These read the real MapLibre map, since pixels are not queryable.

const REGIONS = {
  'cape-town': { west: 18.27, south: -34.37, east: 18.51, north: -33.89 },
  'hex-river': { west: 19.15, south: -33.75, east: 20.1, north: -33.1 },
  'cape-winelands': { west: 18.78, south: -34.27, east: 19.3, north: -33.5 },
  cederberg: { west: 18.93, south: -32.72, east: 19.45, north: -32.1 }
} as const;
type RegionId = keyof typeof REGIONS;
const BACKDROP = { west: 14, south: -37, east: 35.5, north: -20.5 };

async function ready(page: Page): Promise<void> {
  await expect(page.locator('[data-testid="map"][data-map-ready="true"]')).toBeAttached({ timeout: 30_000 });
}

async function openIn(page: Page, region: RegionId): Promise<void> {
  await page.addInitScript((id) => localStorage.setItem('kaapspoor.region', id), region);
  await page.goto('');
  await ready(page);
}

/** Runs in the page with the map, once it has stopped moving and loading. */
async function onMap<T, A>(page: Page, fn: (map: import('maplibre-gl').Map, arg: A) => T, arg: A): Promise<T> {
  await page.evaluate(async () => {
    const el = document.querySelector('[data-testid="map"]') as HTMLElement & { __maplibreMap?: import('maplibre-gl').Map };
    const map = el.__maplibreMap!;
    // Settled is loaded and still on two looks a quarter second apart: 'idle' alone can hang.
    await new Promise<void>((resolve) => {
      let still = 0;
      const look = setInterval(() => {
        still = map.loaded() && !map.isMoving() ? still + 1 : 0;
        if (still >= 2) { clearInterval(look); resolve(); }
      }, 250);
    });
  });
  return page.evaluate(
    ([source, a]) => {
      const el = document.querySelector('[data-testid="map"]') as HTMLElement & { __maplibreMap?: import('maplibre-gl').Map };
      return new Function('map', 'arg', `return (${source})(map, arg)`)(el.__maplibreMap!, a);
    },
    [fn.toString(), arg] as const
  ) as Promise<T>;
}

const jump = (page: Page, lon: number, lat: number, zoom: number) =>
  onMap(page, (map, [x, y, z]) => { map.jumpTo({ center: [x, y], zoom: z }); }, [lon, lat, zoom] as const);

test.describe('the country backdrop', () => {
  test('the map can be moved out of the region and over the country', async ({ page }) => {
    await openIn(page, 'cape-town');
    await jump(page, 28.0, -26.2, 6);
    const seen = await onMap(page, (map) => ({
      lon: map.getCenter().lng, lat: map.getCenter().lat,
      trunk: map.queryRenderedFeatures({ layers: ['backdrop-roads-trunk'] }).length,
      cities: map.queryRenderedFeatures({ layers: ['backdrop-cities'] }).map((f) => f.properties.name)
    }), null);
    expect(seen.lon).toBeCloseTo(28.0, 2);
    expect(seen.lat).toBeCloseTo(-26.2, 2);
    expect(seen.trunk).toBeGreaterThan(0);
    expect(seen.cities).toContain('Johannesburg');
  });

  test('the map cannot leave the country', async ({ page }) => {
    await openIn(page, 'cape-town');
    await jump(page, 50, 10, 5);
    const c = await onMap(page, (map) => ({ lon: map.getCenter().lng, lat: map.getCenter().lat }), null);
    expect(c.lon).toBeGreaterThanOrEqual(BACKDROP.west);
    expect(c.lon).toBeLessThanOrEqual(BACKDROP.east);
    expect(c.lat).toBeGreaterThanOrEqual(BACKDROP.south);
    expect(c.lat).toBeLessThanOrEqual(BACKDROP.north);
  });

  test('the whole country can be seen at once', async ({ page }) => {
    await openIn(page, 'cape-town');
    await onMap(page, (map) => { map.fitBounds([[16.4, -34.9], [32.9, -22.1]], { animate: false }); }, null);
    const b = await onMap(page, (map) => {
      const v = map.getBounds();
      return { west: v.getWest(), south: v.getSouth(), east: v.getEast(), north: v.getNorth() };
    }, null);
    // To a millionth of a degree: the fit lands on the box to floating-point error.
    expect(b.west).toBeLessThanOrEqual(16.4 + 1e-6);
    expect(b.east).toBeGreaterThanOrEqual(32.9 - 1e-6);
    expect(b.south).toBeLessThanOrEqual(-34.9 + 1e-6);
    expect(b.north).toBeGreaterThanOrEqual(-22.1 - 1e-6);
  });

  for (const [name, size] of [['a phone', { width: 360, height: 640 }], ['a desktop', { width: 1280, height: 800 }]] as const) {
    for (const region of Object.keys(REGIONS) as RegionId[]) {
      test(`${region} opens on its own detail, on ${name}`, async ({ page }) => {
        await page.setViewportSize(size);
        await openIn(page, region);
        const seen = await onMap(page, (map) => ({
          zoom: map.getZoom(),
          own: map.queryRenderedFeatures().filter((f) => f.source === 'trails').length
        }), null);
        // Below 9 a region has no floor and none of its own layers: it would open on bare backdrop.
        expect(seen.zoom).toBeGreaterThanOrEqual(9);
        expect(seen.own).toBeGreaterThan(0);
      });
    }
  }

  for (const region of Object.keys(REGIONS) as RegionId[]) {
    test(`nothing of ${region} is drawn past its box`, async ({ page }) => {
      // Twelve camera moves, each waited on until the map is still: slow when many browsers share the machine.
      test.setTimeout(120_000);
      await openIn(page, region);
      const box = REGIONS[region];
      const mid = { lon: (box.west + box.east) / 2, lat: (box.south + box.north) / 2 };
      const edges = [
        { side: 'west', lon: box.west, lat: mid.lat },
        { side: 'east', lon: box.east, lat: mid.lat },
        { side: 'south', lon: mid.lon, lat: box.south },
        { side: 'north', lon: mid.lon, lat: box.north }
      ];
      for (const zoom of [9.5, 12, 14]) {
        for (const edge of edges) {
          await jump(page, edge.lon, edge.lat, zoom);
          // Everything rendered from the region's archives, by how far its nearest vertex lies
          // outside the box. The archives are cut at the box, so none may be past it.
          const worst = await onMap(page, (map, b) => {
            let far = 0;
            const walk = (c: unknown): void => {
              const a = c as number[] | unknown[];
              if (typeof a[0] === 'number') {
                const [x, y] = a as number[];
                far = Math.max(far, b.west - x, x - b.east, b.south - y, y - b.north);
              } else for (const part of a) walk(part);
            };
            for (const f of map.queryRenderedFeatures()) {
              if (f.source !== 'trails' && f.source !== 'contours') continue;
              walk((f.geometry as { coordinates: unknown }).coordinates);
            }
            return far;
          }, box);
          // A vertex is stored to a tile unit: 0.002 degrees is well over one at zoom 9.
          expect(worst, `${edge.side} edge at zoom ${zoom}`).toBeLessThan(0.002);
        }
      }
    });
  }

  test('a town inside the region on screen is named once, by the region', async ({ page }) => {
    await openIn(page, 'hex-river');
    // Worcester and Ceres are both inside the Hex River box.
    await jump(page, 19.45, -33.5, 10.5);
    const names = await onMap(page, (map) => ({
      backdrop: map.queryRenderedFeatures({ layers: ['backdrop-towns', 'backdrop-cities'] }).map((f) => f.properties.name),
      region: map.queryRenderedFeatures({ layers: ['places-settlement'] }).map((f) => f.properties.name)
    }), null);
    expect(names.region.length).toBeGreaterThan(0);
    for (const n of names.region) expect(names.backdrop, n).not.toContain(n);
  });
});
