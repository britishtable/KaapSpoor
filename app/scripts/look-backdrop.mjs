// Screenshots of the country backdrop for a person to read: each region as it opens, its four
// edges, and the whole country, on a phone and a desktop. Pixels cannot be asserted on, so
// the edges of a region against the backdrop are judged by eye after any change to
// src/lib/map/backdrop.ts, the tile builds or the region boxes.
//
//   npm run build && npm run preview -- --port 4180     (in one terminal)
//   node scripts/look-backdrop.mjs http://localhost:4180/ <out-dir>
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const [base = 'http://localhost:4180/', out = 'backdrop-looks', only = ''] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url));
const { regions } = JSON.parse(readFileSync(resolve(here, '../../tools/tiles/regions.json'), 'utf-8'));
mkdirSync(out, { recursive: true });

const sizes = { phone: { width: 360, height: 640 }, desktop: { width: 1280, height: 800 } };
const browser = await chromium.launch();

async function settled(page) {
  await page.waitForSelector('[data-testid="map"][data-map-ready="true"]', { state: 'attached', timeout: 60_000 });
  await page.evaluate(async () => {
    const map = document.querySelector('[data-testid="map"]').__maplibreMap;
    await new Promise((done) => {
      let still = 0;
      const look = setInterval(() => {
        still = map.loaded() && !map.isMoving() ? still + 1 : 0;
        if (still >= 3) { clearInterval(look); done(); }
      }, 250);
    });
  });
}

for (const [device, viewport] of Object.entries(sizes)) {
  for (const region of regions) {
    if (only && !only.split(',').includes(region.id)) continue;
    const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
    await page.addInitScript((id) => localStorage.setItem('kaapspoor.region', id), region.id);
    await page.goto(base);
    await settled(page);
    const shot = async (name) => {
      await settled(page);
      const zoom = await page.evaluate(() => document.querySelector('[data-testid="map"]').__maplibreMap.getZoom());
      const file = join(out, `${device}-${region.id}-${name}.png`);
      await page.locator('[data-testid="map"]').screenshot({ path: file });
      console.log(`${file}  zoom ${zoom.toFixed(2)}`);
    };
    const jump = (lon, lat, zoom) =>
      page.evaluate(([x, y, z]) => document.querySelector('[data-testid="map"]').__maplibreMap.jumpTo({ center: [x, y], zoom: z }), [lon, lat, zoom]);

    await shot('opening');
    const b = region.bbox;
    const mid = [(b.west + b.east) / 2, (b.south + b.north) / 2];
    const edges = { west: [b.west, mid[1]], east: [b.east, mid[1]], south: [mid[0], b.south], north: [mid[0], b.north] };
    // Desktop only for the edges: the same pixels, and half the files to read.
    if (device === 'desktop') {
      for (const [side, [lon, lat]] of Object.entries(edges)) {
        for (const zoom of [10, 13]) {
          await jump(lon, lat, zoom);
          await shot(`edge-${side}-z${zoom}`);
        }
      }
    }
    if (region.id === regions[0].id) {
      await page.evaluate(() => document.querySelector('[data-testid="map"]').__maplibreMap.fitBounds([[16.4, -34.9], [32.9, -22.1]], { animate: false, padding: 16 }));
      await shot('country');
      await jump(19.3, -33.5, 7.5);
      await shot('western-cape');
    }
    await page.close();
  }
}
await browser.close();
