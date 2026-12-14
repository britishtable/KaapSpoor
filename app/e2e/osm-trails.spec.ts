import { expect, test, type Page } from '@playwright/test';

/**
 * Cape Town's named OpenStreetMap routes as network lines (data/network-cape-town.geojson):
 * a tap says what the route is, how far and how high, how hard OSM grades it, and where it is from.
 */

/** Opens Cape Town at [lon, lat] and taps the map there once the network line is drawn under it. */
// On the Diagonal Route where the longer Kasteelspoort - Diagonal Route loop shares it.
const DIAGONAL = [18.395284, -33.966265] as const;

async function tapLine(page: Page, lon: number, lat: number) {
  await page.addInitScript(() => localStorage.setItem('kaapspoor.region', 'cape-town'));
  await page.goto('', { waitUntil: 'networkidle' });
  let at: { x: number; y: number } | null = null;
  await expect
    .poll(
      async () =>
        (at = await page.evaluate(
          ({ lon, lat }) => {
            const el = document.querySelector('[data-testid="map"]') as HTMLElement & { __maplibreMap?: import('maplibre-gl').Map };
            const map = el?.__maplibreMap;
            if (!map || !map.isStyleLoaded()) return null;
            const c = map.getCenter();
            if (Math.abs(c.lng - lon) > 1e-6 || Math.abs(c.lat - lat) > 1e-6 || map.getZoom() !== 16) {
              map.jumpTo({ center: [lon, lat], zoom: 16 });
              return null;
            }
            if (map.isMoving() || !map.areTilesLoaded()) return null;
            const p = map.project([lon, lat]);
            if (!map.queryRenderedFeatures([[p.x - 3, p.y - 3], [p.x + 3, p.y + 3]], { layers: ['network-line'] }).length) return null;
            const r = el.getBoundingClientRect();
            return { x: r.left + p.x, y: r.top + p.y };
          },
          { lon, lat }
        )),
      { timeout: 30_000 }
    )
    .not.toBeNull();
  await page.mouse.click(at!.x, at!.y);
}

test('tapping the Pipe Track says how far, how high and how hard, and links OpenStreetMap', async ({ page }) => {
  await tapLine(page, 18.393875, -33.945629);
  const card = page.getByRole('dialog', { name: 'Pipe Track' });
  await expect(card).toBeVisible();
  await expect(card).toContainText(/\d+(\.\d)? k?m · ↑\d+ m ↓\d+ m/);
  await expect(card).toContainText('Mountain hiking (SAC T2)');
  await expect(card.getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute('href', 'https://www.openstreetmap.org/relation/6305522');
  await expect(card.getByRole('img').first()).toBeVisible();
});

test('a stretch two routes share says so on the card', async ({ page }) => {
  await tapLine(page, DIAGONAL[0], DIAGONAL[1]);
  await expect(page.getByRole('dialog')).toContainText('Also part of: Diagonal Route');
});

test('a route the guide also has links to its guide page', async ({ page }) => {
  await tapLine(page, 18.435683, -33.96284);
  const card = page.getByRole('dialog', { name: 'Newlands Ravine' });
  await expect(card.getByRole('link', { name: /Mountain Meanders guide/ })).toHaveAttribute('href', /\/route\//);
});

test("a route with sourced notes shows them, with where they're from", async ({ page }) => {
  await tapLine(page, 18.393875, -33.945629);
  const card = page.getByRole('dialog', { name: 'Pipe Track' });
  await expect(card).toContainText('named after the water pipeline beside it, built in 1887');
  await expect(card.getByRole('link', { name: 'secretcapetown.co.za' })).toBeVisible();
  await expect(card.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible();
});
