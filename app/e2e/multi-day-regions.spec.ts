import { test, expect, type Page } from '@playwright/test';

// A multi-day hike outside the Hex River: the Boland Hiking Trail's Sphinx Route in the Cape Winelands,
// listed under the purpose there, opened day by day with CapeNature's published distances, drawn by
// day on the map, with its sources and who to book with. Real data; selected by role and copy.

test.describe.configure({ timeout: 90_000 });

type MapHandle = import('maplibre-gl').Map;
const SPHINX = 'Boland Hiking Trail: Sphinx Route';

async function ready(page: Page, path: string): Promise<void> {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('multi-day-regions-spec')) {
      localStorage.setItem('kaapspoor.region', 'cape-winelands');
      sessionStorage.setItem('multi-day-regions-spec', '1');
    }
  });
  await page.goto(path);
  await expect(page.locator('[data-testid="map"][data-map-ready="true"]')).toBeAttached({ timeout: 30_000 });
}

/** The days the map draws for the open hike, once the map has settled. */
const drawnDays = (page: Page) =>
  page.evaluate(async () => {
    const map = (document.querySelector('[data-testid="map"]') as HTMLElement & { __maplibreMap: MapHandle }).__maplibreMap;
    if (!map.loaded() || map.isMoving()) await new Promise<void>((resolve) => map.once('idle', () => resolve()));
    return map.getSource('hike-days')
      ? [...new Set(map.querySourceFeatures('hike-days').map((f) => String(f.properties?.day)))].sort()
      : [];
  });

const rows = (page: Page) => page.getByTestId('route-link');
const preview = (page: Page) => page.getByLabel('Route preview');
const day = (page: Page, n: number) => preview(page).getByRole('button', { name: new RegExp(`^Day ${n} `) });

test('the Sphinx Route is a Cape Winelands multi-day hike: listed, opened by day, sourced and bookable', async ({ page }) => {
  await ready(page, '?for=multi-day');
  await expect(page.getByRole('heading', { name: /^Multi-day hikes in / })).toHaveText('Multi-day hikes in Cape Winelands · 1');
  await expect(rows(page).filter({ hasText: SPHINX })).toContainText('2 days · 12.0 + 8.0 km published · 1 hut');

  await rows(page).filter({ hasText: SPHINX }).click();
  await expect(day(page, 1)).toBeVisible({ timeout: 20_000 });
  await expect(day(page, 1)).toContainText('Nuweberg to Landroskop Hut');
  await expect(day(page, 1)).toContainText('12.0 km published');
  await expect(day(page, 2)).toContainText('Landroskop Hut to Nuweberg');
  await expect(day(page, 2)).toContainText('8.0 km published');
  // The measured lengths are not shown in place of the published ones.
  await expect(preview(page)).not.toContainText(/\b(10\.5|7\.7|18\.2) km/);

  const sources = preview(page).getByRole('heading', { name: 'Sources' }).locator('xpath=following-sibling::ul[1]');
  await expect(sources.getByRole('link')).toHaveCount(4);
  await expect(sources.getByRole('link', { name: 'Hottentots Holland Nature Reserve - CapeNature' })).toBeVisible();
  await expect(preview(page).getByRole('link', { name: 'CapeNature reservations' })).toBeVisible();
  // What the info sheet asks of a walker staying the night, in its own words.
  await expect(preview(page)).toContainText('the water is not safe for drinking: guests must bring their own drinking water');
  await expect(preview(page)).toContainText('Children under the age of 12 are not permitted to hike on overnight trails');

  await expect.poll(() => drawnDays(page), { timeout: 30_000 }).toEqual(['1', '2']);
});
